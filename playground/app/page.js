'use client';

import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown, MarkdownManager } from '@tiptap/markdown';
import {
  ChevronDown,
  PanelLeft,
  LoaderCircle,
  Save,
  FileText,
  FileDown,
  FileCode2,
  Copy,
  Download,
  Printer,
  Check,
  BookOpen, Bot,
  Mail,
  Megaphone,
  NotebookPen,
  FileClock,
  WholeWord,
} from './Icons';
import { useFiles } from './Files';
import Agents from './Agents';
import { getSchema } from '@tiptap/core';
import Sidebar, { label } from './Sidebar';
import Tooltip from './Tooltip';
import ContextMenu from './ContextMenu';
import ProblemPopup, { humanize, reportProblem, askConfirm } from './Problem';
import { formatting, insertBlock } from './Blocks';
import Commands from './Commands';
import './blocks.css';
import './workspace.css';
import './fluid.css';
import './writing.css';
import './tex.css';
import Spelling from './Spelling';
import { useTheme } from './Theme';
import Toolbar, { SearchExtension } from './Toolbar';
import { TeXEditor } from './TeXCode';
import { Compile, MathButton, TeXFilesMenu, TeXWorkspace, startTeXCompile, texDraft, texExtensions } from './TeX';
import { deleteTeXAssets, latexProjectZip, useTeXAssets } from './tex-assets';
import { Equation, EquationTools } from './Equation';
import { Effect, Focus, BlockSelect } from './Effects';
import WritingTools from './Writing';
import Assistant, { openAssistant } from './Acp';
import Signal from './Signal';
import Autofill from './Autofill';
import Grammar from './Grammar';
import { examples } from './examples';

const extensions = [
  StarterKit.configure({ dropcursor: false, codeBlock: false, heading: { levels: [1, 2, 3, 4, 5, 6] }, link: { openOnClick: false } }),
  ...formatting,
  Equation,
  Effect,
  Focus,
  BlockSelect,
  Markdown,
  SearchExtension,
];
const prefix = 'slop.draft.';
const current = 'slop.current';
const icons = [Megaphone, Mail, NotebookPen, FileClock, WholeWord];

// Walk the first nonempty text block, joining marked text without losing spaces.
function firstLine(node) {
  if (['paragraph', 'heading', 'codeBlock', 'detailsSummary'].includes(node.type)) {
    const text = (node.content || []).map((part) =>
      part.type === 'hardBreak' ? '\n' : part.text || part.attrs?.latex || ''
    ).join('');
    return text.split('\n').map((s) => s.trim()).find(Boolean) || '';
  }
  for (const child of node.content || []) {
    const line = firstLine(child);
    if (line) return line;
  }
  return '';
}

function withAutoTitle(doc) {
  if (!doc.autoTitle && doc.title.trim()) return doc;
  const source = doc.tex && doc.content.content?.[0]?.content?.[0]?.text;
  const line = source ? source.match(/\\title\s*\{([^{}]+)\}/)?.[1] ||
    source.split('\n').map((s) => s.trim()).find((s) => s && !/^[\\%]/.test(s)) || ''
    : firstLine(doc.content);
  const text = line.replace(/(?:^|\s)\/[\w -]*$/, '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(text);
  const short = chars.slice(0, 60).join('');
  const title = chars.length > 60 ? short.replace(/\s+\S*$/, '') || short : short;
  return { ...doc, autoTitle: true, title };
}


// A small, honest LaTeX export: headings, paragraphs, lists, quotes and equations.
function latexDocument(json) {
  const esc = (t) => t.replace(/[\\{}$&#^_%~]/g, (c) => ({ '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' }[c] || '\\' + c));
  const inline = (nodes = []) => nodes.map((n) => {
    if (n.type === 'equation') return n.attrs.display ? '\\[' + n.attrs.latex + '\\]' : '$' + n.attrs.latex + '$';
    if (n.type === 'hardBreak') return '\\\\\n';
    let t = esc(n.text || '');
    for (const m of n.marks || []) {
      if (m.type === 'bold') t = '\\textbf{' + t + '}';
      else if (m.type === 'italic') t = '\\emph{' + t + '}';
      else if (m.type === 'underline') t = '\\underline{' + t + '}';
      else if (m.type === 'code') t = '\\texttt{' + t + '}';
    }
    return t;
  }).join('');
  const block = (n) => {
    switch (n.type) {
      case 'heading': return '\\' + ['section', 'subsection', 'subsubsection'][Math.min(n.attrs.level, 3) - 1] + '*{' + inline(n.content) + '}';
      case 'paragraph': return inline(n.content);
      case 'bulletList': return '\\begin{itemize}\n' + (n.content || []).map((i) => '\\item ' + (i.content || []).map(block).join('\n')).join('\n') + '\n\\end{itemize}';
      case 'orderedList': return '\\begin{enumerate}\n' + (n.content || []).map((i) => '\\item ' + (i.content || []).map(block).join('\n')).join('\n') + '\n\\end{enumerate}';
      case 'blockquote': return '\\begin{quote}\n' + (n.content || []).map(block).join('\n\n') + '\n\\end{quote}';
      case 'codeBlock': return '\\begin{verbatim}\n' + (n.content || []).map((c) => c.text).join('') + '\n\\end{verbatim}';
      default: return (n.content || []).map(block).join('\n\n');
    }
  };
  return '\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n\n' +
    (json.content || []).map(block).filter(Boolean).join('\n\n') + '\n\n\\end{document}\n';
}

// Split a plain paragraph into text and equation nodes so imported text and
// examples turn $x^2$, $$…$$, \(…\) and \[…\] into real math.
const inlineMath = /(?<![\\$])(?:\$\$(?!\$)([^$\n]+?)\$\$|\$(?![\s$])([^$\n]*?[^\s$])\$|\\\((.+?)\\\)|\\\[(.+?)\\\])/g;
function richText(text) {
  const nodes = [];
  let last = 0, match;
  inlineMath.lastIndex = 0;
  while ((match = inlineMath.exec(text))) {
    if (match.index > last) nodes.push({ type: 'text', text: text.slice(last, match.index) });
    const latex = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').trim();
    if (latex) nodes.push({ type: 'equation', attrs: { latex, display: Boolean(match[4] || match[1]) } });
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push({ type: 'text', text: text.slice(last) });
  return nodes;
}

function draft(title = '', text = '') {
  return {
    id: crypto.randomUUID(),
    title,
    content: {
      type: 'doc',
      content: text
        .split(/\n\n/)
        .map((p) => ({ type: 'paragraph', content: p ? richText(p) : [] })),
    },
  };
}

export default function Playground() {
  const files = useFiles(extensions);
  const [docs, setDocs] = useState([]);
  const [sidebar, setSidebar] = useState(false);
  const appearance = useTheme(preference);
  const theme = appearance.theme;
  const [saving, setSaving] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const desktop = matchMedia('(min-width: 861px)');
    function resize() {
      try {
        setSidebar(desktop.matches && localStorage.getItem('slop.sidebar') !== 'false');
      } catch {
        setSidebar(desktop.matches);
      }
    }
    resize();
    desktop.addEventListener('change', resize);
    return () => desktop.removeEventListener('change', resize);
  }, []);
  function preference(key, value) {
    try {
      localStorage.setItem('slop.' + key, value);
    } catch {
      setError('Couldn’t save this preference.');
    }
  }
  function toggle() {
    if (matchMedia('(min-width: 861px)').matches) preference('sidebar', String(!sidebar));
    setSidebar(!sidebar);
  }
  const [session, setSession] = useState(0);
  const latest = useRef([]);
  const [error, setError] = useState('');
  const [show, setShow] = useState(true);
  const [doc, ...others] = docs;
  // An input rule can dispatch the keystroke and its formatting before React renders.
  function publish(list) {
    latest.current = list;
    setDocs(list);
  }
  useEffect(() => {
    window.slopDraftError = docs.some((d) => d.unsaved);
    if (!window.slopDraftError) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [docs]);

  useEffect(() => {
    try {
      const list = Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => {
          const entry = JSON.parse(localStorage.getItem(k));
          // Older conflict copies could have an ID belonging to another storage key.
          const id = k.slice(prefix.length);
          if (entry.id !== id) {
            entry.id = id;
            entry.title = entry.title.replace(/(?: \(copy\)){2,}$/, ' (copy)');
          }
          return withAutoTitle(entry);
        })
        .sort((a, b) => b.saved - a.saved);
      const last = list.find((d) => d.id === localStorage.getItem(current));
      publish(last ? [last, ...list.filter((d) => d !== last)] : list.length ? list : [draft()]);
    } catch {
      setError('Can’t load local drafts. Export to keep your work.');
      publish([draft()]);
    }
  }, []);

  function edit(changes) {
    clearTimeout(timer.current);
    setSaving(true);
    timer.current = setTimeout(() => setSaving(false), 440);
    const [active, ...rest] = latest.current;
    const next = { ...active, ...changes };
    save(changes.content ? withAutoTitle(next) : next, rest, true, !Object.keys(changes).length);
  }

  function save(next, list, write=false, immediate=false) {
    const updated = { ...next, unsaved: false, saved: Math.max(Date.now(), (next.saved || 0) + 1) };
    try {
      const stored = JSON.parse(localStorage.getItem(prefix + next.id));
      if (stored?.saved !== next.saved) {
        updated.id = crypto.randomUUID();
        updated.autoTitle = false;
        updated.title = (next.title || 'Untitled') + ' (copy)';
        if (stored) list = [stored, ...list];
      }
      localStorage.setItem(prefix + updated.id, JSON.stringify(updated));
      localStorage.setItem(current, updated.id);
      setError('');
    } catch {
      setError('Storage unavailable. Export to keep your work.');
      if (write) files.schedule(updated, immediate);
      publish([{ ...updated, saved: next.saved, unsaved: true }, ...list]);
      return;
    }
    publish([updated, ...list]);
    if (write) files.schedule(updated, immediate);
  }

  function open(next, fromFile=false) {
    files.flushAll();
    if (matchMedia('(max-width: 860px)').matches) setSidebar(false);
    setSaving(false);
    if (!fromFile && next.id === doc.id) return;
    setSession((n) => n + 1);
    const keep = latest.current.filter((d) => d.id !== next.id && (d.saved || d.unsaved));
    if (!fromFile && next.saved && !next.unsaved) {
      try {
        const stored = JSON.parse(localStorage.getItem(prefix + next.id));
        if (stored && stored.id === next.id && stored.saved !== next.saved) next = stored;
      } catch {
        // The save path below reports storage failures and retains the in-memory draft.
      }
    }
    if (fromFile) {
      const previous = latest.current.find((d) => d.id === next.id);
      next.saved = previous?.saved;
    }
    save(next, keep, !fromFile && !next.saved);
  }

  async function openDisk() {
    try {
      const result = await files.pick();
      if (!result) return;
      const {file, contents} = result;
      const text = contents.replaceAll('\r\n','\n');
      const name = file.name.replace(/\.[^.]+$/, '');
      let next = file.format === 'tex' ? texDraft(name, text) : draft(name, text);
      if (file.format === 'md') next.content = new MarkdownManager({extensions}).parse(text);
      if (file.format === 'slop') {
        const data = JSON.parse(text);
        if (data.version !== 1 || data.content?.type !== 'doc') throw new Error('Invalid Slop Sans page.');
        next = { ...next, title:String(data.title || name), autoTitle:!!data.autoTitle, content:data.content,
          font:data.font, small:!!data.small, wide:!!data.wide, spell:data.spell !== false,
          nowrap:!!data.nowrap, breadcrumb:!!data.breadcrumb };
        const existing = latest.current.find((d) => d.id === file.id);
        if (existing?.parentId) next.parentId = existing.parentId;
      }
      getSchema(next.tex ? texExtensions : extensions).nodeFromJSON(next.content).check();
      next.id = file.id;
      files.remember(next,file.format,text);
      open(next,true);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message || 'Couldn’t open file.');
    }
  }

  function createChild(parent, insert) {
    if (parent.id === doc.id && !parent.saved) edit({});
    const page = { ...draft(), parentId: parent.id, created: Date.now() };
    try {
      const folded = JSON.parse(localStorage.getItem('slop.folded')) || {};
      localStorage.setItem('slop.folded', JSON.stringify({ ...folded, [parent.id]: false }));
    } catch {}
    if (insert) insert(page);
    if (latest.current.some((entry) => entry.unsaved)) {
      setError('Export to keep your work before opening another page.');
      return;
    }
    open(page);
  }

  async function remove() {
    if (files.details(doc.id).pending) {files.flushAll();return;}
    const children = others.some((d) => d.parentId === doc.id);
    const linked = !!files.details(doc.id).path;
    if (!await askConfirm({ title: linked ? 'Remove from sidebar?' : 'Delete this ' + (children ? 'page' : 'draft') + '?', danger: true, confirmLabel: linked ? 'Remove' : 'Delete',
      message: linked ? 'Remove this draft from the sidebar? Its file will stay on disk.' : children ? 'Its subpages will remain as top-level drafts.' : 'This can’t be undone.' })) return;
    try {
      const stored = JSON.parse(localStorage.getItem(prefix + doc.id));
      if (stored && stored.saved !== doc.saved) {
        setError('This draft changed in another tab. Reload before deleting.');
        return;
      }
      localStorage.removeItem(prefix + doc.id);
      files.forget(doc.id);
      deleteTeXAssets(doc.id);
    } catch {
      setError('Can’t delete from the app’s storage.');
      return;
    }
    setSession((n) => n + 1);
    save(others[0] || draft(), others.slice(1));
  }

  async function removeMany(ids) {
    const set = new Set(ids), list = latest.current;
    const picked = list.filter((d) => set.has(d.id));
    if (!picked.length) return false;
    if (picked.some((d) => files.details(d.id).pending)) { files.flushAll(); return false; }
    const linked = picked.filter((d) => files.details(d.id).path).length;
    const name = picked.length === 1 ? 'this draft' : picked.length + ' drafts';
    if (!await askConfirm({ title: `Delete ${name}?`, danger: true, confirmLabel: 'Delete',
      message: 'This can’t be undone.' + (linked ? ' Files saved on disk will stay there.' : '')
      + (picked.some((d) => list.some((o) => o.parentId === d.id && !set.has(o.id))) ? ' Their subpages will remain as top-level drafts.' : '') })) return false;
    try {
      for (const d of picked) { localStorage.removeItem(prefix + d.id); files.forget(d.id); deleteTeXAssets(d.id); }
    } catch {
      setError('Can’t delete from the app’s storage.');
      return false;
    }
    const rest = list.filter((d) => !set.has(d.id));
    setSession((n) => n + 1);
    if (set.has(doc.id) || !rest.length) save(rest[0] || draft(), rest.slice(1)); else publish(rest);
  }

  // Tools for AI agents (MCP). The desktop host calls window.slopAgent.run and returns the JSON to the agent.
  const agent = useRef(null);
  agent.current = (tool, args = {}) => {
    const markdown = new MarkdownManager({ extensions });
    const list = latest.current;
    const open_ = list[0];
    const find = (id) => {
      const d = id ? list.find((x) => x.id === id) : open_;
      if (!d) throw new Error(id ? 'No draft with id ' + id : 'No draft is open.');
      if (d.tex) throw new Error('TeX drafts are not available to agents yet.');
      return d;
    };
    const read = (d) => {
      const live = window.slopEditor;
      if (live && !live.editor.isDestroyed && live.id === d.id) return live.editor.getMarkdown();
      try { return markdown.serialize(d.content); } catch { return ''; }
    };
    const write = (d, text) => {
      const content = markdown.parse(text);
      getSchema(extensions).nodeFromJSON(content).check();
      const live = window.slopEditor;
      if (live && !live.editor.isDestroyed && live.id === d.id) {
        live.editor.commands.setContent(content);
        return;
      }
      const entry = withAutoTitle({ ...d, content, saved: Math.max(Date.now(), (d.saved || 0) + 1) });
      try { localStorage.setItem(prefix + entry.id, JSON.stringify(entry)); } catch { throw new Error('Storage unavailable.'); }
      publish(latest.current.map((x) => (x.id === entry.id ? entry : x)));
    };
    const meta = (d) => ({ id: d.id, title: label(d), saved: d.saved ? new Date(d.saved).toISOString() : null, open: d.id === open_.id, tex: !!d.tex });
    switch (tool) {
      case 'list_drafts': return { drafts: list.map(meta) };
      case 'read_draft': { const d = find(args.id); return { ...meta(d), markdown: read(d) }; }
      case 'open_draft': { const d = find(args.id); open(d); return { opened: meta(d) }; }
      case 'create_draft': {
        const content = markdown.parse(String(args.markdown ?? ''));
        getSchema(extensions).nodeFromJSON(content).check();
        const next = { ...draft(String(args.title || '')), content, autoTitle: !args.title };
        open(withAutoTitle(next));
        return { created: { id: next.id, title: label(withAutoTitle(next)) } };
      }
      case 'write_draft': { const d = find(args.id); write(d, String(args.markdown ?? '')); return { ok: true, id: d.id }; }
      case 'append_to_draft': {
        const d = find(args.id);
        write(d, read(d).replace(/\s+$/, '') + '\n\n' + String(args.markdown ?? ''));
        return { ok: true, id: d.id };
      }
      case 'replace_in_draft': {
        const d = find(args.id), text = read(d), needle = String(args.find ?? '');
        if (!needle) throw new Error('find must not be empty.');
        const count = text.split(needle).length - 1;
        if (!count) throw new Error('Text not found. Read the draft first and copy the exact text.');
        if (count > 1 && !args.all) throw new Error('Found ' + count + ' matches; add more context or set all to true.');
        write(d, text.split(needle).join(String(args.replace ?? '')));
        return { ok: true, id: d.id, replaced: count };
      }
      default: throw new Error('Unknown tool ' + tool);
    }
  };
  useEffect(() => {
    window.slopAgent = { run: (tool, args) => agent.current(tool, args) };
    return () => { delete window.slopAgent; };
  }, []);

  if (!doc) return null;
  return (
    <div className="workspace" data-theme={theme}>
      {appearance.tiles}
      <Tooltip />
      <ContextMenu />
      <ProblemPopup />
      <Agents />
      {files.dialog}
      <Writer key={session} {...{ doc, docs, edit, open, createChild, files, openDisk, remove, removeMany, error, show, setShow, sidebar, toggle, saving, theme }}
        appearance={appearance} />
    </div>
  );
}

function Writer({ doc, docs, edit, open, createChild, files, openDisk, remove, removeMany, error, show, setShow, sidebar, toggle, saving, theme, appearance }) {
  const [menu, setMenu] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  useEffect(() => { if (error) reportProblem(humanize(error)); }, [error]);
  useEffect(() => { if (actionError) { reportProblem(humanize(actionError, 'That didn’t work')); setActionError(''); } }, [actionError]);
  const diskError = doc ? files.details(doc.id).error : '';
  useEffect(() => { if (diskError) reportProblem({ ...humanize(diskError, 'Your file couldn’t be saved'), hint: 'Your text is still in the editor. Use “Save a copy” in the banner, or Export, so nothing is lost.' }); }, [diskError]);
  const [exportingPdf, setExportingPdf] = useState(false);
  const texAssets = useTeXAssets(doc.id, !!doc.tex);
  const file = useRef(null);
  const [preview, setPreview] = useState(!!doc.tex);
  const [initialContent] = useState(() => {
    // Resolve linked titles from the library whenever a page opens.
    const byId = new Map(docs.map((d) => [d.id, d]));
    function resolve(node) {
      if (node.type === 'pageLink') {
        const target = byId.get(node.attrs.id);
        return target ? { ...node, attrs: { ...node.attrs, title: label(target) } } : { type: 'paragraph' };
      }
      // An empty line keeps no stray alignment, so the caret opens at the left, not the right edge.
      if (node.type === 'paragraph' && !node.content?.length && node.attrs?.textAlign && node.attrs.textAlign !== 'left')
        return { ...node, attrs: { ...node.attrs, textAlign: null } };
      return node.content ? { ...node, content: node.content.map(resolve) } : node;
    }
    return resolve(doc.content);
  });
  const editor = useEditor({
    extensions: doc.tex ? texExtensions : extensions,
    enableInputRules: !doc.tex,
    enablePasteRules: !doc.tex,
    immediatelyRender: false,
    content: initialContent,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-label': 'Document body',
        'aria-multiline': 'true',
        spellcheck: 'false',
        autocorrect: 'off',
      },
    },
    onUpdate: ({ editor }) => edit({ content: editor.getJSON() }),
  });
  // Lets agent tools edit the page that is open right now.
  useEffect(() => {
    if (!editor) return;
    window.slopEditor = { editor, id: doc.id };
    return () => { if (window.slopEditor?.editor === editor) delete window.slopEditor; };
  }, [editor, doc.id]);
  useEffect(() => {
    if (editor && matchMedia('(pointer: fine)').matches) {
      if (doc.parentId && !doc.title && editor.isEmpty) document.querySelector('[aria-label="Document title"]')?.focus();
      else {
        const first = editor.state.doc.firstChild;
        editor.commands.focus(first?.isAtom && editor.state.doc.childCount > 1 ? 'end' : 'start');
      }
    }
  }, [editor]);
  useEffect(() => {
    function dismiss(e) {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !e.target.closest('.menu')))
        setMenu('');
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    function shortcut(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o' && files.available) {
        e.preventDefault();
        openDisk();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        edit({});
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [edit,openDisk]);
  useEffect(() => {
    if (!editor || doc.tex) return;
    const el = editor.view.dom;
    function visit(event) {
      const target = docs.find((d) => d.id === event.detail);
      if (target) open(target);
      else setNotice('This page is no longer in your library.');
    }
    el.addEventListener('open-page', visit);
    return () => el.removeEventListener('open-page', visit);
  }, [editor, docs]);
  if (!editor) return null;
  const disk = files.details(doc.id);
  const busy = saving || disk.pending;
  const unsaved = doc.unsaved || !doc.saved || disk.error;
  const ancestors = [];
  let parent = docs.find((d) => d.id === doc.parentId);
  while (parent && !ancestors.includes(parent)) {
    ancestors.unshift(parent);
    parent = docs.find((d) => d.id === parent.parentId);
  }
  const linked = new Set();
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'pageLink') linked.add(node.attrs.id);
  });
  const children = docs.filter((d) => d.parentId === doc.id && !linked.has(d.id)).sort((a,b) => a.created - b.created);
  function addLink(d) {
    insertBlock(editor, { type: 'pageLink', attrs: { id: d.id, title: label(d) } });
  }
  function newChild(parent, inline = false) {
    createChild(parent, inline ? addLink : null);
  }
  const text = doc.tex ? editor.state.doc.textContent : editor.getText();
  const prose = doc.tex ? text : editor.getText({ textSerializers: { equation: () => ' ', pageLink: () => ' ', codeBlock: () => ' ' } });
  const words = prose.match(/\S+/g)?.length || 0;
  function dropdown(label, Icon, children) {
    return (
      <div className="menu">
        <button
          aria-label={label}
          aria-expanded={menu === label}
          onClick={() => setMenu(menu === label ? '' : label)}
        >
          <Icon />
          <span>{label}</span>
          <ChevronDown size={13} />
        </button>
        {menu === label && (
          <div className="popup" onClick={() => setMenu('')}>
            {children}
          </div>
        )}
      </div>
    );
  }
  // Offer only the formats that fit what is actually on the page.
  const formats = (() => {
    if (doc.tex) return { tex: true };
    let rich = false, math = false;
    (function scan(node) {
      if (node.type === 'equation') math = true;
      if (!['doc', 'paragraph', 'text', 'hardBreak', 'equation'].includes(node.type)) rich = true;
      if (node.marks?.length) rich = true;
      if (node.attrs?.textAlign && node.attrs.textAlign !== 'left') rich = true;
      (node.content || []).forEach(scan);
    })(editor.getJSON());
    return { md: true, word: rich || math, html: rich || math, tex: math };
  })();
  // Word opens this HTML as a normal document, and it keeps headings, lists, tables and formatting.
  function wordHtml(plain) {
    const title = (doc.title.trim() || 'Untitled').replace(/[<&]/g, '');
    const body = editor.getHTML();
    const css = 'body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}blockquote{border-left:3px solid #bbb;margin-left:0;padding-left:12px;color:#555}pre,code{font-family:Consolas,monospace}';
    return plain
      ? '<!doctype html><meta charset="utf-8"><title>' + title + '</title><style>' + css + '</style>' + body
      : '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + title + '</title><style>' + css + '</style></head><body>' + body + '</body></html>';
  }
  function downloadAs(ext, type, content) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + content], { type: type + ';charset=utf-8' }));
    a.download = (doc.title.trim() || 'Untitled') + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function download(ext, content) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: ext === 'pdf' ? 'application/pdf' : 'text/plain;charset=utf-8' }));
    a.download = (doc.title.trim() || 'Untitled') + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function exportPDF() {
    if (exportingPdf) return;
    if (process.env.NEXT_PUBLIC_BUSY_TEX !== '1') {
      setNotice('Choose “Save as PDF” as the destination');
      window.print();
      return;
    }
    setExportingPdf(true);
    setActionError('');
    setNotice('Compiling PDF…');
    try {
      const savedEngine = localStorage.getItem('slop.tex.engine') || 'pdfLaTeX';
      const engine = ['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX', 'Plain TeX'].includes(savedEngine) ? savedEngine : 'pdfLaTeX';
      const job = startTeXCompile({ text, engine, assets: texAssets.assets });
      const pdf = await job.promise;
      download('pdf', pdf);
      setNotice('PDF exported');
    } catch (err) {
      setNotice('');
      setActionError(err?.message || 'Compilation failed.');
    } finally {
      setExportingPdf(false);
    }
  }
  function exportProject() {
    if (!texAssets.assets.length) return;
    downloadBlob(latexProjectZip(text, texAssets.assets), (doc.title.trim() || 'Untitled') + '.zip');
    setNotice('LaTeX project exported');
  }
  async function loadFile(e) {
    const selected = e.target.files[0];
    if (!selected) return;
    e.target.value = '';
    try {
      const content = await selected.text();
      const make = /\.(tex|latex|ltx)$/i.test(selected.name) ? texDraft : draft;
      const next = make(selected.name.replace(/\.[^.]+$/, ''), content.replaceAll('\r\n', '\n'));
      if (/\.(md|markdown)$/i.test(selected.name)) next.content = new MarkdownManager({ extensions }).parse(content);
      open(next);
    } catch {
      reportProblem({ title: 'That file couldn’t be opened', message: `Slop Sans couldn’t read “${selected.name}”.`, hint: 'It opens .md, .txt and .tex files. Check that the file isn’t open in another program.' });
    }
  }
  const mainClass = 'writer' + (doc.tex ? ' tex-mode' : '') + (doc.wide ? ' wide' : '') + (doc.nowrap ? ' no-wrap' : '') + (doc.small ? ' small-type' : '') + (doc.focus ? ' focus-mode' : '') + (doc.typewriter ? ' typewriter' : '') + (doc.lines ? ' lines-' + doc.lines : '');
  const tools = (
    <Toolbar editor={editor} tex={doc.tex}>
      {doc.tex && process.env.NEXT_PUBLIC_BUSY_TEX === '1' && (
        <Compile text={text} download={download} />
      )}
      {doc.tex ? <><TeXFilesMenu editor={editor} {...texAssets} /><MathButton preview={preview} setPreview={setPreview} /></> : <EquationTools editor={editor} />}
    </Toolbar>
  );
  const headerBar = (
    <header>
      {!sidebar && (
        <button aria-label="Open sidebar" title="Open sidebar" onClick={toggle}><PanelLeft /></button>
      )}
      <button className="save" onClick={() => edit({})} aria-label="Save draft"
        title={disk.path || 'Save locally (Ctrl+S)'} aria-busy={busy}>
        {unsaved ? <Save /> : busy ? <LoaderCircle className="spin" /> : <Check />}
        <span aria-live="polite">{disk.error ? 'Retry' : unsaved ? 'Save' : busy ? 'Saving…' : 'Saved'}</span>
      </button>
      <input hidden ref={file} type="file" accept=".txt,.md,.markdown,.tex,.ltx,.latex" onChange={loadFile} />
      <div className="spacer" />
      {appearance.button}
      <button type="button" aria-label="Assistant" title="Assistant" onClick={openAssistant}><Bot /></button>
      {dropdown(
        'Examples',
        BookOpen,
        Object.entries(examples).map(([label, sample], i) => {
          const Icon = icons[i] || FileCode2;
          return (
            <button key={label} onClick={() => open(sample.tex ? texDraft(sample.title, sample.text) : draft(sample.title, sample.text))}>
              <Icon />
              {label}
            </button>
          );
        }),
      )}
      {dropdown(
        'Export',
        Download,
        <>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setNotice('Text copied');
              } catch {
                reportProblem(humanize('clipboard'));
              }
            }}
          >
            <Copy />
            Copy text
          </button>
          {doc.tex && (
            <button disabled={exportingPdf} onClick={exportPDF}>
              <FileDown />
              {exportingPdf ? 'Compiling PDF…' : process.env.NEXT_PUBLIC_BUSY_TEX === '1' ? 'Compiled PDF' : 'PDF (page preview)'}
            </button>
          )}
          {formats.tex && <button onClick={() => download('tex', doc.tex ? text : latexDocument(editor.getJSON()))}>
            <FileText />
            {doc.tex ? 'TeX source' : 'LaTeX document'}
          </button>}
          {doc.tex && texAssets.assets.length > 0 && (
            <button onClick={exportProject}>
              <FileText />
              LaTeX project (.zip)
            </button>
          )}
          {formats.md && <button onClick={() => download('md', editor.getMarkdown())}>
            <FileText />
            Markdown
          </button>}
          {formats.word && <button onClick={() => downloadAs('doc', 'application/msword', wordHtml())}>
            <FileText />
            Word
          </button>}
          {formats.html && <button onClick={() => downloadAs('html', 'text/html', wordHtml(true))}>
            <FileText />
            HTML
          </button>}
          <button onClick={() => download('txt', text)}>
            <FileText />
            Plain text
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            Print or save PDF
          </button>
          <a href="/SlopSans.ttf" download>
            <Download />
            Download font
          </a>
        </>,
      )}
    </header>
  );
  const alerts = (disk.error || files.warning) && (
    <div className="save-error" role="alert">
      {disk.error || files.warning}
      {disk.error && <button onClick={() => {
        if (!files.home) return files.show();
        const next = { ...doc, id:crypto.randomUUID(), saved:undefined, autoTitle:false, title:(doc.title || 'Untitled') + ' (copy)' };
        files.forget(doc.id);
        open(next);
      }}>Save a copy</button>}
    </div>
  );
  const crumb = (ancestors.length > 0 || doc.breadcrumb) && (
    <nav className="breadcrumb" aria-label="Parent pages">
      {ancestors.map((d) => <button key={d.id} onClick={() => open(d)}>{label(d)}</button>)}
      <span>{label(doc)}</span>
    </nav>
  );
  const titleField = (
    <input
      aria-label="Document title"
      placeholder="Untitled"
      value={doc.title}
      title={doc.autoTitle ? 'From the first line. Type to rename.' : 'Clear the title to use the first line.'}
      onFocus={(e) => { if (doc.autoTitle) e.target.select(); }}
      onChange={(e) => edit({ title: e.target.value, autoTitle: false })}
      onBlur={() => {
        if (!doc.title.trim() && !doc.autoTitle) edit({ title: withAutoTitle(doc).title, autoTitle: true });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') editor.commands.focus('start');
      }}
    />
  );
  const subpages = children.map((child) => (
    <button key={child.id} className="page-link" onClick={() => open(child)}>{label(child)}</button>
  ));
  const editorBody = (
    <EditorContent
      editor={editor}
      className={'body' + (show ? '' : ' plain') + (editor.isEmpty ? ' empty' : '')}
    />
  );
  const texBody = doc.tex ? (
    <>
      <TeXEditor editor={editor} assets={texAssets.assets} name={doc.title} extra={tools} addFiles={texAssets.addFiles} removeAsset={texAssets.removeAsset} />
      <div hidden aria-hidden="true">{editorBody}</div>
    </>
  ) : null;
  const writingTools = editor && <WritingTools editor={editor} doc={doc} setNotice={setNotice} />;
  const footerBar = (
    <footer>
      <span className="count" title={text.length + ' characters'}>
        {words.toLocaleString('en-US')} {words === 1 ? 'word' : 'words'}{words > 120 && !doc.tex ? ` · ${Math.max(1, Math.round(words / 230))} min read` : ''}
      </span>
      <span role="status" title={disk.path}>{notice || disk.name || (doc.saved && !files.home ? 'Local draft' : '')}</span>
      {!doc.tex && <Spelling editor={editor} enabled={doc.spell !== false} edit={edit} notice={setNotice} />}
      {!doc.tex && editor && <Grammar editor={editor} enabled={doc.proof !== false} edit={edit} notice={setNotice} />}
    </footer>
  );
  return (
    <>
      {writingTools}
      {editor && <Assistant editor={editor} doc={doc} setNotice={setNotice} />}
      <Sidebar files={files} openDisk={openDisk} newChild={newChild} docs={docs} visible={sidebar} toggle={toggle} select={open}
        create={(tex) => open(tex ? texDraft() : draft())} importFile={() => file.current.click()}
        remove={remove} removeMany={removeMany} theme={appearance.mode} setTheme={appearance.choose} />
      <main className={mainClass} data-font={doc.font || 'Default'}>
        {doc.tex ? (
          <TeXWorkspace text={text} showPreview={preview} assets={texAssets.assets} assetsLoaded={texAssets.loaded} title={doc.title}>
            {headerBar}
            {alerts}
            
            {crumb}
            <section className="paper tex">
              {titleField}
              {subpages}
              {texBody}
            </section>
            
          </TeXWorkspace>
        ) : (
          <>
            {headerBar}
            {alerts}
            {tools}
            <Commands editor={editor} doc={doc} docs={docs} edit={edit} addLink={addLink} go={open}
              newChild={() => newChild(doc, true)} notice={setNotice} />
            {crumb}
            <section className="paper">
              {titleField}
              {subpages}
              {editorBody}
            </section>
            {editor && <Autofill editor={editor} docs={docs} doc={doc} examples={examples} />}
            <Signal text={prose} words={words} />
            {footerBar}
          </>
        )}
      </main>
    </>
  );
}
