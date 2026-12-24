import { askConfirm } from './Problem';
import { Extension, Node, createBlockMarkdownSpec } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit, TableView } from '@tiptap/extension-table';
import { Highlight } from '@tiptap/extension-highlight';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { TextAlign } from '@tiptap/extension-text-align';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import { selectedRect, moveTableColumn, moveTableRow } from '@tiptap/pm/tables';

const lowlight = createLowlight(common);
export const languages = lowlight.listLanguages().sort();

export function ancestor(editor, name) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === name) return { node, pos: $from.before(depth), depth };
  }
}

export const paragraph = () => ({ type: 'paragraph' });
const column = () => ({ type: 'column', content: [paragraph()] });
export function layout(count) {
  return { type: 'columns', content: Array.from({ length: count }, column) };
}

export function toggleBlock(level = 0) {
  return { type: 'details', attrs: { open: true }, content: [
    { type: 'detailsSummary', attrs: { level } },
    { type: 'detailsContent', content: [paragraph()] },
  ] };
}

// Place the caret in the first editable child, including inside nested blocks.
export function insertBlock(editor, spec, carry = false) {
  const { state, view } = editor;
  const { $from } = state.selection;
  const block = $from.parent;
  const replace = block.isTextblock && (carry || block.content.size === 0);
  if (carry && block.isTextblock && block.content.size) {
    const first = spec.content[0];
    if (first.type === 'column') first.content = [block.toJSON()];
    else first.content = block.toJSON().content;
  }
  const start = replace ? $from.before() : $from.after();
  const node = state.schema.nodeFromJSON(spec);
  const tr = state.tr.replaceWith(start, replace ? $from.after() : start, node);
  if (!tr.docChanged) return;
  if (node.isAtom && start + node.nodeSize === tr.doc.content.size) {
    tr.insert(tr.doc.content.size, state.schema.nodes.paragraph.create());
  }
  const near = start + (node.isAtom ? node.nodeSize + 1 : 1);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(near, tr.doc.content.size))));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

function grid(node) {
  const widths = node.attrs.widths;
  return Array.from({ length: node.childCount }, (_, i) =>
    'minmax(0,' + (Number(widths?.[i]) || 1) + 'fr)').join(' ');
}

const Column = Node.create({
  name: 'column', content: 'block+', isolating: true,
  parseHTML: () => [{ tag: 'div[data-column]' }],
  renderHTML: () => ['div', { 'data-column': '' }, 0],
  ...createBlockMarkdownSpec({ nodeName: 'column' }),
});

const Columns = Node.create({
  name: 'columns', group: 'block', content: 'column{2,5}', isolating: true,
  addAttributes: () => ({ widths: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-columns]' }],
  renderHTML: ({ node }) => ['div', { 'data-columns': '', style: 'grid-template-columns:' + grid(node) }, 0],
  ...createBlockMarkdownSpec({ nodeName: 'columns', allowedAttributes: [] }),
  addNodeView() {
    return ({ editor, getPos, node }) => {
      const dom = document.createElement('div');
      dom.className = 'column-wrap';
      const contentDOM = dom.appendChild(document.createElement('div'));
      contentDOM.dataset.columns = '';
      contentDOM.style.gridTemplateColumns = grid(node);
      function resize(event) {
        if (!event.target.matches('[data-column]')) return;
        const cell = event.target;
        if (!cell.nextElementSibling || event.clientX < cell.getBoundingClientRect().right - 7) return;
        if (getComputedStyle(contentDOM).display !== 'grid') return;
        event.preventDefault();
        const sizes = Array.from(contentDOM.children, (el) => el.getBoundingClientRect().width);
        const i = Array.from(contentDOM.children).indexOf(cell);
        const total = sizes[i] + sizes[i+1];
        const x = event.clientX;
        const initial = sizes[i];
        function move(e) {
          sizes[i] = Math.max(46, Math.min(total - 46, initial + e.clientX - x));
          sizes[i+1] = total - sizes[i];
          contentDOM.style.gridTemplateColumns = sizes.map((w) => 'minmax(0,' + w + 'fr)').join(' ');
        }
        function finish() {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', finish);
          window.removeEventListener('pointercancel', finish);
          const pos = getPos();
          if (pos != null && !editor.isDestroyed && editor.state.doc.nodeAt(pos)?.type.name === 'columns') {
            editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, null, { widths: sizes.map(Math.round) }));
          }
        }
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
      }
      contentDOM.addEventListener('pointerdown', resize);
      return {
        dom, contentDOM,
        ignoreMutation: (m) => m.type === 'attributes' && m.target === contentDOM,
        update(next) {
          if (next.type !== node.type) return false;
          contentDOM.style.gridTemplateColumns = grid(next);
          return true;
        },
      };
    };
  },
  addKeyboardShortcuts() {
    const jump = (direction) => {
      const col = ancestor(this.editor, 'column');
      if (!col || this.editor.isActive('table') || this.editor.isActive('listItem') || this.editor.isActive('taskItem')) return false;
      return this.editor.commands.setTextSelection(direction > 0
        ? col.pos + col.node.nodeSize + 2 : Math.max(1, col.pos - 2));
    };
    return { Tab: () => jump(1), 'Shift-Tab': () => jump(-1) };
  },
});

export function changeColumns(editor, action, confirmed) {
  const parent = ancestor(editor, 'columns');
  if (!parent) return;
  const { node, pos, depth } = parent;
  const index = editor.state.selection.$from.index(depth);
  const parts = node.content.content.slice();
  const { tr, schema } = editor.state;
  let next = index;
  if (action === 'add' && parts.length < 5) {
    parts.splice(++next, 0, schema.nodeFromJSON(column()));
  } else if (action === 'remove') {
    if (parts[index].textContent && !confirmed) {
      askConfirm({ title: 'Delete this column?', message: 'Its contents will be deleted too.', danger: true, confirmLabel: 'Delete' })
        .then((yes) => { if (yes) changeColumns(editor, action, true); });
      return;
    }
    parts.splice(index, 1);
    next = Math.min(index, parts.length - 1);
  } else if (action === 'left' || action === 'right') {
    next += action === 'left' ? -1 : 1;
    if (!parts[next]) return;
    [parts[index], parts[next]] = [parts[next], parts[index]];
  }
  const flat = action === 'stack' || parts.length === 1;
  const result = flat ? parts.flatMap((n) => n.content.content) : node.type.create(null, parts);
  tr.replaceWith(pos, pos + node.nodeSize, result);
  const where = flat ? pos + 1 : pos + 3 + parts.slice(0, next).reduce((n, c) => n + c.nodeSize, 0);
  tr.setSelection(TextSelection.near(tr.doc.resolve(where)));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

const Callout = Node.create({
  name: 'callout', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ icon: { default: '💡', parseHTML: (el) => el.dataset.callout } }),
  parseHTML: () => [{ tag: 'aside[data-callout]' }],
  renderHTML: ({ node }) => ['aside', { 'data-callout': node.attrs.icon }, 0],
  ...createBlockMarkdownSpec({ nodeName: 'callout' }),
});

const Summary = DetailsSummary.extend({
  content: 'inline*',
  addAttributes: () => ({ level: { default: 0, renderHTML: ({ level }) => ({ 'data-level': level }) } }),
});

const Contents = Node.create({
  name: 'contents', group: 'block', atom: true,
  parseHTML: () => [{ tag: 'nav[data-contents]' }],
  renderHTML: () => ['nav', { 'data-contents': '' }],
  renderMarkdown: () => '[TOC]',
  addNodeView() {
    return ({ editor }) => {
      const dom = document.createElement('nav');
      dom.className = 'contents';
      dom.contentEditable = 'false';
      function draw() {
        dom.replaceChildren();
        editor.state.doc.descendants((node, pos) => {
          const level = node.attrs.level;
          if (!level || !node.textContent || !['detailsSummary', 'heading'].includes(node.type.name)) return;
          const button = document.createElement('button');
          button.textContent = node.textContent;
          button.style.paddingLeft = 14 * (level - 1) + 'px';
          button.onclick = () => {
            editor.commands.setTextSelection(pos + 1);
            editor.view.nodeDOM(pos)?.scrollIntoView({ block: 'center' });
            editor.view.focus();
          };
          dom.append(button);
        });
        if (!dom.childNodes.length) dom.textContent = 'Headings will appear here.';
      }
      draw();
      editor.on('update', draw);
      return { dom, stopEvent: () => true, ignoreMutation: () => true, destroy: () => editor.off('update', draw) };
    };
  },
});

const PageLink = Node.create({
  name: 'pageLink', group: 'block', atom: true,
  addAttributes: () => ({ id: { default: '' }, title: { default: 'Untitled' } }),
  parseHTML: () => [{ tag: 'div[data-page-link]', getAttrs: (el) => ({ id: el.dataset.pageLink, title: el.textContent }) }],
  renderHTML: ({ node }) => ['div', { 'data-page-link': node.attrs.id }, node.attrs.title],
  renderText: ({ node }) => node.attrs.title,
  renderMarkdown: (node) => '[' + node.attrs.title + '](#page-' + node.attrs.id + ')',
  addNodeView() {
    return ({ editor, node }) => {
      const dom = document.createElement('button');
      dom.className = 'page-link';
      dom.type = 'button';
      dom.contentEditable = 'false';
      dom.dataset.pageLink = node.attrs.id;
      dom.textContent = node.attrs.title;
      dom.onclick = () => editor.view.dom.dispatchEvent(new CustomEvent('open-page', { detail: node.attrs.id }));
      return { dom, stopEvent: () => true, ignoreMutation: () => true };
    };
  },
});

class QuickTable extends TableView {
  constructor(node, minWidth, view, attrs) {
    super(node, minWidth, view, attrs);
    for (const [name, axis] of [['Add row at bottom', 'row'], ['Add column at right', 'column']]) {
      const button = document.createElement('button');
      button.contentEditable = 'false';
      button.className = 'extend-' + axis;
      button.title = name;
      button.setAttribute('aria-label', name);
      button.textContent = '+';
      button.onmousedown = (e) => e.preventDefault();
      button.onclick = () => {
        const cell = this.table.querySelector('tr:last-child > :last-child');
        if (!cell) return;
        const pos = view.posAtDOM(cell, 0);
        view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
        view.focus();
        view.dom.dispatchEvent(new CustomEvent('extend-table', { detail: axis }));
      };
      this.dom.append(button);
    }
  }
}

export function tableAction(editor, action) {
  const { state, view } = editor;
  if (!editor.isActive('table')) return;
  if (action === 'fit') {
    const table = ancestor(editor, 'table');
    const tr = state.tr;
    table.node.descendants((n, offset) => {
      if (n.attrs.colwidth) tr.setNodeMarkup(table.pos + 1 + offset, null, { ...n.attrs, colwidth: null });
    });
    view.dispatch(tr);
  } else if (action.startsWith('move')) {
    const { left, top, map } = selectedRect(state);
    const row = action.includes('Row');
    const from = row ? top : left;
    const to = from + (action.endsWith('Before') ? -1 : 1);
    if (to < 0 || to >= (row ? map.height : map.width)) return;
    (row ? moveTableRow : moveTableColumn)({ from, to })(state, view.dispatch);
  } else if (action === 'clearCell') {
    const cell = ancestor(editor, 'tableCell') || ancestor(editor, 'tableHeader');
    if (cell) view.dispatch(state.tr.replaceWith(cell.pos + 1, cell.pos + cell.node.nodeSize - 1, state.schema.nodes.paragraph.create()));
  } else {
    editor.commands[action]();
  }
  view.focus();
}

export const sheenKey = new PluginKey('dragSheen');
const Formatting = Extension.create({
  name: 'formatting',
  addProseMirrorPlugins() {
    // A soft grey sheen over every block that is being dragged.
    return [new Plugin({
      // Block moves: a blue line marks the top edge where the dragged block will land.
      view(view) {
        const line = document.createElement('div');
        line.className = 'drop-line';
        line.hidden = true;
        document.body.appendChild(line);
        const dragged = () => {
          const range = sheenKey.getState(view.state);
          if (!range || range.hover || range.pinned) return null;
          let from = Infinity, to = -Infinity;
          view.state.doc.forEach((node, pos) => {
            if (pos < range.to && pos + node.nodeSize > range.from) { from = Math.min(from, pos); to = Math.max(to, pos + node.nodeSize); }
          });
          return from < to ? { from, to } : null;
        };
        function target(event) {
          const box = view.dom.getBoundingClientRect();
          if (event.clientY < box.top - 40 || event.clientY > box.bottom + 40) return null;
          let found = null;
          // Near a block's left/right edge: put the dragged block beside it in columns.
          const range = dragged();
          view.state.doc.forEach((node, pos) => {
            if (found || (range && pos >= range.from && pos < range.to)) return;
            const el = view.nodeDOM(pos);
            if (!(el instanceof Element)) return;
            const r = el.getBoundingClientRect();
            if (event.clientY < r.top || event.clientY > r.bottom) return;
            const zone = Math.min(56, r.width / 4);
            const side = event.clientX >= r.left - 36 && event.clientX < r.left + zone ? 'left'
              : event.clientX <= r.right + 36 && event.clientX > r.right - zone ? 'right' : null;
            if (!side) return;
            if (node.type.name === 'columns' && node.childCount >= 5) return;
            found = { pos, node, side, rect: r, box };
          });
          if (found) return found;
          view.state.doc.forEach((node, pos) => {
            if (found) return;
            const el = view.nodeDOM(pos);
            if (!(el instanceof Element)) return;
            const r = el.getBoundingClientRect();
            if (event.clientY < r.top + r.height / 2) found = { pos, y: r.top, box };
          });
          if (found) return found;
          const last = view.dom.lastElementChild?.getBoundingClientRect();
          return { pos: view.state.doc.content.size, y: last ? last.bottom : box.bottom, box };
        }
        const hide = () => { line.hidden = true; };
        function over(event) {
          const range = dragged();
          if (!range) return hide();
          const t = target(event);
          if (!t) return hide();
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          if (t.side) {
            const x = t.side === 'left' ? t.rect.left - 6 : t.rect.right + 3;
            line.style.cssText = `left:${Math.round(x)}px;width:3px;height:${Math.round(t.rect.height)}px;top:${Math.round(t.rect.top)}px`;
            line.dataset.side = '1';
          } else {
            delete line.dataset.side;
            line.style.cssText = `left:${t.box.left}px;width:${t.box.width}px;top:${Math.round(t.y) - 5}px`;
          }
          line.hidden = false;
        }
        function drop(event) {
          const range = dragged();
          const t = range && target(event);
          hide();
          if (!t) return;
          event.preventDefault();
          event.stopPropagation();
          if (t.pos >= range.from && t.pos <= range.to) return;
          const tr = view.state.tr;
          const slice = view.state.doc.slice(range.from, range.to);
          if (t.side) {
            const { column, columns } = view.state.schema.nodes;
            const moved = column.create(null, slice.content);
            tr.delete(range.from, range.to);
            const start = tr.mapping.map(t.pos);
            if (t.node.type === columns) {
              tr.insert(t.side === 'left' ? start + 1 : start + t.node.nodeSize - 1, moved);
            } else {
              const here = column.create(null, t.node);
              tr.replaceWith(start, start + t.node.nodeSize, columns.create(null, t.side === 'left' ? [moved, here] : [here, moved]));
            }
            return view.dispatch(tr.setMeta(sheenKey, null).scrollIntoView());
          }
          tr.delete(range.from, range.to);
          tr.insert(tr.mapping.map(t.pos), slice.content);
          view.dispatch(tr.setMeta(sheenKey, null).scrollIntoView());
        }
        document.addEventListener('dragover', over, true);
        document.addEventListener('drop', drop, true);
        document.addEventListener('dragend', hide, true);
        return { destroy() { document.removeEventListener('dragover', over, true); document.removeEventListener('drop', drop, true); document.removeEventListener('dragend', hide, true); line.remove(); } };
      },
    }), new Plugin({
      props: {
        decorations(state) {
          const { selection, doc } = state;
          // Select all: every block gets its own soft capsule instead of a ragged text highlight.
          if (!selection.empty && doc.childCount && selection.from <= 1 && selection.to >= doc.content.size - 1 &&
              (doc.childCount > 1 || doc.firstChild.content.size)) {
            const out = [];
            doc.forEach((node, pos) => out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'select-all' })));
            return DecorationSet.create(doc, out);
          }
          const n = selection.$from.parent;
          if (!selection.empty || n.type.name !== 'paragraph' || n.content.size || selection.$from.depth !== 1) return null;
          return DecorationSet.create(doc, [Decoration.node(selection.$from.before(), selection.$from.after(), { class: 'empty-line', 'data-hint': 'Press / for commands, or just start writing' })]);
        },
      },
    }), new Plugin({
      key: sheenKey,
      state: {
        init: () => null,
        apply(tr, range) {
          const meta = tr.getMeta(sheenKey);
          if (meta !== undefined) return meta;
          if (range?.pinned && (tr.selectionSet || tr.docChanged)) return null;
          return range && tr.docChanged ? { from: tr.mapping.map(range.from), to: tr.mapping.map(range.to) } : range;
        },
      },
      props: {
        decorations(state) {
          const range = sheenKey.getState(state);
          if (!range) return null;
          const found = [];
          state.doc.forEach((node, pos) => {
            if (pos < range.to && pos + node.nodeSize > range.from) found.push(Decoration.node(pos, pos + node.nodeSize, { class: range.pinned ? 'grip-box' : range.hover ? 'grip-grey' : 'drag-sheen' }));
          });
          return DecorationSet.create(state.doc, found);
        },
      },
    })];
  },
  addGlobalAttributes() {
    return [
      { types: ['paragraph','heading'], attributes: {
        indent: { default: 0, renderHTML: (a) => a.indent ? { style: 'margin-inline-start:' + a.indent * 1.5 + 'em' } : {} },
      } },
      { types: ['paragraph','heading','blockquote','callout','details','tableCell','tableHeader'], attributes: {
        tint: { default: null, renderHTML: (a) => a.tint ? { 'data-tint': a.tint } : {} },
        ink: { default: null, renderHTML: (a) => a.ink ? { 'data-ink': a.ink } : {} },
      } },
    ];
  },
});

export const formatting = [
  TextStyleKit.configure({ backgroundColor: false }), Highlight.configure({ multicolor: true }),
  TextAlign.extend({
    addKeyboardShortcuts() {
      // Leave hard reload to the browser. Align right remains in the command menu.
      const shortcuts = this.parent();
      delete shortcuts['Mod-Shift-r'];
      return shortcuts;
    },
  }).configure({ types: ['paragraph', 'heading'] }), Subscript, Superscript,
  CodeBlockLowlight.configure({ lowlight, enableTabIndentation: true }),
  TaskList, TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true, cellMinWidth: 52, View: QuickTable } }),
  Details.configure({ persist: true, openWithoutDelay: true }), Summary, DetailsContent,
  Column, Columns, Contents, Callout, PageLink, Formatting,
];
