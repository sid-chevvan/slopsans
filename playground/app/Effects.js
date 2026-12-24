import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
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
