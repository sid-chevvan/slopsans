'use client';

import { useEffect, useRef, useState } from 'react';
import { native } from './Files';
import { askConfirm, reportProblem } from './Problem';
import { Bot, SendHorizontal, X, CornerDownLeft } from './Icons';

// Assistant panel: talks to a coding agent over the Agent Client Protocol (JSON-RPC, one message per line).
// The desktop app starts the agent's process; this file speaks the protocol and shows the conversation.
export const openAssistant = () => window.dispatchEvent(new CustomEvent('slop-assistant'));

const PRESETS = [
  ['Claude Code', 'npx -y @zed-industries/claude-code-acp'],
  ['Gemini CLI', 'gemini --experimental-acp'],
  ['Codex', 'npx -y @zed-industries/codex-acp'],
];
const COMMAND_KEY = 'slop.assistant.command';

export default function Assistant({ editor, doc, setNotice }) {
  const desktop = typeof window !== 'undefined' && !!window.slopDesktop;
  const [open, setOpen] = useState(false);
  const [command, setCommand] = useState(() => { try { return localStorage.getItem(COMMAND_KEY) || PRESETS[0][1]; } catch { return PRESETS[0][1]; } });
  const [status, setStatus] = useState('off'); // off | starting | ready | busy
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [log, setLog] = useState('');
  const rpc = useRef({ id: 0, wait: new Map(), session: null, running: false, current: null, doc: null });
  const scroller = useRef(null);
  const live = useRef({ editor, doc, setNotice });
  live.current = { editor, doc, setNotice };

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('slop-assistant', on);
    return () => window.removeEventListener('slop-assistant', on);
  }, []);
  useEffect(() => { scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [messages, open]);

  const send = (obj) => native('acp-send', { line: JSON.stringify(obj) });
  const request = (method, params) => new Promise((resolve, reject) => {
    const id = ++rpc.current.id;
    rpc.current.wait.set(id, { resolve, reject });
    send({ jsonrpc: '2.0', id, method, params }).catch((e) => { rpc.current.wait.delete(id); reject(e); });
  });
  const reply = (id, result, error) => send(error ? { jsonrpc: '2.0', id, error: { code: -32000, message: error } } : { jsonrpc: '2.0', id, result }).catch(() => {});

  function append(kind, text, extra) {
    setMessages((list) => {
      const last = list[list.length - 1];
      if (last && last.kind === kind && last.open && (kind === 'agent' || kind === 'thought')) return [...list.slice(0, -1), { ...last, text: last.text + text }];
      return [...list, { kind, text, open: kind === 'agent' || kind === 'thought', ...extra }];
    });
  }
  const closeTurn = () => setMessages((list) => list.map((m) => (m.open ? { ...m, open: false } : m)));

  // Anything the agent sends us arrives here, one JSON message per line.
  async function incoming(text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return; } // agents may print non-JSON noise
    const r = rpc.current;
    if (msg.id !== undefined && !msg.method) {
      const pending = r.wait.get(msg.id);
      if (!pending) return;
      r.wait.delete(msg.id);
      if (msg.error) pending.reject(new Error(msg.error.message || 'The agent returned an error.')); else pending.resolve(msg.result);
      return;
    }
    if (msg.method === 'session/update') {
      const u = msg.params?.update || {};
      const t = u.content?.type === 'text' ? u.content.text : '';
      if (u.sessionUpdate === 'agent_message_chunk' && t) append('agent', t);
      else if (u.sessionUpdate === 'agent_thought_chunk' && t) append('thought', t);
      else if (u.sessionUpdate === 'tool_call') append('tool', u.title || 'Working…', { id: u.toolCallId, state: u.status || 'pending' });
      else if (u.sessionUpdate === 'tool_call_update') setMessages((list) => list.map((m) => (m.id && m.id === u.toolCallId ? { ...m, state: u.status || m.state, text: u.title || m.text } : m)));
      return;
    }
    if (msg.method === 'session/request_permission') {
      const options = msg.params?.options || [];
      const what = msg.params?.toolCall?.title || 'an action';
      const allow = options.find((o) => /allow/.test(o.kind)) || options[0];
      const deny = options.find((o) => /reject/.test(o.kind));
      const yes = await askConfirm({ title: 'Allow the assistant?', message: `The assistant wants to: ${what}`, confirmLabel: 'Allow' });
      const pick = yes ? allow : deny;
      reply(msg.id, pick ? { outcome: { outcome: 'selected', optionId: pick.optionId } } : { outcome: { outcome: 'cancelled' } });
      return;
    }
    // The open draft is shown to the agent as a single file it can read or replace.
    if (msg.method === 'fs/read_text_file') {
      const { editor: ed } = live.current;
      if (/draft\.(md|tex)$/i.test(String(msg.params?.path || '')) && ed) reply(msg.id, { content: ed.getText() });
      else reply(msg.id, null, 'Only the open draft can be read from here.');
      return;
    }
    if (msg.method === 'fs/write_text_file') {
      const { editor: ed } = live.current;
      if (!/draft\.(md|tex)$/i.test(String(msg.params?.path || '')) || !ed) return reply(msg.id, null, 'Only the open draft can be changed from here.');
      const ok = await askConfirm({ title: 'Replace the draft?', message: 'The assistant wants to replace the whole open draft with its version.', confirmLabel: 'Replace' });
      if (!ok) return reply(msg.id, null, 'The user declined.');
      ed.commands.setContent(String(msg.params.content ?? ''), { contentType: live.current.doc?.tex ? undefined : 'markdown' });
      return reply(msg.id, null);
    }
    if (msg.id !== undefined) reply(msg.id, null, 'Not supported: ' + msg.method);
  }

  useEffect(() => {
    if (!desktop) return undefined;
    const listen = ({ data }) => {
      if (!data?.acp) return;
      if (data.acp === 'line') incoming(data.text);
      else if (data.acp === 'err') setLog((l) => (l + '\n' + data.text).slice(-2000));
      else if (data.acp === 'exit') {
        for (const p of rpc.current.wait.values()) p.reject(new Error('The assistant stopped.'));
        rpc.current = { ...rpc.current, wait: new Map(), session: null };
        setStatus('off');
        append('note', 'The assistant stopped' + (data.text && data.text !== '0' ? ` (code ${data.text}).` : '.'));
      }
    };
    window.chrome?.webview?.addEventListener('message', listen);
    return () => window.chrome?.webview?.removeEventListener('message', listen);
  }, [desktop]);

  async function start() {
    if (!command.trim()) return;
    try { localStorage.setItem(COMMAND_KEY, command.trim()); } catch {}
    setStatus('starting'); setLog('');
    try {
      const started = await native('acp-start', { command: command.trim() });
      rpc.current.wait = new Map();
      await request('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } } });
      const session = await request('session/new', { cwd: started?.cwd || 'C:\\', mcpServers: [] });
      rpc.current.session = session.sessionId;
      setStatus('ready');
      append('note', 'Connected. Ask about the draft you have open.');
    } catch (e) {
      setStatus('off');
      native('acp-stop').catch(() => {});
      reportProblem({
        title: 'The assistant didn’t start',
        message: e.message || 'The command didn’t start an assistant.',
        hint: 'Check the command, and that the tool is installed and signed in. It must speak the Agent Client Protocol.',
        detail: log || undefined,
      });
    }
  }
  async function stop() { await native('acp-stop').catch(() => {}); setStatus('off'); }

  async function ask(text) {
    const value = text.trim();
    if (!value || status !== 'ready') return;
    const { editor: ed, doc: d } = live.current;
    const body = ed ? ed.getText() : '';
    const prompt = [{ type: 'text', text: `${value}\n\n---\nOpen draft “${d?.title || 'Untitled'}” (${d?.tex ? 'LaTeX' : 'Markdown'}, file draft.${d?.tex ? 'tex' : 'md'}):\n\n${body.slice(0, 60000)}` }];
    append('user', value);
    setDraft(''); setStatus('busy');
    try {
      await request('session/prompt', { sessionId: rpc.current.session, prompt });
    } catch (e) {
      append('note', e.message || 'That didn’t work.');
    } finally { closeTurn(); setStatus((s) => (s === 'busy' ? 'ready' : s)); }
  }
  function apply(text) {
    const { editor: ed, doc: d, setNotice: note } = live.current;
    if (!ed) return;
    if (d?.tex && window.slopTeX) window.slopTeX.insert(text);
    else ed.chain().focus().insertContent(text, { contentType: 'markdown' }).run();
    note?.('Inserted into your draft');
  }
  const cancel = () => { if (rpc.current.session) send({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: rpc.current.session } }).catch(() => {}); };

  if (!open) return null;
  const connected = status === 'ready' || status === 'busy';
  return (
    <aside className="assistant" aria-label="Assistant">
      <header>
        <h2><Bot />Assistant</h2>
        <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><X /></button>
      </header>
      {!desktop && <p className="assistant-note">The assistant runs in the Slop Sans desktop app.</p>}
      {desktop && !connected && (
        <div className="assistant-setup">
          <p>Connect an AI coding agent that supports the Agent Client Protocol. It runs on this computer, and can read your open draft only when you ask something.</p>
          <div className="assistant-presets">
            {PRESETS.map(([name, cmd]) => <button key={name} type="button" data-on={command === cmd} onClick={() => setCommand(cmd)}>{name}</button>)}
          </div>
          <input value={command} onChange={(e) => setCommand(e.target.value)} spellCheck={false} aria-label="Agent command" placeholder="Command that starts your agent"
            onKeyDown={(e) => { if (e.key === 'Enter') start(); }} />
          <button type="button" className="assistant-go" disabled={status === 'starting' || !command.trim()} onClick={start}>{status === 'starting' ? 'Starting…' : 'Connect'}</button>
        </div>
      )}
      {desktop && connected && (
        <>
          <div className="assistant-feed" ref={scroller}>
            {messages.map((m, i) => (
              <div key={i} className={'assistant-msg ' + m.kind} data-state={m.state}>
                {m.kind === 'tool' ? <span>{m.text}</span> : m.text}
                {m.kind === 'agent' && !m.open && <button type="button" className="assistant-apply" onClick={() => apply(m.text)}><CornerDownLeft />Insert in draft</button>}
              </div>
            ))}
            {status === 'busy' && <div className="assistant-msg note"><i className="assistant-dots" aria-hidden="true" />Thinking…</div>}
          </div>
          <form className="assistant-input" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
            <textarea rows={2} value={draft} placeholder="Ask about this draft…" onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(draft); } }} />
            {status === 'busy'
              ? <button type="button" aria-label="Stop" onClick={cancel}><X /></button>
              : <button type="submit" aria-label="Send" disabled={!draft.trim()}><SendHorizontal /></button>}
          </form>
          <button type="button" className="assistant-disconnect" onClick={stop}>Disconnect</button>
        </>
      )}
    </aside>
  );
}
