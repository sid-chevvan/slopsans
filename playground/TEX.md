### TeX and LaTeX

In a regular draft, type $x^2$ for inline math or $$x^2$$ on a new line for a display equation. Click an equation to change its source. Choose Σ to insert an equation or type /equation on an empty line and press Enter. The slash menu also includes headings, lists, quotes and code blocks. Markdown export preserves equation source.

In a TeX draft, use **Preview math** (Σ) to see formulas below the source. KaTeX runs locally and recognizes dollar delimiters, `\(…\)`, `\[…\]` and common AMS environments. **New TeX draft** and imported .tex, .ltx and .latex files use a source editor that preserves whitespace and skips Markdown shortcuts. Use **Export → TeX source** to save the source.

#### Optional local PDF compiler

The default build includes equation previews only. To opt into single-file PDF compilation, extract [TeXlyre BusyTeX assets 1.4.1](https://github.com/TeXlyre/texlyre-busytex/releases/download/assets-v1.4.1/busytex-assets.tar.gz) under playground/public so that public/busytex contains busytex.wasm and the TeX Live data files. Set NEXT_PUBLIC_BUSY_TEX=1 before running the build. Serve .wasm as application/wasm. Review the upstream licenses before distributing engine or package files.

Compile PDF runs pdfLaTeX, XeLaTeX, LuaLaTeX or plain TeX in a disposable worker with shell escape disabled. The compiler only uses bundled packages. External project files and remote package downloads are unsupported. The large assets are loaded only on request. Run eval/tex.py against the built site to test the source round trip and enabled engines.
