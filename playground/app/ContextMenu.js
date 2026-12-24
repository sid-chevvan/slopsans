'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { humanize, reportProblem } from './Problem';

// The app's own right-click menu. The browser's menu (Inspect, passwords, ...) never appears.
const isField = (el) => el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]), textarea');

function currentSelection(target) {
  if (isField(target)) return target.value.slice(target.selectionStart, target.selectionEnd);
  return window.getSelection()?.toString() || '';
}

function insertText(target, text) {
  if (isField(target)) {
    target.focus();
    target.setRangeText(text, target.selectionStart, target.selectionEnd, 'end');
    target.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const cm = target.closest?.('.cm-editor') && window.slopTeX?.view;
  if (cm) {
    cm.dispatch(cm.state.replaceSelection(text), { scrollIntoView: true, userEvent: 'input.paste' });
    cm.focus();
    return;
  }
  const live = window.slopEditor?.editor;
  if (live && !live.isDestroyed) live.chain().focus().insertContent(text, { parseOptions: { preserveWhitespace: 'full' } }).run();
}

async function paste(target, plain) {
  try {
    if (!plain && navigator.clipboard.read && !isField(target) && !target.closest?.('.cm-editor')) {
      for (const item of await navigator.clipboard.read()) {
        if (item.types.includes('text/html')) {
          const html = await (await item.getType('text/html')).text();
          const live = window.slopEditor?.editor;
          if (live && !live.isDestroyed) { live.chain().focus().insertContent(html).run(); return; }
        }
      }
    }
    insertText(target, await navigator.clipboard.readText());
  } catch {
    reportProblem(humanize('clipboard'));
  }
}

export default function ContextMenu() {
  const [menu, setMenu] = useState(null);
  const box = useRef(null);

  // The browser's own red underlines have no dictionary we control, so fields never use them.
  useEffect(() => {
    const quiet = (root) => root.querySelectorAll?.('input, textarea').forEach((el) => { if (el.spellcheck) el.spellcheck = false; });
    quiet(document);
    const watch = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      if (n.matches?.('input, textarea')) n.spellcheck = false;
      quiet(n);
    })));
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    async function open(event) {
      event.preventDefault();
      const target = event.target instanceof Element ? event.target : document.body;
      if (target.closest('.context-menu')) return;
      const { clientX: x, clientY: y } = event;
      const editable = isField(target) || !!target.closest('[contenteditable="true"], .cm-editor');
      const selected = currentSelection(target);
      const link = target.closest('a[href]');
      const dom = target.closest('.tiptap');
      const miss = editable && dom?.slopSpell?.at(x, y);
      const items = [];
      if (miss) {
        const choices = (await dom.slopSpell.suggest(miss.word)).slice(0, 5);
        for (const word of choices) items.push({ label: word, strong: true, run: () => dom.slopSpell.replace(miss, word) });
        if (!choices.length) items.push({ label: 'No suggestions', disabled: true });
        items.push({ label: 'Ignore', run: () => dom.slopSpell.ignore(miss, false) });
        items.push({ label: 'Add to dictionary', run: () => dom.slopSpell.ignore(miss, true) });
        items.push('-');
      }
      if (link) {
        items.push({ label: 'Copy link address', run: () => navigator.clipboard.writeText(link.href) });
        items.push('-');
      }
      if (editable) {
        items.push({ label: 'Cut', hint: 'Ctrl+X', disabled: !selected, run: () => document.execCommand('cut') });
        items.push({ label: 'Copy', hint: 'Ctrl+C', disabled: !selected, run: () => document.execCommand('copy') });
        items.push({ label: 'Paste', hint: 'Ctrl+V', run: () => paste(target, false) });
        items.push({ label: 'Paste as plain text', hint: 'Ctrl+Shift+V', run: () => paste(target, true) });
        items.push('-');
        items.push({ label: 'Select all', hint: 'Ctrl+A', run: () => {
          if (isField(target)) target.select();
          else document.execCommand('selectAll');
        } });
      } else if (selected) {
        items.push({ label: 'Copy', hint: 'Ctrl+C', run: () => document.execCommand('copy') });
      }
      if (items.length && items[items.length - 1] === '-') items.pop();
      if (items.length) setMenu({ x, y, items });
      else setMenu(null);
    }
    const close = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && event.target.closest?.('.context-menu')) return;
      setMenu(null);
    };
    document.addEventListener('contextmenu', open, true);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', close, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      document.removeEventListener('contextmenu', open, true);
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', close, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('wheel', close);
    };
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !menu) return;
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(menu.x, innerWidth - r.width - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(menu.y, innerHeight - r.height - 8)) + 'px';
  }, [menu]);

  if (!menu) return null;
  return (
    <div ref={box} className="context-menu" role="menu" style={{ left: menu.x, top: menu.y }}
      onMouseDown={(e) => e.preventDefault()}>
      {menu.items.map((item, i) => item === '-' ? <hr key={i} /> : (
        <button key={i} type="button" role="menuitem" disabled={item.disabled} data-strong={item.strong || undefined}
          onClick={() => { setMenu(null); item.run?.(); }}>
          <span>{item.label}</span>{item.hint && <kbd>{item.hint}</kbd>}
        </button>
      ))}
    </div>
  );
}
