'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buildModel, complete, plainFromTex, textFromJson } from './autofill.mjs';
import { loadSlop } from './slop.mjs';

const key = 'slop.autofill';
const layers = ['.commands', 'dialog[open]', '.formula', '.problem-pop', '.spelling-menu', '.writing-menu', '.selection-tools'];
const blocked = () => layers.some((selector) => {
  const el = document.querySelector(selector);
  return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
});

export default function Autofill({ editor, docs, doc, examples }) {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(key) !== '0'; } catch { return true; }
  });
  const [ghost, setGhost] = useState(null);
  const ghostEl = useRef(null);
  const current = useRef(null);
  const base = useRef(null);
  const slop = useRef(null);
  const timer = useRef(null);
  const suppressed = useRef(false);

  useEffect(() => {
    let alive = true;
    loadSlop().then((model) => {
      if (!alive) return;
      slop.current = model;
      document.dispatchEvent(new CustomEvent('slop-ready'));
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!editor) return undefined;
    let alive = true;
    const texts = [];
    for (const other of docs || []) if (other.id !== doc.id) texts.push(textFromJson(other.content));
    for (const sample of Object.values(examples || {})) {
      texts.push(sample.tex ? plainFromTex(sample.text) : sample.text);
    }
    const id = setTimeout(() => {
      if (!alive) return;
      base.current = buildModel(texts);
    }, 350);
    return () => { alive = false; clearTimeout(id); };
  }, [editor, docs, doc.id, examples]);

  useEffect(() => {
    if (!editor) return undefined;
    const view = editor.view;
    const paper = view.dom.closest('.paper');

    const hide = () => {
      current.current = null;
      setGhost(null);
    };
    const accept = () => {
      const suggestion = current.current;
      if (!suggestion) return;
      const { from, empty } = editor.state.selection;
      if (!empty) return;
      hide();
      view.dispatch(editor.state.tr.insertText(suggestion.text, from).scrollIntoView());
      editor.commands.focus();
    };
    const schedule = (delay = 260) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(compute, delay);
    };
    const compute = () => {
      const active = document.activeElement;
      if (active && active !== document.body && active !== view.dom && !view.dom.contains(active)) return hide();
      if (!enabled || editor.isDestroyed) return hide();
      if (suppressed.current || view.composing || !slop.current) return hide();
      if (matchMedia('(pointer: coarse)').matches) return hide();
      if (blocked()) return hide();
      if (editor.isActive('codeBlock') || editor.isActive('table') ||
          editor.isActive('listItem') || editor.isActive('taskItem')) return hide();
      const { from, to, empty } = editor.state.selection;
      if (!empty) return hide();
      const $from = editor.state.doc.resolve(from);
      if (!$from.parent.isTextblock) return hide();
      const before = $from.parent.textBetween(0, $from.parentOffset, '\uFFFC', '\uFFFC');
      const after = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, '\uFFFC', '\uFFFC');
      if (after.trim() || before.length < 2 || /\uFFFC\s*$/.test(before)) return hide();
      let coords;
      try { coords = view.coordsAtPos(from); } catch { return hide(); }
      if (!coords || coords.top < 0 || coords.bottom > innerHeight) return hide();
      const docText = editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n\n', '\n\n');
      const docCaret = editor.state.doc.textBetween(0, from, '\n\n', '\n\n').length;
      const recent = buildModel([docText.slice(-9000)]);
      const suggestion = complete({
        before, after, docText, docCaret,
        models: [recent, base.current], slop: slop.current,
      });
      if (!suggestion) return hide();
      const at = view.domAtPos(from).node;
      const el = at.nodeType === 3 ? at.parentElement : at;
      const style = getComputedStyle(el);
      current.current = suggestion;
      setGhost({
        text: suggestion.text,
        style: {
          left: coords.left,
          top: coords.top,
          height: Math.max(14, coords.bottom - coords.top),
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          letterSpacing: style.letterSpacing,
          lineHeight: style.lineHeight,
          fontFeatureSettings: style.fontFeatureSettings,
        },
      });
    };

    function keydown(event) {
      if (event.isComposing) return;
      if (event.key === 'Escape' && current.current) {
        suppressed.current = true;
        hide();
        event.preventDefault();
        return;
      }
      if (event.key !== 'Tab' || !current.current) return;
      if (blocked()) return;
      event.preventDefault();
      event.stopPropagation();
      accept();
    }
    const transaction = ({ transaction }) => {
      if (transaction.docChanged) {
        suppressed.current = false;
        hide();
        schedule();
      } else if (transaction.selectionSet) {
        suppressed.current = false;
        hide();
        schedule(120);
      }
    };
    const focus = () => {
      suppressed.current = false;
      schedule(220);
    };
    const blur = () => hide();
    const scroll = () => hide();
    const resize = () => hide();
    const toggle = (event) => {
      const on = event.detail ?? (localStorage.getItem(key) !== '0');
      setEnabled(on);
      suppressed.current = false;
      if (!on) hide();
      else schedule(80);
    };

    editor.on('transaction', transaction);
    editor.on('focus', focus);
    editor.on('blur', blur);
    document.addEventListener('keydown', keydown, true);
    document.addEventListener('pointerdown', scroll, true);
    document.addEventListener('slop-autofill', toggle);
    document.addEventListener('slop-ready', focus);
    window.addEventListener('resize', resize);
    paper?.addEventListener('scroll', scroll, true);
    schedule(500);

    return () => {
      clearTimeout(timer.current);
      editor.off('transaction', transaction);
      editor.off('focus', focus);
      editor.off('blur', blur);
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('pointerdown', scroll, true);
      document.removeEventListener('slop-autofill', toggle);
      document.removeEventListener('slop-ready', focus);
      window.removeEventListener('resize', resize);
      paper?.removeEventListener('scroll', scroll, true);
      current.current = null;
    };
  }, [editor, enabled, doc.id]);

  useLayoutEffect(() => {
    if (!ghost || !ghostEl.current || !editor?.view?.dom) return;
    const paper = editor.view.dom.closest('.paper');
    if (!paper) return;
    const box = ghostEl.current.getBoundingClientRect();
    if (box.right > paper.getBoundingClientRect().right - 10) setGhost(null);
  }, [ghost, editor]);

  return ghost && (
    <div ref={ghostEl} className="autofill-ghost" style={ghost.style} aria-hidden="true">
      <span>{ghost.text}</span>
      <kbd>Tab</kbd>
    </div>
  );
}
