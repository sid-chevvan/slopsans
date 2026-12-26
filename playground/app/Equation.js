import { useEffect, useRef, useState } from 'react';
import { InputRule, Node, nodePasteRule } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { Sigma, CornerDownLeft } from './Icons';
import katex from 'katex';

const options = { trust: false, maxExpand: 500, maxSize: 20, strict: 'ignore' };
const quickMath = [
  ['\\frac{a}{b}', '\\frac{}{}'], ['\\sqrt{x}', '\\sqrt{}'], ['x^{2}', '^{}'], ['x_{i}', '_{}'],
  ['\\int', '\\int'], ['\\sum', '\\sum'], ['\\prod', '\\prod'], ['\\lim', '\\lim'],
  ['\\infty', '\\infty'], ['\\partial', '\\partial'], ['\\nabla', '\\nabla'], ['\\cdot', '\\cdot'],
  ['\\alpha', '\\alpha'], ['\\beta', '\\beta'], ['\\theta', '\\theta'], ['\\lambda', '\\lambda'],
  ['\\mu', '\\mu'], ['\\pi', '\\pi'], ['\\sigma', '\\sigma'], ['\\phi', '\\phi'], ['\\omega', '\\omega'],
  ['\\leq', '\\leq'], ['\\geq', '\\geq'], ['\\neq', '\\neq'], ['\\approx', '\\approx'],
  ['\\in', '\\in'], ['\\subset', '\\subset'], ['\\to', '\\to'], ['\\mapsto', '\\mapsto'],
  ['\\Rightarrow', '\\Rightarrow'], ['\\cdots', '\\cdots'],
  ['\\mathbb{R}', '\\mathbb{R}'], ['\\mathbb{N}', '\\mathbb{N}'], ['\\mathcal{L}', '\\mathcal{L}'],
];
const glyphs = new Map();
function mathGlyph(code) {
  if (!glyphs.has(code)) glyphs.set(code, katex.renderToString(code, { ...options, throwOnError: false, output: 'html' }));
  return glyphs.get(code);
}
const pattern = /(?<![\\$])(?:\$\$(?!\$)([^$\n]+?)\$\$|\$(?![\s$])([^$\n]*?[^\s$])\$|\\\((.+?)\\\)|\\\[(.+?)\\\])/;
const latexOf = (match) => (match[1] || match[2] || match[3] || match[4]).trim();
const attributes = (match) => ({
  latex: latexOf(match),
  display: Boolean(match[4] || (match[1] && match.index === 0)),
});
function source({ attrs: { latex, display } }) {
  const mark = display ? '$$' : '$';
  return mark + latex + mark;
}

export const Equation = Node.create({
  name: 'equation',
  group: 'inline',
  inline: true,
  atom: true,
  priority: 1100,
  addAttributes() {
    return { latex: { default: '' }, display: { default: false } };
  },
  parseHTML() {
    return [{
      tag: 'span[data-equation]',
      getAttrs: (el) => ({ latex: el.dataset.equation, display: el.dataset.display === 'true' }),
    }];
  },
  renderHTML({ node }) {
    return ['span', { 'data-equation': node.attrs.latex, 'data-display': node.attrs.display }, source(node)];
  },
  renderText: ({ node }) => source(node),
  renderMarkdown: source,
  markdownTokenizer: {
    name: 'equation',
    level: 'inline',
    start: (src) => src.search(pattern),
    tokenize(src) {
      const match = pattern.exec(src);
      if (match?.index !== 0) return;
      return { type: 'equation', raw: match[0], attrs: attributes(match) };
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode('equation', token.attrs),
  addInputRules() {
    return [new InputRule({
      find: new RegExp(pattern.source + '$'),
      handler: ({ state, range, match }) => {
        const attrs = attributes(match);
        if (!attrs.latex) return null;
        const tr = state.tr;
        tr.replaceWith(range.from, range.to, this.type.create(attrs));
        tr.setSelection(TextSelection.create(tr.doc, range.from + 1));
      },
    })];
  },
  addPasteRules() {
    return [nodePasteRule({ find: new RegExp(pattern.source, 'g'), type: this.type, getAttributes: attributes })];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('span');
      dom.className = 'equation' + (node.attrs.display ? ' display' : '');
      dom.contentEditable = 'false';
      dom.tabIndex = 0;
      dom.title = 'Edit equation';
      dom.setAttribute('role', 'button');
      dom.setAttribute('aria-label', 'Edit equation ' + node.attrs.latex);
      try {
        if (!node.attrs.latex.trim()) {
          dom.classList.add('blank');
          dom.innerHTML = '<b>TEX</b><span></span>';
          dom.lastChild.textContent = node.attrs.display ? 'Add a TeX equation' : 'New equation';
        } else katex.render(node.attrs.latex, dom, { ...options, displayMode: node.attrs.display });
      } catch {
        dom.textContent = source(node);
        dom.classList.add('invalid');
      }
      function edit() {
        const pos = getPos();
        if (pos === undefined) return;
        editor.view.dom.dispatchEvent(new CustomEvent('edit-equation', {
          detail: { ...node.attrs, from: pos, to: pos + node.nodeSize, existing: true },
        }));
      }
      dom.onclick = edit;
      dom.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          edit();
        }
      };
      return { dom, stopEvent: () => true, ignoreMutation: () => true };
    };
  },
});

// Colour LaTeX as you type: \commands stand out, braces and operators fade back, comments go quiet.
function highlight(code) {
  const parts = [];
  const re = /(%[^\n]*)|(\\[A-Za-z]+\*?|\\[^A-Za-z])|([{}[\]])|([\^_&])|(\d+(?:\.\d+)?)/g;
  let last = 0, m;
  while ((m = re.exec(code))) {
    if (m.index > last) parts.push(code.slice(last, m.index));
    const kind = m[1] ? 'c' : m[2] ? 'cmd' : m[3] ? 'br' : m[4] ? 'op' : 'num';
    parts.push(<span key={m.index} className={'tk-' + kind}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < code.length) parts.push(code.slice(last));
  return parts;
}

function EquationEditor({ editor, initial, close }) {
  const dialog = useRef(null);
  const area = useRef(null);
  const [latex, setLatex] = useState(initial.latex);
  const [display, setDisplay] = useState(initial.display);
  const [error, setError] = useState(false);
  // Park the editor under the equation on the page, and follow it as the equation grows.
  function place() {
    const el = dialog.current;
    if (!el) return;
    const dom = editor.view.nodeDOM(initial.from);
    const rect = dom instanceof Element ? dom.getBoundingClientRect() : editor.view.coordsAtPos(initial.from);
    const top = rect.bottom + 10;
    el.style.top = Math.max(8, Math.min(top, innerHeight - el.offsetHeight - 14)) + 'px';
    el.style.left = Math.max(8, Math.min(rect.left - 50, innerWidth - el.offsetWidth - 10)) + 'px';
  }
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    place();
    el.querySelector('textarea').focus();
    return () => el.close();
  }, [editor, initial]);
  // The page itself is the preview: every change is written straight into the equation block.
  function apply(nextLatex, nextDisplay) {
    setLatex(nextLatex);
    setDisplay(nextDisplay);
    try { katex.renderToString(nextLatex || ' ', { ...options, displayMode: nextDisplay, throwOnError: true }); setError(false); }
    catch { setError(true); }
    const { state, view } = editor;
    if (state.doc.nodeAt(initial.from)?.type.name !== 'equation') return;
    view.dispatch(state.tr.setNodeMarkup(initial.from, null, { latex: nextLatex, display: nextDisplay }));
    requestAnimationFrame(place);
  }
  // Insert a symbol at the caret and park the cursor inside the first pair of braces.
  function insert(code) {
    const el = area.current;
    const value = el ? el.value : latex;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const next = value.slice(0, start) + code + value.slice(end);
    const brace = code.indexOf('{}');
    const caret = start + (brace >= 0 ? brace + 1 : code.length);
    apply(next, display);
    requestAnimationFrame(() => {
      if (el) { el.focus(); el.setSelectionRange(caret, caret); }
    });
  }
  const done = () => close();
  return (
    <dialog className="formula" ref={dialog} aria-label="Equation" onCancel={(e) => { e.preventDefault(); done(); }}
      onClick={(e) => { if (e.target === dialog.current) done(); }}>
      <div>
        <div className="editor-card">
          <div className="code-wrap">
            <pre aria-hidden="true">{highlight(latex)}{'\n'}</pre>
            <textarea ref={area} aria-label="LaTeX equation" placeholder="Write a TeX equation, e.g. x^2" spellCheck={false}
              value={latex} onChange={(e) => apply(e.target.value, display)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  done();
                }
              }} />
          </div>
          <button className="done" onClick={done}>Done <CornerDownLeft /></button>
          {error && <p className="formula-error" role="alert">Check the expression, or use a TeX draft for unsupported commands.</p>}
          <div className="formula-symbols" role="group" aria-label="Math symbols">
            {quickMath.map(([show, code]) => (
              <button key={code} type="button" title={code} aria-label={'Insert ' + code}
                onClick={() => insert(code)} dangerouslySetInnerHTML={{ __html: mathGlyph(show) }} />
            ))}
          </div>
          <footer>
            <span className="seg" role="group" aria-label="Equation style">
              <button aria-pressed={!display} onClick={() => apply(latex, false)}>Inline</button>
              <button aria-pressed={display} onClick={() => apply(latex, true)}>Block</button>
            </span>
            <button className="remove" onClick={() => {
              editor.commands.deleteRange({ from: initial.from, to: initial.to }); close();
            }}>Remove</button>
          </footer>
        </div>
      </div>
    </dialog>
  );
}

export function EquationTools({ editor }) {
  const [formula, setFormula] = useState(null);
  // A new equation is put on the page first, then edited in place.
  function begin(detail) {
    if (detail.existing) return setFormula(detail);
    const { from, to } = detail;
    editor.chain().focus().insertContentAt({ from, to }, { type: 'equation', attrs: { latex: detail.latex.trim(), display: detail.display } }).run();
    setFormula({ ...detail, latex: detail.latex.trim(), to: from + 1, existing: true });
  }
  useEffect(() => {
    const dom = editor.view.dom;
    function edit(e) { begin(e.detail); }
    dom.addEventListener('edit-equation', edit);
    return () => dom.removeEventListener('edit-equation', edit);
  }, [editor]);
  return (
    <>
      <button aria-label="Insert equation" title="Insert equation (or type /equation)" onClick={() => {
        const { from, to } = editor.state.selection;
        begin({ from, to, latex: editor.state.doc.textBetween(from, to), display: false });
      }}><Sigma /></button>
      {formula && <EquationEditor editor={editor} initial={formula}
        close={() => { setFormula(null); editor.commands.focus(); }} />}
    </>
  );
}
