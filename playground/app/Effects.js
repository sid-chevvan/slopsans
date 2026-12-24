import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import { Plugin, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// Text effects are purely visual styling on a span; they never change the words.
export const effectList = [
  ['smallcaps', 'Small caps', 'small capitals'],
  ['uppercase', 'Uppercase', 'all caps capital letters'],
  ['spaced', 'Wide letter spacing', 'tracking spaced kerning'],
  ['shadow', 'Soft shadow', 'drop shadow'],
  ['glow', 'Glow', 'neon highlight'],
  ['wavy', 'Wavy underline', 'squiggle'],
  ['dotted', 'Dotted underline', 'dots'],
  ['gradient', 'Gradient text', 'rainbow colour'],
  ['outline', 'Outlined text', 'stroke'],
  ['blur', 'Spoiler blur', 'hide spoiler redact'],
];

export const Effect = Mark.create({
  name: 'effect',
  excludes: '',
  inclusive: true,
  addAttributes() {
    return { kind: { default: 'smallcaps', parseHTML: (el) => el.getAttribute('data-effect'), renderHTML: (a) => ({ 'data-effect': a.kind }) } };
  },
  parseHTML() { return [{ tag: 'span[data-effect]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes), 0]; },
  renderMarkdown(node, helpers) {
    return `<span data-effect="${node.attrs.kind}">${helpers.renderChildren(node)}</span>`;
  },
});

// Marks the block holding the cursor (focus mode) and keeps it centred (typewriter mode).
export const Focus = Extension.create({
  name: 'focusMode',
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        decorations(state) {
          const { $from } = state.selection;
          if ($from.depth < 1) return null;
          const start = $from.before(1);
          const node = state.doc.nodeAt(start);
          return node ? DecorationSet.create(state.doc, [Decoration.node(start, start + node.nodeSize, { class: 'is-current' })]) : null;
        },
      },
      view() {
        return {
          update(view, prev) {
            if (prev.selection.eq(view.state.selection) || !view.hasFocus()) return;
            if (!view.dom.closest('.typewriter')) return;
            const box = view.coordsAtPos(view.state.selection.head);
            const scroller = view.dom.closest('main') || document.scrollingElement;
            const mid = window.innerHeight * 0.45;
            if (scroller && Math.abs(box.top - mid) > 8) scroller.scrollBy({ top: box.top - mid, behavior: 'smooth' });
          },
        };
      },
    })];
  },
});

// Esc selects the block you are in; arrows move between blocks, Shift+arrows extend the range, Enter goes back to typing.
function topBlock(state, pos) {
  const $p = state.doc.resolve(pos);
  if ($p.depth < 1) return null;
  const start = $p.before(1);
  return { start, end: start + state.doc.nodeAt(start).nodeSize };
}
function blockOf(state, selection) {
  if (selection instanceof NodeSelection && selection.$from.depth === 0) return { start: selection.from, end: selection.to };
  return topBlock(state, selection.from);
}
export const BlockSelect = Extension.create({
  name: 'blockSelect',
  addProseMirrorPlugins() {
    let anchor = null; // start of the block the range grows from
    let active = false;
    return [new Plugin({
      props: {
        handleKeyDown(view, event) {
          const { state } = view;
          if (event.key === 'Escape' && !active) {
            if (document.querySelector('.commands,.formula,dialog[open],.problem-pop,.spelling-menu,.context-menu')) return false;
            const b = topBlock(state, state.selection.from);
            if (!b) return false;
            const node = state.doc.nodeAt(b.start);
            anchor = b.start; active = true;
            view.dispatch(state.tr.setSelection(node.type.spec.selectable === false || node.isTextblock
              ? TextSelection.create(state.doc, b.start + 1, b.end - 1) : NodeSelection.create(state.doc, b.start)));
            view.dom.classList.add('block-mode');
            return true;
          }
          if (!active) return false;
          const leave = () => { active = false; anchor = null; view.dom.classList.remove('block-mode'); };
          if (event.key === 'Enter') {
            const b = blockOf(state, state.selection);
            leave();
            if (b) view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(b.end - 1), -1)).scrollIntoView());
            return true;
          }
          if (event.key === 'Escape') { leave(); view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(state.selection.to), -1))); return true; }
          const dir = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (!dir) { if (!['Shift', 'Control', 'Meta', 'Alt', 'Delete', 'Backspace'].includes(event.key) && !(event.ctrlKey || event.metaKey)) leave(); return false; }
          event.preventDefault();
          const first = topBlock(state, state.selection.from), last = topBlock(state, Math.max(state.selection.to - (state.selection instanceof NodeSelection ? 1 : 0), state.selection.from));
          if (!first || !last) return true;
          const size = (pos) => state.doc.nodeAt(pos).nodeSize;
          const select = (a, b) => {
            const nodeA = state.doc.nodeAt(a.start);
            const single = a.start === b.start;
            const sel = single && !nodeA.isTextblock ? NodeSelection.create(state.doc, a.start) : TextSelection.create(state.doc, a.start + 1, b.end - 1);
            view.dispatch(state.tr.setSelection(sel).scrollIntoView());
          };
          const before = (pos) => { const n = state.doc.resolve(pos).nodeBefore; return n ? { start: pos - n.nodeSize, end: pos } : null; };
          const after = (pos) => { const n = state.doc.resolve(pos).nodeAfter; return n ? { start: pos, end: pos + n.nodeSize } : null; };
          if (!event.shiftKey) {
            const t = dir > 0 ? after(last.end) : before(first.start);
            if (!t) return true;
            anchor = t.start;
            select(t, t);
            return true;
          }
          if (first.start === last.start) anchor = first.start;
          const headAtEnd = first.start === last.start ? dir > 0 : anchor <= first.start;
          if (dir > 0) {
            if (headAtEnd) { const t = after(last.end); if (t) select(first, t); }
            else if (first.start !== last.start) select({ start: first.start + size(first.start), end: 0 }, last);
          } else if (headAtEnd) {
            if (first.start !== last.start) select(first, before(last.start));
          } else { const t = before(first.start); if (t) select(t, last); }
          return true;
        },
        handleClick() { active = false; anchor = null; return false; },
      },
    })];
  },
});
