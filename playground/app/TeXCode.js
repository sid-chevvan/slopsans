'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorState, Annotation, Compartment } from '@codemirror/state';
import {
  EditorView, hoverTooltip, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter,
  drawSelection, dropCursor, highlightSpecialChars, placeholder,
} from '@codemirror/view';
import katex from 'katex';
import { docForCommand, docForEnv, docForPackage, docForClass, docDom } from './TeXDocs';
import { computeProblems } from './TeXLint';
import { askConfirm, reportProblem } from './Problem';
import { undo, redo, defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import {
  StreamLanguage, syntaxHighlighting, HighlightStyle, bracketMatching, foldGutter, foldKeymap,
  foldService, indentOnInput, codeFolding,
} from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import {
  autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippetCompletion, startCompletion,
} from '@codemirror/autocomplete';
import { openSearchPanel, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { linter, lintGutter, lintKeymap } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import { TextSelection } from '@tiptap/pm/state';

const remote = Annotation.define();

/* ---------- vocabulary ---------- */

import { greek, operators, symbols, mathCmds, textCmds, environments, packages, classes } from './TeXVocab';

function snippets() {
  const s = (label, detail, template) => snippetCompletion(template, { label, detail, type: 'keyword', boost: 3 });
  return [
    s('figure', 'figure environment', '\\begin{figure}[${htbp}]\n\t\\centering\n\t\\includegraphics[width=${0.8}\\linewidth]{${file}}\n\t\\caption{${caption}}\n\t\\label{fig:${label}}\n\\end{figure}'),
    s('table', 'table with booktabs', '\\begin{table}[${htbp}]\n\t\\centering\n\t\\caption{${caption}}\n\t\\label{tab:${label}}\n\t\\begin{tabular}{${lcc}}\n\t\t\\toprule\n\t\t${A} & ${B} & ${C} \\\\\n\t\t\\midrule\n\t\t${1} & ${2} & ${3} \\\\\n\t\t\\bottomrule\n\t\\end{tabular}\n\\end{table}'),
    s('align', 'aligned equations', '\\begin{align}\n\t${a} &= ${b} \\\\\n\t&= ${c}\n\\end{align}'),
    s('equation', 'numbered equation', '\\begin{equation}\n\t${}\n\t\\label{eq:${label}}\n\\end{equation}'),
    s('cases', 'piecewise function', '\\begin{cases}\n\t${x} & \\text{if } ${cond} \\\\\n\t${y} & \\text{otherwise}\n\\end{cases}'),
    s('pmatrix', 'matrix', '\\begin{pmatrix}\n\t${a} & ${b} \\\\\n\t${c} & ${d}\n\\end{pmatrix}'),
    s('theorem', 'theorem + proof', '\\begin{theorem}[${name}]\n\t${statement}\n\\end{theorem}\n\\begin{proof}\n\t${proof}\n\\end{proof}'),
    s('itemize', 'bullet list', '\\begin{itemize}\n\t\\item ${}\n\\end{itemize}'),
    s('enumerate', 'numbered list', '\\begin{enumerate}\n\t\\item ${}\n\\end{enumerate}'),
    s('tikzpicture', 'TikZ drawing', '\\begin{tikzpicture}\n\t\\draw[thick, ->] (0,0) -- (${2},${1});\n\t\\node at (${1},${1}) {${label}};\n\\end{tikzpicture}'),
    s('pgfplot', 'pgfplots axis', '\\begin{tikzpicture}\n\t\\begin{axis}[xlabel={${x}}, ylabel={${y}}, grid=major]\n\t\t\\addplot[domain=${-3}:${3}, samples=100, thick] {${x^2}};\n\t\\end{axis}\n\\end{tikzpicture}'),
    s('algorithm', 'algorithmic pseudocode', '\\begin{algorithm}\n\t\\caption{${title}}\n\t\\label{alg:${label}}\n\t\\begin{algorithmic}[1]\n\t\t\\Require ${input}\n\t\t\\Ensure ${output}\n\t\t\\For{${i = 1}\\dots${n}}\n\t\t\t\\State ${step}\n\t\t\\EndFor\n\t\t\\State \\Return ${result}\n\t\\end{algorithmic}\n\\end{algorithm}'),
    s('frame', 'beamer frame', '\\begin{frame}{${title}}\n\t${content}\n\\end{frame}'),
    s('minipage', 'side-by-side figures', '\\begin{minipage}{${0.48}\\linewidth}\n\t${}\n\\end{minipage}\\hfill\n\\begin{minipage}{${0.48}\\linewidth}\n\t${}\n\\end{minipage}'),
    s('lstlisting', 'code listing', '\\begin{lstlisting}[language=${Python}, caption={${caption}}]\n${code}\n\\end{lstlisting}'),
    s('subfigure', 'sub-figures', '\\begin{figure}\n\t\\centering\n\t\\begin{subfigure}{0.48\\linewidth}\n\t\t\\includegraphics[width=\\linewidth]{${a}}\n\t\t\\caption{${A}}\n\t\\end{subfigure}\n\t\\hfill\n\t\\begin{subfigure}{0.48\\linewidth}\n\t\t\\includegraphics[width=\\linewidth]{${b}}\n\t\t\\caption{${B}}\n\t\\end{subfigure}\n\t\\caption{${caption}}\n\\end{figure}'),
    s('bibentry', 'thebibliography item', '\\begin{thebibliography}{99}\n\t\\bibitem{${key}} ${Author}, \\textit{${Title}}, ${Journal}, ${2024}.\n\\end{thebibliography}'),
    s('siunitx', 'quantity with unit', '\\qty{${9.81}}{\\meter\\per\\second\\squared}'),
    s('ce', 'chemical equation', '\\ce{${2H2 + O2 -> 2H2O}}'),
    s('integral', 'definite integral', '\\int_{${a}}^{${b}} ${f(x)} \\, \\mathrm{d}${x}'),
    s('sum', 'summation', '\\sum_{${i=1}}^{${n}} ${a_i}'),
    s('limit', 'limit', '\\lim_{${x \\to \\infty}} ${f(x)}'),
    s('deriv', 'derivative', '\\frac{\\mathrm{d}${y}}{\\mathrm{d}${x}}'),
    s('pderiv', 'partial derivative', '\\frac{\\partial ${f}}{\\partial ${x}}'),
  ];
}

export const templates = {
  Article: '\\documentclass[11pt,a4paper]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage[margin=1in]{geometry}\n\\usepackage{hyperref}\n\n\\title{Title}\n\\author{Author}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n\\begin{abstract}\nAbstract.\n\\end{abstract}\n\n\\section{Introduction}\n\n\\end{document}\n',
  'Thesis (book)': '\\documentclass[12pt,a4paper,oneside]{book}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage{graphicx,booktabs}\n\\usepackage[margin=1.25in]{geometry}\n\\usepackage{setspace}\n\\usepackage{hyperref}\n\\onehalfspacing\n\n\\title{Thesis Title}\n\\author{Your Name}\n\\date{\\today}\n\n\\begin{document}\n\\frontmatter\n\\maketitle\n\\tableofcontents\n\\mainmatter\n\\chapter{Introduction}\n\n\\appendix\n\\chapter{Appendix}\n\\backmatter\n\\end{document}\n',
  'Beamer slides': '\\documentclass{beamer}\n\\usetheme{Madrid}\n\\usepackage{amsmath,amssymb}\n\\title{Title}\n\\author{Author}\n\\institute{Institute}\n\\date{\\today}\n\n\\begin{document}\n\\begin{frame}\n\t\\titlepage\n\\end{frame}\n\\begin{frame}{Outline}\n\t\\tableofcontents\n\\end{frame}\n\\section{Intro}\n\\begin{frame}{Motivation}\n\t\\begin{itemize}\n\t\t\\item Point\n\t\\end{itemize}\n\\end{frame}\n\\end{document}\n',
  'IEEE paper': '\\documentclass[conference]{IEEEtran}\n\\usepackage{amsmath,amssymb}\n\\usepackage{graphicx}\n\\usepackage{cite}\n\n\\begin{document}\n\\title{Paper Title}\n\\author{\\IEEEauthorblockN{Author}\n\\IEEEauthorblockA{Affiliation}}\n\\maketitle\n\\begin{abstract}\nAbstract.\n\\end{abstract}\n\\begin{IEEEkeywords}\nkeyword\n\\end{IEEEkeywords}\n\\section{Introduction}\n\n\\end{document}\n',
  'AMS paper (amsart)': '\\documentclass{amsart}\n\\usepackage{amsmath,amssymb}\n\\newtheorem{theorem}{Theorem}[section]\n\\newtheorem{lemma}[theorem]{Lemma}\n\\theoremstyle{definition}\n\\newtheorem{definition}[theorem]{Definition}\n\n\\title{Title}\n\\author{Author}\n\\begin{document}\n\\begin{abstract}\nAbstract.\n\\end{abstract}\n\\maketitle\n\\section{Introduction}\n\n\\end{document}\n',
  Letter: '\\documentclass{letter}\n\\usepackage[margin=1in]{geometry}\n\\signature{Your Name}\n\\address{Your Address}\n\\begin{document}\n\\begin{letter}{Recipient\\\\Address}\n\\opening{Dear Sir or Madam,}\n\nBody.\n\n\\closing{Sincerely,}\n\\end{letter}\n\\end{document}\n',
  'Math homework': '\\documentclass[11pt]{article}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage[margin=1in]{geometry}\n\\newtheorem{theorem}{Theorem}\n\\newtheorem{lemma}{Lemma}\n\\title{Homework}\n\\author{Name}\n\\begin{document}\n\\maketitle\n\\section*{Problem 1}\n\\begin{proof}\n\n\\end{proof}\n\\end{document}\n',
};

const symbolPalette = {
  Greek: ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\varepsilon', '\\zeta', '\\eta', '\\theta', '\\lambda', '\\mu', '\\nu', '\\xi', '\\pi', '\\rho', '\\sigma', '\\tau', '\\phi', '\\varphi', '\\chi', '\\psi', '\\omega', '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Xi', '\\Pi', '\\Sigma', '\\Phi', '\\Psi', '\\Omega'],
  Operators: ['\\pm', '\\mp', '\\times', '\\div', '\\cdot', '\\ast', '\\star', '\\circ', '\\bullet', '\\oplus', '\\otimes', '\\cup', '\\cap', '\\setminus', '\\wedge', '\\vee', '\\neg', '\\sum', '\\prod', '\\int', '\\oint', '\\partial', '\\nabla', '\\infty', '\\sqrt{}', '\\frac{}{}'],
  Relations: ['\\leq', '\\geq', '\\neq', '\\approx', '\\equiv', '\\sim', '\\simeq', '\\cong', '\\propto', '\\ll', '\\gg', '\\in', '\\notin', '\\subset', '\\subseteq', '\\supset', '\\supseteq', '\\perp', '\\parallel', '\\mid'],
  Arrows: ['\\to', '\\leftarrow', '\\leftrightarrow', '\\Rightarrow', '\\Leftarrow', '\\Leftrightarrow', '\\mapsto', '\\implies', '\\iff', '\\uparrow', '\\downarrow', '\\hookrightarrow', '\\rightharpoonup'],
  Logic: ['\\forall', '\\exists', '\\nexists', '\\emptyset', '\\therefore', '\\because', '\\top', '\\bot', '\\vdash', '\\models', '\\land', '\\lor', '\\lnot'],
  Sets: ['\\mathbb{R}', '\\mathbb{N}', '\\mathbb{Z}', '\\mathbb{Q}', '\\mathbb{C}', '\\mathbb{E}', '\\mathbb{P}', '\\mathcal{L}', '\\mathcal{O}', '\\mathcal{H}', '\\mathfrak{g}', '\\mathbf{x}', '\\mathrm{d}'],
  Accents: ['\\hat{}', '\\tilde{}', '\\bar{}', '\\vec{}', '\\dot{}', '\\ddot{}', '\\overline{}', '\\underline{}', '\\widehat{}', '\\widetilde{}', '\\overbrace{}', '\\underbrace{}'],
  Dots: ['\\ldots', '\\cdots', '\\vdots', '\\ddots', '\\langle', '\\rangle', '\\lceil', '\\rceil', '\\lfloor', '\\rfloor', '\\|'],
};

const wrapPairs = [
  ['Bold', 'B', '\\textbf{', '}'],
  ['Italic', 'I', '\\textit{', '}'],
  ['Underline', 'U', '\\underline{', '}'],
  ['Monospace', 'T', '\\texttt{', '}'],
  ['Emphasis', 'E', '\\emph{', '}'],
  ['Inline math', '$', '$', '$'],
  ['Display math', '[ ]', '\\[\n', '\n\\]'],
  ['Superscript', 'x²', '^{', '}'],
  ['Subscript', 'x₂', '_{', '}'],
  ['Fraction', 'a/b', '\\frac{', '}{}'],
  ['Square root', '√', '\\sqrt{', '}'],
];

/* ---------- parsing helpers ---------- */

function stripComments(line) {
  let out = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\') { out += c + (line[i + 1] || ''); i++; continue; }
    if (c === '%') break;
    out += c;
  }
  return out;
}

export function analyse(text) {
  const labels = new Map();
  const cites = new Set();
  const refs = [];
  const bibkeys = new Set();
  const outline = [];
  const lines = text.split('\n');
  const levels = { part: 0, chapter: 0, section: 1, subsection: 2, subsubsection: 3, paragraph: 4 };
  let offset = 0;
  lines.forEach((raw, index) => {
    const line = stripComments(raw);
    let m;
    const lab = /\\label\s*\{([^}]*)\}/g;
    while ((m = lab.exec(line))) {
      const entry = labels.get(m[1]) || [];
      entry.push({ from: offset + m.index, to: offset + m.index + m[0].length, line: index + 1 });
      labels.set(m[1], entry);
    }
    const ref = /\\(?:eqref|ref|pageref|autoref|cref|Cref|vref|nameref)\s*\{([^}]*)\}/g;
    while ((m = ref.exec(line))) {
      const start = offset + m.index + m[0].indexOf('{') + 1;
      let at = start;
      for (const key of m[1].split(',')) {
        const k = key.trim();
        if (k) refs.push({ key: k, from: at + key.indexOf(k), to: at + key.indexOf(k) + k.length });
        at += key.length + 1;
      }
    }
    const cite = /\\(?:cite|citep|citet|citeauthor|citeyear|parencite|textcite|autocite|footcite|nocite|citealp|citealt)\*?(?:\[[^\]]*\]){0,2}\s*\{([^}]*)\}/g;
    while ((m = cite.exec(line))) {
      const start = offset + m.index + m[0].lastIndexOf('{') + 1;
      let at = start;
      for (const key of m[1].split(',')) {
        const k = key.trim();
        if (k && k !== '*') cites.add(JSON.stringify({ key: k, from: at + key.indexOf(k), to: at + key.indexOf(k) + k.length }));
        at += key.length + 1;
      }
    }
    const bibitem = /\\bibitem(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;
    while ((m = bibitem.exec(line))) bibkeys.add(m[1].trim());
    const sec = /\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(line);
    if (sec) outline.push({ level: levels[sec[1]], kind: sec[1], title: sec[2].trim() || '(untitled)', from: offset + sec.index, line: index + 1 });
    offset += raw.length + 1;
  });
  return { labels, cites: [...cites].map((c) => JSON.parse(c)), refs, bibkeys, outline };
}

export function bibKeysFrom(assets, cache) {
  const keys = new Map();
  for (const asset of assets || []) {
    if (!/\.bib$/i.test(asset.name) || !asset.bytes) continue;
    let text = cache.get(asset);
    if (text === undefined) {
      try { text = new TextDecoder().decode(asset.bytes); } catch { text = ''; }
      cache.set(asset, text);
    }
    const re = /@(\w+)\s*\{\s*([^,\s]+)\s*,([^@]*)/g;
    let m;
    while ((m = re.exec(text))) {
      if (/^(string|comment|preamble)$/i.test(m[1])) continue;
      const title = /title\s*=\s*[{"]+([^}"]+)/i.exec(m[3])?.[1]?.replace(/\s+/g, ' ');
      const author = /author\s*=\s*[{"]+([^}"]+)/i.exec(m[3])?.[1]?.split(' and ')[0]?.replace(/\s+/g, ' ');
      keys.set(m[2], [author, title].filter(Boolean).join(' — '));
    }
  }
  return keys;
}

export function texWordCount(text) {
  let body = text.replace(/^\s*%.*$/gm, '');
  const start = body.indexOf('\\begin{document}');
  if (start >= 0) body = body.slice(start + 16);
  body = body.replace(/\\end\{document\}[\s\S]*$/, '')
    .replace(/\\begin\{(equation|align|gather|multline|flalign|eqnarray|displaymath|tikzpicture|lstlisting|verbatim|minted)\*?\}[\s\S]*?\\end\{\1\*?\}/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$\n]*\$|\\\([\s\S]*?\\\)/g, ' ')
    .replace(/\\(?:cite|ref|eqref|label|includegraphics|usepackage|input|include|bibliography|bibliographystyle|cref|Cref)\*?(?:\[[^\]]*\])*\{[^}]*\}/g, ' ')
    .replace(/\\(?:begin|end)\{[^}]*\}/g, ' ')
    .replace(/\\[A-Za-z@]+\*?/g, ' ')
    .replace(/[{}\\&~^_#%]/g, ' ');
  return (body.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
}

/* ---------- CodeMirror configuration ---------- */

const highlight = HighlightStyle.define([
  { tag: t.keyword, class: 'tk-cmd' },
  { tag: t.tagName, class: 'tk-env' },
  { tag: t.atom, class: 'tk-atom' },
  { tag: t.comment, class: 'tk-comment' },
  { tag: [t.bracket, t.brace], class: 'tk-brace' },
  { tag: t.string, class: 'tk-string' },
  { tag: t.number, class: 'tk-number' },
  { tag: t.meta, class: 'tk-meta' },
  { tag: t.variableName, class: 'tk-var' },
  { tag: t.operator, class: 'tk-op' },
  { tag: t.invalid, class: 'tk-error' },
]);

function foldTeX(state, lineStart, lineEnd) {
  const text = state.doc.sliceString(lineStart, lineEnd);
  const levels = ['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph'];
  const sec = /^\s*\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\b/.exec(text);
  if (sec) {
    const level = levels.indexOf(sec[1]);
    const rest = levels.slice(0, level + 1).join('|');
    const stop = new RegExp(`^\\s*\\\\(?:${rest})\\*?\\b|^\\s*\\\\end\\{document\\}|^\\s*\\\\(?:appendix|backmatter)\\b`);
    let end = lineEnd;
    for (let n = state.doc.lineAt(lineStart).number + 1; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      if (stop.test(line.text)) break;
      end = line.to;
    }
    // trim trailing blank lines
    while (end > lineEnd && /^\s*$/.test(state.doc.lineAt(end).text)) end = state.doc.lineAt(end).from - 1;
    return end > lineEnd ? { from: lineEnd, to: end } : null;
  }
  const begin = /^\s*\\begin\{([^}]+)\}/.exec(text);
  if (begin && begin[1] !== 'document') {
    const open = `\\begin{${begin[1]}}`;
    const close = `\\end{${begin[1]}}`;
    let depth = 1;
    for (let n = state.doc.lineAt(lineStart).number + 1; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      const t2 = stripComments(line.text);
      for (let i = t2.indexOf(open); i >= 0; i = t2.indexOf(open, i + 1)) depth++;
      for (let i = t2.indexOf(close); i >= 0; i = t2.indexOf(close, i + 1)) depth--;
      if (depth <= 0) return line.from > lineEnd ? { from: lineEnd, to: line.from - 1 } : null;
    }
  }
  return null;
}

function lintTeX(getCtx) {
  return (view) => {
    const ctx = getCtx();
    const text = view.state.doc.toString();
    return computeProblems(text, { files: ctx.files, bibFiles: ctx.bibFiles })
      .filter((p) => !p.file)
      .map((p) => ({ from: p.from, to: p.to, severity: p.severity, message: p.message }));
  };
}

function completionSource(getCtx) {
  const cmdOptions = () => {
    const out = [];
    const add = (items, type, detail, prefix = '\\') => items.forEach((name) => {
      const empty = name.indexOf('{}');
      const bracket = name.indexOf('[]');
      const base = name.replace(/\[\]|\{\}|<>/g, '');
      const hasArgs = /\{\}|\[\]/.test(name);
      const ref = docForCommand(base);
      out.push({
        label: prefix + base,
        type,
        detail,
        info: ref ? () => docDom(ref, base) : undefined,
        apply: hasArgs
          ? snippetCompletion(prefix + name.replace(/\{\}/g, '{${}}').replace(/\[\]/g, '[${}]').replace(/<>/g, '<${}>'), { label: '' }).apply
          : undefined,
        boost: type === 'function' ? 1 : 0,
        _args: empty + bracket,
      });
    });
    add(greek, 'constant', 'greek');
    add(operators, 'function', 'operator');
    add(symbols, 'constant', 'symbol');
    add(mathCmds, 'function', 'math');
    add(textCmds, 'keyword', 'command');
    return out;
  };
  const cmds = cmdOptions();
  const envs = environments.map((name) => { const d = docForEnv(name); return { label: name, type: 'class', detail: 'environment', info: d ? () => docDom(d, name) : undefined }; });
  const pkgs = packages.map((name) => { const d = docForPackage(name); return { label: name, type: 'namespace', detail: 'package', info: d ? () => docDom(d, name) : undefined }; });
  const cls = classes.map((name) => { const d = docForClass(name); return { label: name, type: 'namespace', detail: 'class', info: d ? () => docDom(d, name) : undefined }; });
  const snips = snippets();
  return (context) => {
    const { state, pos } = context;
    const line = state.doc.lineAt(pos);
    const before = line.text.slice(0, pos - line.from);
    const ctx = getCtx();
    // \begin{ or \end{
    let m = /\\(begin|end)\{([A-Za-z*]*)$/.exec(before);
    if (m) {
      if (m[1] === 'end') {
        const doc = state.doc.sliceString(0, line.from + before.length - m[0].length);
        const open = [];
        const re = /\\(begin|end)\{([^}]*)\}/g;
        let r;
        while ((r = re.exec(doc.replace(/%.*$/gm, '')))) r[1] === 'begin' ? open.push(r[2]) : open.pop();
        const options = open.reverse().map((name, i) => ({ label: name, type: 'class', detail: 'close', boost: 10 - i }));
        return { from: pos - m[2].length, options: options.length ? options : envs, validFor: /^[A-Za-z*]*$/ };
      }
      return {
        from: pos - m[2].length,
        options: envs.map((e) => ({
          ...e,
          apply: (view, completion, from, to) => {
            const hasClose = view.state.doc.sliceString(to, to + 1) === '}';
            const indent = /^\s*/.exec(line.text)[0];
            const insert = e.label + (hasClose ? '' : '}');
            const tail = `\n${indent}\t\n${indent}\\end{${e.label}}`;
            const at = to + (hasClose ? 1 : 0);
            view.dispatch({
              changes: [{ from, to: at, insert: e.label + '}' + tail }],
              selection: { anchor: from + e.label.length + 1 + 1 + indent.length + 1 },
              userEvent: 'input.complete',
            });
            void insert;
          },
        })),
        validFor: /^[A-Za-z*]*$/,
      };
    }
    m = /\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\{(?:[^}]*,)?([A-Za-z0-9_-]*)$/.exec(before);
    if (m) return { from: pos - m[1].length, options: pkgs, validFor: /^[\w-]*$/ };
    m = /\\documentclass(?:\[[^\]]*\])?\{([A-Za-z0-9_-]*)$/.exec(before);
    if (m) return { from: pos - m[1].length, options: cls, validFor: /^[\w-]*$/ };
    m = /\\(?:eqref|ref|pageref|autoref|cref|Cref|vref|nameref)\{(?:[^}]*,)?([^},]*)$/.exec(before);
    if (m) {
      const labels = [...ctx.info.labels.keys()].map((key) => ({ label: key, type: 'variable', detail: 'label' }));
      return { from: pos - m[1].length, options: labels, validFor: /^[^},]*$/ };
    }
    m = /\\(?:cite|citep|citet|citeauthor|citeyear|parencite|textcite|autocite|footcite|nocite|citealp)\*?(?:\[[^\]]*\]){0,2}\{(?:[^}]*,)?([^},]*)$/.exec(before);
    if (m) {
      const options = [...ctx.bib].map(([key, detail]) => ({ label: key, type: 'text', detail: detail.slice(0, 60) }));
      for (const key of ctx.info.bibkeys) options.push({ label: key, type: 'text', detail: 'bibitem' });
      return { from: pos - m[1].length, options, validFor: /^[^},]*$/ };
    }
    m = /\\(?:includegraphics|input|include|includepdf|bibliography|addbibresource|lstinputlisting)(?:\[[^\]]*\])?\{([^}]*)$/.exec(before);
    if (m) {
      const options = ctx.files.map((name) => ({ label: name, type: 'file', detail: 'file' }));
      return { from: pos - m[1].length, options, validFor: /^[^}]*$/ };
    }
    // commands
    const word = context.matchBefore(/\\[A-Za-z@]*\*?$/);
    if (word && (word.to > word.from + 0 || context.explicit)) {
      return { from: word.from, options: cmds, validFor: /^\\[A-Za-z@]*\*?$/ };
    }
    // snippets for plain words
    const plain = context.matchBefore(/[A-Za-z]{2,}$/);
    if (plain) return { from: plain.from, options: snips, validFor: /^[A-Za-z]*$/ };
    return null;
  };
}

const glyphCache = new Map();
function glyph(code) {
  if (!glyphCache.has(code)) {
    const tex = code.replace(/\{\}/g, '{\\square}');
    glyphCache.set(code, katex.renderToString(tex, { throwOnError: false, output: 'html' }));
  }
  return glyphCache.get(code);
}

function wrapSelection(view, open, close) {
  const { state } = view;
  view.dispatch(state.changeByRange((range) => {
    const picked = state.sliceDoc(range.from, range.to);
    if (!picked) {
      return {
        changes: { from: range.from, insert: open + close },
        range: { anchor: range.from + open.length, head: range.from + open.length },
      };
    }
    return {
      changes: { from: range.from, to: range.to, insert: open + picked + close },
      range: { anchor: range.from + open.length, head: range.from + open.length + picked.length },
    };
  }));
  view.focus();
}

function insertSnippet(view, text) {
  const { from, to } = view.state.selection.main;
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input' });
  view.focus();
}

const hover = hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos);
  const text = line.text;
  const at = pos - line.from;
  const re = /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}|\\documentclass\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}|\\begin\{([A-Za-z*]+)\}|\\end\{([A-Za-z*]+)\}|\\([A-Za-z@]+)\*?/g;
  let m;
  while ((m = re.exec(text))) {
    if (at < m.index || at > m.index + m[0].length) continue;
    let doc = null;
    let start = m.index;
    let end = m.index + m[0].length;
    if (m[1] !== undefined) {
      const open = m.index + m[0].indexOf('{') + 1;
      const rel = at - open;
      if (rel >= 0) {
        let off = 0;
        for (const piece of m[1].split(',')) {
          const nm = piece.trim();
          const s0 = open + off + piece.indexOf(nm);
          if (at >= s0 && at <= s0 + nm.length) { doc = docForPackage(nm); start = s0; end = s0 + nm.length; break; }
          off += piece.length + 1;
        }
      }
      if (!doc) doc = { sig: '\\usepackage{package}', desc: 'Loads a package in the preamble.', example: '\\usepackage{amsmath}' };
    } else if (m[2] !== undefined) {
      const open = m.index + m[0].indexOf('{') + 1;
      if (at >= open) { doc = docForClass(m[2].trim()); start = open; end = open + m[2].length; }
      if (!doc) doc = docForCommand('documentclass');
    } else if (m[3] || m[4]) doc = docForEnv(m[3] || m[4]);
    else doc = docForCommand(m[5]);
    if (!doc) return null;
    return { pos: line.from + start, end: line.from + end, above: true, create: () => ({ dom: docDom(doc, m[0]) }) };
  }
  return null;
}, { hoverTime: 250 });

const themeSpec = EditorView.theme({
  '&': { height: '100%', background: 'transparent', color: 'var(--ink)', fontSize: '14px' },
  '.cm-scroller': { fontFamily: 'Consolas, ui-monospace, monospace', lineHeight: '1.65', overflow: 'auto', scrollbarWidth: 'thin' },
  '.cm-content': { caretColor: 'var(--ink)', padding: '8px 0 40vh' },
  '.cm-line': { padding: '0 14px 0 6px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-gutters': { background: 'transparent', color: 'var(--muted)', border: 'none', paddingLeft: '4px' },
  '.cm-activeLine': { background: 'color-mix(in srgb, var(--hover) 55%, transparent)' },
  '.cm-activeLineGutter': { background: 'transparent', color: 'var(--ink)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { background: 'color-mix(in srgb, var(--accent) 35%, transparent) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)' },
  '.cm-matchingBracket': { background: 'color-mix(in srgb, var(--accent) 30%, transparent)', outline: 'none' },
  '.cm-tooltip': { background: 'var(--rail)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: '8px', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul': { fontFamily: 'inherit', maxHeight: '260px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { background: 'var(--active)', color: 'var(--ink)' },
  '.cm-completionDetail': { color: 'var(--muted)', fontStyle: 'normal', marginLeft: '10px' },
  '.cm-foldPlaceholder': { background: 'var(--hover)', border: 'none', color: 'var(--muted)', borderRadius: '4px', padding: '0 6px' },
  '.cm-panels': { background: 'var(--rail)', color: 'var(--ink)', borderColor: 'var(--line)' },
  '.cm-searchMatch': { background: 'color-mix(in srgb, #ffd54a 40%, transparent)' },
  '.cm-searchMatch-selected': { background: 'color-mix(in srgb, #ff9d3a 55%, transparent)' },
  '.cm-selectionMatch': { background: 'color-mix(in srgb, var(--accent) 22%, transparent)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy #e5484d', textUnderlineOffset: '3px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy #d99a1a', textUnderlineOffset: '3px' },
});

/* ---------- the component ---------- */

export function TeXEditor({ editor, assets = [], name = '', extra = null, addFiles, removeAsset }) {
  const [ref, setRef] = useState({ type: 'article', key: '', author: '', title: '', year: '', journal: '' });
  const [refQuery, setRefQuery] = useState('');
  const host = useRef(null);
  const view = useRef(null);
  const ctx = useRef({ info: analyse(''), bib: new Map(), files: [], bibFiles: [] });
  const [source, setSource] = useState('');
  const bibCache = useRef(new WeakMap());
  const [panel, setPanel] = useState(null);
  const [info, setInfo] = useState(() => analyse(''));
  const [words, setWords] = useState(0);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [wrap, setWrap] = useState(true);
  const wrapCompartment = useRef(new Compartment());
  const wrapState = useRef(true);
  const timer = useRef(0);

  const bib = useMemo(() => bibKeysFrom(assets, bibCache.current), [assets]);
  useEffect(() => {
    ctx.current.bib = bib;
    ctx.current.files = (assets || []).map((a) => a.name);
    ctx.current.bibFiles = (assets || []).filter((a) => /\.bib$/i.test(a.name) && a.bytes).map((a) => {
      let text = bibCache.current.get(a);
      if (text === undefined) { try { text = new TextDecoder().decode(a.bytes); } catch { text = ''; } bibCache.current.set(a, text); }
      return { name: a.name, text };
    });
  }, [bib, assets]);

  useEffect(() => {
    if (!host.current || !editor || editor.isDestroyed) return undefined;
    const initial = editor.state.doc.textContent;
    const refresh = (state) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        const text = state.doc.toString();
        const next = analyse(text);
        ctx.current.info = next;
        setInfo(next);
        setWords(texWordCount(text));
        setSource(text);
      }, 180);
    };
    ctx.current.info = analyse(initial);
    setInfo(ctx.current.info);
    setWords(texWordCount(initial));
    setSource(initial);

    const sync = EditorView.updateListener.of((update) => {
      if (update.selectionSet || update.docChanged) {
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        setCursor({ line: line.number, col: head - line.from + 1 });
      }
      if (!update.docChanged) return;
      refresh(update.state);
      if (update.transactions.some((tr) => tr.annotation(remote))) return;
      if (editor.isDestroyed) return;
      const { schema } = editor.state;
      const tr = editor.state.tr;
      update.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        const text = inserted.toString();
        const from = tr.mapping.map(fromA + 1);
        const to = tr.mapping.map(toA + 1);
        if (text) tr.replaceWith(from, to, schema.text(text));
        else if (to > from) tr.delete(from, to);
      });
      const head = update.state.selection.main.head;
      const size = tr.doc.content.size;
      tr.setMeta('addToHistory', false).setMeta('texSync', true);
      try { tr.setSelection(TextSelection.create(tr.doc, Math.min(size - 1, head + 1))); } catch { /* keep default */ }
      editor.view.dispatch(tr);
    });

    const state = EditorState.create({
      doc: initial,
      extensions: [
        lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
        EditorState.allowMultipleSelections.of(true), indentOnInput(), bracketMatching(), closeBrackets(),
        autocompletion({ override: [completionSource(() => ctx.current)], activateOnTyping: true, icons: false }),
        highlightActiveLine(), highlightSelectionMatches(), codeFolding(), foldGutter(), foldService.of(foldTeX),
        StreamLanguage.define(stex), syntaxHighlighting(highlight),
        linter(lintTeX(() => ctx.current), { delay: 500 }), lintGutter(),
        wrapCompartment.current.of(EditorView.lineWrapping),
        placeholder('\\documentclass{article}\n\\begin{document}\nHello, $e^{i\\pi}+1=0$.\n\\end{document}'),
        keymap.of([
          { key: 'Mod-/', run: toggleComment },
          { key: 'Mod-b', run: (v) => { wrapSelection(v, '\\textbf{', '}'); return true; } },
          { key: 'Mod-i', run: (v) => { wrapSelection(v, '\\textit{', '}'); return true; } },
          { key: 'Mod-u', run: (v) => { wrapSelection(v, '\\underline{', '}'); return true; } },
          { key: 'Mod-m', run: (v) => { wrapSelection(v, '$', '$'); return true; } },
          { key: 'Mod-Shift-m', run: (v) => { wrapSelection(v, '\\[\n', '\n\\]'); return true; } },
          { key: 'Ctrl-Space', run: startCompletion },
          indentWithTab,
          ...closeBracketsKeymap, ...completionKeymap, ...foldKeymap, ...searchKeymap, ...lintKeymap, ...historyKeymap, ...defaultKeymap,
        ]),
        EditorState.languageData.of(() => [{ commentTokens: { line: '%' }, closeBrackets: { brackets: ['(', '[', '{', '$', '`'] } }]),
        hover, themeSpec, sync,
      ],
    });
    const v = new EditorView({ state, parent: host.current });
    view.current = v;
    window.slopTeX = {
      get view() { return view.current; },
      text: () => view.current?.state.doc.toString() || '',
      insert: (value) => insertSnippet(view.current, value),
      undo: () => { undo(view.current); view.current.focus(); },
      redo: () => { redo(view.current); view.current.focus(); },
      find: () => { openSearchPanel(view.current); },
      // Replace the source with a starter template. Used by the Templates menu and the empty-state card.
      applyTemplate: async (source) => {
        const v = view.current;
        if (!v) return false;
        if (v.state.doc.length && !await askConfirm({ title: 'Replace the document?', message: 'The whole document will be replaced with this template.', confirmLabel: 'Replace' })) return false;
        v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: source }, selection: { anchor: 0 } });
        v.focus();
        return true;
      },
      // Jump to the source behind a piece of preview text.
      reveal: (snippet) => {
        const v = view.current;
        const words = String(snippet || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
        if (!v || !words.length) return false;
        const text = v.state.doc.toString();
        for (let n = Math.min(words.length, 6); n >= 1; n -= 1) {
          const part = words.slice(0, n).join(' ');
          const at = text.indexOf(part);
          if (at >= 0) { v.dispatch({ selection: { anchor: at, head: at + part.length }, effects: EditorView.scrollIntoView(at, { y: 'center' }) }); v.focus(); return true; }
        }
        return false;
      },
    };

    const external = ({ transaction }) => {
      if (transaction.getMeta('texSync') || !transaction.docChanged) return;
      const text = editor.state.doc.textContent;
      if (text === v.state.doc.toString()) return;
      const sel = Math.max(0, Math.min(text.length, editor.state.selection.head - 1));
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, selection: { anchor: sel }, annotations: remote.of(true) });
    };
    editor.on('transaction', external);
    return () => {
      editor.off('transaction', external);
      window.clearTimeout(timer.current);
      v.destroy();
      view.current = null;
    };
  }, [editor]);

  useEffect(() => {
    if (wrapState.current === wrap) return;
    wrapState.current = wrap;
    view.current?.dispatch({ effects: wrapCompartment.current.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap]);

  useEffect(() => {
    if (!panel) return undefined;
    const close = (event) => {
      if (!event.target.closest?.('.tex-pop, .tex-bar button')) setPanel(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [panel]);

  function jump(pos) {
    const v = view.current;
    if (!v) return;
    const at = Math.min(pos, v.state.doc.length);
    v.dispatch({ selection: { anchor: at }, scrollIntoView: true, effects: EditorView.scrollIntoView(at, { y: 'start', yMargin: 40 }) });
    v.focus();
    setPanel(null);
  }

  async function useTemplate(source) {
    if (await window.slopTeX?.applyTemplate?.(source) !== false) setPanel(null);
  }

  const diagnostics = useMemo(() => {
    if (!source) return [];
    const list = computeProblems(source, { files: (assets || []).map((x) => x.name), bibFiles: ctx.current.bibFiles });
    let line = 1; let at = 0;
    return list.map((p) => {
      if (p.file) return { ...p, line: 0 };
      while (at < p.from) { if (source[at] === '\n') line++; at++; }
      return { ...p, line };
    });
  }, [source, assets]);
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const infoCount = diagnostics.length - errorCount - warnCount;

  function applyFix(fix) {
    const v = view.current;
    if (!v) return;
    v.dispatch({ changes: fix.changes.map((c) => ({ from: c.from, to: c.to ?? c.from, insert: c.insert || '' })), userEvent: 'input.fix' });
    v.focus();
  }
  function fixAll() {
    const v = view.current;
    if (!v) return;
    const picked = [];
    let reach = -1;
    const fixes = diagnostics.filter((d) => d.fix).flatMap((d) => d.fix.changes.map((c) => ({ from: c.from, to: c.to ?? c.from, insert: c.insert || '' })));
    fixes.sort((a, b) => a.from - b.from || a.to - b.to);
    for (const c of fixes) {
      if (c.from < reach) continue;
      if (picked.some((p) => p.from === c.from && p.to === c.to && p.insert === c.insert)) continue;
      picked.push(c);
      reach = Math.max(reach, c.to);
    }
    v.dispatch({ changes: picked, userEvent: 'input.fix' });
    v.focus();
    setPanel(null);
  }
  const toggle = (key) => setPanel((current) => (current === key ? null : key));

  return (
    <div className="tex-editor" data-name={name}>
      <div className="tex-bar" role="toolbar" aria-label="LaTeX tools">
        {wrapPairs.slice(0, 6).map(([label, glyph, open, close]) => (
          <button key={label} type="button" title={label} aria-label={label}
            onClick={() => wrapSelection(view.current, open, close)}>
            <span className={'tex-glyph g-' + label.split(' ')[0].toLowerCase()}>{glyph}</span>
          </button>
        ))}
        <i />
        <button type="button" onClick={() => toggle('symbols')} aria-expanded={panel === 'symbols'}>Symbols</button>
        <button type="button" onClick={() => toggle('insert')} aria-expanded={panel === 'insert'}>Insert</button>
        <button type="button" onClick={() => toggle('outline')} aria-expanded={panel === 'outline'}>Outline</button>
        <button type="button" onClick={() => toggle('templates')} aria-expanded={panel === 'templates'}>Templates</button>
        <button type="button" onClick={() => toggle('refs')} aria-expanded={panel === 'refs'}>References</button>
        <button type="button" aria-pressed={wrap} onClick={() => setWrap(!wrap)} title="Wrap long lines">Wrap</button>
        {extra && <><i />{extra}</>}
        <button type="button" className="tex-problems-btn" data-clean={diagnostics.length === 0 || undefined} onClick={() => toggle('problems')} aria-expanded={panel === 'problems'}
          title={errorCount + warnCount ? `${errorCount} errors, ${warnCount} warnings` : 'No problems'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
          {errorCount + warnCount ? errorCount + warnCount : ''}
        </button>
        {panel === 'symbols' && (
          <div className="tex-pop tex-symbols">
            {Object.entries(symbolPalette).map(([group, items]) => (
              <section key={group}>
                <h4>{group}</h4>
                <div>
                  {items.map((code) => (
                    <button key={code} type="button" title={code} onClick={() => insertSnippet(view.current, code)}
                      dangerouslySetInnerHTML={{ __html: glyph(code) }} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
        {panel === 'insert' && (
          <div className="tex-pop tex-list">
            {[
              ['Figure', 'figure'], ['Table', 'table'], ['Equation', 'equation'], ['Aligned equations', 'align'],
              ['Matrix', 'pmatrix'], ['Cases', 'cases'], ['Theorem + proof', 'theorem'], ['Bullet list', 'itemize'],
              ['Numbered list', 'enumerate'], ['TikZ picture', 'tikzpicture'], ['Plot (pgfplots)', 'pgfplot'],
              ['Algorithm', 'algorithm'], ['Beamer frame', 'frame'], ['Code listing', 'lstlisting'], ['Sub-figures', 'subfigure'],
              ['Chemical equation', 'ce'], ['SI quantity', 'siunitx'], ['Integral', 'integral'], ['Sum', 'sum'], ['Limit', 'limit'],
              ['Derivative', 'deriv'], ['Partial derivative', 'pderiv'],
            ].map(([label, key]) => (
              <button key={key} type="button" onClick={() => {
                const v = view.current;
                const { from } = v.state.selection.main;
                v.dispatch({ changes: { from, insert: key }, selection: { anchor: from + key.length } });
                v.focus();
                startCompletion(v);
                setPanel(null);
              }}>{label}</button>
            ))}
            <p>Tip: type a snippet name (like “figure”) and press Enter, or Ctrl+Space for every command.</p>
          </div>
        )}
        {panel === 'outline' && (
          <div className="tex-pop tex-list">
            {info.outline.length === 0 && <p>No sections yet. Add \section&#123;…&#125; to build an outline.</p>}
            {info.outline.map((item) => (
              <button key={item.from} type="button" style={{ paddingLeft: 12 + item.level * 14 }} onClick={() => jump(item.from)}>
                <small>{item.line}</small>{item.title}
              </button>
            ))}
          </div>
        )}
        {panel === 'refs' && (() => {
          const all = [...ctx.current.bib].map(([key, detail]) => ({ key, detail, from: 'bib' }));
          for (const key of ctx.current.info.bibkeys) all.push({ key, detail: 'bibitem', from: 'item' });
          const q = refQuery.trim().toLowerCase();
          const shown = all.filter((r) => !q || (r.key + ' ' + r.detail).toLowerCase().includes(q));
          const cleanKey = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24);
          const suggested = ref.key || (cleanKey((ref.author.includes(',') ? ref.author.split(',')[0] : ref.author.split(/\s+/).filter(Boolean).slice(-1)[0] || '') + ref.year) || '');
          const entry = () => `@${ref.type}{${suggested || 'key'},\n  author  = {${ref.author}},\n  title   = {${ref.title}},\n  ${ref.type === 'book' ? 'publisher' : ref.type === 'inproceedings' ? 'booktitle' : 'journal'} = {${ref.journal}},\n  year    = {${ref.year}},\n}\n`;
          async function save() {
            if (!ref.title.trim() || !ref.author.trim()) return reportProblem({ title: 'Add an author and title', message: 'A reference needs at least an author and a title.' });
            const old = assets.find((a) => a.name.toLowerCase() === 'references.bib');
            const prior = old ? new TextDecoder().decode(old.bytes) : '';
            if (old) await removeAsset?.(old.name);
            await addFiles?.([new File([prior + (prior && !prior.endsWith('\n') ? '\n' : '') + (prior ? '\n' : '') + entry()], 'references.bib', { type: 'text/plain' })]);
            insertSnippet(view.current, `\\cite{${suggested || 'key'}}`);
            setRef({ type: 'article', key: '', author: '', title: '', year: '', journal: '' });
            setPanel(null);
          }
          return (
            <div className="tex-pop tex-refs">
              <input className="tex-ref-search" placeholder="Search references" value={refQuery} onChange={(e) => setRefQuery(e.target.value)} spellCheck={false} />
              <div className="tex-list">
                {!shown.length && <p>{all.length ? 'No matches.' : 'No references yet. Add one below, or add a .bib file from Files.'}</p>}
                {shown.slice(0, 40).map((r) => (
                  <button key={r.key + r.from} type="button" onClick={() => { insertSnippet(view.current, `\\cite{${r.key}}`); setPanel(null); }}>
                    <small>cite</small><b>{r.key}</b><span>{r.detail}</span>
                  </button>
                ))}
              </div>
              <details className="tex-ref-new">
                <summary>New reference</summary>
                <div className="tex-ref-form">
                  <select value={ref.type} onChange={(e) => setRef({ ...ref, type: e.target.value })} aria-label="Type"><option value="article">Journal article</option><option value="book">Book</option><option value="inproceedings">Conference paper</option></select>
                  <input placeholder="Author (Last, First)" value={ref.author} onChange={(e) => setRef({ ...ref, author: e.target.value })} spellCheck={false} />
                  <input placeholder="Title" value={ref.title} onChange={(e) => setRef({ ...ref, title: e.target.value })} spellCheck={false} />
                  <input placeholder={ref.type === 'book' ? 'Publisher' : ref.type === 'inproceedings' ? 'Conference' : 'Journal'} value={ref.journal} onChange={(e) => setRef({ ...ref, journal: e.target.value })} spellCheck={false} />
                  <input placeholder="Year" inputMode="numeric" value={ref.year} onChange={(e) => setRef({ ...ref, year: e.target.value })} />
                  <input placeholder={'Key' + (suggested ? ` (${suggested})` : '')} value={ref.key} onChange={(e) => setRef({ ...ref, key: e.target.value.replace(/\s/g, '') })} spellCheck={false} />
                  <button type="button" onClick={save}>Save to references.bib and cite</button>
                </div>
              </details>
            </div>
          );
        })()}
        {panel === 'templates' && (
          <div className="tex-pop tex-list">
            {Object.entries(templates).map(([label, source]) => (
              <button key={label} type="button" onClick={() => useTemplate(source)}>{label}</button>
            ))}
          </div>
        )}
        {panel === 'problems' && (
          <div className="tex-pop tex-problems">
            {diagnostics.length === 0 && <p>No problems found. Everything this checker knows about looks fine.</p>}
            {diagnostics.some((d) => d.fix) && (
              <button type="button" className="tex-fix tex-fix-all" onClick={fixAll}>Fix all that can be fixed automatically ({diagnostics.filter((d) => d.fix).length})</button>
            )}
            {diagnostics.map((item, i) => (
              <div key={i} className="tex-problem" data-severity={item.severity}>
                <button type="button" className="tex-jump" onClick={() => item.file ? setPanel(null) : jump(item.from)}>
                  <b>{item.severity === 'error' ? 'Error' : item.severity === 'warning' ? 'Warning' : 'Tip'}</b>
                  <span>{item.message}</span>
                  <small>{item.file || `line ${item.line}`}</small>
                </button>
                {item.fix && <button type="button" className="tex-fix" onClick={() => applyFix(item.fix)}>{item.fix.label}</button>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="tex-cm" ref={host} />
      <div className="tex-status" aria-live="off">
        <span>Ln {cursor.line}, Col {cursor.col}</span>
        <span>{words.toLocaleString('en-US')} words (text only)</span>
        <span className="tex-counts"><b data-s="error">{errorCount} errors</b> · <b data-s="warning">{warnCount} warnings</b> · {infoCount} tips</span>
        <span>{info.labels.size} labels · {bib.size + info.bibkeys.size} references</span>
        <span className="tex-hint">Ctrl+Space completes · Ctrl+/ comments · Ctrl+F searches</span>
      </div>
    </div>
  );
}
