import katex from 'katex';
import { greek, operators, symbols, mathCmds, textCmds, environments, packages, classes } from './TeXVocab';
// Short reference for hover tooltips and autocomplete details: name|signature|description|example
const lines = `
section|\\section{title}|Starts a numbered section. Use \\section* for no number.|\\section{Introduction}
subsection|\\subsection{title}|Second-level heading.|\\subsection{Related work}
subsubsection|\\subsubsection{title}|Third-level heading.|\\subsubsection{Details}
chapter|\\chapter{title}|Top-level heading in book and report classes.|\\chapter{Methods}
paragraph|\\paragraph{title}|Run-in bold heading at the start of a paragraph.|\\paragraph{Note.}
title|\\title{text}|Sets the document title (shown by \\maketitle).|\\title{My Paper}
author|\\author{names}|Sets the authors. Separate lines with \\\\.|\\author{Ada \\\\ MIT}
date|\\date{text}|Sets the date. \\date{} hides it.|\\date{\\today}
maketitle|\\maketitle|Prints the title block after \\title, \\author and \\date.|\\maketitle
tableofcontents|\\tableofcontents|Inserts the table of contents.|\\tableofcontents
textbf|\\textbf{text}|Bold text.|\\textbf{important}
textit|\\textit{text}|Italic text.|\\textit{emphasis}
emph|\\emph{text}|Emphasis (italic, or upright inside italic).|\\emph{key idea}
underline|\\underline{text}|Underlined text.|\\underline{here}
texttt|\\texttt{text}|Monospace (typewriter) text.|\\texttt{code}
textsc|\\textsc{text}|Small capitals.|\\textsc{Name}
textsf|\\textsf{text}|Sans-serif text.|\\textsf{label}
textcolor|\\textcolor{color}{text}|Coloured text (needs xcolor).|\\textcolor{red}{warning}
footnote|\\footnote{text}|Adds a footnote at the bottom of the page.|Fact\\footnote{Source.}
cite|\\cite{key}|Cites one or more bibliography entries.|\\cite{knuth84}
citep|\\citep{key}|Parenthetical citation (natbib).|\\citep{knuth84}
citet|\\citet{key}|Textual citation (natbib): Knuth (1984).|\\citet{knuth84}
ref|\\ref{label}|Number of a labelled section, figure or table.|Section~\\ref{sec:intro}
eqref|\\eqref{label}|Equation number in parentheses (amsmath).|Eq.~\\eqref{eq:a}
cref|\\cref{label}|Smart reference that adds "Figure" or "Section" (cleveref).|\\cref{fig:a}
label|\\label{key}|Names the nearest numbered item so you can \\ref it.|\\label{eq:energy}
caption|\\caption{text}|Caption for a figure or table.|\\caption{Results.}
includegraphics|\\includegraphics[options]{file}|Inserts an image. Add the file with "Add files".|\\includegraphics[width=0.8\\linewidth]{fig.png}
input|\\input{file}|Includes another .tex file.|\\input{chapter1}
include|\\include{file}|Includes a chapter file on a new page.|\\include{ch1}
usepackage|\\usepackage[options]{package}|Loads a package in the preamble.|\\usepackage{amsmath}
documentclass|\\documentclass[options]{class}|First line: chooses article, report, book, beamer...|\\documentclass[12pt]{article}
newcommand|\\newcommand{\\name}[args]{definition}|Defines your own command.|\\newcommand{\\R}{\\mathbb{R}}
renewcommand|\\renewcommand{\\name}{definition}|Redefines an existing command.|\\renewcommand{\\abstractname}{Summary}
newtheorem|\\newtheorem{name}{Title}|Defines a theorem-like environment.|\\newtheorem{theorem}{Theorem}
DeclareMathOperator|\\DeclareMathOperator{\\cmd}{text}|Defines an upright math operator like \\sin.|\\DeclareMathOperator{\\argmax}{arg\\,max}
frac|\\frac{num}{den}|Fraction.|\\frac{a+b}{2}
dfrac|\\dfrac{num}{den}|Fraction in display size, even inline.|\\dfrac{1}{n}
sqrt|\\sqrt[n]{x}|Square root, or n-th root with the optional argument.|\\sqrt[3]{x}
sum|\\sum_{i=1}^{n}|Summation with limits.|\\sum_{i=1}^{n} a_i
prod|\\prod_{i=1}^{n}|Product with limits.|\\prod_{i=1}^{n} x_i
int|\\int_{a}^{b}|Integral with limits.|\\int_0^1 f(x)\\,dx
lim|\\lim_{x\\to a}|Limit.|\\lim_{x\\to 0} \\frac{\\sin x}{x}
partial|\\partial|Partial-derivative symbol ∂.|\\frac{\\partial f}{\\partial x}
infty|\\infty|Infinity ∞.|x\\to\\infty
mathbb|\\mathbb{R}|Blackboard bold: number sets (amssymb).|\\mathbb{R}^n
mathcal|\\mathcal{L}|Calligraphic letters.|\\mathcal{O}(n)
mathbf|\\mathbf{x}|Bold upright math (vectors).|\\mathbf{v}
boldsymbol|\\boldsymbol{x}|Bold math symbols, including Greek (amsmath).|\\boldsymbol{\\mu}
mathrm|\\mathrm{text}|Upright text inside math.|\\mathrm{d}x
text|\\text{words}|Normal text inside a formula (amsmath).|x>0 \\text{ if } y<1
left|\\left( ... \\right)|Auto-sizing delimiters; always pair with \\right.|\\left( \\frac{a}{b} \\right)
right|\\right)|Closes a \\left delimiter. Use \\right. for none.|\\left[ x \\right.
hat|\\hat{x}|Hat accent.|\\hat{\\theta}
bar|\\bar{x}|Bar accent.|\\bar{x}
vec|\\vec{v}|Arrow accent.|\\vec{F}
overline|\\overline{expr}|Line over an expression.|\\overline{AB}
cdot|\\cdot|Centered dot ·.|a \\cdot b
times|\\times|Multiplication sign ×.|3 \\times 4
leq|\\leq|Less than or equal ≤.|x \\leq y
geq|\\geq|Greater than or equal ≥.|x \\geq y
neq|\\neq|Not equal ≠.|a \\neq b
approx|\\approx|Approximately equal ≈.|\\pi \\approx 3.14
to|\\to|Right arrow →.|f: A \\to B
mapsto|\\mapsto|Maps-to arrow ↦.|x \\mapsto x^2
in|\\in|Element of ∈.|x \\in A
subset|\\subset|Subset ⊂.|A \\subset B
forall|\\forall|For all ∀.|\\forall x \\in X
exists|\\exists|There exists ∃.|\\exists y
begin|\\begin{environment}|Starts an environment. Must be closed with \\end.|\\begin{itemize}
end|\\end{environment}|Ends the environment started by \\begin.|\\end{itemize}
item|\\item text|One entry in a list.|\\item First point
hline|\\hline|Horizontal line in a tabular.|\\hline
toprule|\\toprule|Top rule of a table (booktabs).|\\toprule
midrule|\\midrule|Middle rule of a table (booktabs).|\\midrule
bottomrule|\\bottomrule|Bottom rule of a table (booktabs).|\\bottomrule
multicolumn|\\multicolumn{n}{align}{text}|Cell spanning n columns.|\\multicolumn{2}{c}{Header}
centering|\\centering|Centres everything until the end of the group or environment.|\\centering
newline|\\newline|Line break inside a paragraph.|first line\\newline second line
newpage|\\newpage|Starts a new page.|\\newpage
clearpage|\\clearpage|New page and flush pending floats.|\\clearpage
noindent|\\noindent|Suppresses paragraph indentation.|\\noindent Text
vspace|\\vspace{length}|Vertical space.|\\vspace{1cm}
hspace|\\hspace{length}|Horizontal space.|\\hspace{2em}
hfill|\\hfill|Stretchable horizontal space.|left \\hfill right
href|\\href{url}{text}|Clickable link (hyperref).|\\href{https://example.com}{site}
url|\\url{address}|Prints a web address (hyperref).|\\url{https://example.com}
bibliography|\\bibliography{file}|Prints references from a .bib file (without .bib).|\\bibliography{refs}
bibliographystyle|\\bibliographystyle{style}|Chooses the citation style.|\\bibliographystyle{plain}
addbibresource|\\addbibresource{file.bib}|Adds a .bib file (biblatex).|\\addbibresource{refs.bib}
printbibliography|\\printbibliography|Prints the reference list (biblatex).|\\printbibliography
today|\\today|Today's date.|\\date{\\today}
tikz|\\begin{tikzpicture}|Draw diagrams with TikZ. Needs \\usepackage{tikz}.|\\draw (0,0) -- (1,1);
draw|\\draw (x,y) -- (x,y);|Draws a path in a tikzpicture.|\\draw[->] (0,0) -- (2,1);
node|\\node at (x,y) {text};|Places a labelled node in a tikzpicture.|\\node at (1,1) {A};
SI|\\SI{value}{unit}|Number with unit (siunitx; \\qty in v3).|\\SI{9.81}{\\meter\\per\\second\\squared}
qty|\\qty{value}{unit}|Quantity with unit (siunitx v3).|\\qty{3}{\\kilo\\gram}
ce|\\ce{formula}|Chemical formula or reaction (mhchem).|\\ce{2H2 + O2 -> 2H2O}
textwidth|\\textwidth|Width of the text block.|0.5\\textwidth
linewidth|\\linewidth|Width of the current line or column.|width=\\linewidth
`;
const envLines = `
document|Contains the whole visible document.
abstract|Abstract paragraph under the title.
itemize|Bulleted list. Use \\item for each entry.
enumerate|Numbered list. Use \\item for each entry.
description|List with a bold label per item: \\item[Term] text.
figure|Floating figure with a \\caption. Place \\includegraphics inside.
table|Floating table with a \\caption. Put a tabular inside.
tabular|Grid of cells. Columns {lcr}: left, centre, right. & separates cells, \\\\ ends a row.
equation|One numbered display equation.
equation*|One unnumbered display equation.
align|Several aligned equations, numbered. Align at & and break with \\\\ (amsmath).
align*|Aligned equations without numbers (amsmath).
gather|Centred equations, one per line (amsmath).
multline|One long equation split across lines (amsmath).
cases|Piecewise definition: value & condition \\\\ per row (amsmath).
pmatrix|Matrix with round brackets (amsmath).
bmatrix|Matrix with square brackets (amsmath).
vmatrix|Determinant bars (amsmath).
theorem|Theorem statement (define with \\newtheorem).
lemma|Lemma (define with \\newtheorem).
proof|Proof, ends with a QED box (amsthm).
center|Centres its content. Separate lines with \\\\.
quote|Indented block quotation.
verbatim|Prints text exactly as typed, no commands.
minipage|Side-by-side boxes of a given width.
frame|One slide in a beamer presentation.
tikzpicture|TikZ drawing area.
thebibliography|Hand-written reference list. Use \\bibitem{key}.
lstlisting|Source code listing (listings package).
algorithm|Floating algorithm box (algorithm package).

alignat|Aligned equations with explicit column pairs: \\begin{alignat}{2} (amsmath).
alignat*|Unnumbered alignat (amsmath).
flalign|Like align but spread to the full line width (amsmath).
flalign*|Unnumbered flalign (amsmath).
gather*|Centred unnumbered equations (amsmath).
multline*|Unnumbered multline (amsmath).
eqnarray|Old equation array. Prefer align (amsmath).
eqnarray*|Old unnumbered equation array. Prefer align*.
aligned|Aligned lines inside a single equation (amsmath). Use inside $…$ or equation.
gathered|Centred lines inside a single equation (amsmath).
alignedat|Aligned with column pairs inside one equation (amsmath).
split|Splits one long equation over aligned lines, inside equation (amsmath).
dcases|Cases with display-style fractions (mathtools).
Bmatrix|Matrix with curly braces (amsmath).
Vmatrix|Matrix with double bars (amsmath).
matrix|Matrix without delimiters (amsmath).
smallmatrix|Small inline matrix (amsmath).
displaymath|Unnumbered display equation. Same as \\[ … \\].
math|Inline math. Same as $ … $.
subequations|Numbers equations as (1a), (1b), … (amsmath).
array|Grid inside math mode. Column spec like {cc}.
tabular*|Table stretched to a given width.
tabularx|Table with auto-width X columns (tabularx).
longtable|Table that can break across pages (longtable).
subfigure|Sub-figure inside a figure with its own caption (subcaption).
wrapfigure|Figure with text wrapped around it (wrapfig).
figure*|Figure spanning both columns in two-column layouts.
table*|Table spanning both columns in two-column layouts.
lemma|Lemma statement (define with \\newtheorem).
proposition|Proposition statement (define with \\newtheorem).
corollary|Corollary statement (define with \\newtheorem).
definition|Definition (define with \\newtheorem).
example|Example (define with \\newtheorem).
remark|Remark (define with \\newtheorem).
claim|Claim (define with \\newtheorem).
conjecture|Conjecture (define with \\newtheorem).
flushleft|Left-aligned (ragged right) text.
flushright|Right-aligned text.
verse|Poetry with line breaks. Separate lines with \\\\.
quotation|Quotation with indented paragraphs.
titlepage|A page without header, footer or numbering.
scope|Groups TikZ commands with shared options (tikz).
axis|A plot area (pgfplots). Use \\addplot inside.
algorithmic|Pseudo-code lines: \\State, \\If, \\For … (algpseudocode).
algorithm2e|Pseudo-code with algorithm2e commands.
minted|Syntax-highlighted code (minted, needs shell-escape).
columns|Side-by-side columns on a beamer slide.
column|One column inside a beamer columns.
block|A titled block on a beamer slide.
alertblock|A highlighted warning block (beamer).
exampleblock|A green example block (beamer).
tcolorbox|Coloured, framed box (tcolorbox).
appendices|Appendix sections (appendix package).
otherlanguage|Text in another language (babel).
sloppypar|Allows looser spacing to avoid overfull lines.
landscape|Rotates the page (lscape / pdflscape).
filecontents|Writes its content to a file at compile time.
chemfig|Chemical structure drawing (chemfig).
circuitikz|Circuit diagram (circuitikz).
forest|Tree diagram (forest).
tabbing|Text aligned on tab stops: \\= sets, \\> jumps.
listing|Floating code listing.
enumerate*|Inline enumeration (enumitem).
itemize*|Inline bullet list (enumitem).
CD|Commutative diagram (amscd).
dmath|Automatically broken equation (breqn).
IEEEeqnarray|Equation array used in IEEE papers.
comment|Everything inside is ignored (comment package).
spacing|Changes line spacing (setspace): \\begin{spacing}{1.5}.
singlespace|Single line spacing (setspace).
doublespace|Double line spacing (setspace).
`;
const pkgLines = String.raw`
amsmath|Advanced math: align, cases, \text, \eqref, matrices.
amssymb|Extra math symbols and \mathbb.
amsthm|Theorem styles and the proof environment.
amsfonts|AMS math fonts such as \mathbb and \mathfrak.
mathtools|Extends amsmath with extra tools such as \coloneqq.
mathrsfs|The \mathscr script alphabet.
bm|Bold math with \bm{…}.
physics|Physics shortcuts: \dv, \pdv, \bra, \ket.
siunitx|Numbers and units: \SI, \qty, \num.
mhchem|Chemistry formulas: \ce{H2O}.
chemfig|Draws chemical structures.
graphicx|Images with \includegraphics.
xcolor|Colours: \textcolor, \definecolor, colour names.
color|Basic colour support (xcolor is newer).
tikz|Programmable vector drawings.
pgfplots|Plots and charts with TikZ.
circuitikz|Electrical circuits.
tikz-cd|Commutative diagrams.
forest|Tree diagrams.
booktabs|Professional table rules: \toprule, \midrule.
tabularx|Tables with flexible-width X columns.
longtable|Tables that span several pages.
multirow|Cells spanning several rows.
multicol|Multi-column text.
array|Extra column types for tabular and array.
makecell|Line breaks inside table cells.
colortbl|Coloured table cells and rows.
float|The [H] placement option for figures.
subcaption|Sub-figures and sub-tables with captions.
caption|Customise captions.
subfig|Older sub-figure support.
wrapfig|Text wrapped around figures.
adjustbox|Resize, crop and align boxes.
geometry|Page margins and size: \usepackage[margin=1in]{geometry}.
fancyhdr|Custom headers and footers.
setspace|Line spacing: \doublespacing.
enumitem|Customise lists.
titlesec|Customise section headings.
titling|Customise the title block.
hyperref|Clickable links, PDF bookmarks, \href and \url.
cleveref|Smart references: \cref{fig:a} → “Figure 1”.
url|Typeset URLs with \url.
natbib|Author–year and numeric citations: \citep, \citet.
biblatex|Modern bibliography system: \addbibresource, \printbibliography.
cite|Compresses numeric citation ranges.
listings|Code listings: lstlisting.
minted|Syntax-highlighted code (needs Python Pygments).
algorithm|Floating algorithm environment.
algorithmic|Pseudo-code commands (older).
algorithmicx|Pseudo-code framework.
algpseudocode|Pseudo-code commands: \State, \If, \For.
algorithm2e|Algorithm layout with its own command style.
tcolorbox|Coloured and framed boxes.
mdframed|Frames around paragraphs and environments.
framed|Simple frames that break across pages.
csquotes|Context-aware quotes: \enquote{…}.
babel|Language support and hyphenation.
polyglossia|Language support for XeLaTeX/LuaLaTeX.
fontspec|Choose system fonts (XeLaTeX/LuaLaTeX).
unicode-math|Unicode math fonts (XeLaTeX/LuaLaTeX).
inputenc|Input encoding such as utf8 (default now).
fontenc|Output font encoding, e.g. T1.
lmodern|Latin Modern fonts (smooth in PDF).
microtype|Subtle typography improvements.
times|Times-like text font.
newtxtext|Times-like text font (modern).
newtxmath|Times-like math font.
libertine|Linux Libertine font.
palatino|Palatino font.
mathpazo|Palatino-like math font.
textcomp|Extra text symbols.
cancel|Strike-through math: \cancel{x}.
xfrac|Slanted fractions: \sfrac{1}{2}.
nicefrac|Inline fractions: \nicefrac{1}{2}.
ifthen|\ifthenelse conditionals.
etoolbox|Programming tools for package authors.
xparse|Flexible command definitions.
xspace|Smart spaces after macros.
calc|Arithmetic in lengths.
lipsum|Dummy text: \lipsum.
blindtext|Dummy text: \blindtext.
todonotes|Margin to-do notes: \todo{…}.
soul|Highlighting and letter spacing: \hl{…}.
ulem|Underlines and strike-outs: \uline, \sout.
verbatim|Improved verbatim and comment environments.
fancyvrb|Customisable verbatim blocks.
pdfpages|Include pages from other PDFs.
appendix|Appendix handling.
epigraph|Chapter epigraphs.
comment|Comment out blocks.
authblk|Multiple authors with affiliations.
lineno|Line numbers in the margin.
rotating|Rotate figures and tables.
pdflscape|Landscape pages in PDF.
lscape|Landscape pages.
glossaries|Glossaries and acronyms.
acro|Acronym management.
nomencl|Nomenclature lists.
makeidx|Index generation: \makeindex.
imakeidx|Improved index generation.
tocbibind|Adds bibliography and index to the contents.
tocloft|Customise table of contents.
footmisc|Customise footnotes.
braket|Dirac bra-ket: \bra, \ket.
tensor|Tensor index notation.
bussproofs|Proof trees.
standalone|Compile a figure or table as its own cropped document.
import|Include files by path.
xr|Cross-reference labels in other documents.
ragged2e|Better ragged-right text with hyphenation.
indentfirst|Indent the first paragraph of sections.
parskip|Paragraph spacing instead of indentation.
background|Page backgrounds and watermarks.
eso-pic|Place things on every page.
svg|Include SVG graphics (needs Inkscape).
threeparttable|Table footnotes.
dcolumn|Align numbers on the decimal point.
bbm|Blackboard bold numerals: \mathbbm{1}.
dsfont|Double-struck font: \mathds{1}.
upgreek|Upright Greek letters.
stmaryrd|Extra math symbols from St Mary's Road.
wasysym|Extra symbols.
pifont|Dingbats: \ding{51}.
marvosym|Symbols such as € and ☎.
fontawesome5|Font Awesome icons.
`;
const clsLines = String.raw`
article|Short documents: papers, reports, homework. Has \section but no \chapter.
report|Longer documents with \chapter, such as theses.
book|Books with \chapter, front and back matter, two-sided layout.
letter|Letters: \opening, \closing.
beamer|Presentation slides made of frames.
amsart|American Mathematical Society article class.
amsbook|American Mathematical Society book class.
memoir|Flexible class for books and reports.
scrartcl|KOMA-Script article (European typography).
scrreprt|KOMA-Script report.
scrbook|KOMA-Script book.
IEEEtran|IEEE conference and journal papers.
revtex4-2|APS / AIP physics journals (REVTeX).
elsarticle|Elsevier journal articles.
acmart|ACM publications.
llncs|Springer Lecture Notes in Computer Science.
svjour3|Springer journals.
standalone|Single figure or table, cropped to its content.
minimal|Bare-bones class for testing.
moderncv|Modern CV / résumé class.
tufte-latex|Tufte-style handouts with margin notes.
`;
export const commandDocs = new Map();
for (const row of lines.trim().split('\n')) {
  const [name, sig, desc, example] = row.split('|');
  commandDocs.set(name, { sig, desc, example });
}
export const envDocs = new Map();
for (const row of envLines.trim().split('\n')) {
  const i = row.indexOf('|');
  envDocs.set(row.slice(0, i), row.slice(i + 1));
}

export function docDom(doc, title) {
  const dom = document.createElement('div');
  dom.className = 'tex-doc';
  if (doc.math) { const pv = document.createElement('div'); pv.className = 'tex-doc-math'; pv.innerHTML = mathPreview(doc.math); dom.append(pv); }
  const head = document.createElement('code');
  head.textContent = doc.sig || title;
  dom.append(head);
  const body = document.createElement('p');
  body.textContent = doc.desc;
  dom.append(body);
  if (doc.example) {
    const ex = document.createElement('pre');
    ex.textContent = doc.example;
    dom.append(ex);
  }
  return dom;
}

export const pkgDocs = new Map();
for (const row of pkgLines.trim().split('\n')) { const i = row.indexOf('|'); pkgDocs.set(row.slice(0, i), row.slice(i + 1)); }
export const classDocs = new Map();
for (const row of clsLines.trim().split('\n')) { const i = row.indexOf('|'); classDocs.set(row.slice(0, i), row.slice(i + 1)); }

// ---- fallbacks so that every vocabulary entry has a hover card
const base = (n) => /^[A-Za-z@]+/.exec(n)?.[0];
const greekSet = new Set(greek);
const symbolSet = new Set(symbols.map(base));
const operatorSet = new Set(operators);
const mathSet = new Map(mathCmds.map((n) => [base(n), n]));
const textSet = new Map(textCmds.map((n) => [base(n), n]));
const argSig = (raw) => '\\' + raw.replace(/\[\]/g, '[opt]').replace(/\{\}/g, '{arg}').replace(/<>/g, '<overlay>');
const guesses = [
  [/^(cite|parencite|textcite|autocite|footcite|citep|citet|citeauthor|citeyear|nocite)/, 'Cites a bibliography entry by its key.'],
  [/ref$/i, 'Refers to a \\label by its key.'],
  [/^(sub)*section|^chapter$|^part$|^(sub)?paragraph$/, 'Sectioning command: starts a new heading.'],
  [/^text(bf|it|sl|sc|sf|tt|rm|up|md|normal)$/, 'Switches the font style of its argument.'],
  [/^math(bb|cal|frak|scr|bf|it|rm|sf|tt)$/, 'Changes the math alphabet of its argument.'],
  [/^(h|v)(space|fill|skip)/, 'Inserts flexible or fixed space.'],
  [/^(new|renew|provide|Declare|set|def|let|edef|gdef)/, 'Definition or setup command, normally used in the preamble.'],
  [/^(bigskip|medskip|smallskip)$/, 'Adds a vertical gap.'],
  [/rule$|^hline$|^cline$|^cmidrule$/, 'Draws a horizontal rule in a table.'],
  [/^(draw|node|fill|path|coordinate|foreach|addplot|pgfmathsetmacro)/, 'TikZ / pgfplots drawing command. End TikZ statements with a semicolon.'],
  [/^(usetheme|usecolortheme|frametitle|framesubtitle|pause|only|uncover|visible|alert|titlepage)/, 'Beamer presentation command.'],
  [/^(SI|si|num|qty|unit|ang)$/, 'siunitx: typesets numbers and units.'],
  [/^(if|else|fi|expandafter|csname|endcsname|makeatletter|makeatother|string)/, 'Low-level TeX programming command.'],
];
export function docForCommand(name) {
  const ex = commandDocs.get(name);
  if (ex) return ex;
  if (greekSet.has(name)) return { sig: '\\' + name, desc: `Greek letter “${name}”. Math mode only.`, math: '\\' + name };
  if (operatorSet.has(name)) return { sig: '\\' + name, desc: `Math operator “${name}”, typeset upright. Math mode only.`, math: `\\${name}\\, x` };
  if (symbolSet.has(name)) return { sig: '\\' + name, desc: 'Math symbol. Math mode only.', math: '\\' + name };
  if (mathSet.has(name)) { const raw = mathSet.get(name); return { sig: argSig(raw), desc: 'Math command. Math mode only.', math: argSig(raw).replace(/\{arg\}/g, '{x}').replace(/\[opt\]/g, '') }; }
  const raw = textSet.get(name);
  if (raw) { const g = guesses.find(([re]) => re.test(name)); return { sig: argSig(raw), desc: g ? g[1] : 'LaTeX command. Hover shows its form; see the LaTeX reference for details.' }; }
  return null;
}
export function docForEnv(name) {
  const d = envDocs.get(name) || envDocs.get(name.replace('*', ''));
  if (d) return { sig: '\\begin{' + name + '}', desc: d };
  if (!environments.includes(name)) return null;
  return { sig: '\\begin{' + name + '}', desc: 'Environment: everything up to \\end{' + name + '} is handled by it. Provided by LaTeX or a package.' };
}
export function docForPackage(name) {
  if (pkgDocs.has(name)) return { sig: '\\usepackage{' + name + '}', desc: pkgDocs.get(name) };
  if (packages.includes(name)) return { sig: '\\usepackage{' + name + '}', desc: `LaTeX package “${name}”.` };
  return null;
}
export function docForClass(name) {
  if (classDocs.has(name)) return { sig: '\\documentclass{' + name + '}', desc: classDocs.get(name) };
  if (classes.includes(name)) return { sig: '\\documentclass{' + name + '}', desc: `Document class “${name}”.` };
  return null;
}

export function mathPreview(tex) {
  try { return katex.renderToString(tex, { throwOnError: false, output: 'html' }); } catch { return ''; }
}
