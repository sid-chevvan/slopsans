import { Node } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileDown, FileText, FileUp, LoaderCircle, Minus, Plus, Sigma, X } from './Icons';
import { formatAssetSize } from './tex-assets';
import { looksLikeText, renderLatex } from './TeXRender';
import { bibKeysFrom, templates } from './TeXCode';
import { SearchExtension } from './Toolbar';
import Select from './Select';
import 'katex/dist/katex.min.css';

export const texExtensions = [
  Node.create({ name: 'doc', topNode: true, content: 'codeBlock' }),
  StarterKit.configure({
    document: false,
    codeBlock: { exitOnTripleEnter: false, exitOnArrowUp: false, exitOnArrowDown: false },
  }),
  SearchExtension,
];

export function texDraft(title = '', source = '') {
  return {
    id: crypto.randomUUID(),
    title,
    tex: true,
    content: {
      type: 'doc',
      content: [{ type: 'codeBlock', content: source ? [{ type: 'text', text: source }] : [] }],
    },
  };
}

const environments = [
  'equation', 'align', 'alignat', 'gather', 'multline', 'flalign', 'eqnarray',
  'CD', 'displaymath', 'math', 'split', 'aligned', 'gathered', 'cases', 'dcases',
  'matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix',
].flatMap((name) => [name, name + '*']);

const isTexDocument = (text) =>
  /\\(?:documentclass(?![A-Za-z])|begin\s*\{\s*document\s*\}|usepackage(?![A-Za-z])|bye(?![A-Za-z]))/.test(text || '');

// KaTeX renders math written in TeX, keeping prose around equations intact.
let katexPromise;
function loadKatex() {
  if (!katexPromise) {
    katexPromise = import('katex').then((mod) => {
      const entry = mod?.default ?? mod;
      const api = entry && typeof entry.renderToString === 'function' ? entry : mod;
      if (!api || typeof api.renderToString !== 'function') throw new Error('KaTeX failed to load');
      return api;
    }).catch((err) => {
      katexPromise = null;
      throw err;
    });
  }
  return katexPromise;
}

function findClose(text, from, close) {
  let i = from;
  while (i < text.length) {
    if (text.startsWith(close, i)) return i;
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    i += 1;
  }
  return -1;
}

async function renderKatex(node, text, isCancelled) {
  const katex = await loadKatex();
  if (isCancelled()) return;
  const options = {
    throwOnError: false,
    strict: 'ignore',
    trust: false,
    maxSize: 20,
    maxExpand: 500,
    output: 'htmlAndMathml',
  };
  const fragment = document.createDocumentFragment();
  let buffer = '';
  let formulas = 0;

  const flush = () => {
    if (buffer) {
      fragment.append(document.createTextNode(buffer));
      buffer = '';
    }
  };
  const addMath = (expression, display) => {
    let html;
    try {
      html = katex.renderToString(expression, { ...options, displayMode: display });
    } catch {
      return false;
    }
    const holder = document.createElement(display ? 'div' : 'span');
    holder.className = display ? 'tex-math-block' : 'tex-math-inline';
    holder.innerHTML = html;
    fragment.append(holder);
    formulas += 1;
    return true;
  };

  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (text.startsWith('$$', i)) {
      const end = findClose(text, i + 2, '$$');
      if (end !== -1) {
        flush();
        if (!addMath(text.slice(i + 2, end), true)) buffer += text.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }
    if (text.startsWith('\\[', i)) {
      const end = findClose(text, i + 2, '\\]');
      if (end !== -1) {
        flush();
        if (!addMath(text.slice(i + 2, end), true)) buffer += text.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }
    if (text.startsWith('\\(', i)) {
      const end = findClose(text, i + 2, '\\)');
      if (end !== -1) {
        flush();
        if (!addMath(text.slice(i + 2, end), false)) buffer += text.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }
    if (text.startsWith('\\begin', i)) {
      const match = /^\\begin\s*\{([A-Za-z*]+)\}/.exec(rest);
      const env = match?.[1];
      if (env && environments.includes(env)) {
        const endToken = '\\end{' + env + '}';
        const end = text.indexOf(endToken, i + match[0].length);
        if (end !== -1) {
          const endPos = end + endToken.length;
          flush();
          if (!addMath(text.slice(i, endPos), true)) buffer += text.slice(i, endPos);
          i = endPos;
          continue;
        }
      }
    }
    if (text[i] === '$' && text[i + 1] !== '$') {
      const end = findClose(text, i + 1, '$');
      if (end !== -1) {
        flush();
        if (!addMath(text.slice(i + 1, end), false)) buffer += text.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }
    if (text[i] === '\\' && i + 1 < text.length && '$%#&_{}'.includes(text[i + 1])) {
      buffer += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    buffer += text[i];
    i += 1;
  }
  flush();

  const trimmed = text.trim();
  if (!formulas && trimmed && trimmed.startsWith('\\')) {
    fragment.replaceChildren();
    if (!addMath(trimmed, true)) {
      fragment.append(document.createTextNode(text));
    }
  }
  if (!fragment.childNodes.length) {
    const hint = document.createElement('span');
    hint.className = 'tex-viewer-placeholder';
    hint.textContent = 'Type TeX math ($x^2$, $$…$$, \\(…\\), \\[…\\] or environments).';
    fragment.append(hint);
  }
  node.replaceChildren(fragment);
}

// MathJax renders MathML and AsciiMath input to self-contained SVG.
let mathJaxPromise;
function loadMathJax() {
  if (!mathJaxPromise) {
    mathJaxPromise = (async () => {
      const [mathjaxMod, mathmlMod, asciiMod, svgMod, adaptorMod, handlerMod] = await Promise.all([
        import('mathjax-full/js/mathjax.js'),
        import('mathjax-full/js/input/mathml.js'),
        import('mathjax-full/js/input/asciimath.js'),
        import('mathjax-full/js/output/svg.js'),
        import('mathjax-full/js/adaptors/liteAdaptor.js'),
        import('mathjax-full/js/handlers/html.js'),
      ]);
      const mathjax = mathjaxMod.mathjax ?? mathjaxMod.default?.mathjax;
      const MathML = mathmlMod.MathML ?? mathmlMod.default?.MathML;
      const AsciiMath = asciiMod.AsciiMath ?? asciiMod.default?.AsciiMath;
      const SVG = svgMod.SVG ?? svgMod.default?.SVG;
      const liteAdaptor = adaptorMod.liteAdaptor ?? adaptorMod.default?.liteAdaptor;
      const RegisterHTMLHandler = handlerMod.RegisterHTMLHandler ?? handlerMod.default?.RegisterHTMLHandler;
      const adaptor = liteAdaptor();
      RegisterHTMLHandler(adaptor);
      const svg = new SVG({ fontCache: 'none' });
      return {
        adaptor,
        svg,
        docs: {
          mathml: mathjax.document('', { InputJax: new MathML(), OutputJax: svg }),
          asciimath: mathjax.document('', { InputJax: new AsciiMath(), OutputJax: svg }),
        },
      };
    })().catch((err) => {
      mathJaxPromise = null;
      throw err;
    });
  }
  return mathJaxPromise;
}

async function renderMathJax(node, text, language, isCancelled) {
  const mj = await loadMathJax();
  if (isCancelled()) return;
  const fragment = document.createDocumentFragment();
  const convert = (expression, display) => {
    try {
      const docs = mj.docs[language];
      const result = docs.convert(expression, { display });
      return mj.adaptor.outerHTML(result);
    } catch {
      return '';
    }
  };
  const appendMath = (expression, display) => {
    const svgHtml = convert(expression, display);
    if (!svgHtml) {
      const error = document.createElement('span');
      error.className = 'tex-viewer-error-inline';
      error.textContent = 'Couldn’t render this expression.';
      fragment.append(error);
      return;
    }
    const holder = document.createElement(display ? 'div' : 'span');
    holder.className = display ? 'tex-math-block' : 'tex-math-inline';
    holder.innerHTML = svgHtml;
    fragment.append(holder);
  };

  const trimmed = text.trim();
  if (!trimmed) {
    const hint = document.createElement('span');
    hint.className = 'tex-viewer-placeholder';
    hint.textContent = language === 'mathml'
      ? 'Type MathML, for example <math><mfrac><mi>a</mi><mi>b</mi></mfrac></math>.'
      : 'Type AsciiMath, for example `sum_(i=1)^n i^3` or a/b + c/d.';
    fragment.append(hint);
  } else if (language === 'mathml') {
    if (/<math[\s>]/i.test(trimmed)) {
      const template = document.createElement('template');
      template.innerHTML = text;
      const serializer = new XMLSerializer();
      const visit = (current) => {
        if (current.nodeType === 3) {
          if (current.nodeValue) fragment.append(document.createTextNode(current.nodeValue));
          return;
        }
        if (current.nodeType !== 1) return;
        if (current.localName === 'math') {
          appendMath(serializer.serializeToString(current), current.getAttribute('display') === 'block');
          return;
        }
        Array.from(current.childNodes).forEach(visit);
      };
      Array.from(template.content.childNodes).forEach(visit);
    } else {
      appendMath(
        '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">' + trimmed + '</math>',
        true,
      );
    }
  } else if (trimmed.includes('`')) {
    let last = 0;
    const pattern = /`([^`]+)`/g;
    let match;
    while ((match = pattern.exec(trimmed))) {
      if (match.index > last) fragment.append(document.createTextNode(trimmed.slice(last, match.index)));
      appendMath(match[1], false);
      last = match.index + match[0].length;
    }
    if (last < trimmed.length) fragment.append(document.createTextNode(trimmed.slice(last)));
  } else {
    appendMath(trimmed, true);
  }
  node.replaceChildren(fragment);
}

function placeholder(node, message) {
  const hint = document.createElement('span');
  hint.className = 'tex-viewer-placeholder';
  hint.textContent = message;
  node.replaceChildren(hint);
}

const SPLIT_KEY = 'slop.tex.split';
const LANGUAGE_KEY = 'slop.tex.mathLanguage';
const ENGINE_KEY = 'slop.tex.engine';
const ZOOM_KEY = 'slop.tex.zoom';
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

const mathLanguages = [
  { value: 'tex', label: 'TeX / LaTeX' },
  { value: 'mathml', label: 'MathML' },
  { value: 'asciimath', label: 'AsciiMath' },
];
const engines = ['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX', 'Plain TeX'];

// Start a BusyTeX worker for one compile. Assets are written into the
// worker's project directory before main.tex runs.
export function startTeXCompile({ text, engine = 'pdfLaTeX', assets = [], timeoutMs = 90000 }) {
  const worker = new Worker('/busytex/compile.js');
  let settled = false;
  let timer = 0;
  let rejectTask;
  const promise = new Promise((resolve, reject) => {
    rejectTask = reject;
    const finish = (fn) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      fn();
    };
    timer = setTimeout(() => finish(() => reject(new Error('Compilation timed out.'))), timeoutMs);
    worker.onerror = () => finish(() => reject(new Error('Couldn’t load the local TeX compiler.')));
    worker.onmessage = ({ data }) => {
      if (data.pdf) finish(() => resolve(data.pdf));
      else finish(() => reject(new Error(data.error || 'Compilation failed.')));
    };
    worker.postMessage({
      text,
      engine,
      files: assets.map(({ name, bytes }) => ({ name, bytes })),
    });
  });
  return {
    promise,
    cancel() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      rejectTask(Object.assign(new Error('Compilation cancelled.'), { cancelled: true }));
    },
  };
}

function assetSnippet(asset) {
  const lower = asset.name.toLowerCase();
  if (/\.(png|jpe?g|pdf)$/.test(lower)) {
    return {
      image: true,
      label: 'Insert image',
      text: `\\includegraphics[width=0.8\\linewidth]{${asset.name}}`,
    };
  }
  if (lower.endsWith('.tex')) return { label: 'Insert TeX file', text: `\\input{${asset.name.slice(0, -4)}}` };
  if (lower.endsWith('.bib')) return { label: 'Insert bibliography', text: `\\bibliography{${asset.name.slice(0, -4)}}` };
  if (lower.endsWith('.sty')) return { label: 'Insert package', text: `\\usepackage{${asset.name.slice(0, -4)}}` };
  return { label: 'Insert filename', text: asset.name };
}

function insertTeXAsset(editor, asset) {
  if (!editor || editor.isDestroyed) return;
  const snippet = assetSnippet(asset);
  const { state } = editor;
  const source = state.doc.textContent;
  let from = Math.min(source.length, Math.max(0, state.selection.from - 1));
  let to = Math.min(source.length, Math.max(0, state.selection.to - 1));
  if (from > to) [from, to] = [to, from];
  let next = source;
  if (snippet.image && isTexDocument(source) &&
      !/\\usepackage\s*(?:\[[^\]]*\])?\s*\{[^}]*\bgraphicx\b[^}]*\}/.test(source)) {
    const at = source.indexOf('\\begin{document}');
    if (at >= 0) {
      const preamble = '\\usepackage{graphicx}\n';
      next = source.slice(0, at) + preamble + source.slice(at);
      if (from >= at) from += preamble.length;
      if (to >= at) to += preamble.length;
    }
  }
  next = next.slice(0, from) + snippet.text + next.slice(to);
  const node = next
    ? state.schema.nodes.codeBlock.create(null, state.schema.text(next))
    : state.schema.nodes.codeBlock.create();
  const tr = state.tr.replaceWith(0, state.doc.content.size, node);
  tr.setSelection(TextSelection.create(tr.doc, from + snippet.text.length + 1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

// Left code pane + draggable divider + live viewer pane for TeX drafts.
export function TeXWorkspace({ text, showPreview, assets = [], assetsLoaded = true, title = '', children }) {
  const [ratio, setRatio] = useState(0.5);
  const [dragging, setDragging] = useState(false);
  const [restored, setRestored] = useState(false);
  const group = useRef(null);
  const drag = useRef(null);
  const frame = useRef(0);
  const ratioRef = useRef(0.5);
  const divider = useRef(null);

  useEffect(() => {
    const saved = Number.parseFloat(localStorage.getItem(SPLIT_KEY));
    if (Number.isFinite(saved) && saved >= 0.18 && saved <= 0.82) {
      ratioRef.current = saved;
      setRatio(saved);
    }
    setRestored(true);
  }, []);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    if (drag.current?.pointerId != null && divider.current?.hasPointerCapture?.(drag.current.pointerId)) {
      try { divider.current.releasePointerCapture(drag.current.pointerId); } catch {}
    }
  }, []);

  function limits(width) {
    const min = Math.min(260, Math.max(150, width * 0.25));
    return { min, max: width - 13 - min };
  }
  function commit(next) {
    const clamped = Math.min(0.82, Math.max(0.18, next));
    ratioRef.current = clamped;
    setRatio(clamped);
    try { localStorage.setItem(SPLIT_KEY, clamped.toFixed(4)); } catch {}
  }
  function onPointerDown(event) {
    if (event.button !== 0 || !showPreview) return;
    const el = group.current;
    if (!el) return;
    event.preventDefault();
    const rect = el.getBoundingClientRect();
    const { min, max } = limits(rect.width);
    drag.current = { pointerId: event.pointerId, rect, min, max, ratio: ratioRef.current };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function onPointerMove(event) {
    const state = drag.current;
    if (!state) return;
    const x = event.clientX - state.rect.left;
    const left = Math.min(state.max, Math.max(state.min, x - 6.5));
    state.left = left;
    state.ratio = (left + 6.5) / state.rect.width;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (group.current && drag.current) {
        group.current.style.gridTemplateColumns = `${drag.current.left}px 13px minmax(0, 1fr)`;
      }
    });
  }
  function finishDrag(event) {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    if (event && divider.current?.hasPointerCapture?.(state.pointerId)) {
      try { divider.current.releasePointerCapture(state.pointerId); } catch {}
    }
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    }
    setDragging(false);
    commit(state.ratio);
  }
  function onKeyDown(event) {
    const el = group.current;
    if (!el) return;
    const width = el.getBoundingClientRect().width;
    const { min, max } = limits(width);
    const minRatio = (min + 6.5) / width;
    const maxRatio = (max + 6.5) / width;
    let next = ratioRef.current;
    if (event.key === 'ArrowLeft') next -= event.shiftKey ? 0.08 : 0.02;
    else if (event.key === 'ArrowRight') next += event.shiftKey ? 0.08 : 0.02;
    else if (event.key === 'Home') next = minRatio;
    else if (event.key === 'End') next = maxRatio;
    else if (event.key === 'Enter') next = 0.5;
    else return;
    event.preventDefault();
    commit(Math.min(maxRatio, Math.max(minRatio, next)));
  }

  return (
    <div
      ref={group}
      className="tex-split"
      data-viewer={showPreview ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : 'false'}
      style={showPreview && restored
        ? { gridTemplateColumns: `minmax(180px, calc(${(ratio * 100).toFixed(2)}% - 6.5px)) 13px minmax(180px, 1fr)` }
        : undefined}
    >
      <div className="tex-pane tex-code">{children}</div>
      {showPreview && (
        <>
          <div
            ref={divider}
            className="tex-divider"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize code and preview"
            aria-valuemin={18}
            aria-valuemax={82}
            aria-valuenow={Math.round(ratio * 100)}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onLostPointerCapture={finishDrag}
            onDoubleClick={() => commit(0.5)}
            onKeyDown={onKeyDown}
          />
          <section className="tex-pane tex-preview" aria-label="TeX preview">
            <TeXViewer text={text} assets={assets} assetsLoaded={assetsLoaded} title={title} />
          </section>
        </>
      )}
    </div>
  );
}

const starters = [
  { name: 'Article', note: 'Title, abstract, sections', source: templates.Article },
  { name: 'Math homework', note: 'Problem set with proofs', source: templates['Math homework'] },
  { name: 'AMS paper', note: 'amsart with theorem styles', source: templates['AMS paper (amsart)'] },
  { name: 'Thesis', note: 'Book class, chapters, contents', source: templates['Thesis (book)'] },
  { name: 'Slides', note: 'Beamer presentation', source: templates['Beamer slides'] },
];
const mathScratch = '$$\n\\int_0^1 x^2 \\, \\mathrm{d}x = \\frac{1}{3}\n$$\n\nEuler: $e^{i\\pi} + 1 = 0$.\n';

function TexStart() {
  async function paste() {
    try {
      const text = (await navigator.clipboard.readText() || '').trim();
      if (text) await window.slopTeX?.applyTemplate?.(text);
    } catch {
      // Clipboard access can be denied; the starter cards still work.
    }
  }
  return (
    <div className="tex-viewer-body tex-start">
      <div className="tex-start-inner">
        <h2>Start writing LaTeX</h2>
        <p>Pick a starter or paste a document. It renders instantly on this device and never leaves your browser.</p>
        <div className="tex-start-grid">
          {starters.map((starter, i) => (
            <button key={starter.name} type="button" className="tex-start-card" style={{ animationDelay: i * 40 + 'ms' }}
              onClick={() => window.slopTeX?.applyTemplate?.(starter.source)}>
              <FileText />
              <b>{starter.name}</b>
              <small>{starter.note}</small>
            </button>
          ))}
        </div>
        <div className="tex-start-actions">
          <button type="button" className="tex-start-math" onClick={() => window.slopTeX?.applyTemplate?.(mathScratch)}>
            <Sigma /> Math scratchpad
          </button>
          <button type="button" onClick={paste}>Paste LaTeX</button>
        </div>
        <p className="tex-start-tip">Type <code>$x^2$</code> for inline math or <code>\[ … \]</code> for a display equation.</p>
      </div>
    </div>
  );
}

export function TeXViewer({ text, assets = [], assetsLoaded = true, title = '' }) {
  const documentMode = isTexDocument(text);
  const empty = !text.trim();
  const [language, setLanguage] = useState('tex');
  const [engine, setEngine] = useState('pdfLaTeX');
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [error, setError] = useState('');
  const viewer = useRef(null);
  const hovered = useRef(false);
  const zoomRef = useRef(1);
  const math = useRef(null);
  const docMath = useRef(null);
  const pdfUrlRef = useRef('');
  const canCompile = process.env.NEXT_PUBLIC_BUSY_TEX === '1';
  const pageText = !documentMode && looksLikeText(text);
  const showPage = pageText || (documentMode && (!canCompile || !!error));
  const bibCache = useRef(new WeakMap());
  const imageUrls = useMemo(() => {
    const map = new Map();
    for (const asset of assets) {
      if (!/\.(png|jpe?g|gif|webp|svg)$/i.test(asset.name)) continue;
      const type = asset.type && asset.type.startsWith('image/') ? asset.type : 'image/' + asset.name.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
      map.set(asset.name, URL.createObjectURL(new Blob([asset.bytes], { type })));
    }
    return map;
  }, [assets]);
  useEffect(() => () => imageUrls.forEach((url) => URL.revokeObjectURL(url)), [imageUrls]);
  const [pageHtml, setPageHtml] = useState('');
  const pageRef = useRef('');
  pageRef.current = showPage ? pageHtml : '';
  // Printing / "Save as PDF" prints just the page preview, with images embedded.
  useEffect(() => {
    let holder = null;
    const before = () => {
      if (!pageRef.current) return;
      holder = document.createElement('div');
      holder.id = 'tex-print';
      holder.innerHTML = '<article class="tex-page">' + pageRef.current + '</article>';
      document.body.appendChild(holder);
      document.body.classList.add('tex-printing');
    };
    const after = () => { holder?.remove(); holder = null; document.body.classList.remove('tex-printing'); };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); after(); };
  }, []);
  useEffect(() => {
    if (!showPage) return undefined;
    const timer = setTimeout(() => {
      const lookup = (file) => {
        const bare = file.replace(/^\.\//, '');
        if (imageUrls.has(bare)) return imageUrls.get(bare);
        for (const ext of ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']) if (imageUrls.has(bare + ext)) return imageUrls.get(bare + ext);
        const leaf = bare.split('/').pop();
        return imageUrls.get(leaf) || '';
      };
      try { setPageHtml(renderLatex(text, { imageUrl: lookup, bib: bibKeysFrom(assets, bibCache.current) })); }
      catch (err) { console.error(err); setPageHtml('<p class="missing">Couldn’t render this preview.</p>'); }
    }, 120);
    return () => clearTimeout(timer);
  }, [text, showPage, imageUrls, assets]);
  const pdfName = (title.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'document').replace(/\.pdf$/i, '') + '.pdf';

  function applyZoom(next) {
    const value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 1000) / 1000));
    if (value === zoomRef.current) return;
    zoomRef.current = value;
    setZoom(value);
    try { localStorage.setItem(ZOOM_KEY, String(value)); } catch {}
  }
  function zoomBy(delta) {
    applyZoom(zoomRef.current + delta);
  }

  useEffect(() => {
    const savedLanguage = localStorage.getItem(LANGUAGE_KEY);
    if (mathLanguages.some((o) => o.value === savedLanguage)) setLanguage(savedLanguage);
    const savedEngine = localStorage.getItem(ENGINE_KEY);
    if (engines.includes(savedEngine)) setEngine(savedEngine);
    const savedZoom = Number.parseFloat(localStorage.getItem(ZOOM_KEY));
    if (Number.isFinite(savedZoom) && savedZoom >= MIN_ZOOM && savedZoom <= MAX_ZOOM) {
      zoomRef.current = savedZoom;
      setZoom(savedZoom);
    }
    setReady(true);
  }, []);

  // Ctrl/Cmd + scroll and Ctrl/Cmd + (+ / - / 0) zoom the viewer only while
  // the pointer (or focus) is inside it; outside, the browser zooms the app.
  useEffect(() => {
    const el = viewer.current;
    if (!el) return;
    function onWheel(event) {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      if (!event.deltaY) return;
      const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1;
      zoomBy(Math.max(-0.25, Math.min(0.25, -event.deltaY * unit * 0.0025)));
    }
    function onKey(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (!hovered.current) return;
      const key = event.key;
      const code = event.code;
      if (key === '+' || key === '=' || code === 'NumpadAdd') {
        event.preventDefault();
        zoomBy(0.1);
      } else if (key === '-' || key === '_' || code === 'NumpadSubtract') {
        event.preventDefault();
        zoomBy(-0.1);
      } else if (key === '0' || code === 'Numpad0') {
        event.preventDefault();
        applyZoom(1);
      }
    }
    const clearHover = () => { hovered.current = false; };
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', clearHover);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', clearHover);
    };
  }, []);

  function chooseLanguage(value) {
    setLanguage(value);
    try { localStorage.setItem(LANGUAGE_KEY, value); } catch {}
  }
  function chooseEngine(value) {
    setEngine(value);
    try { localStorage.setItem(ENGINE_KEY, value); } catch {}
  }

  // Live math preview (TeX, MathML, AsciiMath). Full documents also keep a
  // hidden KaTeX render of their math so formula checks and copy remain intact.
  useEffect(() => {
    if (!ready) return;
    const node = documentMode ? docMath.current : math.current;
    if (!node) return;
    const renderLanguage = documentMode ? 'tex' : language;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (renderLanguage === 'tex') await renderKatex(node, text, () => cancelled);
        else await renderMathJax(node, text, renderLanguage, () => cancelled);
      } catch (err) {
        if (!cancelled) placeholder(node, 'Couldn’t preview this math.');
        console.error('Math preview failed:', err);
      }
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, language, documentMode, ready]);

  // Live PDF preview for full TeX documents.
  useEffect(() => {
    if (!documentMode || !ready || !assetsLoaded || !canCompile) return;
    let cancelled = false;
    let timer = 0;
    let job = null;
    setCompiling(true);
    setError('');
    const clearPdf = () => {
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current);
        pdfUrlRef.current = '';
      }
      setPdfUrl('');
    };
    timer = setTimeout(() => {
      if (cancelled) return;
      job = startTeXCompile({ text, engine, assets });
      job.promise.then((pdf) => {
        if (cancelled) return;
        setCompiling(false);
        try {
          const blob = new Blob([pdf], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
          pdfUrlRef.current = url;
          setPdfUrl(url);
          setError('');
        } catch {
          clearPdf();
          setError('Couldn’t display the compiled PDF.');
        }
      }).catch((err) => {
        if (cancelled || err?.cancelled) return;
        setCompiling(false);
        clearPdf();
        setError(err?.message || 'Compilation failed.');
      });
    }, 1100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      job?.cancel();
    };
  }, [text, engine, documentMode, ready, assets, assetsLoaded]);

  useEffect(() => {
    if (documentMode) return;
    if (pdfUrlRef.current) {
      URL.revokeObjectURL(pdfUrlRef.current);
      pdfUrlRef.current = '';
    }
    setPdfUrl('');
    setCompiling(false);
    setError('');
  }, [documentMode]);

  useEffect(() => () => {
    if (pdfUrlRef.current) {
      URL.revokeObjectURL(pdfUrlRef.current);
      pdfUrlRef.current = '';
    }
  }, []);

  return (
    <div
      ref={viewer}
      className="tex-viewer"
      onPointerEnter={() => { hovered.current = true; }}
      onPointerLeave={() => { hovered.current = false; }}
    >
      <div className="tex-viewer-bar">
        <span className="tex-viewer-title">{showPage ? 'Page preview' : documentMode ? 'PDF preview' : 'Live preview'}</span>
        <div className="spacer" />
        <div className="tex-zoom" role="group" aria-label="Preview zoom">
          <button type="button" aria-label="Zoom out preview" title="Zoom out (Ctrl -)"
            disabled={zoom <= MIN_ZOOM} onClick={() => zoomBy(-0.1)}><Minus /></button>
          <button type="button" className="tex-zoom-value" aria-label="Reset preview zoom"
            title="Reset zoom (Ctrl 0)" onClick={() => applyZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in preview" title="Zoom in (Ctrl +)"
            disabled={zoom >= MAX_ZOOM} onClick={() => zoomBy(0.1)}><Plus /></button>
        </div>
        {showPage ? null : documentMode ? (
          <Select label="Preview engine" value={engine} onChange={chooseEngine}
            options={engines.map((name) => ({ value: name, label: name }))} />
        ) : (
          <Select label="Math language" value={language} onChange={chooseLanguage}
            options={mathLanguages} />
        )}
        {documentMode && compiling && (
          <span className="tex-viewer-status" role="status"><LoaderCircle className="spin" />Compiling</span>
        )}
        {documentMode && pdfUrl && !compiling && !error && (
          <a className="tex-download" href={pdfUrl} download={pdfName} title="Download PDF" aria-label="Download PDF">
            <FileDown />PDF
          </a>
        )}
      </div>
      {showPage ? (
        <div key="page-body" className="tex-viewer-body tex-pagebody">
          <article className="tex-page" style={{ '--tex-zoom': zoom }} dangerouslySetInnerHTML={{ __html: pageHtml }} title="Double-click text to find it in the source"
            onDoubleClick={(e) => {
              if (e.target.closest('a')) return;
              const sel = getSelection();
              const word = sel && sel.toString().trim();
              const block = e.target.closest('p,li,h1,h2,h3,h4,td,th,figcaption,blockquote,.titleblock div') || e.target;
              const text = (block.textContent || '').replace(/\s+/g, ' ').trim();
              const at = word ? Math.max(0, text.indexOf(word)) : 0;
              window.slopTeX?.reveal(word ? text.slice(at, at + 60) : text.slice(0, 60));
            }} />
          <div ref={docMath} hidden aria-hidden="true" />
        </div>
      ) : documentMode ? (
        <div key="pdf-body" className="tex-viewer-body tex-pdf-body">
          {error && <div className="tex-viewer-error" role="alert">{error}</div>}
          {pdfUrl && (
            <div className="tex-pdf-scroll">
              <div className="tex-pdf-stage" style={{ '--tex-zoom': zoom }}>
                <iframe className="tex-pdf" src={pdfUrl + '#view=FitH&navpanes=0&scrollbar=0'} title="TeX PDF preview" />
              </div>
            </div>
          )}
          {!pdfUrl && !error && (
            <p className="tex-viewer-empty">{compiling ? 'Compiling your TeX document…' : 'Compiling preview…'}</p>
          )}
          <div ref={docMath} hidden aria-hidden="true" />
        </div>
      ) : empty ? (
        <TexStart key="start" />
      ) : (
        <div key="math-body" className="tex-viewer-body tex-math" ref={math}
          style={{ '--tex-zoom': zoom }} aria-label="Live math preview" />
      )}
    </div>
  );
}

function AssetPreview({ asset }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!/^image\/(png|jpe?g|gif|webp|svg\+xml)$/i.test(asset.type) &&
        !/\.(png|jpe?g|gif|webp|svg)$/i.test(asset.name)) return undefined;
    const next = URL.createObjectURL(new Blob([asset.bytes], { type: asset.type || 'image/png' }));
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl('');
    };
  }, [asset]);
  return url
    ? <img className="tex-files-thumb" src={url} alt="" />
    : <FileText className="tex-files-icon" />;
}

export function TeXFiles({ editor, assets, loaded, error, addFiles, removeAsset }) {
  const [over, setOver] = useState(false);

  function chooseFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    const cleanup = () => input.remove();
    input.addEventListener('change', () => {
      addFiles(input.files);
      cleanup();
    });
    input.addEventListener('cancel', cleanup);
    document.body.appendChild(input);
    input.click();
  }

  function drop(event) {
    event.preventDefault();
    setOver(false);
    if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files);
  }

  return (
    <section
      className={'tex-files' + (over ? ' is-over' : '')}
      aria-label="TeX files"
      onDragEnter={(event) => { if (event.dataTransfer?.types?.includes('Files')) setOver(true); }}
      onDragOver={(event) => {
        if (!event.dataTransfer?.types?.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOver(false);
      }}
      onDrop={drop}
    >
      <button type="button" className="tex-files-add tex-files-add-wide" onClick={chooseFiles}>
        <FileUp />
        <span>{over ? 'Drop files to add them' : 'Add files'}</span>
      </button>
      {loaded && assets.length > 0 && (
        <ul className="tex-files-list" aria-label="Added files">
          {assets.map((asset) => {
            const snippet = assetSnippet(asset);
            return (
              <li key={asset.name}>
                <AssetPreview asset={asset} />
                <span className="tex-files-name" title={asset.name + ' · ' + formatAssetSize(asset.size)}>{asset.name}</span>
                <span className="tex-files-size">{formatAssetSize(asset.size)}</span>
                <button
                  type="button"
                  className="tex-files-insert"
                  aria-label={`Insert ${asset.name}`}
                  title={`${snippet.label}: ${asset.name}`}
                  onClick={() => insertTeXAsset(editor, asset)}
                >Insert</button>
                <button
                  type="button"
                  className="tex-files-remove"
                  aria-label={`Remove ${asset.name}`}
                  title="Remove file"
                  onClick={() => removeAsset(asset.name)}
                ><X /></button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function TeXFilesMenu(props) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ top: 0, left: 0 });
  const button = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!e.target.closest?.('.tex-files-pop, .tex-files-trigger')) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  function toggle() {
    if (!open && button.current) {
      const r = button.current.getBoundingClientRect();
      setAt({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left - 120, window.innerWidth - 400)) });
    }
    setOpen(!open);
  }
  const count = props.assets?.length || 0;
  return (
    <>
      <button ref={button} type="button" className="tex-files-trigger" aria-label="Project files" aria-expanded={open}
        title="Project files: images, .bib, .sty" onClick={toggle}>
        <FileUp /><span className="tb-label">Files</span>{count > 0 && <span className="tex-files-count">{count}</span>}
      </button>
      {open && <div className="tex-files-pop" style={{ top: at.top, left: at.left }}><TeXFiles {...props} loaded={props.loaded} /></div>}
    </>
  );
}

export function MathButton({ preview, setPreview }) {
  return (
    <button
      aria-label="Preview math"
      title="Preview math"
      aria-pressed={preview}
      onClick={() => setPreview(!preview)}
    >
      <Sigma /><span className="tb-label">Math</span>
    </button>
  );
}

export function MathPreview({ text, close }) {
  const target = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (target.current) await renderKatex(target.current, text, () => cancelled);
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text]);
  return (
    <section className="math-preview" aria-label="Math preview">
      <button aria-label="Close preview" title="Close preview" onClick={close}><X /></button>
      <div ref={target} />
    </section>
  );
}

export function Compile({ text, download }) {
  const [engine, setEngine] = useState('pdfLaTeX');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const task = useRef(null);
  useEffect(() => () => task.current?.(), []);

  function compile() {
    if (task.current) return;
    setBusy(true);
    setError('');
    const worker = new Worker('/busytex/compile.js');
    const timer = setTimeout(() => finish('Compilation timed out.'), 90000);
    task.current = () => {
      clearTimeout(timer);
      worker.terminate();
      task.current = null;
    };
    function finish(message = '') {
      task.current?.();
      setBusy(false);
      setError(message);
    }
    worker.onerror = () => finish('Couldn’t load the local TeX compiler.');
    worker.onmessage = ({ data }) => {
      if (data.pdf) download('pdf', data.pdf);
      finish(data.error);
    };
    worker.postMessage({ text, engine });
  }

  return (
    <>
      <Select label="TeX engine" value={engine} disabled={busy} onChange={setEngine}
        options={engines.map((name) => ({ value: name, label: name }))} />
      <button onClick={busy ? () => { task.current?.(); setBusy(false); } : compile}>
        {busy ? <LoaderCircle className="spin" /> : <FileDown />}
        {busy ? 'Cancel' : 'Compile PDF'}
      </button>
      {error && (
        <div role="alert" className="tex-error">
          <button onClick={() => setError('')} aria-label="Close error" title="Close error"><X /></button>
          {error}
        </div>
      )}
    </>
  );
}
