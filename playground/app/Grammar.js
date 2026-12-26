'use client';

import { useEffect, useRef, useState } from 'react';
import { findIssues } from './writing-rules.mjs';
import { loadSlop } from './slop.mjs';
import { Lightbulb, X } from './Icons';

const layers = ['.commands', 'dialog[open]', '.formula', '.problem-pop', '.spelling-menu', '.selection-tools'];
const blocked = () => layers.some((selector) => {
  const el = document.querySelector(selector);
  return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
});
const paperFor = (editor) => editor?.view?.dom?.closest('.paper');

function blocks(doc) {
  const found = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code) return false;
    let text = '';
    const map = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        text += child.text;
        for (let i = 0; i < child.text.length; i++) map.push(pos + 1 + offset + i);
      } else {
        text += '\uFFFC';
        map.push(pos + 1 + offset);
      }
    });
    found.push({ text, map });
    return false;
  });
  return found;
}

function rangeFor(view, from, to) {
  const a = view.domAtPos(from, 1);
  const b = view.domAtPos(to, -1);
  const range = document.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  return range;
}

export default function Grammar({ editor, enabled, edit, notice }) {
  const [count, setCount] = useState(0);
  const [menu, setMenu] = useState(null);
  const issues = useRef([]);
  const ignored = useRef(new Set());
  const slop = useRef(null);
  const panel = useRef(null);
  const openKey = useRef(null);
  const review = useRef(null);
  const fixAll = useRef(null);
  const replaceIssue = useRef(null);
  const removeIssue = useRef(null);
  const ignoreIssue = useRef(null);

  useEffect(() => {
    if (!editor) return undefined;
    if (!enabled) {
      issues.current = [];
      setCount(0);
      setMenu(null);
      CSS.highlights?.delete('grammar');
      CSS.highlights?.delete('plain-style');
      return undefined;
    }
    let alive = true;

    loadSlop().then((model) => {
      if (!alive) return;
      slop.current = model;
      scan();
    });

    const view = editor.view;
    const paper = paperFor(editor);
    let timer;
    let frame;

    const hide = () => { openKey.current = null; setMenu(null); };
    const clear = () => {
      CSS.highlights?.delete('grammar');
      CSS.highlights?.delete('plain-style');
    };
    const paint = (list) => {
      if (!CSS.highlights || !window.Highlight) return;
      const grammar = new Highlight();
      const style = new Highlight();
      grammar.priority = 2;
      style.priority = 1;
      for (const issue of list) {
        try {
          const range = rangeFor(view, issue.from, issue.to);
          (issue.kind === 'grammar' ? grammar : style).add(range);
        } catch {}
      }
      CSS.highlights.set('grammar', grammar);
      CSS.highlights.set('plain-style', style);
    };
    function scan() {
      if (!alive || editor.isDestroyed) return;
      const list = [];
      for (const block of blocks(editor.state.doc)) {
        const found = findIssues(block.text, slop.current);
        for (const issue of found) {
          if (issue.to <= issue.from) continue;
          const key = issue.kind + ':' + issue.title + ':' + block.text.slice(issue.from, issue.to).toLowerCase();
          if (ignored.current.has(key)) continue;
          const from = block.map[issue.from];
          const end = block.map[issue.to - 1];
          if (from == null || end == null) continue;
          list.push({ ...issue, from, to: end + 1, key });
        }
      }
      issues.current = list;
      paint(list);
      setCount(list.length);
    }
    function open(issue, focus) {
      try {
        const rect = rangeFor(view, issue.from, issue.to).getBoundingClientRect();
        const left = Math.max(8, Math.min(rect.left - 8, innerWidth - 336));
        const style = rect.bottom + 188 < innerHeight
          ? { left, top: rect.bottom + 8 }
          : { left, bottom: innerHeight - rect.top + 8 };
        openKey.current = issue.key;
        setMenu({ issue, style, focus });
      } catch { hide(); }
    }
    function atCaret() {
      if (blocked()) return hide();
      const { from, empty } = editor.state.selection;
      if (!empty) return hide();
      const issue = issues.current.find((i) => i.from <= from && i.to >= from);
      if (!issue) return hide();
      if (openKey.current !== issue.key) open(issue, false);
    }
    function reviewNext() {
      const list = issues.current;
      if (!list.length) {
        notice('No plain-language issues');
        return;
      }
      const pos = editor.state.selection.from;
      const next = list.find((i) => i.to > pos) || list[0];
      editor.chain().focus().setTextSelection(next.to).scrollIntoView().run();
      open(next, true);
    }
    function replace(issue, value) {
      if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) { scan(); return hide(); }
      hide();
      view.dispatch(editor.state.tr.insertText(value, issue.from, issue.to).scrollIntoView());
      editor.commands.focus();
    }
    function remove(issue) {
      if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) { scan(); return hide(); }
      let from = issue.from;
      let to = issue.to;
      const doc = editor.state.doc;
      if (from > 0 && doc.textBetween(from - 1, from) === ' ') from--;
      const next = to < doc.content.size ? doc.textBetween(to, to + 1) : '';
      if (next === ',' || next === '.') {
        to++;
        if (to < doc.content.size && doc.textBetween(to, to + 1) === ' ') to++;
      } else if (next === ' ') to++;
      hide();
      view.dispatch(editor.state.tr.insertText('', from, to).scrollIntoView());
      editor.commands.focus();
    }
    function ignore(issue) {
      ignored.current.add(issue.key);
      issues.current = issues.current.filter((i) => i.key !== issue.key);
      paint(issues.current);
      setCount(issues.current.length);
      hide();
      editor.commands.focus();
    }
    function applyAll() {
      const safe = issues.current.filter((i) => i.kind === 'grammar' && !i.remove
        && i.replacements.length === 1 && i.replacements[0]);
      if (!safe.length) { notice('No grammar fixes to apply'); return; }
      const tr = editor.state.tr;
      let n = 0;
      for (const issue of [...safe].sort((a, b) => b.from - a.from)) {
        if (editor.state.doc.textBetween(issue.from, issue.to) !== issue.text) continue;
        tr.insertText(issue.replacements[0], issue.from, issue.to);
        n++;
      }
      hide();
      if (!n) { notice('No grammar fixes to apply'); return; }
      view.dispatch(tr);
      editor.commands.focus();
      notice(`Fixed ${n} grammar ${n === 1 ? 'issue' : 'issues'}`);
    }
    review.current = reviewNext;
    fixAll.current = applyAll;
    replaceIssue.current = replace;
    removeIssue.current = remove;
    ignoreIssue.current = ignore;

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(scan, 280);
    };
    const transaction = ({ transaction }) => {
      if (transaction.docChanged) {
        hide();
        clear();
        schedule();
      } else if (transaction.selectionSet) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => atCaret());
      }
    };
    const click = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => atCaret());
    };
    function keys(event) {
      if (event.key === 'F8') {
        event.preventDefault();
        event.stopPropagation();
        reviewNext();
        return;
      }
      if (event.key === 'Escape' && openKey.current) {
        event.preventDefault();
        hide();
        editor.commands.focus();
      }
    }
    const outside = (event) => {
      if (!panel.current?.contains(event.target)) hide();
    };
    const scroll = () => hide();
    const resize = () => hide();

    editor.on('transaction', transaction);
    document.addEventListener('keydown', keys, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('review-writing', reviewNext);
    document.addEventListener('fix-writing', applyAll);
    view.dom.addEventListener('click', click);
    paper?.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    if (slop.current) scan();

    return () => {
      alive = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      editor.off('transaction', transaction);
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('review-writing', reviewNext);
      document.removeEventListener('fix-writing', applyAll);
      view.dom.removeEventListener('click', click);
      paper?.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
      clear();
      review.current = null;
      fixAll.current = null;
      replaceIssue.current = null;
      removeIssue.current = null;
      ignoreIssue.current = null;
      setMenu(null);
    };
  }, [editor, enabled]);

  useEffect(() => {
    if (!menu?.focus || !panel.current) return;
    panel.current.querySelector('.writing-actions button')?.focus();
  }, [menu]);

  const grammar = issues.current.filter((i) => i.kind === 'grammar').length;

  return (
    <>
      <button
        type="button"
        className="spell-status proof-status"
        aria-label={enabled ? 'Review plain language and grammar' : 'Enable plain-language checks'}
        title={enabled ? 'Review plain language and grammar (F8) · turn off with Plain-language check' : 'Enable plain-language checks'}
        onClick={() => (enabled ? review.current?.() : edit({ proof: true }))}
      >
        <Lightbulb />
        {enabled ? count : 'Off'}
      </button>
      {menu && (
        <div
          ref={panel}
          role="group"
          aria-label="Writing suggestions"
          className="writing-menu"
          style={menu.style}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="writing-head">
            <span className={`writing-kind ${menu.issue.kind}`}>{menu.issue.title}</span>
            <button type="button" aria-label="Close suggestions" onClick={() => { openKey.current = null; setMenu(null); }}>
              <X />
            </button>
          </div>
          <p>{menu.issue.message}</p>
          <div className="writing-actions">
            {menu.issue.replacements.map((value, index) => (
              <button type="button" key={index} className={index === 0 ? 'primary' : ''}
                onClick={() => replaceIssue.current?.(menu.issue, value)}>
                {value}
              </button>
            ))}
            {menu.issue.remove && (
              <button type="button" className={menu.issue.replacements.length ? '' : 'primary'}
                onClick={() => removeIssue.current?.(menu.issue)}>
                Remove
              </button>
            )}
            <button type="button" onClick={() => ignoreIssue.current?.(menu.issue)}>Ignore</button>
          </div>
          {issues.current.length > 1 && (
            <div className="writing-foot">
              <button type="button" onClick={() => review.current?.()}>Next issue</button>
              {grammar > 1 && <button type="button" onClick={() => fixAll.current?.()} id="fix-writing">Fix all grammar</button>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
