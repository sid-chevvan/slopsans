import { effectList } from './Effects';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEditorState } from '@tiptap/react';
import DragHandle from '@tiptap/extension-drag-handle-react';
import { TextSelection } from '@tiptap/pm/state';
import {
  Type, Heading1, Heading2, Heading3, Heading4, Heading5, Heading6, SquareCheckBig,
  List, ListOrdered, ChevronRight, Quote, Minus, Lightbulb, Table2, FilePlus2, FileText,
  CodeXml, Sigma, Columns2, Columns3, Columns4, Bold, Italic, Underline, Strikethrough,
  Highlighter, Link2, Subscript, Superscript, Eraser, AlignLeft, AlignCenter, AlignRight,
  AlignJustify, IndentIncrease, IndentDecrease, ListTree, Smile, Palette, CaseSensitive,
  Maximize2, GripVertical, Plus, Search, Copy, Trash2, MoveUp, MoveDown, Rows3,
  ArrowLeft, ArrowRight, ArrowDown, ArrowUp, WrapText,
  PanelTop, PanelLeft, TableCellsMerge, TableCellsSplit, TextCursorInput, SpellCheck, NotebookPen,
  PaintBucket, ChevronsUpDown, Link2Off, BetweenHorizontalStart, Target, Timer, History, Bot,
} from './Icons';
import { tool } from './Writing';
import { openAssistant } from './Acp';
import { sheenKey, ancestor, insertBlock, layout, toggleBlock, paragraph, languages, changeColumns, tableAction } from './Blocks';
import { label } from './Sidebar';
import Select from './Select';

const headingIcons = [Heading1, Heading2, Heading3, Heading4, Heading5, Heading6];
const colors = ['Gray', 'Brown', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Red'];
const emoji = Array.from('💡📌⭐✅❌⚠📝🧠⚡🔥🎯📚🔍🚀📣📎✨🔔🔑✍🌿☕📖💬📐🔬💻🌎❤😊🎉🧩');
const align = [['Left', AlignLeft], ['Center', AlignCenter], ['Right', AlignRight], ['Justify', AlignJustify]];
const fonts = { Default: '', Serif: 'Georgia, serif', Mono: 'Consolas, monospace', Sans: 'Arial, sans-serif' };
const tableCommands = [
  ['Add row above', ArrowUp, 'addRowBefore'], ['Add row below', ArrowDown, 'addRowAfter'],
  ['Add column left', ArrowLeft, 'addColumnBefore'], ['Add column right', ArrowRight, 'addColumnAfter'],
  ['Header row', PanelTop, 'toggleHeaderRow'], ['Header column', PanelLeft, 'toggleHeaderColumn'],
  ['Header cell', Table2, 'toggleHeaderCell'], ['Merge cells', TableCellsMerge, 'mergeCells'],
  ['Split cell', TableCellsSplit, 'splitCell'], ['Fit to page width', Maximize2, 'fit'],
  ['Move row up', ArrowUp, 'moveRowBefore'], ['Move row down', ArrowDown, 'moveRowAfter'],
  ['Move column left', ArrowLeft, 'moveColumnBefore'], ['Move column right', ArrowRight, 'moveColumnAfter'],
  ['Clear cell', Eraser, 'clearCell'], ['Delete row', Trash2, 'deleteRow'],
  ['Delete column', Trash2, 'deleteColumn'], ['Delete table', Trash2, 'deleteTable'],
];
const columnCommands = [
  ['Add column', Plus, 'add'], ['Move left', ArrowLeft, 'left'], ['Move right', ArrowRight, 'right'],
  ['Equal widths', Columns3, 'equal'], ['Stack columns', Rows3, 'stack'], ['Remove column', Trash2, 'remove'],
];

function indent(editor, delta) {
  const list = editor.isActive('taskItem') ? 'taskItem' : editor.isActive('listItem') ? 'listItem' : null;
  if (list) return editor.commands[delta > 0 ? 'sinkListItem' : 'liftListItem'](list);
  const { $from } = editor.state.selection;
  const value = Math.min(8, Math.max(0, ($from.parent.attrs.indent || 0) + delta));
  return editor.commands.updateAttributes($from.parent.type.name, { indent: value });
}

function blockAction(editor, action, target) {
  const { state, view } = editor;
  const { $from } = state.selection;
  const pos = target ?? ($from.depth ? $from.before(1) : $from.pos);
  const node = state.doc.nodeAt(pos);
  if (!node) return;
  const end = pos + node.nodeSize;
  const tr = state.tr;
  let next = pos;
  if (action === 'duplicate') {
    next = end;
    tr.insert(end, node);
  } else if (action === 'delete') tr.delete(pos, end);
  else if (action === 'above' || action === 'below') {
    next = action === 'above' ? pos : end;
    tr.insert(next, state.schema.nodes.paragraph.create());
  } else {
    const prev = state.doc.resolve(pos).nodeBefore;
    const after = state.doc.resolve(end).nodeAfter;
    if (action === 'up' && prev) {
      next = pos - prev.nodeSize;
      tr.replaceWith(next, end, [node, prev]);
    } else if (action === 'down' && after) {
      next = pos + after.nodeSize;
      tr.replaceWith(pos, end + after.nodeSize, [after, node]);
    } else return;
  }
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(next+1, tr.doc.content.size))));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

function setColor(editor, name, background, whole) {
  const type = editor.state.selection.$from.parent.type.name;
  const cell = editor.isActive('table');
  if (whole && cell) {
    editor.commands.setCellAttribute(background ? 'tint' : 'ink', name);
  } else if (whole && ['paragraph', 'heading'].includes(type)) {
    editor.commands.updateAttributes(type, { [background ? 'tint' : 'ink']: name });
  } else if (background) {
    if (name) editor.commands.setHighlight({ color: 'var(--bg-' + name + ')' });
    else editor.commands.unsetHighlight();
  } else if (name) editor.commands.setColor('var(--fg-' + name + ')');
  else editor.commands.unsetColor();
}

function commandList({ editor: e, doc, docs, edit, addLink, newChild, notice, go }, picker) {
  const autofill = (() => { try { return localStorage.getItem('slop.autofill') !== '0'; } catch { return true; } })();
  const items = [];
  const add = (group, name, icon, run, keys = '', hint = '', swatch = '') =>
    items.push({ group, name, icon, run, keys, hint, swatch });
  const command = (name, ...args) => () => e.commands[name](...args);
  const format = (label, icon, name, keys, hint) => add('Formatting', label, icon, command(name), keys, hint);
  const insert = (spec, carry = false) => () => insertBlock(e, spec, carry);
  const formula = (display) => () => {
    if (!e.state.doc.textBetween(e.state.selection.from, e.state.selection.to).trim()) {
      if (!e.state.selection.empty) e.commands.setTextSelection(e.state.selection.$from.pos);
    }
    const { from, to } = e.state.selection;
    if (from === to) {
      // Put an empty equation in the page right away, like Notion, then open its editor.
      e.chain().focus().insertContentAt(from, { type: 'equation', attrs: { latex: '', display } }).run();
      e.view.dom.dispatchEvent(new CustomEvent('edit-equation', { detail: { latex: '', display, from, to: from + 1, existing: true } }));
      return;
    }
    e.view.dom.dispatchEvent(new CustomEvent('edit-equation', {
      detail: { from, to, latex: e.state.doc.textBetween(from, to), display },
    }));
  };
  const active = (selector) => document.querySelector('.writer .toolbar ' + selector)?.click();
  const inTable = e.isActive('table');
  if (inTable) tableCommands.forEach(([name, icon, action]) =>
    add('Table', name, icon, () => tableAction(e, action), 'table ' + name));
  if (e.isActive('columns')) columnCommands.forEach(([name, icon, action]) =>
    add('Column layout', name, icon, () => changeColumns(e, action)));
  const basic = 'Basic blocks';
  add(basic, 'Text', Type, () => e.chain().clearNodes().setParagraph().run(), 'plain paragraph normal');
  add(basic, 'Page', FilePlus2, newChild, 'subpage new page child');
  add(basic, 'To-do list', SquareCheckBig, command('toggleTaskList'), 'todo tasks checklist checkbox checkmarks', '[]');
  headingIcons.slice(0,3).forEach((icon, i) =>
    add(basic, 'Heading ' + (i+1), icon, command('setHeading', {level:i+1}), 'h' + (i+1) + ' ' + '#'.repeat(i+1), '#'.repeat(i+1)));
  if (!inTable) add(basic, 'Table', Table2, command('insertTable', {rows:3, cols:3, withHeaderRow:true}), 'simple table grid rows columns');
  add(basic, 'Bulleted list', List, command('toggleBulletList'), 'bullet unordered ul', '-');
  add(basic, 'Numbered list', ListOrdered, command('toggleOrderedList'), 'num ordered ol', '1.');
  add(basic, 'Toggle list', ChevronRight, insert(toggleBlock(), true), 'details collapse disclosure', '>');
  add(basic, 'Quote', Quote, command('toggleBlockquote'), 'blockquote citation');
  add(basic, 'Divider', Minus, command('setHorizontalRule'), 'hr rule line separator', '---');
  add(basic, 'Link to page', FileText, () => picker('Link to page', docs.filter((d) => d.id !== doc.id).map((d) => [label(d), () => addLink(d)])), 'mention page reference');
  add(basic, 'Callout', Lightbulb, insert({type:'callout', content:[paragraph()]}, true), 'box note tip warning');
  add(basic, 'Code block', CodeXml, command('toggleCodeBlock'), 'code snippet programming syntax');
  add(basic, 'Equation', Sigma, formula(true), 'eq math latex tex block equation formula', '$$');
  add(basic, 'Inline equation', Sigma, formula(false), 'inline math inline latex', '$');
  add(basic, 'Emoji', Smile, () => picker('Emoji', emoji.map((icon) => [icon, command('insertContent', icon)])), 'symbol');
  const advanced = 'Advanced blocks';
  add(advanced, 'Table of contents', ListTree, insert({type:'contents'}), 'toc headings outline');
  for (const level of [1,2,3]) add(advanced, 'Toggle heading ' + level, ChevronRight,
    insert(toggleBlock(level), true), 'toggle h' + level + ' collapsible heading');
  for (const n of [2,3,4,5]) add('Columns', n + ' columns', [Columns2,Columns3,Columns4,Columns4][n-2],
    insert(layout(n), true), n + 'col col' + n + ' columns layout side by side');
  headingIcons.slice(3).forEach((icon,i) =>
    add('Headings', 'Heading ' + (i+4), icon, command('setHeading',{level:i+4}), 'h'+(i+4), '#'.repeat(i+4)));
  format('Bold', Bold, 'toggleBold', 'strong', 'Ctrl+B');
  format('Italic', Italic, 'toggleItalic', 'emphasis', 'Ctrl+I');
  format('Underline', Underline, 'toggleUnderline', 'underlined', 'Ctrl+U');
  format('Strikethrough', Strikethrough, 'toggleStrike', 'strike cross out');
  format('Highlight', Highlighter, 'toggleHighlight', 'mark', 'Ctrl+Shift+H');
  format('Inline code', CodeXml, 'toggleCode', 'monospaced');
  format('Superscript', Superscript, 'toggleSuperscript', 'power');
  format('Subscript', Subscript, 'toggleSubscript', 'index');
  for (const [kind, name, keys] of effectList) add('Text effects', name, Type,
    () => e.chain().focus().toggleMark('effect', { kind }).run(), keys + ' effect style', '', );
  add('Text effects', 'Remove text effects', Eraser, () => e.chain().focus().unsetMark('effect').run(), 'clear effects reset');
  add('Formatting', 'Link', Link2, () => active('[aria-label="Link"]'), 'url hyperlink', 'Ctrl+K');
  add('Formatting', 'Remove link', Link2Off, command('unsetLink'), 'unlink');
  add('Formatting', 'Remove formatting', Eraser, () => e.chain().unsetAllMarks().clearNodes().run(), 'plain clear styles reset');
  for (const [name, Icon] of align) add('Alignment', 'Align ' + name.toLowerCase(), Icon, command('setTextAlign',name.toLowerCase()), name);
  add('Alignment', 'Indent', IndentIncrease, () => indent(e,1), 'nest', 'Tab');
  add('Alignment', 'Outdent', IndentDecrease, () => indent(e,-1), 'unindent', 'Shift+Tab');
  for (const [name, family] of Object.entries(fonts)) {
    add('Fonts', name + ' font', CaseSensitive, () => {
      if (!e.state.selection.empty) return family ? e.commands.setFontFamily(family) : e.commands.unsetFontFamily();
      edit({ font:name });
    }, 'typeface '+name+(name==='Mono'?' monospace':''));
  }
  for (const size of [12,14,16,18,20,24,28,32,40,48]) add('Font size', size+' px', Type, command('setFontSize',size+'px'), 'font size '+size);
  add('Font size', 'Default size', Type, command('unsetFontSize'), 'reset font size');
  for (const bg of [false,true]) {
    for (const tone of ['Default', ...colors]) {
      const color = tone === 'Default' ? null : tone.toLowerCase();
      add(bg ? 'Background color' : 'Text color', tone + (bg?' background':' text'), bg ? PaintBucket : Palette,
        () => setColor(e, color, bg, e.state.selection.empty), tone + (bg?' highlight background':' color'), '',
        color && 'var(--'+(bg?'bg':'fg')+'-'+color+')');
    }
  }
  add('Writing', 'Focus view (full screen)', Maximize2, () => tool('zen'), 'zen distraction free full screen fullscreen focus view');
  add('Writing', 'Set a word goal…', Target, () => tool('goal'), 'word goal target count');
  add('Writing', 'Start or stop writing timer', Timer, () => tool('timer'), 'timer session pomodoro clock');
  add('Writing', 'Assistant (AI agent)…', Bot, () => openAssistant(), 'assistant ai agent chat acp claude gemini codex');
  add('Writing', 'Version history…', History, () => tool('history'), 'versions history restore undo earlier snapshots');
  add('Writing', 'Select this block (Esc)', GripVertical, () => e.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), 'select block escape');
  if (go) for (const d of docs || []) if (d.id !== doc.id) add('Go to draft', label(d), d.tex ? CodeXml : FileText, () => go(d), 'open jump switch draft ' + label(d));
  add('Page layout', doc.small ? 'Normal text size' : 'Small text', CaseSensitive, () => edit({small:!doc.small}), 'small text');
  add('Page layout', doc.wide ? 'Standard width' : 'Full width', Maximize2, () => edit({wide:!doc.wide}), 'wide full width');
  add('Page layout', 'Focus mode', Type, () => edit({focus:!doc.focus}), 'focus dim paragraph concentrate', doc.focus?'On':'Off');
  add('Page layout', 'Typewriter scrolling', Type, () => edit({typewriter:!doc.typewriter}), 'typewriter center cursor', doc.typewriter?'On':'Off');
  add('Page layout', 'Line spacing: ' + (doc.lines === 'compact' ? 'Compact' : doc.lines === 'relaxed' ? 'Relaxed' : 'Normal'), AlignLeft,
    () => edit({lines: doc.lines === 'compact' ? 'relaxed' : doc.lines === 'relaxed' ? '' : 'compact'}), 'line height spacing leading');
  add('Page layout', 'Breadcrumb', BetweenHorizontalStart, () => edit({breadcrumb:!doc.breadcrumb}), 'page path', doc.breadcrumb?'On':'');
  add('Editing', 'Fix all typos', SpellCheck, () => e.view.dom.dispatchEvent(new CustomEvent('fix-typos')), 'typos spelling autocorrect fix all');
  add('Editing', autofill ? 'Turn off autofill' : 'Turn on autofill', NotebookPen, () => {
    let on = true;
    try { on = localStorage.getItem('slop.autofill') === '0'; localStorage.setItem('slop.autofill', on ? '1' : '0'); } catch {}
    document.dispatchEvent(new CustomEvent('slop-autofill', { detail: on }));
    notice(on ? 'Autofill on. Pause and press Tab to accept.' : 'Autofill off');
  }, 'autocomplete completion ghost text tab suggest inline', autofill ? 'On' : 'Off');
  add('Editing', 'Review plain language (F8)', Lightbulb, () => document.dispatchEvent(new CustomEvent('review-writing')), 'grammar style proofread human plain english review cliche');
  add('Editing', 'Fix all grammar', Lightbulb, () => document.dispatchEvent(new CustomEvent('fix-writing')), 'grammar proofread fix all');
  add('Page layout', 'Show corrected spelling (Geist Auto)', CaseSensitive, () => {
    const w = document.querySelector('.workspace');
    const on = !w.hasAttribute('data-autofont');
    w.toggleAttribute('data-autofont', on);
    try { localStorage.setItem('slop.autofont', on ? '1' : '0'); } catch {}
  }, 'geist auto font typos display visual', document.querySelector('.workspace')?.hasAttribute('data-autofont') ? 'On' : 'Off');
  add('Page layout', 'Spell check', SpellCheck, () => edit({spell:doc.spell === false}), 'spellcheck',doc.spell !== false?'On':'Off');
  add('Page layout', 'Plain-language check', Lightbulb, () => edit({proof:doc.proof === false}), 'grammar style proofread human plain english cliche', doc.proof !== false?'On':'Off');
  for (const [name, icon, action, hint] of [
    ['Duplicate', Copy,'duplicate','Ctrl+D'], ['Move up',MoveUp,'up'], ['Move down',MoveDown,'down'],
    ['Insert above',ArrowUp,'above'], ['Insert below',ArrowDown,'below'], ['Delete block',Trash2,'delete'],
  ]) add('Block actions', name, icon, () => blockAction(e,action), 'block '+name, hint);
  for (const open of [true,false]) add('Block actions', open?'Expand all toggles':'Collapse all toggles', ChevronsUpDown, () => {
    const tr = e.state.tr;
    e.state.doc.descendants((n,pos) => { if (n.type.name==='details') tr.setNodeMarkup(pos,null,{...n.attrs,open}); });
    e.view.dispatch(tr);
  });
  add('Editing','AI agents', Search, () => window.dispatchEvent(new CustomEvent('open-agents')), 'agents mcp claude codex chatgpt connect ai acp');
  add('Editing','Find and replace', Search, () => active('[aria-label="Find and replace"]'), 'search', 'Ctrl+F');
  add('Editing','Word count', TextCursorInput, () => {
    const {from,to,empty}=e.state.selection;
    const text=empty?e.getText():e.state.doc.textBetween(from,to,' ');
    notice((text.match(/\S+/g)?.length||0)+' words, '+text.length+' characters');
  },'characters count');
  return items;
}

const normalize = (s) => s.toLowerCase().replace(/[\s-]+/g,'');
function matchScore(item, query) {
  const name = normalize(item.name);
  const keys = item.keys.toLowerCase().split(' ');
  if (!query) return 1;
  if (/^col(u(m(n(s)?)?)?)?$/.test(query) && item.group !== 'Table') return item.group==='Columns' ? 12 : 0;
  if (query==='ta' && name==='table') return 12;
  if (query==='list' && name==='bulletedlist') return 12;
  if (query==='sub' && name==='page') return 12;
  if (query==='code' && name==='codeblock') return 12;
  if (query==='toggle' && name==='togglelist') return 12;
  if (query==='color' && ['Text color','Background color'].includes(item.group)) return 12;
  if (query==='font' && item.group==='Fonts') return 12;
  if (name === query || keys.includes(query) && ['eq','math','latex','h1','h2','h3','h4','h5','h6','todo','subpage','toc','hr','plain','ul','ol'].includes(query)) return 10;
  if (name.startsWith(query)) return 8;
  if (item.name.toLowerCase().split(' ').some((word) => word.startsWith(query))) return 7;
  if (keys.some((k)=> k.startsWith(query))) return 6;
  return name.includes(query) || normalize(item.keys).includes(query) ? 3 : 0;
}

// Hover a 10 x 10 grid to pick a table size; more columns and rows can be added by hand afterwards.
function TableGrid({ add }) {
  const [hover, setHover] = useState([0, 0]);
  return <div className="table-grid" onMouseLeave={()=>setHover([0,0])} onMouseDown={(ev)=>ev.preventDefault()}>
    <div className="table-grid-cells" role="grid" aria-label="Table size">
      {Array.from({length:100},(_,k)=>{
        const r=Math.floor(k/10)+1, c=(k%10)+1;
        return <button key={k} type="button" tabIndex={-1} aria-label={r+' by '+c+' table'} data-on={r<=hover[0]&&c<=hover[1]}
          onMouseEnter={()=>setHover([r,c])} onClick={()=>add(r,c)} />;
      })}
    </div>
    <span>{hover[0] ? hover[0]+' × '+hover[1]+' table' : 'Pick a table size'}</span>
  </div>;
}

function CommandMenu({ menu, items, index, setIndex, choose, input, setMenu, editor, quick = [], addTable }) {
  const panel = useRef(null);
  const list = useRef(null);
  useLayoutEffect(() => {
    const position = () => {
      const el = panel.current;
      if (!el || editor.isDestroyed) return;
      const rect = editor.view.coordsAtPos(Math.min(menu.from,editor.state.doc.content.size));
      const below = innerHeight - rect.bottom - 20;
      const above = rect.top - 18;
      const down = below >= 270 || below >= above;
      el.style.maxHeight = Math.min(el.querySelector('.insert-block') ? 620 : 400, Math.max(138, down ? below : above)) + 'px';
      el.style.left = Math.max(9, Math.min(rect.left - 5, innerWidth - el.offsetWidth - 10)) + 'px';
      el.style.top = Math.max(8, down ? rect.bottom+6 : rect.top-6-el.offsetHeight) + 'px';
    };
    position();
    const paper = document.querySelector('.paper');
    paper?.addEventListener('scroll', position);
    window.addEventListener('resize', position);
    return () => {
      paper?.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
    };
  }, [menu, editor, items.length]);
  useLayoutEffect(() => {
    const active = list.current?.querySelector('[data-highlight=true]');
    if (!active) return;
    if (!index) list.current.scrollTop = 0;
    else {
      const rect=active.getBoundingClientRect();
      const visible=list.current.getBoundingClientRect();
      if (rect.bottom>visible.bottom) list.current.scrollTop+=rect.bottom-visible.bottom+4;
      if (rect.top<visible.top) list.current.scrollTop-=visible.top-rect.top+4;
    }
  }, [index,menu.query]);
  return (
    <div className="commands" ref={panel} aria-label="Formatting commands" role="region">
      {menu.manual && <label><Search /><input ref={input} aria-label="Filter commands" placeholder={menu.block?'Search actions…':'Find a command'}
        autoFocus value={menu.query} onChange={(ev) => { setMenu({...menu,query:ev.target.value});setIndex(0); }} /></label>}
      {menu.block && menu.view && !menu.query && <button type="button" className="menu-back" onMouseDown={(ev)=>ev.preventDefault()}
        onClick={()=>{setMenu({...menu,view:''});setIndex(0);}}><ArrowLeft />{menu.view==='turn'?'Turn into':'Color'}</button>}
      <div className="results" ref={list}>
        {!items.length && <p>No matching commands</p>}
        {items.map((item, i) => {
          const { name, group, icon: Icon, swatch, hint } = item;
          return <div key={group+name}>
            {(!i || items[i-1].group !== group) && (group ? (menu.view ? null : <h3>{group}</h3>) : <hr />)}
            <button type="button" data-highlight={i===index} aria-label={name} tabIndex={-1}
              onMouseMove={() => { if(index!==i) setIndex(i); }}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(item)}>
              {swatch ? <i style={{background:swatch}} /> : name==='5 columns' ?
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="1" y="4" width="22" height="16" rx="2"/><path d="M5.4 4v16M9.8 4v16M14.2 4v16M18.6 4v16"/></svg> : <Icon />}
              {name}{item.drill ? <ChevronRight className="drill" /> : hint && <kbd>{hint}</kbd>}
            </button>
          </div>;
        })}
      </div>
      {menu.block && !menu.query && !menu.view && menu.empty && <div className="insert-block">
        <h3>Add to this block</h3>
        <TableGrid add={addTable} />
        <div className="quick-blocks">
          {quick.map((item)=><button key={item.name} type="button" onMouseDown={(ev)=>ev.preventDefault()} onClick={()=>choose(item)}>
            <item.icon />{item.name}</button>)}
        </div>
      </div>}
      {menu.block && !menu.query && !menu.view && menu.stats && <footer className="block-stats">{menu.stats}</footer>}
    </div>
  );
}

function Picker({ value, close }) {
  const dialog=useRef(null);
  const [search,setSearch]=useState('');
  useEffect(() => {
    const el=dialog.current;
    el.showModal();
    return () => el.close();
  },[]);
  const pages=value.title==='Link to page';
  return <dialog className="organize" ref={dialog} onCancel={close} onClick={(e)=>{if(e.target===dialog.current)close()}}>
    <div>
      <header><h2>{value.title}</h2><button className="icon" onClick={close} aria-label="Close">×</button></header>
      {pages && <input autoFocus placeholder="Search pages" value={search} onChange={(e)=>setSearch(e.target.value)} />}
      {!value.options.length && <p>Create another page to link to it.</p>}
      <div className={pages?'link-options':'emoji-options'}>
        {value.options.map(([name, run],i) => name.toLowerCase().includes(search.toLowerCase()) &&
          <button key={i} onClick={()=>{close();run();}}>{pages && <FileText/>}{name}</button>)}
      </div>
    </div>
  </dialog>;
}

function SelectionTools({ editor, hidden, children }) {
  const [position, setPosition] = useState(null);
  useEffect(() => {
    const dom = editor.view.dom;
    let frame;
    function sync() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount || selection.isCollapsed || !dom.contains(selection.anchorNode)
          || !dom.contains(selection.focusNode) || editor.state.selection.$anchorCell
          || editor.state.selection.node || editor.isActive('codeBlock')) return setPosition(null);
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        const paper = dom.closest('.paper').getBoundingClientRect();
        if (rect.bottom < paper.top || rect.top > paper.bottom) return setPosition(null);
        const left = Math.min(innerWidth - 142, Math.max(142, rect.left + rect.width / 2));
        setPosition({ left, top: rect.top > 60 ? rect.top - 54 : rect.bottom + 8 });
      });
    }
    const paper = dom.closest('.paper');
    document.addEventListener('selectionchange', sync);
    paper?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', sync);
      paper?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [editor]);
  return !hidden && position && <div className="selection-tools" style={position}>{children}</div>;
}

export default function Commands(props) {
  const {editor:e, doc, notice} = props;
  const [menu,setMenu]=useState(null);
  const [index,setIndex]=useState(0);
  const [,setTick]=useState(0);
  const [dialog,setDialog]=useState(null);
  const input=useRef(null);
  const hover=useRef(-1);
  const dragging=useRef(false);
  useEffect(()=>{
    // Keep the grip available anywhere along a line, and let it linger for a second after the pointer leaves.
    const dom=e.view.dom, region=dom.closest('.workspace')||document.body;
    let timer=null;
    const hide=()=>{ if (!dragging.current && !e.isDestroyed) e.view.dispatch(e.state.tr.setMeta('hideDragHandle',true)); };
    const settle=()=>{ clearTimeout(timer); timer=setTimeout(hide,1000); };
    function move(ev){
      const over=ev.target;
      if (!(over instanceof Element)) return;
      if (over.closest('.block-grip')) { clearTimeout(timer); return; }
      if (dom.contains(over)) { clearTimeout(timer); return; }
      const box=dom.getBoundingClientRect();
      if (region.contains(over) && ev.clientY>=box.top && ev.clientY<=box.bottom && !over.closest('.toolbar,.commands,.selection-tools,.menu,header,.library,.organize,dialog,.formula,.find')) {
        clearTimeout(timer);
        dom.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:Math.min(Math.max(ev.clientX,box.left+8),box.right-8),clientY:ev.clientY}));
      } else settle();
    }
    function leave(ev){
      if (ev.relatedTarget instanceof Element && ev.relatedTarget.closest('.block-grip')) return;
      ev.stopImmediatePropagation();
      settle();
    }
    document.addEventListener('mousemove',move);
    dom.addEventListener('mouseleave',leave,true);
    return ()=>{ clearTimeout(timer); document.removeEventListener('mousemove',move); dom.removeEventListener('mouseleave',leave,true); };
  },[e]);
  const picker=(title,options)=>setDialog({title,options});
  const state = useEditorState({editor:e,selector:({editor})=>({
    table:editor.isActive('table'), columns:editor.isActive('columns'), code:editor.isActive('codeBlock'),
    callout:editor.isActive('callout'), language:editor.getAttributes('codeBlock').language,
    merge:editor.isActive('table') && editor.can().mergeCells(),
    split:editor.isActive('table') && editor.can().splitCell(),
    count:ancestor(editor,'columns')?.node.childCount,
  })});


  function manual(filter="") {
    const {from,to}=e.state.selection;
    setIndex(0);
    setMenu({from,to,manual:true,query:typeof filter==='string'?filter:''});
  }

  useEffect(()=>{
    const dom=e.view.dom;
    function refresh({ transaction }) {
      if (!transaction.docChanged && !transaction.selectionSet) return;
      if (!e.isFocused) return;
      const { $from, from, empty }=e.state.selection;
      if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code || e.isActive('code')) {
        setMenu(null);
        return;
      }
      const text=$from.parent.textBetween(0,$from.parentOffset,'','\ufffc');
      const match=/(?:^|\s)\/([\p{L}\p{N} #+-]{0,50})$/u.exec(text);
      setIndex(0);
      setMenu(match ? {from:from-match[1].length-1,to:from,query:match[1]} : null);
    }
    function key(event) {
      if (event.isComposing) return;
      const mod=event.ctrlKey||event.metaKey;
      const letter=event.key.toLowerCase();
      if (event.key==='Tab' && !mod && !e.isActive('table') && !e.isActive('listItem') &&
          !e.isActive('taskItem') && !e.isActive('codeBlock') && !e.isActive('columns') &&
          !e.state.selection.$from.parent.textContent.trim().startsWith('/')) {
        event.preventDefault(); event.stopPropagation();
        indent(e,event.shiftKey ? -1 : 1);
      } else if (letter==='/' && (mod || !e.state.selection.empty)) {
        event.preventDefault(); event.stopPropagation(); manual();
      } else if (mod && letter==='d') {
        event.preventDefault(); event.stopPropagation(); blockAction(e,'duplicate');
      } else if (mod && letter==='k') {
        event.preventDefault(); event.stopPropagation(); document.querySelector('.toolbar [aria-label="Link"]')?.click();
      } else if (mod && event.shiftKey && ['ArrowUp','ArrowDown'].includes(event.key)) {
        event.preventDefault();event.stopPropagation();blockAction(e,event.key==='ArrowUp'?'up':'down');
      }
    }
    function extend(event) { tableAction(e,event.detail==='row'?'addRowAfter':'addColumnAfter'); }
    function click(event) {
      const link=event.target.closest('a[href^="#page-"]');
      if (link) {
        event.preventDefault();
        dom.dispatchEvent(new CustomEvent('open-page',{detail:link.getAttribute('href').slice(6)}));
      }
    }
    dom.addEventListener('all-commands',manual);
    dom.addEventListener('keydown',key,true);
    dom.addEventListener('extend-table',extend);
    dom.addEventListener('click',click);
    e.on('transaction',refresh);
    return ()=>{
      dom.removeEventListener('all-commands',manual);
      dom.removeEventListener('keydown',key,true);
      dom.removeEventListener('extend-table',extend);
      dom.removeEventListener('click',click);
      e.off('transaction',refresh);
    };
  },[e]);

  const everything=menu ? commandList(props,picker) : [];
  let items=[];
  if (menu && menu.block && !menu.query) {
    const act=(n,group,hint)=>{const i=everything.find((x)=>x.group==='Block actions'&&x.name===n);return i&&{...i,group,hint:hint??i.hint};};
    if (menu.view==='turn') items=everything.filter((i)=>i.group==='Basic blocks'&&!['Page','Divider','Table'].includes(i.name)).map((i)=>({...i,group:'Turn into'}));
    else if (menu.view==='color') items=everything.filter((i)=>/ color$/.test(i.group)||/color$/.test(i.group));
    else items=[
      {group:menu.label,name:'Turn into',icon:Rows3,drill:'turn',keys:'',hint:''},
      {group:menu.label,name:'Color',icon:Palette,drill:'color',keys:'',hint:''},
      act('Duplicate','','Ctrl+D'),act('Move up','','Ctrl+⇧+↑'),act('Move down','','Ctrl+⇧+↓'),act('Insert below',''),act('Delete block','','Del'),
    ].filter(Boolean).map((i)=>i.name==='Delete block'?{...i,name:'Delete'}:i);
  } else if (menu) items=everything
    .map((item)=>({...item,score:matchScore(item,normalize(menu.query))}))
    .filter((item)=>item.score).sort((a,b)=>b.score-a.score);
  function choose(item) {
    if (!item || !menu) return;
    if (item.drill) { setMenu({...menu,view:item.drill,query:''}); setIndex(0); return; }
    if (item.group==='Page layout') {
      // On/off switches keep the menu open so several can be flipped in a row.
      const query=menu.query;
      if (!menu.manual) e.commands.deleteRange({from:menu.from,to:menu.to});
      e.view.focus();
      item.run();
      const {from,to}=e.state.selection;
      setMenu({from,to,manual:true,query});
      setTick((n)=>n+1);
      return;
    }
    setMenu(null);
    if (!menu.manual) e.commands.deleteRange({from:menu.from,to:menu.to});
    e.view.focus();
    item.run();
  }
  useEffect(()=>{
    if (!menu) return;
    function key(event) {
      if (event.isComposing || ![e.view.dom,input.current].includes(event.target)) return;
      const k=event.key;
      if (!['ArrowDown','ArrowUp','Escape','Enter','Tab'].includes(k)) return;
      if (!items.length && k!=='Escape') { setMenu(null);return; }
      event.preventDefault();event.stopPropagation();
      if (k==='Escape') { if (menu.view) { setMenu({...menu,view:''}); setIndex(0); } else {setMenu(null);e.view.focus();} }
      else if (k==='Enter'||k==='Tab') choose(items[index]);
      else setIndex((index+(k==='ArrowDown'?1:-1)+items.length)%items.length);
    }
    function dismiss(event) { if (!event.target.closest('.commands')) setMenu(null); }
    document.addEventListener('keydown',key,true);
    document.addEventListener('pointerdown',dismiss);
    return ()=>{
      document.removeEventListener('keydown',key,true);
      document.removeEventListener('pointerdown',dismiss);
    };
  },[menu,index,items]);

  const prevent=(ev)=>{if(ev.target.closest('button'))ev.preventDefault();};
  const iconButton=([name, Icon, run, disabled])=>(
    <button key={name} title={name} aria-label={name} onClick={run} disabled={disabled}><Icon /></button>
  );
  return <>
    <DragHandle editor={e} className="block-grip"
      onElementDragStart={()=>{ dragging.current=true; setTimeout(()=>{
        const {from,to}=e.state.selection;
        e.view.dispatch(e.state.tr.setMeta(sheenKey,{from,to}));
      },0); }}
      onElementDragEnd={()=>{ dragging.current=false; e.view.dispatch(e.state.tr.setMeta(sheenKey,null)); }}
      onNodeChange={({pos})=>{
        hover.current=pos;
        // Centre the grip beside a block equation instead of leaving it at the top edge.
        requestAnimationFrame(()=>{
          const btn=document.querySelector('.block-grip button');
          const dom=pos>=0 ? e.view.nodeDOM(pos) : null;
          const eq=dom?.querySelector?.(':scope > .equation.display');
          if (btn) btn.style.marginTop=eq && dom.offsetHeight>30 ? Math.round((dom.offsetHeight-26)/2)+'px' : '';
        });
      }}>
      <button aria-label="Add block below" title="Click to add a block below, Alt-click to add above" onClick={(ev)=>{
        const pos=hover.current, node=pos>=0 ? e.state.doc.nodeAt(pos) : null;
        if (!node) return;
        if (ev.altKey) { e.chain().focus().insertContentAt(pos,{type:'paragraph'}).setTextSelection(pos+1).run(); manual(); return; }
        const end=pos+node.nodeSize;
        e.chain().focus().insertContentAt(end,{type:'paragraph'}).setTextSelection(end+1).run();
        manual();
      }}><Plus /></button>
      <button aria-label="Block actions" title="Drag to move or click for commands"
        onMouseEnter={()=>{
          const pos=hover.current, node=pos>=0 ? e.state.doc.nodeAt(pos) : null;
          if (node && !sheenKey.getState(e.state)?.pinned) e.view.dispatch(e.state.tr.setMeta(sheenKey,{from:pos,to:pos+node.nodeSize,hover:true}));
        }}
        onMouseLeave={()=>{ if (!dragging.current && !sheenKey.getState(e.state)?.pinned) e.view.dispatch(e.state.tr.setMeta(sheenKey,null)); }}
        onClick={()=>{
        e.view.focus();
        const pos=hover.current;
        if (pos==null||pos<0) return;
        const node=e.state.doc.nodeAt(pos);
        if (!node) return;
        if (node.isAtom) e.commands.setNodeSelection(pos);
        else e.commands.setTextSelection(pos+1);
        const {from,to}=e.state.selection;
        const names={paragraph:'Text',heading:'Heading '+(node.attrs.level||''),bulletList:'Bulleted list',orderedList:'Numbered list',taskList:'To-do list',blockquote:'Quote',codeBlock:'Code',table:'Table',details:'Toggle list',callout:'Callout',columns:'Columns',horizontalRule:'Divider'};
        const text=node.textContent;
        setIndex(0);
        setMenu({from,to,manual:true,block:true,query:'',view:'',label:(names[node.type.name]||'Block').trim(),
          stats:text.trim()?(text.match(/\S+/g)?.length||0)+' '+((text.match(/\S+/g)?.length||0)===1?'word':'words')+', '+text.length+' characters':'Empty block',empty:node.type.name==='paragraph'&&!text.trim()});
        e.view.dispatch(e.state.tr.setMeta(sheenKey,{from:pos,to:pos+node.nodeSize,pinned:true}));
      }}><GripVertical /></button>
    </DragHandle>
    <SelectionTools editor={e} hidden={!!menu || !!dialog}>
      <div onMouseDown={prevent}>
        {[
          ['Bold',Bold,'toggleBold'], ['Italic',Italic,'toggleItalic'], ['Underline',Underline,'toggleUnderline'],
          ['Strike',Strikethrough,'toggleStrike'], ['Highlight',Highlighter,'toggleHighlight'], ['Inline code',CodeXml,'toggleCode'],
        ].map(([name,Icon,command])=>iconButton(['Selection '+name,Icon,()=>e.chain().focus()[command]().run()]))}
        {iconButton(['Selection colors and styles',Palette,()=>manual('color')])}
      </div>
    </SelectionTools>
    {menu && <CommandMenu {...{menu,items,index,setIndex,choose,input,setMenu,editor:e}}
      quick={menu.empty ? ['Equation','Heading 1','To-do list','Bulleted list','Numbered list','Quote','Toggle list','Divider'].map((n)=>everything.find((i)=>i.group==='Basic blocks'&&i.name===n)).filter(Boolean) : []}
      addTable={(rows,cols)=>{ setMenu(null); e.chain().focus().insertTable({rows,cols,withHeaderRow:false}).run(); }} />}
    {dialog && <Picker value={dialog} close={()=>{setDialog(null);e.view.focus();}} />}
    {state.table && <div role="group" aria-label="Table tools" className="block-tools" onMouseDown={prevent}>
      {tableCommands.map(([name,Icon,action],i)=>i<10 ?
        iconButton([name,Icon,()=>tableAction(e,action),action==='mergeCells'?!state.merge:action==='splitCell'?!state.split:false]) : null)}
      <Select label="Table actions" value="" placeholder="More"
        options={tableCommands.slice(10).map(([name,,action])=>({value:action,label:name}))}
        onChange={(v)=>tableAction(e,v)} />
      <Select label="Cell color" value="" placeholder="Cell color"
        options={['Default',...colors].map((color)=>({value:color.toLowerCase(),label:color}))}
        onChange={(v)=>setColor(e,v||null,true,true)} />
    </div>}
    {state.columns && <div className="block-tools" role="group" aria-label="Column tools" onMouseDown={prevent}>
      <span>{state.count} columns</span>
      {columnCommands.map(([name,Icon,action])=>iconButton([name,Icon,()=>changeColumns(e,action),action==='add'&&state.count>=5]))}
    </div>}
    {state.callout && <div className="block-tools" onMouseDown={prevent}>
      <button onClick={()=>picker('Callout icon',emoji.map((icon)=>[icon,()=>e.commands.updateAttributes('callout',{icon})]))}><Smile />Change icon</button>
      <button onClick={()=>e.chain().focus().lift('callout').run()}>Remove callout</button>
    </div>}
    {state.code && <div className="block-tools" onMouseDown={prevent}>
      <Select label="Code language" value={state.language||''}
        options={[{value:'',label:'Plain text'},...languages.map((lang)=>({value:lang,label:lang}))]}
        onChange={(v)=>e.chain().focus().updateAttributes('codeBlock',{language:v||null}).run()} />
      <button onClick={async()=>{
        try {await navigator.clipboard.writeText(e.state.selection.$from.parent.textContent);notice('Code copied');}
        catch {notice('Couldn’t access clipboard');}
      }}><Copy />Copy code</button>
      <button onClick={()=>props.edit({nowrap:!doc.nowrap})} aria-pressed={!doc.nowrap}><WrapText/>Wrap code</button>
      <button onClick={()=>e.chain().focus().toggleCodeBlock().run()}>Turn into text</button>
    </div>}
  </>;
}
