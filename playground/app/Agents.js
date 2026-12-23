import { useEffect, useRef, useState } from 'react';
import { native } from './Files';
import { Copy, X } from './Icons';

// "AI agents" dialog: turn on the local MCP server and copy the connection details.
export default function Agents() {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const desktop = typeof window !== 'undefined' && !!window.slopDesktop;
  useEffect(() => {
    const show = () => { setOpen(true); setError(''); };
    window.addEventListener('open-agents', show);
    return () => window.removeEventListener('open-agents', show);
  }, []);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    if (desktop) native('agent-status').then(setState, (e) => setError(e.message || String(e)));
    return () => dialog.current?.close();
  }, [open, desktop]);
  const close = () => setOpen(false);
  async function toggle() {
    try { setError(''); setState(await native(state?.enabled ? 'agent-off' : 'agent-on')); }
    catch (e) { setError(e.message || String(e)); }
  }
  const header = state?.url ? `Authorization: Bearer ${state.token}` : '';
  const snippets = state?.enabled ? [
    ['Claude Code', `claude mcp add --transport http slopsans ${state.url} --header "${header}"`],
    ['Codex and other apps (JSON)', JSON.stringify({ mcpServers: { slopsans: { type: 'http', url: state.url, headers: { Authorization: `Bearer ${state.token}` } } } }, null, 2)],
    ['Apps that only run local commands', `npx mcp-remote ${state.url} --header "${header}"`],
  ] : [];
  function copy(name, text) {
    navigator.clipboard?.writeText(text).then(() => { setCopied(name); setTimeout(() => setCopied(''), 1400); });
  }
  if (!open) return null;
  return (
    <dialog className="organize agents" ref={dialog} aria-label="AI agents" onCancel={close}
      onClick={(e) => { if (e.target === dialog.current) close(); }}>
      <div>
        <header><h2>AI agents</h2><button className="icon" onClick={close} aria-label="Close"><X /></button></header>
        {!desktop && <p>Agent access runs inside the Slop Sans desktop app.</p>}
        {desktop && <>
          <p>Let tools like Claude Code or Codex list, read and edit your drafts while Slop Sans is open. It only listens on this computer and needs the private key below.</p>
          <label className="agent-switch">
            <span>Allow agents to connect</span>
            <button role="switch" aria-checked={!!state?.enabled} onClick={toggle}><i aria-hidden="true" /></button>
          </label>
          {snippets.map(([name, text]) => (
            <div className="agent-snippet" key={name}>
              <div><b>{name}</b><button onClick={() => copy(name, text)}><Copy /> {copied === name ? 'Copied' : 'Copy'}</button></div>
              <pre>{text}</pre>
            </div>
          ))}
          {state?.enabled && <p className="agent-note">Agents can read, create and edit drafts, but can’t delete them. Turn this off any time; the key stays private to your account.</p>}
          {error && <p role="alert">{error}</p>}
        </>}
      </div>
    </dialog>
  );
}
