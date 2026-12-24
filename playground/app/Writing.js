'use client';

import { useEffect, useRef, useState } from 'react';
import { askConfirm, askInput, reportProblem } from './Problem';
import { History, RotateCcw, Target, Timer, X } from './Icons';

// Writing tools that live outside the page itself: zen mode, a word goal, a session timer and version history.
export const tool = (name) => window.dispatchEvent(new CustomEvent('slop-tool', { detail: name }));

const countWords = (text) => (text.trim().match(/\S+/g) || []).length;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

export default function WritingTools({ editor, doc, setNotice }) {
  const [zen, setZen] = useState(false);
  const [goal, setGoal] = useState(() => read('slop.goal.' + doc.id, 0));
  const [words, setWords] = useState(0);
  const [session, setSession] = useState(null); // { start, base, elapsed }
  const [panel, setPanel] = useState(null);
  const [snaps, setSnaps] = useState([]);
  const lastSnap = useRef({ at: 0, text: '' });

  useEffect(() => { setGoal(read('slop.goal.' + doc.id, 0)); }, [doc.id]);

  // Zen: hides the sidebar and bars, and asks the window for full screen.
  useEffect(() => {
    const workspace = document.querySelector('.workspace');
    workspace?.toggleAttribute('data-zen', zen);
    const out = () => { if (!document.fullscreenElement) setZen(false); };
    document.addEventListener('fullscreenchange', out);
    return () => { document.removeEventListener('fullscreenchange', out); workspace?.removeAttribute('data-zen'); };
  }, [zen]);
  useEffect(() => {
    if (!zen) return undefined;
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.problem-pop,.commands')) { setZen(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [zen]);

  // Live word count for the goal.
  useEffect(() => {
    if (!editor) return undefined;
    const update = () => setWords(countWords(editor.getText()));
    update();
    editor.on('update', update);
    return () => editor.off('update', update);
  }, [editor, doc.id]);

  // The timer ticks once a second while a session is running.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!session) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [session]);

  // Version history: a snapshot after a quiet minute, at most 20 per draft.
  const key = 'slop.history.' + doc.id;
  function snapshot(force) {
    if (!editor || editor.isDestroyed) return;
    const text = editor.getText();
    if (!text.trim() || text === lastSnap.current.text) return;
    if (!force && Date.now() - lastSnap.current.at < 60000) return;
    const list = read(key, []);
    list.unshift({ t: Date.now(), words: countWords(text), json: editor.getJSON() });
    while (list.length > 20 || (list.length > 3 && JSON.stringify(list).length > 1.5e6)) list.pop();
    write(key, list);
    lastSnap.current = { at: Date.now(), text };
  }
  useEffect(() => {
    if (!editor) return undefined;
    lastSnap.current = { at: 0, text: '' };
    let timer;
    const changed = () => { clearTimeout(timer); timer = setTimeout(() => snapshot(false), 60000); };
    editor.on('update', changed);
    return () => { clearTimeout(timer); editor.off('update', changed); snapshot(false); };
  }, [editor, doc.id]);

  useEffect(() => {
    async function on(e) {
      const name = e.detail;
      if (name === 'zen') {
        setZen((z) => {
          if (!z) document.documentElement.requestFullscreen?.().catch(() => {});
          else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
          return !z;
        });
      } else if (name === 'goal') {
        const v = await askInput({ title: 'Word goal', message: 'How many words do you want to write in this draft? Leave blank to clear it.', placeholder: 'e.g. 500', value: goal ? String(goal) : '', confirmLabel: 'Set goal' });
        if (v === null) return;
        const n = Math.max(0, Math.round(Number(v.trim()) || 0));
        if (v.trim() && !n) return reportProblem({ title: 'That isn’t a number', message: 'Enter a number of words, like 500.' });
        setGoal(n); write('slop.goal.' + doc.id, n);
        setNotice?.(n ? `Goal set: ${n.toLocaleString('en-US')} words` : 'Goal cleared');
      } else if (name === 'timer') {
        setSession((s) => {
          if (s) { setNotice?.(`Session over: ${clock(Math.round((Date.now() - s.start) / 1000))}, ${Math.max(0, countWords(editor.getText()) - s.base)} new words`); return null; }
          return { start: Date.now(), base: countWords(editor.getText()) };
        });
      } else if (name === 'history') {
        snapshot(true);
        setSnaps(read(key, []));
        setPanel('history');
      }
    }
    window.addEventListener('slop-tool', on);
    return () => window.removeEventListener('slop-tool', on);
  });

  async function restore(snap) {
    if (!await askConfirm({ title: 'Restore this version?', message: 'Your current text is saved as a version first, so you can come back to it.', confirmLabel: 'Restore' })) return;
    snapshot(true);
    editor.commands.setContent(snap.json, { emitUpdate: true });
    setPanel(null);
    setNotice?.('Version restored');
  }
  function drop(snap) {
    const list = read(key, []).filter((s) => s.t !== snap.t);
    write(key, list); setSnaps(list);
  }

  const elapsed = session ? Math.round((Date.now() - session.start) / 1000) : 0;
  const pct = goal ? Math.min(100, Math.round((words / goal) * 100)) : 0;
  return (
    <>
      {(goal > 0 || session) && (
        <div className="writing-chip" data-done={goal > 0 && words >= goal}>
          {goal > 0 && (
            <button type="button" title="Change word goal" onClick={() => tool('goal')}>
              <Target /><span>{words.toLocaleString('en-US')} / {goal.toLocaleString('en-US')}</span>
              <i style={{ '--pct': pct + '%' }} />
            </button>
          )}
          {session && (
            <button type="button" title="Stop the timer" onClick={() => tool('timer')}>
              <Timer /><span>{clock(elapsed)}</span><small>+{Math.max(0, words - session.base)}</small>
            </button>
          )}
        </div>
      )}
      {zen && <div className="zen-hint">Press Esc to leave focus view</div>}
      {panel === 'history' && (
        <div className="problem-pop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPanel(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setPanel(null); }}>
          <div className="problem-card history-card" role="dialog" aria-modal="true" aria-label="Version history">
            <div className="history-head"><h2>Version history</h2><button type="button" aria-label="Close" onClick={() => setPanel(null)} autoFocus><X /></button></div>
            {snaps.length ? (
              <ul className="history-list">
                {snaps.map((s, i) => (
                  <li key={s.t}>
                    <span><b>{i === 0 ? 'Just now' : new Date(s.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</b><small>{s.words.toLocaleString('en-US')} words</small></span>
                    {i > 0 && <button type="button" onClick={() => restore(s)}><RotateCcw />Restore</button>}
                    {i > 0 && <button type="button" className="quiet" aria-label="Delete this version" onClick={() => drop(s)}><X /></button>}
                  </li>
                ))}
              </ul>
            ) : <p>No versions yet. They’re saved as you write.</p>}
          </div>
        </div>
      )}
    </>
  );
}
