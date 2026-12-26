import { greek, operators, symbols, mathCmds, textCmds, environments, packages, classes } from './TeXVocab';
import { commandDocs } from './TeXDocs';

// A static LaTeX checker: everything a real compile would complain about that can be
// found without running TeX. Positions are offsets into the original text.

const names = (list) => list.map((n) => /^[A-Za-z@]+/.exec(n)?.[0]).filter(Boolean);
const EXTRA = `
a ab abovedisplayskip acute addcontentsline addtocontents addtolength addvspace alpha ampersand appendix arabic
arraystretch arraycolsep arrayrulewidth backslash baselineskip baselinestretch begingroup bfseries bigskip
bigskipamount boldmath bottomfraction break bullet caption cdots centerline chapter circle clearpage cline
columnsep columnseprule columnwidth conditionally copyright countdef counterwithin counterwithout dashbox
dblfloatpagefraction dbltopfraction DeclareOption DeclareRobustCommand defaultfont deg depth discretionary
displaystyle documentclass dotfill emph emergencystretch endgroup endinput enspace enskip enumi enumii enumiii
enumiv evensidemargin exp fbox fboxrule fboxsep fi filbreak fill filename flushbottom fnsymbol footnotesize
footskip footnotemark footnotetext footnoterule frame framebox fussy gdef glossary glossaryentry gobble
headheight headsep height hfil hfill hline hrule hrulefill hsize hskip huge Huge hyphenation ifdefined ifnum
ifodd iftrue iffalse ignorespaces immediate includeonly indent index indexspace inputencoding int interlinepenalty
isodd itemindent itemsep itshape jobname kern labelenumi labelenumii labelitemi labelitemii labelsep labelwidth
LARGE Large large lastbox leavevmode leftmargin leftmargini leftmarginii legend lengthtest lfoot lhead line
linebreak linespread listparindent lower makebox makeindex makelabel marginparpush marginparsep marginparwidth
markboth markright mathop mathbin mathrel mathord mathopen mathclose mathpunct mathinner mathchoice mathversion
mbox mdseries medmuskip medskip medskipamount message minus mskip multiput nobreak nocite nolinebreak nonumber
nopagebreak normalfont normalmarginpar normalsize numberline oddsidemargin offinterlineskip onecolumn opening
oval pagebreak pagecolor pagenumbering pageref pagestyle par parbox parindent parsep parskip partopsep
pdfpagewidth pdfpageheight pdfoutput penalty phantom pm pounds protect providecommand put qquad quad raggedleft
raggedright raggedbottom raisebox refstepcounter relax renewenvironment reversemarginpar rfoot rhead rightmargin
rmfamily roman Roman rule samepage savebox sbox scalebox scriptscriptstyle scriptsize scshape secnumdepth
selectfont setcounter settodepth settoheight settowidth sffamily sfcode showhyphens sidemargin skip sloppy
slshape small smallskip smallskipamount space spacefactor spacing splitfootnote stackrel stepcounter stretch
strut subitem subparagraph suppressfloats tabcolsep tabbingsep tablename tbinom textbf textcircled textfloatsep
textfraction textheight textit textmd textnormal textrm textsc textsf textsl texttt textup thefootnote thepage
thinmuskip thickmuskip thicklines thinlines thispagestyle tiny title topfraction topmargin topsep topskip
totalheight totalnumber trivlist tt twocolumn typeout typein unitlength unskip upshape usebox usefont usepackage
value vbox vcenter vfil vfill vfilneg vline vphantom vrule vsize vskip vss vtop width wlog xdef year zeta
bibitem bibliography bibliographystyle caption cite citep citet date item label lstset maketitle newcommand
newenvironment newtheorem ref renewcommand section setlength subsection subsubsection tableofcontents author
today thanks and quad hbox vbox hss ensuremath textsuperscript textsubscript textasciitilde textasciicircum
textbar textless textgreater textquotedbl textquoteleft textquoteright textquotedblleft textquotedblright
textendash textemdash textbackslash textbullet textperiodcentered textparagraph textsection
mathstrut mathbf mathit mathrm mathsf mathtt mathnormal mathcal mathbb mathfrak mathscr mathbfit boldsymbol bm
leqslant geqslant nleq ngeq lesssim gtrsim varnothing nsubseteq nsupseteq supsetneq subsetneqq complement
smallsetminus Box square blacksquare lozenge blacklozenge checkmark maltese circledast circledcirc boxplus boxtimes
dashrightarrow rightsquigarrow leadsto twoheadrightarrow rightarrowtail looparrowright curvearrowright
Longrightarrow Longleftarrow Longleftrightarrow longrightarrow longleftarrow longleftrightarrow nearrow searrow
swarrow nwarrow rightleftharpoons leftrightarrows Lleftarrow Rrightarrow vartriangle triangleleft triangleright
bigtriangleup bigtriangledown bigcirc bigsqcup biguplus bigodot bigoplus bigotimes bigvee bigwedge bigcup bigcap
sqcup sqcap sqsubset sqsupset sqsubseteq sqsupseteq uplus amalg wr diamond ddots Diamond lbrace rbrace lbrack
rbrack lvert rvert lVert rVert vert Vert arrowvert Arrowvert bracevert lgroup rgroup lmoustache rmoustache
varDelta varGamma varLambda varOmega varPhi varPi varPsi varSigma varTheta varUpsilon varXi digamma beth gimel
daleth eth Finv Game Bbbk mho backepsilon thicksim thickapprox approxeq bumpeq Bumpeq doteq fallingdotseq
risingdotseq eqcirc circeq triangleq between pitchfork shortmid shortparallel nmid nparallel nshortmid
sphericalangle measuredangle surd imath jmath wp skew limits nolimits displaylimits sideset tensor
`;
const REQUIRES = [
  [/\\includegraphics\b/, ['graphicx'], '\\includegraphics'],
  [/\\(?:mathbb|mathfrak|mathscr|mathbbm)\b/, ['amssymb', 'amsfonts', 'unicode-math', 'newtxmath', 'mathrsfs', 'bbm', 'dsfont', 'mathpazo', 'mathabx', 'lmodern'], '\\mathbb'],
  [/\\(?:textcolor|colorbox|definecolor|color)\b/, ['xcolor', 'color', 'tikz', 'pgf', 'tcolorbox', 'pgfplots', 'tikz-cd', 'colortbl', 'beamer'], '\\textcolor'],
  [/\\begin\{(?:align|alignat|gather|multline|flalign|cases|dcases|pmatrix|bmatrix|vmatrix|Bmatrix|Vmatrix|smallmatrix|aligned|gathered|alignedat|split|subequations)\*?\}|\\(?:eqref|dfrac|tfrac|binom|dbinom|tbinom|boldsymbol|operatorname|intertext|substack|tag|xrightarrow|xleftarrow|overset|underset|leqslant|geqslant)\b/, ['amsmath', 'mathtools', 'amsart', 'amsbook', 'beamer', 'revtex4-2', 'acmart', 'unicode-math'], 'amsmath'],
  [/\\(?:toprule|midrule|bottomrule|cmidrule|addlinespace)\b/, ['booktabs'], 'booktabs'],
  [/\\(?:href|hypersetup|autoref|nameref|hyperref)\b/, ['hyperref', 'beamer'], 'hyperref'],
  [/\\(?:cref|Cref|crefrange|labelcref)\b/, ['cleveref'], 'cleveref'],
  [/\\(?:citep|citet|citealp|citealt|citeauthor|citeyear)\b/, ['natbib', 'biblatex', 'achemso', 'revtex4-2'], 'natbib'],
  [/\\(?:parencite|textcite|autocite|footcite|printbibliography|addbibresource)\b/, ['biblatex'], 'biblatex'],
  [/\\(?:SI|si|num|qty|unit|ang|SIrange|numrange|SIlist)\b/, ['siunitx'], 'siunitx'],
  [/\\(?:ce|cf)\{/, ['mhchem', 'chemmacros', 'chemformula'], 'mhchem'],
  [/\\begin\{(?:tikzpicture)\}|\\tikz\b/, ['tikz', 'pgfplots', 'circuitikz', 'tikz-cd', 'pgf', 'forest', 'beamer'], 'tikz'],
  [/\\begin\{axis\}|\\addplot\b/, ['pgfplots'], 'pgfplots'],
  [/\\begin\{algorithm\*?\}/, ['algorithm', 'algorithm2e', 'algorithmic', 'algorithmicx', 'algpseudocode'], 'algorithm'],
  [/\\(?:State|Require|Ensure|If|ElsIf|EndIf|For|ForAll|EndFor|While|EndWhile|Return|Procedure|EndProcedure|Function|EndFunction|Comment)\b|\\begin\{algorithmic\}/, ['algpseudocode', 'algorithmic', 'algorithmicx', 'algorithm2e'], 'algpseudocode'],
  [/\\begin\{lstlisting\}|\\lstinline|\\lstset|\\lstinputlisting/, ['listings', 'minted'], 'listings'],
  [/\\begin\{minted\}|\\mintinline/, ['minted'], 'minted'],
  [/\\begin\{(?:subfigure|subtable)\}|\\subcaption\b/, ['subcaption', 'subfig', 'subfigure'], 'subcaption'],
  [/\\multirow\b/, ['multirow'], 'multirow'],
  [/\\(?:makecell|thead|Gape)\b/, ['makecell'], 'makecell'],
  [/\\begin\{(?:figure|table)\*?\}\[[^\]]*H[^\]]*\]/, ['float'], 'float'],
  [/\\begin\{tcolorbox\}|\\newtcolorbox/, ['tcolorbox'], 'tcolorbox'],
  [/\\begin\{proof\}|\\qedhere|\\theoremstyle|\\begin\{(?:remark|definition)\}/, ['amsthm', 'amsart', 'amsbook', 'ntheorem', 'beamer'], 'amsthm'],
  [/\\(?:doublespacing|onehalfspacing|singlespacing|setstretch)\b/, ['setspace'], 'setspace'],
  [/\\geometry\b/, ['geometry'], 'geometry'],
  [/\\(?:fancyhead|fancyfoot|fancyhf)\b/, ['fancyhdr'], 'fancyhdr'],
  [/\\todo\b/, ['todonotes'], 'todonotes'],
  [/\\(?:hl|ul|st)\{/, ['soul'], 'soul'],
  [/\\(?:uline|sout|xout|uwave)\b/, ['ulem'], 'ulem'],
  [/\\lipsum\b/, ['lipsum'], 'lipsum'],
  [/\\bm\{/, ['bm'], 'bm'],
  [/\\enquote\b/, ['csquotes'], 'csquotes'],
  [/\\begin\{wrapfigure\}/, ['wrapfig'], 'wrapfig'],
  [/\\begin\{longtable\}/, ['longtable'], 'longtable'],
  [/\\begin\{tabularx\}/, ['tabularx'], 'tabularx'],
  [/\\begin\{multicols\}/, ['multicol'], 'multicol'],
  [/\\(?:rowcolor|cellcolor|columncolor)\b/, ['colortbl', 'xcolor'], 'colortbl'],
  [/\\ifthenelse\b/, ['ifthen'], 'ifthen'],
  [/\\(?:mathscr)\b/, ['mathrsfs', 'unicode-math', 'amssymb'], 'mathrsfs'],
  [/\\(?:coloneqq|eqqcolon|mathclap|DeclarePairedDelimiter)\b/, ['mathtools'], 'mathtools'],
  [/\\begin\{(?:enumerate|itemize|description)\}\[[^\]]*=/, ['enumitem'], 'enumitem'],
  [/\\(?:xspace)\b/, ['xspace'], 'xspace'],
  [/\\(?:fontspec|setmainfont|setsansfont|setmonofont)\b/, ['fontspec'], 'fontspec'],
  [/\\(?:fancyvrb|Verb)\b|\\begin\{Verbatim\}/, ['fancyvrb'], 'fancyvrb'],
];
const CLASS_PROVIDES = {
  beamer: ['amsmath', 'amssymb', 'amsthm', 'graphicx', 'xcolor', 'hyperref', 'amsfonts', 'tikz', 'pgf'],
  amsart: ['amsmath', 'amsthm', 'amssymb', 'amsfonts'], amsbook: ['amsmath', 'amsthm', 'amssymb', 'amsfonts'],
  'revtex4-2': ['amsmath', 'amssymb', 'graphicx', 'xcolor', 'hyperref', 'amsfonts'], acmart: ['amsmath', 'amsfonts', 'graphicx', 'xcolor', 'hyperref', 'booktabs', 'natbib', 'amssymb'],
  svjour3: [], llncs: [], IEEEtran: [], elsarticle: [], memoir: ['setspace', 'amsmath'], moderncv: ['hyperref', 'xcolor'], standalone: ['graphicx', 'xcolor'],
};
const LENIENT = new Set(['tikz', 'pgfplots', 'pgf', 'tikz-cd', 'circuitikz', 'forest', 'algorithm2e', 'algpseudocode', 'algorithmicx', 'algorithmic', 'etoolbox', 'xparse', 'expl3', 'tcolorbox', 'fontspec', 'unicode-math', 'glossaries', 'acro', 'chemfig', 'chemmacros', 'chemformula', 'minted', 'luacode', 'siunitx', 'physics', 'biblatex', 'pgfgantt', 'tikz-3dplot', 'pstricks', 'xcolor', 'mdframed', 'listings', 'beamer', 'titlesec', 'pdfpages', 'import', 'subfiles', 'catchfile', 'zref', 'datatool', 'pgfmath', 'markdown', 'fvextra', 'xstring', 'ifthen', 'kvoptions', 'xkeyval', 'calc', 'cleveref', 'hyperref', 'cancel', 'bussproofs', 'tensor', 'stmaryrd', 'wasysym', 'marvosym', 'fontawesome5', 'fontawesome', 'pifont']);
const MATH_ENVS = new Set(['equation', 'align', 'alignat', 'gather', 'multline', 'flalign', 'eqnarray', 'displaymath', 'math', 'dmath', 'IEEEeqnarray', 'empheq']);
const MATH_INNER = new Set(['cases', 'dcases', 'pmatrix', 'bmatrix', 'vmatrix', 'Bmatrix', 'Vmatrix', 'smallmatrix', 'matrix', 'aligned', 'gathered', 'alignedat', 'split', 'subarray', 'psmallmatrix', 'bsmallmatrix']);
const AMP_ENVS = new Set(['tabular', 'tabularx', 'tabular*', 'longtable', 'array', 'align', 'alignat', 'flalign', 'eqnarray', 'matrix', 'pmatrix', 'bmatrix', 'vmatrix', 'Bmatrix', 'Vmatrix', 'smallmatrix', 'cases', 'dcases', 'split', 'aligned', 'alignedat', 'subarray', 'psmallmatrix', 'bsmallmatrix', 'IEEEeqnarray', 'tabbing', 'xtabular', 'supertabular', 'array*', 'tblr', 'NiceTabular', 'tabu', 'longtabu', 'tikzcd', 'tikzpicture', 'axis', 'empheq']);
const LIST_ENVS = new Set(['itemize', 'enumerate', 'description', 'list', 'trivlist', 'thebibliography', 'compactitem', 'compactenum', 'inparaenum', 'asparaenum', 'itemize*', 'enumerate*', 'description*']);
const FLOATS = new Set(['figure', 'table', 'longtable', 'wrapfigure', 'wraptable', 'subfigure', 'subtable', 'sidewaysfigure', 'sidewaystable', 'algorithm', 'listing', 'lstlisting', 'figure*', 'table*', 'minipage', 'tcolorbox', 'frame', 'xtabular', 'ltxtable', 'sidewaystable*', 'sidewaysfigure*']);
const MATH_ONLY = new Set([...names(greek), ...names(operators), ...names(symbols), ...names(mathCmds)]);
for (const ok of ['dots', 'ldots', 'text', 'mbox', 'label', 'tag', 'nonumber', 'notag', 'phantom', 'vphantom', 'hphantom', 'displaystyle', 'textstyle', 'scriptstyle', 'xspace', 'boxed', 'cancel', 'intertext', 'shortintertext', 'substack', 'qedhere', 'limits', 'nolimits', 'big', 'Big', 'bigg', 'Bigg', 'left', 'right', 'textbf', 'S', 'P', 'dag', 'ddag', 'copyright', 'pounds', 'ss', 'ae', 'AE', 'oe', 'OE', 'o', 'O', 'aa', 'AA', 'l', 'L', 'i', 'j', 'quad', 'qquad', 'textbackslash', 'underline', 'overline', 'hspace', 'vspace', 'ldots', 'ell', 'mid', 'colon', 'star', 'prime', 'top', 'bot', 'ast', 'dagger', 'ddagger', 'hat', 'bar', 'dot', 'ddot', 'tilde', 'vec', 'acute', 'grave', 'breve', 'check', 'mathring', 'sqrt', 'bullet', 'natural', 'flat', 'sharp', 'in', 'to', 'sim', 'cdots', 'vdots', 'ddots']) MATH_ONLY.delete(ok);
for (const keep of ['frac', 'dfrac', 'tfrac', 'binom', 'sum', 'prod', 'int', 'oint', 'iint', 'iiint', 'lim', 'infty', 'partial', 'nabla', 'times', 'cdot', 'pm', 'mp', 'leq', 'geq', 'neq', 'approx', 'equiv', 'subset', 'supset', 'subseteq', 'cup', 'cap', 'forall', 'exists', 'rightarrow', 'leftarrow', 'Rightarrow', 'mapsto', 'sqrt', 'cdots', 'vdots', 'ddots', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'min', 'max', 'sup', 'inf', 'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'theta', 'lambda', 'mu', 'pi', 'sigma', 'omega', 'phi', 'mathbb', 'mathcal', 'mathfrak', 'mathscr', 'in', 'to', 'sim', 'hat', 'bar', 'vec', 'tilde', 'dot', 'ddot', 'overbrace', 'underbrace', 'widehat', 'widetilde', 'xrightarrow', 'xleftarrow', 'overset', 'underset', 'stackrel', 'operatorname', 'boldsymbol']) MATH_ONLY.add(keep);
for (const textOk of ['hat', 'bar', 'dot', 'ddot', 'tilde', 'vec', 'check', 'breve', 'acute', 'grave', 'mathbb', 'mathcal', 'mathfrak', 'mathscr', 'boldsymbol', 'operatorname', 'widehat', 'widetilde', 'overset', 'underset', 'stackrel', 'xrightarrow', 'xleftarrow', 'overbrace', 'underbrace', 'sqrt']) { /* kept strict below */ void textOk; }
// \hat, \bar, \dot, \tilde... are text accents too, so they are not flagged as math-only.
for (const accent of ['hat', 'bar', 'dot', 'ddot', 'tilde', 'vec', 'check', 'breve', 'acute', 'grave']) MATH_ONLY.delete(accent);

const KNOWN = new Set([...names(greek), ...names(operators), ...names(symbols), ...names(mathCmds), ...names(textCmds), ...EXTRA.split(/\s+/).filter(Boolean), ...commandDocs.keys()]);
const KNOWN_ENVS = new Set([...environments, 'document', 'abstract', 'center', 'quote', 'quotation', 'verse', 'verbatim', 'verbatim*', 'Verbatim', 'figure', 'table', 'tabular', 'array', 'minipage', 'picture', 'thebibliography', 'titlepage', 'tabbing', 'list', 'trivlist', 'sloppypar', 'flushleft', 'flushright', 'filecontents', 'filecontents*', 'comment', 'lrbox', 'enumerate', 'itemize', 'description', 'equation', 'proof', 'frame', 'tikzcd', 'subarray', 'psmallmatrix', 'bsmallmatrix', 'dmath', 'IEEEeqnarray', 'empheq', 'wraptable', 'sidewaysfigure', 'sidewaystable', 'multicols', 'multicols*', 'tabu', 'longtabu', 'xtabular', 'supertabular', 'ltxtable', 'algorithmic', 'algorithm*', 'abstract*', 'keywords', 'acknowledgments', 'acknowledgements', 'appendices', 'otherlanguage', 'otherlanguage*', 'CJK', 'CJK*', 'cmbright', 'hyphenrules', 'otherlanguage', 'refsection', 'refsegment', 'thm', 'lem', 'prop', 'cor', 'defn', 'rem', 'ex', 'note', 'notation', 'assumption', 'hypothesis', 'problem', 'solution', 'question', 'answer', 'exercise', 'fact', 'conjecture', 'observation', 'principle']);
const PKG_SET = new Set(packages);
const CLASS_SET = new Set(classes);

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}
const suggestCache = new Map();
function suggest(word, pool) {
  const key = word + '|' + pool.size;
  if (suggestCache.has(key)) return suggestCache.get(key);
  let best = ''; let score = 3;
  for (const cand of pool) { const d = lev(word.toLowerCase(), cand.toLowerCase()); if (d < score) { score = d; best = cand; if (d === 1) break; } }
  suggestCache.set(key, best);
  return best;
}

function group(s, i) {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1, i + 1];
  }
  return null;
}

// Blank out comments and verbatim material, keeping every offset intact.
function mask(text, out) {
  const chars = text.split('');
  const blank = (from, to) => { for (let k = from; k < to && k < chars.length; k++) if (chars[k] !== '\n') chars[k] = ' '; };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '\\') {
      const verb = /^\\(verb|lstinline|mintinline)\*?/.exec(text.slice(i, i + 20));
      if (verb && !/[A-Za-z]/.test(text[i + verb[0].length] || '')) {
        let at = i + verb[0].length;
        if (verb[1] === 'lstinline' && text[at] === '[') at = text.indexOf(']', at) + 1 || at;
        const d = text[at];
        if (d && d !== '{' && d !== ' ') {
          const end = text.indexOf(d, at + 1);
          const nl = text.indexOf('\n', at + 1);
          if (end < 0 || (nl >= 0 && nl < end)) { out.push({ from: i, to: at + 1, severity: 'error', message: `\\${verb[1]} text is not closed: add a matching “${d}” on the same line` }); blank(at + 1, nl < 0 ? text.length : nl); i = nl < 0 ? text.length : nl; continue; }
          blank(at + 1, end); i = end + 1; continue;
        }
        if (d === '{') { const g = group(text, at); if (g) { blank(at + 1, g[1] - 1); i = g[1]; continue; } }
      }
      const env = /^\\begin\{(verbatim\*?|Verbatim\*?|lstlisting|minted|comment|filecontents\*?|alltt)\}/.exec(text.slice(i, i + 40));
      if (env) {
        const close = `\\end{${env[1]}}`;
        const end = text.indexOf(close, i + env[0].length);
        if (end < 0) { i += env[0].length; continue; }
        blank(i + env[0].length, end);
        i = end + close.length; continue;
      }
      i += 2; continue;
    }
    if (c === '%') {
      const nl = text.indexOf('\n', i);
      blank(i, nl < 0 ? text.length : nl);
      i = nl < 0 ? text.length : nl; continue;
    }
    i++;
  }
  return chars.join('');
}

const GREEK_U = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega', 'Γ': 'Gamma', 'Δ': 'Delta', 'Θ': 'Theta', 'Λ': 'Lambda', 'Ξ': 'Xi', 'Π': 'Pi', 'Σ': 'Sigma', 'Φ': 'Phi', 'Ψ': 'Psi', 'Ω': 'Omega', '∞': 'infty', '≤': 'leq', '≥': 'geq', '≠': 'neq', '±': 'pm', '×': 'times', '∑': 'sum', '∫': 'int', '√': 'sqrt{}', '→': 'to', '∈': 'in', '∂': 'partial', '≈': 'approx' };
function colSpec(spec) {
  let s = spec.replace(/[<>@!]\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '');
  s = s.replace(/\*\{(\d+)\}\{([^{}]*)\}/g, (_, n, inner) => inner.repeat(Number(n)));
  s = s.replace(/[pmbwWX]\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, 'p').replace(/[|\s]/g, '');
  const valid = /^[lcrpSsdD]*$/.test(s.replace(/[<>@!]/g, ''));
  return { count: (s.match(/[lcrpSsdD]/g) || []).length, valid };
}

export function computeProblems(text, { files = [], bibFiles = [], docId = '' } = {}) {
  void docId;
  const out = [];
  const m = mask(text, out);
  const len = text.length;
  const add = (from, to, severity, message, fix) => out.push({ from: Math.max(0, from), to: Math.min(len, Math.max(to, from + 1)), severity, message, fix });
  const hasText = m.replace(/\s/g, '').length > 0;
  if (!hasText) return out;
  const fileSet = new Set(files);
  const lower = new Map(files.map((f) => [f.toLowerCase(), f]));
  const docStart = m.indexOf('\\begin{document}');
  const full = docStart >= 0 || /\\documentclass\b/.test(m);
  const packagesUsed = new Map();
  const lineEnd = (pos) => { const k = text.indexOf('\n', pos); return k < 0 ? len : k; };
  const lastPkg = [...m.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g)].pop();
  const clsMatch = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/.exec(m);
  const pkgAnchor = lastPkg ? lineEnd(lastPkg.index + lastPkg[0].length) : clsMatch ? lineEnd(clsMatch.index + clsMatch[0].length) : 0;
  const addPackage = (name) => ({ label: `Add \\usepackage{${name}}`, changes: [{ from: pkgAnchor, insert: (pkgAnchor ? '\n' : '') + `\\usepackage{${name}}` + (pkgAnchor ? '' : '\n') }] });
  const endDocAt = (() => { const k = m.lastIndexOf('\\end{document}'); return k < 0 ? len : k; })();
  const userCmds = new Set();
  const userEnvs = new Set();

  // ---- definitions
  for (const r of m.matchAll(/\\(?:re)?newcommand\*?\s*\{?\\([A-Za-z@]+)|\\providecommand\*?\s*\{?\\([A-Za-z@]+)|\\DeclareMathOperator\*?\s*\{\\([A-Za-z]+)|\\(?:g|e|x)?def\s*\\([A-Za-z@]+)|\\let\s*\\([A-Za-z@]+)|\\(?:New|Renew|Provide|Declare)DocumentCommand\s*\{?\\([A-Za-z@]+)|\\DeclareRobustCommand\*?\s*\{?\\([A-Za-z@]+)|\\DeclarePairedDelimiter\s*\{\\([A-Za-z]+)|\\newif\s*\\if([A-Za-z]+)|\\newcounter\s*\{([A-Za-z]+)\}|\\newlength\s*\{?\\([A-Za-z]+)|\\newsavebox\s*\{?\\([A-Za-z]+)|\\newcommand\s*\{\\([A-Za-z]+)\}/g)) {
    const name = r.slice(1).find(Boolean);
    userCmds.add(name);
    if (r[9]) { userCmds.add('if' + r[9]); userCmds.add(r[9] + 'true'); userCmds.add(r[9] + 'false'); }
    if (r[10]) userCmds.add('the' + r[10]);
  }
  for (const r of m.matchAll(/\\newtheorem\*?\s*\{([^}]+)\}|\\newenvironment\s*\{([^}]+)\}|\\renewenvironment\s*\{([^}]+)\}|\\newtcolorbox\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}|\\NewDocumentEnvironment\s*\{([^}]+)\}|\\newmdenv\s*(?:\[[^\]]*\])?\s*\{?([^}\s]+)|\\declaretheorem\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}|\\newlist\s*\{([^}]+)\}/g)) userEnvs.add(r.slice(1).find(Boolean));
  const defined = new Map();
  for (const r of m.matchAll(/\\newcommand\*?\s*\{?\\([A-Za-z@]+)\}?|\\newenvironment\s*\{([^}]+)\}|\\newtheorem\*?\s*\{([^}]+)\}/g)) {
    const name = r[1] || r[2] || r[3];
    const kind = r[1] ? 'c' : r[2] ? 'e' : 't';
    const key = kind + name;
    if (defined.has(key)) add(r.index, r.index + r[0].length, 'error', `${kind === 'c' ? '\\' + name : name} is already defined — use \\renewcommand to redefine`);
    else defined.set(key, r.index);
    if (kind === 'c' && KNOWN.has(name) && !/\\(?:re|provide)newcommand/.test(m.slice(Math.max(0, r.index - 3), r.index + 4))) add(r.index, r.index + r[0].length, 'error', `\\${name} is already a LaTeX command: use \\renewcommand, or pick another name`);
  }
  for (const r of m.matchAll(/\\renewcommand\*?\s*\{?\\([A-Za-z@]+)\}?/g)) {
    if (!KNOWN.has(r[1]) && !userCmds.has(r[1]) || (userCmds.has(r[1]) && !KNOWN.has(r[1]) && !new RegExp(`\\\\newcommand\\*?\\s*\\{?\\\\${r[1]}\\b`).test(m))) add(r.index, r.index + r[0].length, 'warning', `\\renewcommand on \\${r[1]}, which was never defined: use \\newcommand`);
  }

  // ---- document skeleton
  const classes_ = [...m.matchAll(/\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g)];
  const begins = [...m.matchAll(/\\begin\{document\}/g)];
  const ends = [...m.matchAll(/\\end\{document\}/g)];
  if (docStart >= 0 && !classes_.length) add(docStart, docStart + 16, 'error', 'Missing \\documentclass: every full document starts with e.g. \\documentclass{article}');
  if (classes_.length > 1) for (const c of classes_.slice(1)) add(c.index, c.index + c[0].length, 'error', 'Only one \\documentclass is allowed');
  if (classes_[0]) {
    const before = m.slice(0, classes_[0].index).replace(/\s+/g, '');
    if (before && !/^(\\PassOptionsToPackage\{[^}]*\}\{[^}]*\}|\\RequirePackage\{[^}]*\})+$/.test(before)) add(classes_[0].index, classes_[0].index + 14, 'warning', '\\documentclass must be the first command in the file');
    const cls = classes_[0][2].trim();
    if (!CLASS_SET.has(cls) && !fileSet.has(cls + '.cls')) add(classes_[0].index + classes_[0][0].indexOf('{') + 1, classes_[0].index + classes_[0][0].length - 1, 'info', `Unknown document class “${cls}”: it may not be installed`);
    if (docStart < 0) add(classes_[0].index, classes_[0].index + classes_[0][0].length, 'error', 'Missing \\begin{document}');
  }
  if (begins.length > 1) for (const b of begins.slice(1)) add(b.index, b.index + b[0].length, 'error', 'Only one \\begin{document} is allowed');
  if (begins.length && !ends.length) add(begins[0].index, begins[0].index + 16, 'error', 'Missing \\end{document}: the document is never closed', { label: 'Add \\end{document}', changes: [{ from: len, insert: (text.endsWith('\n') ? '' : '\n') + '\\end{document}\n' }] });
  if (ends.length > 1) for (const e of ends.slice(1)) add(e.index, e.index + e[0].length, 'error', 'Only one \\end{document} is allowed');
  if (ends.length && !begins.length && classes_.length) add(ends[0].index, ends[0].index + ends[0][0].length, 'error', '\\end{document} without \\begin{document}');
  if (ends[0]) {
    const after = m.slice(ends[0].index + ends[0][0].length);
    const hit = /\S/.exec(after);
    if (hit) add(ends[0].index + ends[0][0].length + hit.index, ends[0].index + ends[0][0].length + hit.index + 1, 'warning', 'Everything after \\end{document} is ignored');
  }
  if (docStart > 0) {
    const head = m.slice(0, docStart);
    const bodyCmd = /\\(?:includegraphics|section|subsection|subsubsection|chapter|maketitle|textbf|textit|emph|item|caption|begin\{(?:figure|table|itemize|enumerate|center|abstract|equation|align|tabular)\})/g;
    let hit;
    while ((hit = bodyCmd.exec(head))) add(hit.index, hit.index + hit[0].length, 'error', 'This belongs after \\begin{document}: LaTeX stops with “Missing \\begin{document}”');
  }

  // ---- packages
  const loaded = new Set();
  for (const r of m.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g)) {
    const listStart = r.index + r[0].lastIndexOf('{') + 1;
    let off = 0;
    if (docStart >= 0 && r.index > docStart) add(r.index, r.index + r[0].length, 'error', '\\usepackage can only be used in the preamble (before \\begin{document})');
    for (const piece of r[2].split(',')) {
      const name = piece.trim();
      const at = listStart + off + piece.indexOf(name);
      off += piece.length + 1;
      if (!name) { add(r.index, r.index + r[0].length, 'error', 'Empty package name'); continue; }
      if (loaded.has(name)) add(at, at + name.length, 'warning', `Package “${name}” is loaded twice`, r[2].includes(',') ? undefined : { label: 'Remove the duplicate', changes: [{ from: Math.max(0, r.index - (text[r.index - 1] === '\n' ? 1 : 0)), to: r.index + r[0].length }] });
      loaded.add(name);
      if (!PKG_SET.has(name) && !fileSet.has(name + '.sty')) add(at, at + name.length, 'info', `Unknown package “${name}”: check the spelling, or add ${name}.sty with “Add files”`);
      packagesUsed.set(name, at);
    }
  }
  const classProvided = new Set(CLASS_PROVIDES[classes_[0]?.[2]?.trim()] || []);
  const have = (list) => list.some((p) => loaded.has(p) || classProvided.has(p));
  if (full) {
    for (const [re, pkgs, label] of REQUIRES) {
      if (have(pkgs)) continue;
      const g = new RegExp(re.source, 'g');
      let hit; let n = 0;
      while ((hit = g.exec(m)) && n < 3) { n++; add(hit.index, hit.index + hit[0].length, 'error', `${label === 'amsmath' ? 'This needs' : `${label} needs`} \\usepackage{${pkgs[0]}} in the preamble`, addPackage(pkgs[0])); }
    }
    if (loaded.has('biblatex') && loaded.has('natbib')) add(packagesUsed.get('natbib'), packagesUsed.get('natbib') + 6, 'error', 'biblatex and natbib clash: load only one of them');
    if (loaded.has('fontspec') && loaded.has('inputenc')) add(packagesUsed.get('inputenc'), packagesUsed.get('inputenc') + 8, 'info', 'inputenc is not needed with XeLaTeX/LuaLaTeX (fontspec)');
    if (loaded.has('subfig') && loaded.has('subcaption')) add(packagesUsed.get('subfig'), packagesUsed.get('subfig') + 6, 'error', 'subfig and subcaption clash: load only one');
    if (loaded.has('hyperref') && /\\usepackage[^\n]*\{(?:cleveref|natbib|bookmark)\}/.test(m.slice(m.indexOf('\\usepackage{hyperref}') + 1)) === false) void 0;
  }

  // ---- lenient: packages that add unknowable commands
  const lenient = [...loaded].some((p) => LENIENT.has(p)) || /\\(?:makeatletter|ExplSyntaxOn|csname|directlua|newcommand\*?\s*\{?\\[A-Za-z]*@)/.test(m) || /\\documentclass(?:\[[^\]]*\])?\{(?:beamer|standalone|moderncv)\}/.test(m);
  const hasLocalSty = files.some((f) => /\.(sty|cls)$/.test(f));

  // ---- main scan
  const body = docStart >= 0 ? docStart + 16 : 0;
  const stack = [];
  const braces = [];
  const mathStack = [];
  const lefts = [];
  const mathSegs = [];
  const plain = m.split('');
  const envs = [];
  let i = 0;
  let paraBlank = false;
  const mathStartOf = () => mathStack[mathStack.length - 1];
  const inMath = () => mathStack.length > 0;
  const blankPlain = (a, b) => { for (let k = a; k < b; k++) if (plain[k] !== '\n') plain[k] = ' '; };
  const SKIP_FIRST_ARG = new Set(['label', 'ref', 'eqref', 'pageref', 'autoref', 'cref', 'Cref', 'vref', 'nameref', 'cite', 'citep', 'citet', 'citeauthor', 'citeyear', 'parencite', 'textcite', 'autocite', 'footcite', 'nocite', 'includegraphics', 'input', 'include', 'url', 'href', 'usepackage', 'RequirePackage', 'documentclass', 'bibliography', 'bibliographystyle', 'addbibresource', 'begin', 'end', 'hyperref', 'graphicspath', 'lstinputlisting', 'includepdf', 'hypersetup', 'setmainfont', 'newtheorem', 'theoremstyle', 'pagestyle', 'thispagestyle', 'setlength', 'setcounter', 'addtocounter', 'definecolor', 'usetikzlibrary', 'newcommand', 'renewcommand', 'providecommand', 'DeclareMathOperator', 'newenvironment', 'renewenvironment', 'def', 'gdef', 'edef', 'xdef', 'let', 'newif', 'newcounter', 'newlength', 'geometry', 'lstset', 'captionsetup', 'newtcolorbox', 'DeclarePairedDelimiter', 'NewDocumentCommand', 'RenewDocumentCommand', 'ProvideDocumentCommand', 'DeclareRobustCommand', 'newcolumntype', 'DeclareOption', 'ProcessOptions', 'PassOptionsToPackage', 'ifthenelse', 'label*', 'crefname', 'Crefname', 'sisetup', 'AtBeginDocument', 'AtEndDocument', 'foreach', 'pgfplotsset', 'tikzset', 'tikzstyle', 'colorlet', 'mintinline', 'bibitem', 'setmonofont', 'setsansfont', 'hspace', 'vspace', 'hspace*', 'vspace*', 'rule', 'parbox', 'makebox', 'framebox', 'resizebox', 'scalebox', 'rotatebox']);
  const ALIGN_TOP = () => envs.length && AMP_ENVS.has(envs[envs.length - 1].name);
  const checkBody = () => i >= body;

  while (i < m.length) {
    const c = m[i];
    if (c === '\n') {
      let j = i + 1;
      while (j < m.length && (m[j] === ' ' || m[j] === '\t')) j++;
      if (m[j] === '\n') {
        paraBlank = true;
        const top = mathStack[mathStack.length - 1];
        if (top && (top.kind === '$' || top.kind === '$$')) {
          add(top.pos, top.pos + top.kind.length, 'error', 'Missing $ inserted: this math is still open at a blank line (paragraph break)');
          if (top.kind === '$') mathSegs.push([top.pos, i]); mathStack.pop();
        }
      }
      i++; continue;
    }
    if (c === '\\') {
      const nx = m[i + 1];
      if (nx === undefined) { add(i, i + 1, 'error', 'A backslash at the very end of the file'); break; }
      if (nx === '\\') {
        // line break: check for a blank line right after
        const rest = /^\\\\\*?(?:\[[^\]]*\])?[ \t]*\n[ \t]*\n/.exec(m.slice(i, i + 80));
        if (rest && !ALIGN_TOP() && !inMath() && checkBody() && envs.length === 0) add(i, i + 2, 'warning', 'There is no line here to end: remove \\\\ before a blank line');
        i += 2; continue;
      }
      if (nx === '[') {
        if (inMath() && mathStartOf().kind === '$$') { i += 2; continue; }
        if (inMath() && mathStartOf().kind !== '\\[') { add(i, i + 2, 'error', 'Display math \\[ inside math mode'); i += 2; continue; }
        if (!inMath()) mathStack.push({ kind: '\\[', pos: i });
        i += 2; continue;
      }
      if (nx === ']') {
        const top = mathStartOf();
        if (!top || top.kind !== '\\[') add(i, i + 2, 'error', '\\] closes display math that was never opened with \\[');
        else { mathSegs.push([top.pos + 2, i]); mathStack.pop(); }
        i += 2; continue;
      }
      if (nx === '(') { if (inMath()) add(i, i + 2, 'error', 'Math mode started inside math mode'); else mathStack.push({ kind: '\\(', pos: i }); i += 2; continue; }
      if (nx === ')') { const top = mathStartOf(); if (!top || top.kind !== '\\(') add(i, i + 2, 'error', '\\) closes inline math that was never opened with \\('); else { mathSegs.push([top.pos + 2, i]); mathStack.pop(); } i += 2; continue; }
      if (!/[A-Za-z@]/.test(nx)) {
        if ((nx === '_' || nx === '&' || nx === '%' || nx === '#' || nx === '$' || nx === '{' || nx === '}' || nx === ' ' || nx === ',' || nx === ';' || nx === ':' || nx === '!' || nx === '|' || nx === '/' || nx === '-' || nx === '@' || nx === "'" || nx === '"' || nx === '`' || nx === '^' || nx === '~' || nx === '=' || nx === '.' || nx === '>' || nx === '<' || nx === '+' || nx === '*' || nx === '(' )) { blankPlain(i, i + 2); i += 2; continue; }
        add(i, i + 2, 'info', `Unusual control symbol \\${nx}`);
        i += 2; continue;
      }
      const r = /^\\([A-Za-z@]+)(\*?)/.exec(m.slice(i, i + 60));
      const name = r[1];
      const end = i + r[0].length;
      blankPlain(i, end);
      if (name === 'begin' || name === 'end') {
        const g = group(m, end);
        if (!g) { add(i, end, 'error', `\\${name} needs an environment name in braces`); i = end; continue; }
        const envName = g[0].trim();
        blankPlain(i, g[1]);
        if (!envName) { add(i, g[1], 'error', `\\${name}{} has no environment name`); i = g[1]; continue; }
        if (name === 'begin') {
          const top = envs[envs.length - 1];
          if (envName === 'document') { envs.push({ name: envName, pos: i, to: g[1], items: 0 }); i = g[1]; continue; }
          if (!KNOWN_ENVS.has(envName) && !userEnvs.has(envName) && !lenient && !hasLocalSty && !KNOWN_ENVS.has(envName.replace('*', ''))) {
            const hint = suggest(envName, KNOWN_ENVS);
            add(i, g[1], 'warning', `Unknown environment “${envName}”${hint ? ` — did you mean “${hint}”?` : ''}: LaTeX says “Environment ${envName} undefined”`, hint ? { label: `Change to ${hint}`, changes: [{ from: g[2], to: g[2] + g[0].length, insert: hint }, ...endRename(envName, hint, g[1])] } : undefined);
          }
          const base = envName.replace('*', '');
          if (MATH_ENVS.has(base)) {
            if (inMath()) add(i, g[1], 'error', `\\begin{${envName}} cannot be used inside math mode`);
            else mathStack.push({ kind: 'env', name: envName, pos: i, from: g[1] });
          } else if (MATH_INNER.has(base) && !inMath() && checkBody()) add(i, g[1], 'error', `\\begin{${envName}} must be inside math mode (put it in $…$, \\[…\\] or equation)`);
          if (envName === 'abstract' && docStart >= 0 && i < docStart) void 0;
          if (envName === 'itemize' || envName === 'enumerate' || envName === 'description') {
            const opt = /^\s*\[([^\]]*)\]/.exec(m.slice(g[1], g[1] + 120));
            void opt;
          }
          if (/^(?:figure|table)\*?$/.test(envName)) {
            const opt = /^\s*\[([^\]]*)\]/.exec(m.slice(g[1], g[1] + 40));
            if (opt && /[^htbp!H]/.test(opt[1])) add(g[1] + opt[0].indexOf('[') + 1, g[1] + opt[0].length - 1, 'error', `Unknown float placement “${opt[1]}”: use letters from h, t, b, p, ! and H`, { label: 'Use [htbp]', changes: [{ from: g[1] + opt[0].indexOf('[') + 1, to: g[1] + opt[0].length - 1, insert: 'htbp' }] });
          }
          if (/^(?:tabular\*?|tabularx|longtable|array)$/.test(envName)) {
            let at = g[1];
            if (envName === 'tabular*' || envName === 'tabularx') { const w = group(m, skipWs(m, at)); if (w) at = w[1]; }
            const opt = /^\s*\[[^\]]*\]/.exec(m.slice(at, at + 20));
            if (opt) at += opt[0].length;
            const spec = group(m, skipWs(m, at));
            if (!spec) add(i, g[1], 'error', `\\begin{${envName}} needs a column specification, e.g. {lcr}`);
            else {
              const parsed = colSpec(spec[0]);
              if (!parsed.valid) add(spec[2], spec[2] + spec[0].length, 'error', `Unknown column type in “${spec[0]}”: use l, c, r, p{…} (and |, @{}, >{}, <{} between)`);
              envs.push({ name: envName, pos: i, to: g[1], cols: parsed.count, specEnd: spec[1], items: 0 });
              i = g[1]; continue;
            }
          }
          if (envName === 'tikzpicture' || envName === 'axis') { envs.push({ name: envName, pos: i, to: g[1], items: 0, tikz: true }); i = g[1]; continue; }
          envs.push({ name: envName, pos: i, to: g[1], items: 0, top });
        } else {
          const top = envs[envs.length - 1];
          if (!top) add(i, g[1], 'error', `\\end{${envName}} has no matching \\begin`, { label: 'Remove this \\end', changes: [{ from: i, to: g[1] }] });
          else if (top.name !== envName) {
            add(i, g[1], 'error', `\\end{${envName}} does not match \\begin{${top.name}} (line ${m.slice(0, top.pos).split('\n').length}): LaTeX says “\\begin{${top.name}} ended by \\end{${envName}}”`, { label: `Change to \\end{${top.name}}`, changes: [{ from: g[2], to: g[2] + g[0].length, insert: top.name }] });
            const k = envs.map((e) => e.name).lastIndexOf(envName);
            if (k >= 0) { for (const lost of envs.slice(k + 1)) add(lost.pos, lost.to, 'error', `\\begin{${lost.name}} is never closed`); envs.length = k; popEnvChecks(envs, k, envName, i); }
          } else {
            envs.pop();
            popEnvChecks([...envs, top], envs.length, envName, i, top, g[1]);
          }
          const base = envName.replace('*', '');
          const mtop = mathStartOf();
          if (MATH_ENVS.has(base) && mtop && mtop.kind === 'env') { mathSegs.push([mtop.from, i]); mathStack.pop(); }
        }
        i = g[1]; continue;
      }
      if (name === 'item') {
        const inList = envs.some((e) => LIST_ENVS.has(e.name) || userEnvs.has(e.name));
        if (!inList && checkBody() && !lenient) add(i, end, 'error', '\\item outside a list: put it inside itemize, enumerate or description');
        for (let k = envs.length - 1; k >= 0; k--) if (LIST_ENVS.has(envs[k].name)) { envs[k].items++; break; }
        i = end; continue;
      }
      if (name === 'left' || name === 'middle') { if (name === 'left') lefts.push({ pos: i, math: mathStack.length }); if (checkBody() && !inMath()) add(i, end, 'error', `\\${name} only works in math mode`); i = end; continue; }
      if (name === 'right') { if (!lefts.length) add(i, end, 'error', '\\right without a matching \\left'); else lefts.pop(); i = end; continue; }
      if (name === 'caption') {
        const inFloat = envs.some((e) => FLOATS.has(e.name) || e.name.endsWith('figure') || e.name.endsWith('table'));
        if (!inFloat && checkBody()) add(i, end, 'error', '\\caption outside a figure or table: LaTeX says “\\caption outside float”');
        const g = group(m, skipWs(m, end + (m[skipWs(m, end)] === '[' ? m.indexOf(']', end) - end + 1 : 0)));
        if (g && !g[0].trim()) add(i, g[1], 'info', 'Empty caption');
      }
      // arguments that are raw text
      if (name === 'verb') { i = end; continue; }
      if (name === 'label') {
        const g = group(m, end);
        if (g && !g[0].trim()) add(i, g[1], 'error', 'Empty \\label{}');
        i = end; continue;
      }
      if (/^(?:section|subsection|subsubsection|chapter|part|paragraph)$/.test(name) && !r[2]) {
        const o = m[skipWs(m, end)] === '[' ? m.indexOf(']', end) + 1 : end;
        const g = group(m, skipWs(m, o));
        if (g && !g[0].trim()) add(i, g[1], 'warning', `Empty \\${name}{} title`);
      }
      if (name === 'item') { i = end; continue; }
      // math-only commands used in text
      if (!inMath() && checkBody() && !defensive(name) && MATH_ONLY.has(name) && !userCmds.has(name) && !envs.some((e) => e.tikz)) {
        add(i, end, 'error', `Missing $ inserted: \\${name} is a math command used in text mode. Put it in $…$`);
      }
      // unknown command
      if (!KNOWN.has(name) && !userCmds.has(name) && !name.includes('@') && !lenient && !hasLocalSty && !/^(?:the|if|fi)/.test(name) && !/(?:true|false)$/.test(name)) {
        const hint = suggest(name, KNOWN);
        add(i, end, 'warning', `Undefined control sequence \\${name}${hint ? ` — did you mean \\${hint}?` : ''}`, hint ? { label: `Change to \\${hint}`, changes: [{ from: i + 1, to: end, insert: hint }] } : undefined);
      }
      const dep = DEPRECATED[name];
      if (dep) add(i, end, 'info', `\\${name} is obsolete: ${dep}`);
      if (ARGS[name] !== undefined && !(m[end] === '*' )) argCheck(name, i, end);
      if (SKIP_FIRST_ARG.has(name)) {
        let at = end;
        if (m[at] === '*') at++;
        // keep optional args out of text-mode scans
        let k = skipWs(m, at);
        while (m[k] === '[') { const close = m.indexOf(']', k); if (close < 0) break; blankPlain(k, close + 1); k = skipWs(m, close + 1); }
        const g = m[k] === '{' ? group(m, k) : null;
        if (g) {
          blankPlain(k, g[1]);
          const defs = /^(?:newcommand|renewcommand|providecommand|DeclareMathOperator|newenvironment|renewenvironment|def|gdef|edef|xdef|NewDocumentCommand|RenewDocumentCommand|DeclareRobustCommand|ProvideDocumentCommand|newcolumntype|DeclarePairedDelimiter|newtcolorbox|AtBeginDocument|AtEndDocument|newtheorem)$/.test(name);
          if (defs) {
            let at2 = g[1];
            for (let n = 0; n < 4; n++) {
              at2 = skipWs(m, at2);
              if (m[at2] === '[') { const cl = m.indexOf(']', at2); if (cl < 0) break; blankPlain(at2, cl + 1); at2 = cl + 1; continue; }
              const g2 = group(m, at2);
              if (!g2) break;
              blankPlain(at2, g2[1]); at2 = g2[1];
            }
            i = at2; continue;
          }
          if (name === 'href') { const g2 = group(m, g[1]); void g2; }
          i = g[1]; continue;
        }
      }
      if (name === 'def' || name === 'gdef' || name === 'edef' || name === 'xdef') {
        const brace = m.indexOf('{', end);
        const g = brace >= 0 ? group(m, brace) : null;
        if (g) { blankPlain(i, g[1]); i = g[1]; continue; }
      }
      i = end; continue;
    }
    if (c === '$') {
      const dbl = m[i + 1] === '$';
      const top = mathStartOf();
      if (top && top.kind === 'env') { add(i, i + 1, 'error', `Extra $ inside \\begin{${top.name}}: you are already in math mode`); i += dbl ? 2 : 1; continue; }
      if (top && ((dbl && top.kind === '$$') || (!dbl && top.kind === '$'))) { mathSegs.push([top.pos + top.kind.length, i]); mathStack.pop(); i += dbl ? 2 : 1; continue; }
      if (top && top.kind === '$$' && !dbl) { add(i, i + 1, 'error', 'Display math opened with $$ must be closed with $$'); i++; continue; }
      if (top && top.kind === '$' && dbl) { mathSegs.push([top.pos + 1, i]); mathStack.pop(); i += 1; continue; }
      if (top) { add(i, i + 1, 'error', 'Math delimiters do not match'); i++; continue; }
      if (dbl) add(i, i + 2, 'info', 'Prefer \\[ … \\] over $$ … $$ (better spacing)');
      mathStack.push({ kind: dbl ? '$$' : '$', pos: i });
      blankPlain(i, i + (dbl ? 2 : 1));
      i += dbl ? 2 : 1; continue;
    }
    if (c === '{') { braces.push({ pos: i, math: mathStack.length, env: envs.length }); i++; continue; }
    if (c === '}') {
      if (!braces.length) add(i, i + 1, 'error', 'Too many }’s: this closing brace has no opening brace', { label: 'Remove this }', changes: [{ from: i, to: i + 1 }] });
      else braces.pop();
      i++; continue;
    }
    if (!inMath() && checkBody() && !envs.some((e) => e.tikz)) {
      const insideAlign = envs.some((e) => AMP_ENVS.has(e.name));
      if (c === '_' && !envs.some((e) => e.tikz && false)) add(i, i + 1, 'error', 'Missing $ inserted: “_” is only for math (subscripts). Write \\_ for a literal underscore', { label: 'Escape as \\_', changes: [{ from: i, to: i + 1, insert: '\\_' }] });
      else if (c === '^') add(i, i + 1, 'error', 'Missing $ inserted: “^” is only for math (superscripts). Write \\^{} for a literal caret', { label: 'Escape as \\^{}', changes: [{ from: i, to: i + 1, insert: '\\^{}' }] });
      else if (c === '&' && !insideAlign) add(i, i + 1, 'error', 'Misplaced alignment tab character &. Write \\& for a literal ampersand', { label: 'Escape as \\&', changes: [{ from: i, to: i + 1, insert: '\\&' }] });
      else if (c === '#' && !/\\(?:newcommand|def|renewcommand)/.test(m.slice(Math.max(0, i - 120), i))) add(i, i + 1, 'error', 'Illegal parameter number: write \\# for a literal hash', { label: 'Escape as \\#', changes: [{ from: i, to: i + 1, insert: '\\#' }] });
      else if (c === '"') { add(i, i + 1, 'info', 'Straight quote: use `` and \'\' for opening and closing quotation marks'); }
    } else if (inMath() && c === '&' && !envs.some((e) => AMP_ENVS.has(e.name)) && checkBody()) {
      add(i, i + 1, 'error', 'Misplaced alignment tab character &: use align, aligned, cases or a matrix');
    }
    i++;
  }
  function endRename(from, to, afterBegin) {
    const close = `\\end{${from}}`;
    const k = m.indexOf(close, afterBegin);
    return k < 0 ? [] : [{ from: k + 5, to: k + 5 + from.length, insert: to }];
  }
  function skipWs(s, at) { let k = at; while (s[k] === ' ' || s[k] === '\t' || s[k] === '\n') k++; return k; }
  function defensive(name) { return name === 'dots' || name === 'ldots'; }
  function argCheck(name, at, end) {
    const need = ARGS[name];
    let k = end;
    if (OPTIONAL.has(name)) { k = skipWs(m, k); while (m[k] === '[') { const cl = m.indexOf(']', k); if (cl < 0) break; k = cl + 1; } }
    for (let n = 0; n < need; n++) {
      k = skipWs(m, k);
      // \newtheorem{env}[shared counter]{Title} puts its optional argument between the braces.
      if (name === 'newtheorem') while (m[k] === '[') { const cl = m.indexOf(']', k); if (cl < 0) break; k = skipWs(m, cl + 1); }
      if (m[k] === '{') { const g = group(m, k); if (!g) { add(at, end, 'error', `\\${name}: the { after it is never closed`); return; } k = g[1]; continue; }
      if (SINGLE.has(name) && inMath() && /[A-Za-z0-9\\]/.test(m[k] || '')) { k += m[k] === '\\' ? /^\\(?:[A-Za-z]+|.)/.exec(m.slice(k))[0].length : 1; continue; }
      add(at, end, 'error', `\\${name} needs ${need === 1 ? 'an argument' : need + ' arguments'} in braces: \\${name}${'{…}'.repeat(need)}`);
      return;
    }
  }
  function popEnvChecks(list, index, envName, at, entry, afterEnd) {
    const e = entry || list[index];
    if (!e) return;
    if (LIST_ENVS.has(e.name) && e.name !== 'thebibliography' && e.items === 0) add(e.pos, e.to, 'error', `Empty ${e.name} list: LaTeX says “Something's wrong--perhaps a missing \\item”`, { label: 'Add an \\item', changes: [{ from: e.to, insert: '\n  \\item ' }] });
    if (e.cols) {
      const contentStart = e.specEnd;
      const content = m.slice(contentStart, at);
      let depth = 0; let amps = 0; let rowStart = contentStart; let hasMulti = false;
      const flush = (rowEnd) => {
        const row = content.slice(rowStart - contentStart, rowEnd - contentStart);
        hasMulti = /\\multicolumn/.test(row);
        if (!hasMulti && amps + 1 > e.cols && row.replace(/\\(?:hline|toprule|midrule|bottomrule)/g, '').trim()) add(rowStart, rowEnd, 'error', `Too many columns: this row has ${amps + 1} cells but the table has ${e.cols} (extra & at “${row.trim().slice(0, 18)}…”). Check the {…} spec after \\begin{${e.name}}`);
        amps = 0;
      };
      for (let k = 0; k < content.length; k++) {
        const ch = content[k];
        if (ch === '\\') { if (content[k + 1] === '\\') { flush(contentStart + k); rowStart = contentStart + k + 2; } k++; continue; }
        if (ch === '{') depth++; else if (ch === '}') depth--; else if (ch === '&' && depth === 0) amps++;
      }
      flush(at);
    }
    if (/^(?:figure|table)\*?$/.test(e.name)) {
      const inner = m.slice(e.to, at);
      const cap = inner.search(/\\caption\b/);
      const lab = inner.search(/\\label\b/);
      if (lab >= 0 && cap >= 0 && lab < cap) add(e.to + lab, e.to + lab + 6, 'info', 'Put \\label after \\caption, or the reference will point to the section instead of the figure');
      if (cap < 0) add(e.pos, e.to, 'info', `This ${e.name} has no \\caption`);
      if (e.name.startsWith('figure') && !/\\includegraphics|\\begin\{(?:tikzpicture|subfigure|minipage|axis)\}|\\input/.test(inner)) add(e.pos, e.to, 'info', 'This figure contains no image');
      if (e.name.startsWith('table') && !/\\begin\{(?:tabular|tabularx|longtable|array)|\\input|\\resizebox|\\adjustbox/.test(inner)) add(e.pos, e.to, 'info', 'This table contains no tabular');
    }
    if (MATH_ENVS.has(e.name.replace('*', '')) && e.name !== 'math' && e.name !== 'displaymath') {
      const inner = m.slice(e.to, at).replace(/\\label\{[^}]*\}|\\tag\*?\{[^}]*\}|\\nonumber|\\notag/g, '').trim();
      if (!inner) add(e.pos, e.to, 'warning', `Empty ${e.name}: LaTeX needs something between \\begin and \\end`);
      if (e.name === 'equation*' && /\\label\{/.test(m.slice(e.to, at))) add(e.pos, e.to, 'info', 'A \\label in a starred equation is never numbered, so \\ref will not work');
    }
    if (e.tikz) {
      const content = m.slice(e.to, at);
      const re = /\\(draw|node|fill|filldraw|path|coordinate|addplot\+?|clip|shade|shadedraw|pic|useasboundingbox)\b/g;
      let hit;
      while ((hit = re.exec(content))) {
        let depth = 0; let k = hit.index + hit[0].length; let ok = false;
        while (k < content.length) {
          const ch = content[k];
          if (ch === '\\' && depth === 0 && /^\\(?:draw|node|fill|filldraw|path|coordinate|clip|shade|pic|foreach|addplot)\b/.test(content.slice(k, k + 12))) break;
          if ('{[('.includes(ch)) depth++; else if ('}])'.includes(ch)) depth--; else if (ch === ';' && depth <= 0) { ok = true; break; }
          k++;
        }
        if (!ok) add(e.to + hit.index, e.to + hit.index + hit[0].length, 'error', `Missing “;” at the end of this \\${hit[1]} command (TikZ: “Paragraph ended before … was complete”)`);
        else re.lastIndex = hit.index + hit[0].length;
      }
    }
    void afterEnd; void envName;
  }

  // ---- leftovers from the scan
  for (const e of envs) if (e.name !== 'document' || docStart >= 0) add(e.pos, e.to, 'error', `\\begin{${e.name}} is never closed (no matching \\end{${e.name}})`, e.name === 'document' ? undefined : { label: `Add \\end{${e.name}}`, changes: [{ from: Math.min(endDocAt, len), insert: `\\end{${e.name}}\n` }] });
  for (const b of braces.slice(-6)) add(b.pos, b.pos + 1, 'error', 'Missing }: this opening brace is never closed');
  for (const l of lefts) add(l.pos, l.pos + 5, 'error', '\\left without a matching \\right');
  for (const t of mathStack) add(t.pos, t.pos + (t.kind === 'env' ? 6 : t.kind.length), 'error', `Math mode is never closed: ${t.kind === 'env' ? `\\begin{${t.name}} has no \\end` : `${t.kind} has no closing ${t.kind === '\\[' ? '\\]' : t.kind === '\\(' ? '\\)' : t.kind}`}`);
  void paraBlank;

  // ---- math content checks
  for (const [a, b] of mathSegs) {
    const seg = m.slice(a, b);
    const reD = /\^\s*(?:\{[^{}]*\}|\\[A-Za-z]+|[^\s{}\\^_])\s*\^/g;
    const reS = /_\s*(?:\{[^{}]*\}|\\[A-Za-z]+|[^\s{}\\^_])\s*_/g;
    let h;
    while ((h = reD.exec(seg))) add(a + h.index, a + h.index + h[0].length, 'error', 'Double superscript: write a^{b^c} or a^{b}{}^{c}');
    while ((h = reS.exec(seg))) add(a + h.index, a + h.index + h[0].length, 'error', 'Double subscript: write a_{b_c}');
    const lone = /[\^_]\s*$/.exec(seg);
    if (lone) add(a + lone.index, a + lone.index + 1, 'error', 'Missing { inserted: nothing follows this ^ or _');
    const empty = /[\^_]\s*[}&]/.exec(seg);
    if (empty) add(a + empty.index, a + empty.index + 1, 'error', 'Missing { inserted: nothing follows this ^ or _');
    for (const t of seg.matchAll(/\\text\s*\{[^{}]*[_^][^{}]*\}/g)) add(a + t.index, a + t.index + t[0].length, 'warning', '_ or ^ inside \\text{} is plain text and fails: use \\_ or leave \\text{}');
    if (/\\frac\s*\{[^{}]*\}\s*[^{\s\\]/.test(seg) === false) void 0;
    for (const t of seg.matchAll(/\\(?:sin|cos|tan|log|ln|exp|lim)\s*(?=\()/g)) void t;
    if (/\\\\\s*$/.test(seg) && /\\begin\{(?:equation|displaymath)/.test(m.slice(Math.max(0, a - 20), a))) add(b - 4, b, 'warning', 'A trailing \\\\ in a single-line equation causes an empty line');
  }

  // ---- text-level checks
  const plainText = plain.join('');
  for (const mseg of mathSegs) for (let k = mseg[0]; k < mseg[1]; k++) if (plain[k] !== '\n') plain[k] = ' ';
  const prose = plain.join('');
  if (full) {
    const reW = /\b([A-Za-z]{3,})(\s+)\1\b/gi;
    let w; let n = 0;
    while ((w = reW.exec(prose)) && n < 25) { if (/^\s*$/.test(prose.slice(Math.max(0, w.index - 1), w.index)) || w.index === 0 || /[\s.,;:(]/.test(prose[w.index - 1])) { n++; add(w.index, w.index + w[0].length, 'info', `Repeated word “${w[1]}”`, { label: 'Remove the repeat', changes: [{ from: w.index + w[1].length, to: w.index + w[0].length }] }); } }
    if (!loaded.has('fontspec') && !loaded.has('unicode-math') && !loaded.has('xeCJK') && !loaded.has('CJKutf8') && !loaded.has('luatexja')) {
      let bad = 0;
      for (let k = body; k < prose.length && bad < 25; k++) {
        const cp = prose.codePointAt(k);
        if (cp > 0x024f && !(cp >= 0x2010 && cp <= 0x2027) && !(cp >= 0x2030 && cp <= 0x205e) && !(cp >= 0x20a0 && cp <= 0x20bf) && cp !== 0x2122 && cp !== 0x2190 && cp !== 0x2192 && !(cp >= 0x2200 && cp <= 0x22ff && false)) {
          bad++;
          const greekCmd = GREEK_U[String.fromCodePoint(cp)];
          add(k, k + (cp > 0xffff ? 2 : 1), 'error', `Unicode character ${String.fromCodePoint(cp)} (U+${cp.toString(16).toUpperCase().padStart(4, '0')}) is not set up for pdfLaTeX. Use a LaTeX command, or switch the engine to XeLaTeX with \\usepackage{fontspec}`, greekCmd ? { label: `Replace with $${greekCmd}$`, changes: [{ from: k, to: k + 1, insert: `$${greekCmd}$` }] } : undefined);
          if (cp > 0xffff) k++;
        }
      }
    }
  }
  void plainText;

  // ---- structure: titles, sections, bibliography, refs, labels, citations, files
  const has = (re) => re.test(m);
  const title = /\\title\s*(?:\[[^\]]*\])?\s*\{/.exec(m);
  const mk = /\\maketitle\b/.exec(m);
  if (mk && !title && !/\\(?:IEEEauthorblock|begin\{titlepage\})/.test(m) && full) add(mk.index, mk.index + 10, 'error', 'No \\title given: \\maketitle needs \\title{…} in the preamble', docStart >= 0 ? { label: 'Add \\title{Untitled}', changes: [{ from: docStart, insert: '\\title{Untitled}\n' }] } : undefined);
  if (title && !mk && docStart >= 0 && !/\\titlepage|\\begin\{frame\}/.test(m) && !/\\documentclass(?:\[[^\]]*\])?\{beamer\}/.test(m)) add(title.index, title.index + 6, 'info', '\\title is set but \\maketitle is never called, so no title will be shown');
  let lastLevel = 0;
  for (const s of m.matchAll(/\\(chapter|section|subsection|subsubsection)\*?\s*[[{]/g)) {
    const level = { chapter: 0, section: 1, subsection: 2, subsubsection: 3 }[s[1]];
    if (s[1] !== 'chapter' && level > lastLevel + 1 && !/\\documentclass(?:\[[^\]]*\])?\{beamer\}/.test(m)) add(s.index, s.index + s[0].length - 1, 'info', `\\${s[1]} used without a ${s[1] === 'subsection' ? '\\section' : '\\subsection'} above it`);
    lastLevel = level;
  }
  const labels = new Map();
  for (const l of m.matchAll(/\\label\s*\{([^}]*)\}/g)) {
    const key = l[1].trim();
    if (!key) continue;
    if (/\s/.test(key)) add(l.index, l.index + l[0].length, 'warning', `Label “${key}” contains spaces`);
    if (labels.has(key)) add(l.index, l.index + l[0].length, 'warning', `Label “${key}” is defined more than once (LaTeX: “Label multiply defined”)`);
    else labels.set(key, l.index);
  }
  const used = new Set();
  for (const r of m.matchAll(/\\(eqref|ref|pageref|autoref|cref|Cref|vref|nameref|crefrange|labelcref)\*?\s*\{([^}]*)\}/g)) {
    const base = r.index + r[0].lastIndexOf('{') + 1;
    let off = 0;
    for (const piece of r[2].split(',')) {
      const key = piece.trim();
      const at = base + off + piece.indexOf(key);
      off += piece.length + 1;
      if (!key) { add(r.index, r.index + r[0].length, 'error', `Empty \\${r[1]}{}`); continue; }
      used.add(key);
      if (!labels.has(key)) { const hint = suggest(key, new Set(labels.keys())); add(at, at + key.length, 'warning', `Reference “${key}” is undefined${hint ? ` — did you mean “${hint}”?` : ''}`, hint ? { label: `Change to ${hint}`, changes: [{ from: at, to: at + key.length, insert: hint }] } : undefined); }
    }
  }
  for (const [key, pos] of labels) if (!used.has(key) && full) add(pos, pos + key.length + 7, 'info', `Label “${key}” is never referenced`);

  const bibItems = new Set([...m.matchAll(/\\bibitem(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)].map((b) => b[1].trim()));
  const bibKeys = new Map();
  for (const f of bibFiles) {
    for (const e of f.text.matchAll(/@(\w+)\s*\{\s*([^,\s]*)\s*,([^@]*)/g)) {
      if (/^(?:string|comment|preamble)$/i.test(e[1])) continue;
      const key = e[2];
      if (!key) { out.push({ from: 0, to: 1, severity: 'error', message: `${f.name}: an @${e[1]} entry has no citation key`, file: f.name }); continue; }
      if (bibKeys.has(key)) out.push({ from: 0, to: 1, severity: 'warning', message: `${f.name}: citation key “${key}” appears twice (also in ${bibKeys.get(key)})`, file: f.name });
      else bibKeys.set(key, f.name);
      const body_ = e[3];
      const need = { article: ['author', 'title', 'journal', 'year'], book: ['title', 'publisher', 'year'], inproceedings: ['author', 'title', 'booktitle', 'year'], misc: [], phdthesis: ['author', 'title', 'school', 'year'], techreport: ['author', 'title', 'institution', 'year'] }[e[1].toLowerCase()] || [];
      const missing = need.filter((f2) => !new RegExp(`\\b${f2}\\s*=`, 'i').test(body_));
      if (missing.length) out.push({ from: 0, to: 1, severity: 'info', message: `${f.name}: ${key} (@${e[1]}) is missing ${missing.join(', ')}`, file: f.name });
    }
    const opens = (f.text.match(/\{/g) || []).length; const closes = (f.text.match(/\}/g) || []).length;
    if (opens !== closes) out.push({ from: 0, to: 1, severity: 'error', message: `${f.name}: unbalanced braces in the .bib file (${opens} “{” vs ${closes} “}”)`, file: f.name });
  }
  const bibCmds = [...m.matchAll(/\\(bibliography|addbibresource)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)];
  const bibStyle = /\\bibliographystyle\s*\{/.test(m);
  const citeRe = /\\(cite|citep|citet|citeauthor|citeyear|parencite|textcite|autocite|footcite|nocite|citealp|citealt)\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^}]*)\}/g;
  const cites = [...m.matchAll(citeRe)];
  const bibSource = bibFiles.length > 0 || bibItems.size > 0;
  for (const b of bibCmds) {
    const base = b.index + b[0].lastIndexOf('{') + 1;
    let off = 0;
    for (const piece of b[2].split(',')) {
      const nm = piece.trim(); const at = base + off + piece.indexOf(nm); off += piece.length + 1;
      if (!nm) continue;
      const want = nm.toLowerCase().endsWith('.bib') ? nm : nm + '.bib';
      if (!lower.has(want.toLowerCase())) add(at, at + nm.length, 'error', `Bibliography file “${want}” not found: add it with “Add files” (LaTeX: “I couldn't open database file”)`);
      if (b[1] === 'addbibresource' && !nm.toLowerCase().endsWith('.bib')) add(at, at + nm.length, 'error', '\\addbibresource needs the .bib extension');
      if (b[1] === 'bibliography' && nm.toLowerCase().endsWith('.bib')) add(at, at + nm.length, 'warning', '\\bibliography takes the name without .bib');
    }
  }
  if (bibCmds.some((b) => b[1] === 'bibliography') && !bibStyle && !loaded.has('biblatex')) add(bibCmds[0].index, bibCmds[0].index + 13, 'error', 'Missing \\bibliographystyle{…} (e.g. plain) before \\bibliography', { label: 'Add \\bibliographystyle{plain}', changes: [{ from: bibCmds[0].index, insert: '\\bibliographystyle{plain}\n' }] });
  if (bibStyle && !bibCmds.some((b) => b[1] === 'bibliography') && !bibItems.size) { const bs = /\\bibliographystyle/.exec(m); add(bs.index, bs.index + 17, 'warning', '\\bibliographystyle without \\bibliography: no reference list will be printed'); }
  if (/\\printbibliography\b/.test(m) && !bibCmds.some((b) => b[1] === 'addbibresource')) { const p = /\\printbibliography/.exec(m); add(p.index, p.index + 18, 'error', '\\printbibliography needs \\addbibresource{file.bib} in the preamble'); }
  if (cites.length && !bibCmds.length && !bibItems.size && !/\\begin\{thebibliography\}/.test(m)) add(cites[0].index, cites[0].index + cites[0][0].length, 'warning', 'You cite sources but there is no bibliography: add \\bibliography{refs} (with refs.bib) or a thebibliography list');
  for (const c of cites) {
    if (c[1] === 'nocite') continue;
    const base = c.index + c[0].lastIndexOf('{') + 1;
    let off = 0;
    for (const piece of c[2].split(',')) {
      const key = piece.trim(); const at = base + off + piece.indexOf(key); off += piece.length + 1;
      if (!key) { add(c.index, c.index + c[0].length, 'error', 'Empty citation key'); continue; }
      if (key === '*') continue;
      if (bibSource && !bibKeys.has(key) && !bibItems.has(key)) { const hint = suggest(key, new Set([...bibKeys.keys(), ...bibItems])); add(at, at + key.length, 'warning', `Citation “${key}” is undefined${hint ? ` — did you mean “${hint}”?` : ''} (LaTeX: “Citation undefined”)`, hint ? { label: `Change to ${hint}`, changes: [{ from: at, to: at + key.length, insert: hint }] } : undefined); }
    }
  }

  // ---- files
  const imgOk = ['png', 'jpg', 'jpeg', 'pdf', 'eps'];
  const findFile = (nm, exts) => {
    const clean = nm.replace(/^\.\//, '');
    if (lower.has(clean.toLowerCase())) return lower.get(clean.toLowerCase());
    for (const ext of exts) if (lower.has((clean + '.' + ext).toLowerCase())) return lower.get((clean + '.' + ext).toLowerCase());
    const leaf = clean.split('/').pop();
    if (lower.has(leaf.toLowerCase())) return lower.get(leaf.toLowerCase());
    for (const ext of exts) if (lower.has((leaf + '.' + ext).toLowerCase())) return lower.get((leaf + '.' + ext).toLowerCase());
    return null;
  };
  const gpath = /\\graphicspath\b/.test(m);
  for (const g of m.matchAll(/\\includegraphics\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) {
    const nm = g[1].trim();
    const at = g.index + g[0].lastIndexOf('{') + 1;
    if (!nm) { add(g.index, g.index + g[0].length, 'error', 'Empty \\includegraphics{}'); continue; }
    const hit = findFile(nm, imgOk);
    if (!hit && !gpath) add(at, at + g[1].length, 'error', `Image “${nm}” not found: add it with “Add files” (LaTeX: “File ${nm} not found”)`);
    else if (hit && /\.(webp|gif|bmp|tiff?|heic|avif|svg)$/i.test(hit)) add(at, at + g[1].length, 'error', `${hit} is not supported by pdfLaTeX: convert it to PNG, JPG or PDF`);
    if (/\s/.test(nm)) add(at, at + g[1].length, 'warning', 'File names with spaces cause trouble in LaTeX: rename the file without spaces');
    const opt = /\[([^\]]*)\]/.exec(g[0]);
    if (opt) {
      for (const kv of opt[1].split(',')) { const key = kv.split('=')[0].trim(); if (key && !/^(width|height|scale|angle|trim|clip|page|keepaspectratio|origin|totalheight|viewport|draft|bb|type|ext|read|command|alt|interpolate|natwidth|natheight|resolution|pagebox)$/.test(key)) add(g.index, g.index + g[0].indexOf('{'), 'warning', `Unknown \\includegraphics option “${key}”`); }
    }
  }
  for (const g of m.matchAll(/\\(input|include|subfile|lstinputlisting)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) {
    const nm = g[2].trim(); const at = g.index + g[0].lastIndexOf('{') + 1;
    if (nm && !findFile(nm, ['tex', 'txt', 'py', 'c', 'cpp', 'java', 'm', 'r', 'sty']) && !gpath) add(at, at + g[2].length, 'error', `File “${/\.\w+$/.test(nm) ? nm : nm + '.tex'}” not found: add it with “Add files” (LaTeX: “File not found”)`);
  }
  // ---- misc commands & style
  for (const c of m.matchAll(/\\(documentclass|usepackage|newcommand)\s*$/gm)) add(c.index, c.index + c[0].length, 'error', `\\${c[1]} is missing its argument`);
  for (const c of m.matchAll(/\$\$[^$]*\\begin\{(?:equation|align)/g)) add(c.index, c.index + 2, 'error', 'An equation environment cannot be inside $$ … $$');
  for (const c of m.matchAll(/\\\\\s*\\\\/g)) add(c.index, c.index + c[0].length, 'info', 'Two line breaks in a row: use \\vspace{} or a blank line instead');
  for (const c of m.matchAll(/\b(?:Figure|Fig\.|Table|Section|Equation|Eq\.|Chapter|Theorem|Lemma)\s+\\(?:ref|eqref|cref|autoref)\b/g)) add(c.index, c.index + c[0].length, 'info', 'Use a non-breaking space before \\ref: write Figure~\\ref{…}', { label: 'Use ~', changes: [{ from: c.index + c[0].search(/\s+\\/), to: c.index + c[0].search(/\\(?:ref|eqref|cref|autoref)/), insert: '~' }] });
  for (const c of m.matchAll(/(?<![\\A-Za-z])\.\.\.(?!\.)/g)) if (full) add(c.index, c.index + 3, 'info', 'Use \\ldots or \\dots instead of “...” for proper spacing', { label: 'Use \\ldots', changes: [{ from: c.index, to: c.index + 3, insert: '\\ldots{}' }] });
  for (const c of m.matchAll(/\\begin\{(?:itemize|enumerate)\}\s*\\begin\{(?:itemize|enumerate)\}/g)) add(c.index, c.index + 6, 'error', 'A list must start with \\item before a nested list');
  const depthEnv = [...m.matchAll(/\\begin\{(?:itemize|enumerate)\}/g)].length;
  void depthEnv;
  void has;

  // order + cap
  out.sort((a, b) => a.from - b.from);
  const seen = new Set();
  return out.filter((p) => { const k = p.from + ':' + p.message; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 400);
}

const DEPRECATED = {
  bf: 'use \\textbf{…} or \\bfseries', it: 'use \\textit{…} or \\itshape', rm: 'use \\textrm{…} or \\rmfamily', sc: 'use \\textsc{…} or \\scshape', sf: 'use \\textsf{…} or \\sffamily', tt: 'use \\texttt{…} or \\ttfamily', sl: 'use \\textsl{…} or \\slshape', cal: 'use \\mathcal{…}',
  over: 'use \\frac{a}{b}', atop: 'use \\genfrac or \\substack', choose: 'use \\binom{n}{k}', centerline: 'use the center environment or \\centering', eqnarray: 'use align (amsmath)', epsfig: 'use graphicx', psfig: 'use graphicx',
};
const ARGS = { frac: 2, dfrac: 2, tfrac: 2, cfrac: 2, binom: 2, dbinom: 2, tbinom: 2, textbf: 1, textit: 1, emph: 1, underline: 1, texttt: 1, textsc: 1, textsf: 1, textrm: 1, textsl: 1, textup: 1, textnormal: 1, section: 1, subsection: 1, subsubsection: 1, chapter: 1, paragraph: 1, footnote: 1, caption: 1, label: 1, ref: 1, eqref: 1, pageref: 1, cref: 1, href: 2, textcolor: 2, includegraphics: 1, input: 1, include: 1, usepackage: 1, documentclass: 1, mathbb: 1, mathcal: 1, mathbf: 1, mathrm: 1, mathfrak: 1, mathscr: 1, mathit: 1, mathsf: 1, mathtt: 1, text: 1, hat: 1, bar: 1, vec: 1, tilde: 1, overline: 1, widehat: 1, widetilde: 1, sqrt: 1, newtheorem: 2, setlength: 2, setcounter: 2, multicolumn: 3, multirow: 3, vspace: 1, hspace: 1, url: 1, cite: 1, citep: 1, citet: 1, title: 1, author: 1, date: 1, overset: 2, underset: 2, stackrel: 2, xrightarrow: 1, operatorname: 1, boldsymbol: 1, bibliography: 1, bibliographystyle: 1, colorbox: 2, fbox: 1, mbox: 1, parbox: 2, resizebox: 3, scalebox: 1, newcommand: 2, renewcommand: 2, providecommand: 2, DeclareMathOperator: 2, textsuperscript: 1, textsubscript: 1, autoref: 1, nameref: 1, SI: 2, qty: 2, ce: 1 };
const OPTIONAL = new Set(['sqrt', 'includegraphics', 'section', 'subsection', 'subsubsection', 'chapter', 'paragraph', 'caption', 'cite', 'citep', 'citet', 'usepackage', 'documentclass', 'title', 'footnote', 'multirow', 'parbox', 'resizebox', 'textcolor', 'colorbox', 'newcommand', 'renewcommand', 'providecommand', 'SI', 'qty', 'newtheorem', 'author', 'date', 'xrightarrow']);
const SINGLE = new Set(['frac', 'dfrac', 'tfrac', 'cfrac', 'binom', 'sqrt', 'hat', 'bar', 'vec', 'tilde', 'mathbb', 'mathcal', 'mathbf', 'mathrm', 'mathfrak', 'mathscr', 'mathit', 'mathsf', 'mathtt', 'overline', 'widehat', 'widetilde', 'boldsymbol', 'text']);
