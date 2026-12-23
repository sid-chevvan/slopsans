import { Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useRef, useState } from 'react';
import { FileDown, LoaderCircle, Sigma, X } from './Icons';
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

const delimiters = [
  { left: '$$', right: '$$', display: true },
  { left: '$', right: '$', display: false },
  { left: '\\(', right: '\\)', display: false },
  { left: '\\[', right: '\\]', display: true },
  ...['equation', 'align', 'alignat', 'gather', 'CD'].flatMap((name) =>
    [name, name + '*'].map((env) => ({
      left: '\\begin{' + env + '}',
      right: '\\end{' + env + '}',
      display: true,
    })),
  ),
];

export function MathButton({ preview, setPreview }) {
  return (
    <button
      aria-label="Preview math"
      title="Preview math"
      aria-pressed={preview}
      onClick={() => setPreview(!preview)}
    >
      <Sigma />
    </button>
  );
}

export function MathPreview({ text, close }) {
  const target = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const node = target.current;
      try {
        const { default: render } = await import('katex/contrib/auto-render');
        if (cancelled) return;
        node.textContent = text;
        render(node, { delimiters, trust: false, throwOnError: false, maxSize: 20, maxExpand: 500 });
        const formulas = Array.from(node.children);
        node.replaceChildren(...formulas);
        if (!formulas.length) node.textContent = 'Try $x^2$ inline or $$x^2$$ on its own line.';
      } catch {
        if (!cancelled) node.textContent = 'Couldn’t preview this expression.';
      }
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
        options={['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX', 'Plain TeX'].map((name) => ({ value: name, label: name }))} />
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
