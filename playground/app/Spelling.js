import { useEffect, useRef, useState } from 'react';
import { SpellCheck } from './Icons';

const wordsKey = 'slop.dictionary';
const highlight = 'misspelling';
const excluded = new Set(['slop','slopsans','latex','tex','katex','markdown','chatgpt']);
const keyFor = (word) => word.toLowerCase().replaceAll('’',"'");

// All offsets are ProseMirror positions. Join adjacent marks within one paragraph.
function tokens(doc, known) {
  const found = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    if (node.type.spec.code) return false;
    let text = '';
    node.forEach((part) => {
      text += part.isText && !part.marks.some(m => ['code','link'].includes(m.type.name))
        ? part.text : ' '.repeat(part.nodeSize);
    });
    const clean = text.replace(/(?:https?:\/\/|www\.|[\w.+-]+@|\\|(?:^|\s)\/)\S*/gi, s => ' '.repeat(s.length));
    for (const match of clean.matchAll(/\b[A-Za-z]+(?:['’][A-Za-z]+)*\b/g)) {
      const word = match[0];
      if (word.length < 2 || word.length > 32 || known.has(keyFor(word)) ||
          /^[A-Z]+$|[a-z][A-Z]/.test(word) ||
          /[\p{L}]/u.test((clean[match.index-1] || '') + (clean[match.index+word.length] || ''))) continue;
      const from = pos + 1 + match.index;
      found.push({word, from, to:from+word.length});
    }
    return false;
  });
  return found;
}

function rangeFor(view, {from,to}) {
  const a = view.domAtPos(from,1), b = view.domAtPos(to,-1);
  const range = document.createRange();
  range.setStart(a.node,a.offset);
  range.setEnd(b.node,b.offset);
  return range;
}

export default function Spelling({ editor, enabled, edit, notice }) {
  const next = useRef(null);
  const [count, setCount] = useState(0);
  const [menu, setMenu] = useState(null);
  const panel = useRef(null);
  const api = useRef(null);
  useEffect(() => {
    // Geist Auto shows corrected spellings on screen only; the saved text is unchanged.
    try { document.querySelector('.workspace')?.toggleAttribute('data-autofont', localStorage.getItem('slop.autofont') === '1'); } catch {}
  }, []);
  useEffect(() => {
    if (!enabled) return;
    if (!CSS.highlights || !window.Highlight) {
      editor.view.dom.spellcheck = true;
      return () => {editor.view.dom.spellcheck = false;};
    }
    let timer, frame, revision = 0, request = 0, matches = [], current, suggestion, all, pendingNext = false;
    const worker = new Worker(new URL('./spelling.worker.js', import.meta.url));
    const { view } = editor;
    const dom = view.dom;
    const paper = dom.closest('.paper');
    const known = new Set(excluded);
    const personal = new Set();
    try {
      for (const word of JSON.parse(localStorage.getItem(wordsKey) || '[]')) {
        known.add(word);
        personal.add(word);
      }
    } catch {}
    function hide() {
      request++;
      current = suggestion = null;
      setMenu(null);
    }
    function show(index, explicit) {
      if (!matches.length || document.querySelector('.commands,dialog[open],.formula')) return;
      current = matches[index];
      suggestion = null;
      setMenu(null);
      if (explicit) {
        editor.chain().focus().setTextSelection(current.to).scrollIntoView().run();
      }
      worker.postMessage({word:current.word,id:++request});
    }
    next.current = () => {
      if (!matches.length) {
        pendingNext = true;
        scan();
        return;
      }
      const pos = editor.state.selection.from;
      const i = matches.findIndex(m => m.to > pos);
      show(i < 0 ? 0 : i, true);
    };
    function atCaret(click=false) {
      const {from,empty} = editor.state.selection;
      if (!empty || !editor.isFocused) return hide();
      if (!click && (editor.isActive('table') || editor.isActive('listItem') ||
          editor.isActive('taskItem') || editor.isActive('columns'))) return hide();
      const i = matches.findIndex(m => (click ? m.from <= from : m.from < from) && (m.to >= from ||
        (!click && from === m.to+1 && editor.state.doc.textBetween(m.to,from) === ' ')));
      if (i < 0) hide();
      else if (matches[i] !== current) show(i,false);
    }
    function paint() {
      // CSS highlights leave text nodes, font ligatures and the saved document untouched.
      const ranges = new Highlight();
      for (const match of matches) ranges.add(rangeFor(view,match));
      CSS.highlights.set(highlight,ranges);
      setCount(matches.length);
    }
    function scan() {
      clearTimeout(timer);
      if (view.composing) { timer=setTimeout(scan,250); return; }
      all = tokens(editor.state.doc,known);
      worker.postMessage({words:[...new Set(all.map(t=>t.word))],id:++revision});
    }
    function changed({transaction}) {
      if (!transaction.docChanged) {
        if (transaction.selectionSet) {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => atCaret());
        }
        return;
      }
      hide();
      revision++;
      // Keep unrelated underlines steady as text moves around them.
      if (matches.length) {
        matches = matches.map(m => ({word:m.word, from:transaction.mapping.map(m.from,1),
          to:transaction.mapping.map(m.to,-1)})).filter(m => m.to > m.from &&
            transaction.doc.textBetween(m.from,m.to) === m.word);
        requestAnimationFrame(() => { if (!editor.isDestroyed && api.current) paint(); });
      }
      clearTimeout(timer);
      timer = setTimeout(scan,330);
    }
    function fail() {
      hide();
      setCount(0);
      notice('Dictionary unavailable');
    }
    worker.onerror = fail;
    worker.onmessage = ({data}) => {
      if (data.error) return fail();
      if (data.errors && data.id === revision) {
        const errors = new Set(data.errors);
        matches = all.filter(t => errors.has(t.word));
        paint();
        if (pendingNext) {
          pendingNext = false;
          if (matches.length) next.current(); else notice('No spelling errors found');
        } else atCaret();
      } else if (data.suggestions && data.id === request && current && editor.isFocused &&
        !document.querySelector('.commands,dialog[open],.formula')) {
        const rect = rangeFor(view,current).getBoundingClientRect();
        const bounds = paper.getBoundingClientRect();
        if (rect.bottom < bounds.top || rect.top > bounds.bottom) return hide();
        const left = Math.max(8,Math.min(rect.left-8,innerWidth-304));
        const style = rect.bottom+142 < innerHeight ? {left,top:rect.bottom+7} : {left,bottom:innerHeight-rect.top+7};
        suggestion = {style,word:current.word,choices:data.suggestions,index:0};
        setMenu(suggestion);
      }
    };
    // Corrected words get a soft blue highlight for about 3 seconds, then it's gone.
    let fadeTimer;
    function flash(spans) {
      clearTimeout(fadeTimer);
      const ranges = new Highlight();
      for (const s of spans) ranges.add(rangeFor(view, s));
      CSS.highlights.set('corrected', ranges);
      fadeTimer = setTimeout(() => CSS.highlights.delete('corrected'), 3000);
    }
    function accept(i) {
      if (!suggestion?.choices[i] || !current) return;
      const {word,from,to} = current;
      const {state} = editor;
      if (state.doc.textBetween(from,to) !== word) return hide();
      const choice = suggestion.choices[i];
      const transaction = state.tr.insertText(choice,from,to);
      hide();
      view.dispatch(transaction.scrollIntoView());
      view.focus();
      flash([{ from, to: from + choice.length }]);
    }
    function ignore(persist) {
      if (!current) return;
      const key = keyFor(current.word);
      known.add(key);
      if (persist) {
        personal.add(key);
        try { localStorage.setItem(wordsKey, JSON.stringify([...personal])); }
        catch { notice('Ignored for this session only'); }
      }
      hide();
      scan();
      view.focus();
    }
    // Replace every misspelling with its best suggestion in one undoable step.
    function fixAll() {
      if (!all?.length || !matches.length) return notice('No typos to fix');
      const words = [...new Set(matches.map(m => m.word))];
      const id = ++request;
      const once = ({data}) => {
        if (!data.fixes || data.id !== id) return;
        worker.removeEventListener('message',once);
        const tr = editor.state.tr;
        let n = 0;
        const done = [];
        for (const m of [...matches].sort((a,b) => b.from-a.from)) {
          const fix = data.fixes[m.word];
          if (fix && editor.state.doc.textBetween(m.from,m.to) === m.word) { tr.insertText(fix,m.from,m.to); n++; done.push({ from: m.from, to: m.from + fix.length, delta: fix.length - (m.to - m.from) }); }
        }
        if (n) {
          view.dispatch(tr);
          let shift = 0;
          flash(done.reverse().map((d) => { const s = { from: d.from + shift, to: d.to + shift }; shift += d.delta; return s; })); notice('Fixed '+n+(n===1?' typo':' typos')); } else notice('No safe fixes found');
      };
      worker.addEventListener('message',once);
      worker.postMessage({fix:words,id});
    }
    dom.addEventListener('fix-typos',fixAll);
    api.current = {accept,ignore};
    let contextId = 0;
    dom.slopSpell = {
      at(x,y) {
        const hit = view.posAtCoords({left:x,top:y});
        return hit ? matches.find(m => m.from <= hit.pos && m.to >= hit.pos) || null : null;
      },
      suggest(word) {
        return new Promise(resolve => {
          const id = --contextId;
          const done = (list) => { worker.removeEventListener('message',on); resolve(list); };
          const on = ({data}) => { if (data.suggestions && data.id === id) done(data.suggestions); };
          worker.addEventListener('message',on);
          worker.postMessage({word,id});
          setTimeout(() => done([]),1500);
        });
      },
      replace(m,word) {
        const {state} = editor;
        if (state.doc.textBetween(m.from,m.to) !== m.word) return;
        view.dispatch(state.tr.insertText(word,m.from,m.to));
        view.focus();
      },
      ignore(m,persist) { current = m; ignore(persist); },
    };
    function key(e) {
      if (e.isComposing || e.target !== dom || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ||
        document.querySelector('.commands,dialog[open],.formula')) return;
      if (e.key === 'F7') {
        e.preventDefault(); e.stopPropagation(); next.current(); return;
      }
      if (!suggestion) return;
      if (e.key === 'Escape') hide();
      else if (e.key === 'Tab' && suggestion.choices.length) accept(suggestion.index);
      else if (['ArrowUp','ArrowDown'].includes(e.key) && suggestion.choices.length > 1) {
        const n = suggestion.choices.length;
        suggestion = {...suggestion,index:(suggestion.index+(e.key==='ArrowDown'?1:n-1))%n};
        setMenu(suggestion);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }
    function click() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => atCaret(true));
    }
    function outside(e) {
      if (!panel.current?.contains(e.target)) hide();
    }
    document.addEventListener('keydown',key,true);
    document.addEventListener('pointerdown',outside);
    dom.addEventListener('click',click);
    paper.addEventListener('scroll',hide);
    window.addEventListener('resize',hide);
    editor.on('transaction',changed);
    scan();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      worker.terminate();
      document.removeEventListener('keydown',key,true);
      document.removeEventListener('pointerdown',outside);
      dom.removeEventListener('click',click);
      dom.removeEventListener('fix-typos',fixAll);
      paper.removeEventListener('scroll',hide);
      window.removeEventListener('resize',hide);
      editor.off('transaction',changed);
      CSS.highlights.delete(highlight); CSS.highlights.delete('corrected'); clearTimeout(fadeTimer);
      delete dom.slopSpell;
      api.current = null;
      next.current = null;
      setMenu(null);
      setCount(0);
    };
  }, [editor, enabled]);

  return <>
    <button type="button" className="spell-status" aria-label={enabled?'Review spelling':'Enable spelling'}
      title={enabled ? 'Review spelling (F7) · /spell to turn off' : 'Enable English spelling'}
      onClick={() => enabled ? next.current?.() : edit({spell:true})}>
      <SpellCheck/>{enabled ? count : 'Off'}
    </button>
    {menu && <div ref={panel} role="group" aria-label="Spelling suggestions" className="spelling-menu"
      style={menu.style} onMouseDown={e=>e.preventDefault()}>
      <div aria-live="polite">
        {menu.choices.map((word,i) => <button key={word} aria-pressed={menu.index===i}
          onClick={()=>api.current.accept(i)}>{word}{menu.index===i && <kbd>Tab</kbd>}</button>)}
        {!menu.choices.length && <span>No suggestions</span>}
      </div>
      <div>
        <button onClick={()=>api.current.ignore(false)}>Ignore</button>
        <button onClick={()=>api.current.ignore(true)}>Add to dictionary</button>
      </div>
    </div>}
  </>;
}
