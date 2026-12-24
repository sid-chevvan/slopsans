import { useEffect, useState } from 'react';
import { askInput, reportProblem } from './Problem';
import { Extension } from '@tiptap/core';
import Select from './Select';
import { useEditorState } from '@tiptap/react';
import {
  AlignLeft,
  Highlighter,
  SquareCheckBig,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  Link2,
  List,
  ListOrdered,
  TextQuote,
  Undo2,
  Redo2,
  Search,
  ChevronDown,
  ChevronUp,
  X,
  RemoveFormatting,
} from './Icons';
import {
  search,
  SearchQuery,
  setSearchState,
  findNext,
  findPrev,
  replaceNext,
  replaceAll,
} from 'prosemirror-search';

export const SearchExtension = Extension.create({
  name: 'search',
  addProseMirrorPlugins: () => [search()],
});

function Find({ editor, close }) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const run = (command) => command(editor.state, editor.view.dispatch);
  useEffect(() => {
    editor.view.dispatch(
      setSearchState(editor.state.tr, new SearchQuery({ search: query, replace: replacement })),
    );
    return () => {
      if (!editor.isDestroyed)
        editor.view.dispatch(setSearchState(editor.state.tr, new SearchQuery({ search: '' })));
    };
  }, [editor, query, replacement]);
  return (
    <div
      className="find"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
        if (e.key === 'Enter') {
          e.preventDefault();
          run(e.shiftKey ? findPrev : findNext);
        }
      }}
    >
      <input
        autoFocus
        aria-label="Find"
        placeholder="Find"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button aria-label="Previous match" onClick={() => run(findPrev)}>
        <ChevronUp />
      </button>
      <button aria-label="Next match" onClick={() => run(findNext)}>
        <ChevronDown />
      </button>
      <input
        aria-label="Replace with"
        placeholder="Replace with"
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
      />
      <button disabled={!query} onClick={() => run(replaceNext)}>
        Replace
      </button>
      <button disabled={!query} onClick={() => run(replaceAll)}>
        Replace all
      </button>
      <button aria-label="Close search" onClick={close}>
        <X />
      </button>
    </div>
  );
}

const tools = [
  ['Bold', Bold, 'toggleBold', 'bold'],
  ['Italic', Italic, 'toggleItalic', 'italic'],
  ['Underline', Underline, 'toggleUnderline', 'underline'],
  ['Highlight', Highlighter, 'toggleHighlight', 'highlight'],
  ['To-do list', SquareCheckBig, 'toggleTaskList', 'taskList'],
  ['Strikethrough', Strikethrough, 'toggleStrike', 'strike'],
  ['Link', Link2, 'link', 'link'],
  ['Bullet list', List, 'toggleBulletList', 'bulletList'],
  ['Numbered list', ListOrdered, 'toggleOrderedList', 'orderedList'],
  ['Quote', TextQuote, 'toggleBlockquote', 'blockquote'],
  ['Code', Code, 'toggleCode', 'code'],
  ['Remove formatting', RemoveFormatting, 'clear'],
];

export default function Toolbar({ editor, tex, children }) {
  const [finding, setFinding] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      undo: e.can().undo(),
      redo: e.can().redo(),
      aligned: !tex && ['center', 'right', 'justify'].includes(e.state.selection.$from.parent.attrs.textAlign),
      level: e.getAttributes('heading').level || 0,
      marks: tools.map(([, , , mark]) => !!mark && e.isActive(mark)),
    }),
  });
  useEffect(() => {
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFinding(true);
        requestAnimationFrame(() => document.querySelector('.find input')?.select());
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  function apply(command) {
    if (tex && window.slopTeX && ['undo', 'redo'].includes(command)) { window.slopTeX[command](); return; }
    const chain = editor.chain().focus();
    if (command === 'link') {
      askInput({ title: 'Link', message: 'Paste a web address. Leave it blank to remove the link.', placeholder: 'https://', value: editor.getAttributes('link').href || '', confirmLabel: 'Apply' }).then((value) => {
        if (value === null) { editor.chain().focus().run(); return; }
        const url = value.trim();
        const c = editor.chain().focus().extendMarkRange('link');
        if (!url) return c.unsetLink().run();
        const href = /^(https?:|mailto:|tel:)/i.test(url) ? url : 'https://' + url;
        if (!URL.canParse(href)) return reportProblem({ title: 'That link isn’t valid', message: 'Enter a web address like example.com.' });
        if (editor.state.selection.empty && !editor.isActive('link'))
          return c.insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href } }] }).run();
        return c.setLink({ href }).run();
      });
      return;
    }
    if (command === 'clear') return chain.unsetAllMarks().clearNodes().run();
    chain[command]().run();
  }
  return (
    <>
      <div
        role="group"
        aria-label="Formatting"
        className="toolbar"
        onMouseDown={(e) => {
          if (e.target.closest('button')) e.preventDefault();
        }}
      >
        <button
          title="Undo"
          aria-label="Undo"
          disabled={!tex && !active.undo}
          onClick={() => apply('undo')}
        >
          <Undo2 />{tex && <span className="tb-label">Undo</span>}
        </button>
        <button
          title="Redo"
          aria-label="Redo"
          disabled={!tex && !active.redo}
          onClick={() => apply('redo')}
        >
          <Redo2 />{tex && <span className="tb-label">Redo</span>}
        </button>
        {!tex && <Select label="Text style" value={active.level}
          options={[{ value: 0, label: 'Paragraph' }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: 'Heading ' + n }))]}
          onChange={(v) => {
            const chain = editor.chain().focus(), level = Number(v);
            if (level) chain.setHeading({ level }).run();
            else chain.setParagraph().run();
          }} />}
        {active.aligned && (
          <button aria-label="Align left" title="Align left (Ctrl+Shift+L)"
            onClick={() => editor.chain().focus().setTextAlign('left').run()}>
            <AlignLeft />
          </button>
        )}
        {!tex && tools.map(([name, Icon, command], i) => (
          <button
            key={name}
            aria-label={name}
            title={name}
            aria-pressed={active.marks[i]}
            onClick={() => apply(command)}
          >
            <Icon />
          </button>
        ))}
        {!tex && <button aria-label="All commands" title="All commands (Ctrl+/)"
          onClick={() => editor.view.dom.dispatchEvent(new CustomEvent('all-commands'))}>/</button>}
        {children}
        <button
          aria-label="Find and replace"
          title="Find and replace"
          aria-expanded={finding}
          onClick={() => (tex && window.slopTeX ? window.slopTeX.find() : setFinding(!finding))}
        >
          <Search />{tex && <span className="tb-label">Find</span>}
        </button>
      </div>
      {finding && (
        <Find
          editor={editor}
          close={() => {
            setFinding(false);
            editor.commands.focus();
          }}
        />
      )}
    </>
  );
}
