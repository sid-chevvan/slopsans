import katex from 'katex';

// A light LaTeX → HTML renderer for instant, offline previews. It is an approximation
// (no real TeX engine): good for text, structure, figures, tables, lists and math.

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BLOCK = /^<(?:h\d|div|ul|ol|figure|table|blockquote|pre|dl|hr|section)/;
const ENV_MATH = /^(equation|align|alignat|gather|multline|flalign|eqnarray|displaymath|math)$/;
const COLORS = { red: '#d33', blue: '#2563eb', green: '#16a34a', black: '#000', white: '#fff', gray: '#777', grey: '#777', orange: '#ea8a00', purple: '#8e4ec6', cyan: '#0891b2', magenta: '#c026d3', yellow: '#ca8a04', brown: '#8b5a2b' };

export function looksLikeText(source) {
  return /\\(?:includegraphics|section|subsection|subsubsection|chapter|paragraph|textbf|textit|textsc|texttt|emph|underline|item|cite\w*|ref|eqref|caption|title|author|maketitle|href|url|footnote|textcolor|noindent|par|centering|bibliography|tableofcontents)\b|\\begin\{(?:itemize|enumerate|description|figure|table|tabular|center|abstract|quote|quotation|theorem|lemma|proof|definition|verbatim|minipage|thebibliography)\*?\}/.test(source);
}

function stripComments(text) {
  return text.split('\n').map((line) => {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '\\') { i++; continue; }
      if (line[i] === '%') return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// Read a balanced {…} starting at s[i] === '{'. Returns [inner, indexAfter].
function group(s, i) {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}
function optional(s, i) {
  let j = i;
  while (s[j] === ' ') j++;
  if (s[j] !== '[') return [null, i];
  const end = s.indexOf(']', j);
  if (end < 0) return [null, i];
  return [s.slice(j + 1, end), end + 1];
}
function skipSpace(s, i) { while (s[i] === ' ' || s[i] === '\n' || s[i] === '\t') i++; return i; }

function findEnd(s, name, from) {
  const open = `\\begin{${name}}`;
  const close = `\\end{${name}}`;
  let depth = 1;
  let i = from;
  while (i < s.length) {
    const a = s.indexOf(open, i);
    const b = s.indexOf(close, i);
    if (b < 0) return [s.length, s.length];
    if (a >= 0 && a < b) { depth++; i = a + open.length; continue; }
    if (--depth === 0) return [b, b + close.length];
    i = b + close.length;
  }
  return [s.length, s.length];
}

export function renderLatex(source, { imageUrl = () => '', bib = new Map() } = {}) {
  let text = stripComments(source).replace(/\r/g, '');
  const meta = { title: '', author: '', date: '' };
  const counters = { chapter: 0, section: 0, subsection: 0, subsubsection: 0, equation: 0, figure: 0, table: 0, theorem: 0, item: 0 };
  const labels = new Map();
  const cites = [];
  const notes = [];
  const toc = [];
  const theorems = new Map([['theorem', 'Theorem'], ['lemma', 'Lemma'], ['proposition', 'Proposition'], ['corollary', 'Corollary'], ['definition', 'Definition'], ['example', 'Example'], ['remark', 'Remark'], ['claim', 'Claim'], ['conjecture', 'Conjecture'], ['notation', 'Notation'], ['fact', 'Fact']]);
  const bibItems = [];
  let lastTarget = '';
  let preamble = '';
  const book = /\\documentclass(?:\[[^\]]*\])?\{(book|report|memoir|scrbook|scrreprt)\}/.test(text);

  const docStart = text.indexOf('\\begin{document}');
  if (docStart >= 0) {
    const pre = text.slice(0, docStart);
    for (const key of ['title', 'author', 'date']) {
      const at = pre.search(new RegExp(`\\\\${key}\\s*(?:\\[[^\\]]*\\])?\\{`));
      if (at >= 0) { const g = group(pre, pre.indexOf('{', at)); if (g) meta[key] = g[0]; }
    }
    for (const m of pre.matchAll(/\\newtheorem\*?\{([^}]+)\}(?:\[[^\]]*\])?\{([^}]+)\}/g)) theorems.set(m[1], m[2]);
    const macros = [...pre.matchAll(/\\(?:re)?newcommand\*?\s*\{?\\([A-Za-z]+)\}?\s*(?:\[(\d)\])?\s*\{/g)];
    for (const m of macros) {
      const start = m.index + m[0].length - 1;
      const g = group(pre, start);
      if (g && !m[2]) text = text.split('\\' + m[1]).join(g[0]);
    }
    const stray = pre.replace(/\\(?:title|author|date|newtheorem|newcommand|renewcommand|usepackage|documentclass|geometry|hypersetup|setlength|pagestyle|definecolor|DeclareMathOperator)[^\n]*/g, '').match(/\\(?:includegraphics|section|maketitle|textbf|textit|begin\{[a-z]+\})/);
    if (stray) preamble = '<div class="missing">Content before \\begin{document} is ignored. Move it below \\begin{document}.</div>';
    text = text.slice(docStart + 16);
    const end = text.indexOf('\\end{document}');
    if (end >= 0) text = text.slice(0, end);
  }

  const math = (tex, display, number) => {
    const clean = tex.replace(/\\label\{([^}]*)\}/g, (_, k) => { if (number) labels.set(k, String(number)); else lastTarget && labels.set(k, lastTarget); return ''; });
    try {
      const html = katex.renderToString(clean.trim(), { displayMode: display, throwOnError: false, strict: 'ignore', trust: false, output: 'html' });
      return display ? `\u0001<div class="eq">${html}${number ? `<span class="eqno">(${number})</span>` : ''}</div>\u0001` : html;
    } catch {
      return `<code>${esc(tex)}</code>`;
    }
  };
  const finalize = (s) => s.split('\u0001').map((p) => p.trim()).filter(Boolean)
    .map((p) => (BLOCK.test(p) ? p : `<p>${p}</p>`)).join('\n');
  const block = (html) => `\u0001${html}\u0001`;

  function envMath(name, inner) {
    const star = name.endsWith('*');
    const base = name.replace('*', '');
    let body = inner;
    if (['align', 'alignat', 'flalign', 'eqnarray'].includes(base)) body = `\\begin{aligned}${inner.replace(/\\begin\{alignedat\}/g, '')}\\end{aligned}`;
    else if (['gather', 'multline'].includes(base)) body = `\\begin{gathered}${inner}\\end{gathered}`;
    if (base === 'alignat') body = body.replace(/^\\begin\{aligned\}\s*\{\d+\}/, '\\begin{aligned}');
    if (base === 'math') return math(inner, false);
    const numbered = !star && base !== 'displaymath';
    return math(body, true, numbered ? ++counters.equation : 0);
  }

  function inline(s) {
    // Renders a run that contains no environments of its own at block level.
    return render(s);
  }

  function table(inner, spec) {
    const aligns = [];
    for (const ch of spec.replace(/\{[^}]*\}|\|/g, (m) => (m === '|' ? '' : ' ')).replace(/\s+/g, '')) {
      if ('lcr'.includes(ch)) aligns.push({ l: 'left', c: 'center', r: 'right' }[ch]);
      else if ('pmbX'.includes(ch)) aligns.push('left');
    }
    const rows = inner.split(/\\\\(?:\[[^\]]*\])?/).map((r) => r.trim()).filter((r) => r && !/^\\(hline|toprule|midrule|bottomrule)?$/.test(r));
    const out = rows.map((row) => {
      const rules = (row.match(/\\(?:hline|toprule|midrule|bottomrule|cline\{[^}]*\})/g) || []);
      const clean = row.replace(/\\(?:hline|toprule|midrule|bottomrule)|\\cmidrule(?:\([^)]*\))?\{[^}]*\}|\\cline\{[^}]*\}/g, '');
      const cells = clean.split(/(?<!\\)&/);
      let col = 0;
      const tds = cells.map((cell) => {
        let content = cell.trim();
        let span = 1;
        let align = aligns[col] || 'left';
        const mc = /^\\multicolumn\s*\{(\d+)\}\s*\{([^}]*)\}\s*/.exec(content);
        if (mc) {
          span = Number(mc[1]);
          const al = mc[2].replace(/[^lcr]/g, '')[0];
          if (al) align = { l: 'left', c: 'center', r: 'right' }[al];
          const g = group(content, mc[0].length);
          content = g ? g[0] : '';
        }
        content = content.replace(/^\\multirow\s*\{[^}]*\}\s*\{[^}]*\}\s*\{([\s\S]*)\}$/, '$1');
        col += span;
        return `<td style="text-align:${align}"${span > 1 ? ` colspan="${span}"` : ''}>${finalize(inline(content)).replace(/^<p>|<\/p>$/g, '')}</td>`;
      }).join('');
      return `<tr${rules.length ? ' class="rule"' : ''}>${tds}</tr>`;
    }).join('');
    const topRule = /^\s*\\(?:hline|toprule)/.test(inner);
    return `<table${topRule ? ' class="top"' : ''}><tbody>${out}</tbody></table>`;
  }

  function envHtml(name, inner, opt) {
    const base = name.replace('*', '');
    if (ENV_MATH.test(base)) return envMath(name, inner);
    switch (base) {
      case 'itemize': case 'enumerate': case 'description': {
        const parts = inner.split(/\\item(?![A-Za-z])/).slice(1);
        const tag = base === 'enumerate' ? 'ol' : base === 'description' ? 'dl' : 'ul';
        const items = parts.map((part) => {
          const lab = /^\s*\[([^\]]*)\]/.exec(part);
          const body = lab ? part.slice(lab[0].length) : part;
          if (tag === 'dl') return `<dt>${inline(lab ? lab[1] : '')}</dt><dd>${finalize(inline(body))}</dd>`;
          return `<li${lab ? ` data-label="${esc(lab[1])}"` : ''}>${finalize(inline(body))}</li>`;
        }).join('');
        return block(`<${tag}>${items}</${tag}>`);
      }
      case 'quote': case 'quotation': case 'verse': return block(`<blockquote>${finalize(inline(inner))}</blockquote>`);
      case 'center': return block(`<div class="center">${finalize(inline(inner))}</div>`);
      case 'flushright': return block(`<div style="text-align:right">${finalize(inline(inner))}</div>`);
      case 'flushleft': return block(`<div>${finalize(inline(inner))}</div>`);
      case 'abstract': return block(`<div class="abstract"><h4>Abstract</h4>${finalize(inline(inner))}</div>`);
      case 'verbatim': case 'lstlisting': case 'minted': return block(`<pre>${esc(inner.replace(/^\n/, ''))}</pre>`);
      case 'tabular': case 'tabularx': case 'longtable': case 'array': {
        const g = group(inner.replace(/^\s*\{\d+(?:\.\d+)?\\?\w*\}/, ''), skipSpace(inner.replace(/^\s*\{\d+(?:\.\d+)?\\?\w*\}/, ''), 0));
        const rest = inner.replace(/^\s*\{\d+(?:\.\d+)?\\?\w*\}/, '');
        const spec = g ? g[0] : '';
        return block(table(g ? rest.slice(g[1]) : rest, spec));
      }
      case 'figure': case 'table': {
        const kind = base;
        const n = ++counters[kind];
        lastTarget = String(n);
        let caption = '';
        let cleaned = inner;
        const at = inner.search(/\\caption(?![A-Za-z])/);
        if (at >= 0) {
          const o = optional(inner, at + 8);
          const g = group(inner, skipSpace(inner, o[1]));
          if (g) { caption = g[0]; cleaned = inner.slice(0, at) + inner.slice(g[1]); }
        }
        const cap = caption ? `<figcaption><b>${kind === 'figure' ? 'Figure' : 'Table'} ${n}.</b> ${finalize(inline(caption)).replace(/^<p>|<\/p>$/g, '')}</figcaption>` : '';
        const content = finalize(inline(cleaned));
        return block(`<figure class="${kind}">${kind === 'table' ? cap + content : content + cap}</figure>`);
      }
      case 'minipage': case 'subfigure': case 'wrapfigure': case 'tcolorbox': case 'frame': case 'block': case 'columns': case 'column':
        return block(`<div class="box">${finalize(inline(inner))}</div>`);
      case 'proof': return block(`<div class="proof"><i>Proof.</i> ${finalize(inline(inner)).replace(/^<p>/, '')}<span class="qed">∎</span></div>`);
      case 'thebibliography': {
        const entries = inner.split(/\\bibitem/).slice(1).map((e) => {
          const o = optional(e, 0);
          const g = group(e, skipSpace(e, o[1]));
          return g ? { key: g[0], text: inline(e.slice(g[1])).replace(/\u0001/g, ' ').trim() } : null;
        }).filter(Boolean);
        entries.forEach((entry) => bibItems.push(entry));
        return '';
      }
      case 'titlepage': return block(`<div class="center">${finalize(inline(inner))}</div>`);
      case 'tikzpicture': case 'axis': case 'algorithm': case 'algorithmic':
        return block(`<div class="box note">${base} — drawn in the compiled PDF</div>`);
      default:
        if (theorems.has(base)) {
          const star = name.endsWith('*');
          const n = star ? '' : ' ' + (++counters.theorem);
          if (!star) lastTarget = String(counters.theorem);
          const title = opt ? ` <span>(${inline(opt)})</span>` : '';
          return block(`<div class="thm"><b>${esc(theorems.get(base))}${n}.</b>${title} <i>${finalize(inline(inner)).replace(/^<p>/, '')}</i></div>`);
        }
        return finalize(inline(inner)).split('\n').join('\u0001');
    }
  }

  const styleCmd = { textbf: 'b', bf: 'b', bfseries: 'b', textit: 'i', emph: 'i', it: 'i', itshape: 'i', textsl: 'i', slshape: 'i', underline: 'u', uline: 'u', texttt: 'code', ttfamily: 'code', tt: 'code', textsf: 'span class="sf"', sffamily: 'span class="sf"', textsc: 'span class="sc"', scshape: 'span class="sc"', textsuperscript: 'sup', textsubscript: 'sub', sout: 's', mbox: 'span', textrm: 'span', textnormal: 'span', textup: 'span', textmd: 'span', mathrm: 'span' };
  const sizeCmd = { tiny: .6, scriptsize: .7, footnotesize: .8, small: .9, normalsize: 1, large: 1.2, Large: 1.45, LARGE: 1.7, huge: 2, Huge: 2.4 };
  const symbols = { LaTeX: 'L<sup class="la">a</sup>T<span class="te">e</span>X', TeX: 'T<span class="te">e</span>X', ldots: '…', dots: '…', textellipsis: '…', today: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), textbackslash: '\\', textbullet: '•', S: '§', P: '¶', dag: '†', ddag: '‡', copyright: '©', pounds: '£', ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', textregistered: '®', texttrademark: '™', euro: '€', textdegree: '°', ' ': ' ' };
  const accents = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030C', u: '\u0306', H: '\u030B', r: '\u030A' };

  function render(s) {
    let out = '';
    let i = 0;
    let buf = '';
    const flush = () => { if (buf) { out += esc(buf).replace(/\n\s*\n/g, '\u0001').replace(/~/g, '&nbsp;').replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/(^|[\s(\[])'(?=\S)/g, '$1‘').replace(/'/g, '’'); buf = ''; } };
    while (i < s.length) {
      const c = s[i];
      if (c === '$') {
        flush();
        const display = s[i + 1] === '$';
        const end = s.indexOf(display ? '$$' : '$', i + (display ? 2 : 1));
        if (end < 0) { buf += c; i++; continue; }
        out += math(s.slice(i + (display ? 2 : 1), end), display, display ? 0 : 0);
        i = end + (display ? 2 : 1);
        continue;
      }
      if (c === '{') {
        flush();
        const g = group(s, i);
        out += render(g[0]);
        i = g[1];
        continue;
      }
      if (c === '}') { i++; continue; }
      if (c === '&' || c === '#') { buf += c; i++; continue; }
      if (c !== '\\') { buf += c; i++; continue; }
      // commands
      const next = s[i + 1];
      if (next === undefined) break;
      if (next === '\\') { flush(); out += '<br>'; i += 2; const o = optional(s, i); i = o[1]; continue; }
      if (next === '[' || next === '(') {
        flush();
        const close = next === '[' ? '\\]' : '\\)';
        const end = s.indexOf(close, i + 2);
        if (end < 0) { i += 2; continue; }
        out += math(s.slice(i + 2, end), next === '[', 0);
        i = end + 2;
        continue;
      }
      if ('%&$#_{}'.includes(next)) { buf += next; i += 2; continue; }
      if (next === ',' || next === ';' || next === ':' || next === '!' || next === ' ' || next === '@' || next === '/') { buf += next === '!' || next === '@' || next === '/' ? '' : ' '; i += 2; continue; }
      if (accents[next] && /[A-Za-z]/.test(s[i + 2] || '') && '`\'^"~=.'.includes(next)) { buf += s[i + 2] + accents[next]; i += 3; continue; }
      const m = /^\\([A-Za-z@]+)\*?/.exec(s.slice(i, i + 40));
      if (!m) { buf += next; i += 2; continue; }
      const name = m[1];
      i += m[0].length;
      if (accents[name] && name.length === 1) {
        const j = skipSpace(s, i);
        const g = s[j] === '{' ? group(s, j) : [s[j] || '', j + 1];
        buf += (g[0][0] || '') + accents[name]; i = g[1]; continue;
      }
      flush();
      if (name === 'begin') {
        const g = group(s, i); if (!g) continue;
        const envName = g[0];
        const [stop, after] = findEnd(s, envName, g[1]);
        let inner = s.slice(g[1], stop);
        let opt = null;
        if (theorems.has(envName.replace('*', ''))) { const o = optional(inner, 0); opt = o[0]; if (o[0] !== null) inner = inner.slice(o[1]); }
        if (/^(minipage|tabularx|wrapfigure|subfigure|column)$/.test(envName)) { const o = optional(inner, 0); if (o[0] !== null) inner = inner.slice(o[1]); const gg = group(inner, skipSpace(inner, 0)); if (gg && envName !== 'tabularx') inner = inner.slice(gg[1]); else if (gg) { inner = inner.slice(gg[1]); } }
        if (envName === 'tabular' || envName === 'array') { const o = optional(inner, 0); if (o[0] !== null) inner = inner.slice(o[1]); }
        if (/^(figure|table)\*?$/.test(envName)) { const o = optional(inner, 0); if (o[0] !== null) inner = inner.slice(o[1]); }
        out += /^(verbatim|lstlisting|minted)$/.test(envName) ? envHtml(envName, inner, opt) : envHtml(envName, inner, opt);
        i = after;
        continue;
      }
      if (name === 'end') { const g = group(s, i); if (g) i = g[1]; continue; }
      if (/^(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)$/.test(name)) {
        const star = s[i - 1] === '*';
        const o = optional(s, i); i = o[1];
        const g = group(s, skipSpace(s, i)); if (!g) continue;
        i = g[1];
        const title = render(g[0]);
        const levels = { part: 0, chapter: 1, section: book ? 2 : 1, subsection: book ? 3 : 2, subsubsection: book ? 4 : 3, paragraph: 5, subparagraph: 6 };
        let number = '';
        if (!star && name !== 'part' && name !== 'paragraph' && name !== 'subparagraph') {
          if (name === 'chapter') { counters.chapter++; counters.section = counters.subsection = counters.subsubsection = 0; number = String(counters.chapter); }
          else if (name === 'section') { counters.section++; counters.subsection = counters.subsubsection = 0; number = (book ? counters.chapter + '.' : '') + counters.section; }
          else if (name === 'subsection') { counters.subsection++; counters.subsubsection = 0; number = (book ? counters.chapter + '.' : '') + counters.section + '.' + counters.subsection; }
          else { counters.subsubsection++; number = (book ? counters.chapter + '.' : '') + counters.section + '.' + counters.subsection + '.' + counters.subsubsection; }
          lastTarget = number;
        }
        if (name === 'paragraph' || name === 'subparagraph') { out += `\u0001<b>${title}</b>&nbsp;&nbsp;`; continue; }
        const level = Math.min(6, levels[name] + 1 - (book ? 0 : 0));
        const id = 'sec-' + toc.length;
        toc.push({ number, title, level: levels[name], id });
        out += block(`<h${Math.min(6, Math.max(1, levels[name] + (book ? 0 : 1) - (name === 'part' ? 0 : 0)))} id="${id}">${number ? number + '&nbsp;&nbsp;' : ''}${title}</h${Math.min(6, Math.max(1, levels[name] + (book ? 0 : 1)))}>`);
        void level;
        continue;
      }
      if (styleCmd[name]) {
        const tag = styleCmd[name];
        const tagName = tag.split(' ')[0];
        const j = skipSpace(s, i);
        if (/^(textbf|textit|emph|textsl|underline|uline|texttt|textsf|textsc|textsuperscript|textsubscript|sout|mbox|textrm|textnormal|textup|textmd|mathrm)$/.test(name)) {
          const g = group(s, j);
          if (g) { out += `<${tag}>${render(g[0])}</${tagName}>`; i = g[1]; }
          continue;
        }
        out += `<${tag}>${render(s.slice(i))}</${tagName}>`; // declaration: rest of this group
        i = s.length;
        continue;
      }
      if (name in sizeCmd) { out += `<span style="font-size:calc(var(--base, 16px) * ${sizeCmd[name]})">${render(s.slice(i))}</span>`; i = s.length; continue; }
      if (name === 'centering' || name === 'raggedright' || name === 'raggedleft') { out += block(`<div class="${name === 'centering' ? 'center' : ''}">${finalize(render(s.slice(i)))}</div>`); i = s.length; continue; }
      if (symbols[name] !== undefined) { out += symbols[name]; if (s[i] === ' ' && !'ldots'.includes('')) i++; continue; }
      switch (name) {
        case 'textcolor': case 'color': case 'colorbox': {
          const o = optional(s, i); i = o[1];
          const c1 = group(s, skipSpace(s, i)); if (!c1) break;
          i = c1[1];
          const color = COLORS[c1[0]] || (/^#?[0-9a-f]{6}$/i.test(c1[0]) ? '#' + c1[0].replace('#', '') : 'inherit');
          if (name === 'color') { out += `<span style="color:${color}">${render(s.slice(i))}</span>`; i = s.length; break; }
          const t = group(s, skipSpace(s, i)); if (!t) break;
          i = t[1];
          out += name === 'colorbox' ? `<span style="background:${color};padding:0 3px">${render(t[0])}</span>` : `<span style="color:${color}">${render(t[0])}</span>`;
          break;
        }
        case 'footnote': case 'thanks': {
          const g = group(s, skipSpace(s, i)); if (!g) break;
          i = g[1];
          notes.push(render(g[0]));
          out += `<sup class="fn">${notes.length}</sup>`;
          break;
        }
        case 'label': { const g = group(s, i); if (g) { labels.set(g[0], lastTarget || String(counters.equation)); i = g[1]; } break; }
        case 'ref': case 'eqref': case 'autoref': case 'cref': case 'Cref': case 'pageref': case 'vref': case 'nameref': {
          const g = group(s, i); if (!g) break;
          i = g[1];
          out += g[0].split(',').map((k) => `\u0002${name}:${k.trim()}\u0002`).join(', ');
          break;
        }
        case 'cite': case 'citep': case 'citet': case 'parencite': case 'textcite': case 'autocite': case 'citeauthor': case 'citeyear': case 'footcite': case 'nocite': {
          const o1 = optional(s, i); i = o1[1];
          const o2 = optional(s, i); i = o2[1];
          const g = group(s, i); if (!g) break;
          i = g[1];
          if (name === 'nocite') break;
          const keys = g[0].split(',').map((k) => k.trim()).filter(Boolean);
          keys.forEach((k) => { if (!cites.includes(k)) cites.push(k); });
          out += '[' + keys.map((k) => `<a class="cite">\u0002cite:${k}\u0002</a>`).join(', ') + (o1[0] && !o2[0] ? ', ' + esc(o1[0]) : '') + ']';
          break;
        }
        case 'href': {
          const u = group(s, i); if (!u) break;
          const t = group(s, u[1]); if (!t) break;
          i = t[1];
          out += /^(https?:|mailto:)/i.test(u[0]) ? `<a href="${esc(u[0])}">${render(t[0])}</a>` : render(t[0]);
          break;
        }
        case 'url': { const g = group(s, i); if (!g) break; i = g[1]; out += `<a href="${/^https?:/i.test(g[0]) ? esc(g[0]) : '#'}">${esc(g[0])}</a>`; break; }
        case 'includegraphics': {
          const o = optional(s, i); i = o[1];
          const g = group(s, i); if (!g) break;
          i = g[1];
          const file = g[0].trim();
          const url = imageUrl(file);
          const w = /width\s*=\s*([\d.]+)\s*(\\linewidth|\\textwidth|\\columnwidth|cm|mm|in|pt|%)?/.exec(o[0] || '');
          let width = '';
          if (w) width = /\\/.test(w[2] || '') ? `${Math.min(100, Number(w[1]) * 100)}%` : w[2] === 'cm' ? `${Number(w[1]) * 37.8}px` : w[2] === 'in' ? `${Number(w[1]) * 96}px` : w[2] === 'mm' ? `${Number(w[1]) * 3.78}px` : w[2] === 'pt' ? `${Number(w[1]) * 1.33}px` : '';
          else if (/scale\s*=\s*([\d.]+)/.test(o[0] || '')) width = `${Math.min(100, Number(/scale\s*=\s*([\d.]+)/.exec(o[0])[1]) * 100)}%`;
          out += url
            ? `<img src="${url}" alt="${esc(file)}" style="${width ? `width:${width};` : 'max-width:100%;'}max-width:100%">`
            : `<span class="missing">Image not found: ${esc(file)}</span>`;
          break;
        }
        case 'maketitle': {
          out += block(`<div class="titleblock"><h1>${render(meta.title)}</h1><div class="author">${render(meta.author).replace(/\\and/g, ' · ')}</div><div class="date">${render(meta.date === '' && !/\\date/.test(source) ? '\\today' : meta.date)}</div></div>`);
          break;
        }
        case 'tableofcontents': out += '\u0001<div class="tocslot"></div>\u0001'; break;
        case 'bibliography': { const g = group(s, i); if (g) i = g[1]; out += '\u0001<div class="bibslot"></div>\u0001'; break; }
        case 'printbibliography': out += '\u0001<div class="bibslot"></div>\u0001'; break;
        case 'newpage': case 'clearpage': case 'pagebreak': case 'cleardoublepage': out += block('<hr class="pb">'); break;
        case 'par': out += '\u0001'; break;
        case 'newline': case 'linebreak': case 'break': out += '<br>'; break;
        case 'noindent': case 'indent': case 'sloppy': case 'raggedbottom': case 'flushbottom': break;
        case 'hrulefill': case 'hline': case 'toprule': case 'midrule': case 'bottomrule': break;
        case 'vspace': case 'hspace': case 'vskip': case 'hskip': { const g = group(s, i); if (g) i = g[1]; out += name[0] === 'h' ? '&emsp;' : '\u0001'; break; }
        case 'bigskip': case 'medskip': case 'smallskip': out += '\u0001'; break;
        case 'hfill': out += '&emsp;'; break;
        case 'item': out += '• '; break;
        case 'verb': { const d = s[i]; const end = s.indexOf(d, i + 1); if (end > 0) { out += `<code>${esc(s.slice(i + 1, end))}</code>`; i = end + 1; } break; }
        case 'lstinline': { const o = optional(s, i); i = o[1]; const d = s[i]; const end = s.indexOf(d, i + 1); if (end > 0) { out += `<code>${esc(s.slice(i + 1, end))}</code>`; i = end + 1; } break; }
        case 'qty': case 'SI': { const a = group(s, i); if (a) { const b = group(s, a[1]); i = b ? b[1] : a[1]; out += esc(a[0] + ' ' + (b ? b[0].replace(/\\/g, ' ').trim() : '')); } break; }
        case 'num': case 'ang': { const g = group(s, i); if (g) { i = g[1]; out += esc(g[0]); } break; }
        case 'ce': { const g = group(s, i); if (g) { i = g[1]; out += katex.renderToString('\\mathrm{' + g[0].replace(/(\w)(\d+)/g, '$1_{$2}').replace(/->/g, '\\to ') + '}', { throwOnError: false }); } break; }
        case 'usepackage': case 'documentclass': case 'RequirePackage': case 'geometry': case 'pagestyle': case 'thispagestyle': case 'setlength': case 'setcounter': case 'addtocounter': case 'bibliographystyle': case 'newtheorem': case 'theoremstyle': case 'newcommand': case 'renewcommand': case 'providecommand': case 'DeclareMathOperator': case 'definecolor': case 'hypersetup': case 'graphicspath': case 'usetikzlibrary': case 'addbibresource': case 'input': case 'include': case 'lstset': case 'captionsetup': case 'setmainfont': case 'title': case 'author': case 'date': case 'keywords': case 'institute': {
          const o = optional(s, i); i = o[1];
          let g = group(s, skipSpace(s, i));
          while (g) { i = g[1]; if (!/^(setlength|setcounter|addtocounter|newcommand|renewcommand|providecommand|DeclareMathOperator|definecolor|newtheorem|input|include)$/.test(name)) break; const n2 = group(s, skipSpace(s, i)); if (!n2 || name === 'input' || name === 'include') break; g = n2; }
          if (/^(title|author|date)$/.test(name)) i = i; // metadata already read from the preamble
          break;
        }
        case 'frametitle': { const g = group(s, i); if (g) { i = g[1]; out += block(`<h3>${render(g[0])}</h3>`); } break; }
        case 'caption': { const g = group(s, i); if (g) i = g[1]; break; }
        case 'bibitem': break;
        default: {
          // Unknown command: keep any braced argument's text so content is not lost.
          const o = optional(s, i); i = o[1];
          break;
        }
      }
    }
    flush();
    return out;
  }

  let html = preamble + finalize(render(text));
  const resolve = (kind, key) => {
    if (kind === 'cite') {
      const idx = bibItems.findIndex((b) => b.key === key);
      if (idx >= 0) return String(idx + 1);
      const n = cites.indexOf(key);
      return n >= 0 ? String(n + 1) : '?';
    }
    return labels.get(key) || '??';
  };
  html = html.replace(/\u0002(\w+):([^\u0002]*)\u0002/g, (_, kind, key) => {
    const v = resolve(kind === 'cite' ? 'cite' : 'ref', key);
    return kind === 'eqref' ? `(${v})` : v;
  });
  if (html.includes('tocslot')) {
    const entries = toc.map((t) => `<div style="padding-left:${Math.max(0, t.level - 1) * 18}px"><a href="#${t.id}">${t.number ? t.number + '&nbsp;&nbsp;' : ''}${t.title}</a></div>`).join('');
    html = html.replace('<div class="tocslot"></div>', `<div class="toc"><h2>Contents</h2>${entries}</div>`);
  }
  if (html.includes('bibslot') || bibItems.length) {
    const items = bibItems.length
      ? bibItems.map((b, i) => `<li value="${i + 1}">${b.text}</li>`).join('')
      : cites.map((key) => `<li>${esc(bib.get(key) || key)}</li>`).join('');
    const refs = items ? `<div class="refs"><h2>References</h2><ol>${items}</ol></div>` : '';
    html = html.includes('<div class="bibslot"></div>') ? html.replace('<div class="bibslot"></div>', refs) : html + refs;
  }
  if (notes.length) html += `<div class="footnotes"><hr>${notes.map((n, i) => `<div><sup>${i + 1}</sup> ${n}</div>`).join('')}</div>`;
  if (!/\\maketitle/.test(text) && meta.title && docStart >= 0 && false) html = '';
  return html;
}
