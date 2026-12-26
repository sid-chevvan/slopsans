### TeX and LaTeX

In a regular draft, type $x^2$ for inline math or $$x^2$$ on a new line for a display equation. Click an equation to change its source. Choose Σ to insert an equation or type /equation on an empty line and press Enter. The equation editor also has a row of one-tap symbols (fractions, roots, powers, integrals, Greek letters, relations and sets) that insert at the caret. The slash menu also includes headings, lists, quotes and code blocks. Markdown export preserves equation source. Imported plain text and the math examples turn `$…$`, `$$…$$`, `\(…\)` and `\[…\]` into real equations.

In a TeX draft, the workspace becomes a full-height split screen: the source editor takes the left half and the live viewer takes the full height on the right, separated by a solid draggable divider. Drag the divider to resize the panes (or focus it and use ←/→, Shift+←/→, Home, End, Enter to reset; double-click also resets). The split stays half-and-half until resized, and the width ratio is remembered between sessions. Use **Preview math** (Σ) to show or hide the viewer.

While the pointer is inside the viewer, zoom it with the **− / % / +** buttons in the viewer bar, Ctrl+scroll (Cmd+scroll on a Mac), or Ctrl/Cmd with `+`, `-` or `0` (reset). The zoom level is remembered in `localStorage` (`slop.tex.zoom`). Outside the viewer, Ctrl/Cmd+scroll and `+`/`-` keep the browser's normal page zoom. Math zoom scales the rendered formulas and PDF zoom scales the compiled page in both directions.

The viewer switches automatically between math and full documents:

- **Math:** choose **Math language** in the viewer bar. **TeX / LaTeX** renders with KaTeX and recognizes `$…$`, `$$…$$`, `\(…\)`, `\[…\]` and common AMS environments. **MathML** accepts `<math>…</math>` markup or a bare MathML expression and renders it with MathJax SVG. **AsciiMath** renders the whole text (or backtick spans) with MathJax SVG.
- **Full documents:** starting with `\documentclass`, `\begin{document}`, `\usepackage` or `\bye` compiles locally with BusyTeX in a worker and shows the PDF inline. Pick **Preview engine** (`pdfLaTeX`, `XeLaTeX`, `LuaLaTeX` or `Plain TeX`) and download the result from the viewer bar. Compilation is debounced; the previous worker is terminated when the source changes.

**New TeX draft** and imported .tex, .ltx and .latex files use a source editor that preserves whitespace and skips Markdown shortcuts. An empty TeX draft shows a starter card in the viewer: Article, Math homework, AMS paper, Thesis and Beamer templates, plus a math scratchpad and **Paste LaTeX**. Choosing one fills the source and starts the live preview. Use **Export → TeX source** to save the source.

#### Optional local PDF compiler

Live PDF preview loads BusyTeX assets from `public/busytex` (included in this workspace: `compile.js`, `busytex.wasm` and the TeX Live data files). If those files are missing, math previews still work and the viewer reports that the compiler could not load. Set `NEXT_PUBLIC_BUSY_TEX=1` before running the build to also add the manual **Compile PDF** toolbar control and its **TeX engine** selector for downloading a PDF. Serve `.wasm` as `application/wasm`. Review the upstream licenses before distributing engine or package files.

Compilation runs pdfLaTeX, XeLaTeX, LuaLaTeX or plain TeX in a disposable worker with shell escape disabled. The compiler only uses bundled packages. External project files and remote package downloads are unsupported. Run `eval/tex.py` against the built site to test the source round trip, `.katex` preview count and enabled toolbar engines.
