# Changelog

## 0.0.4

### Writing
- Autofill: pause after a few words and a grey suggestion appears at the caret. Press Tab to accept, keep typing to ignore, or press Esc to dismiss. Suggestions learn from drafts already on your device and from the examples, and skip phrases on the Slop Sans cliché list.
- A human proofreader: the footer lightbulb shows a count, and F8 opens a plain-language card. Fix subject–verb agreement, a/an, then/than, contractions, repeated words, spacing, wordy phrases and AI clichés. Choose a replacement, Ignore, Next issue or Fix all grammar.
- New command-palette actions: Turn autofill on or off, Review plain language (F8), Fix all grammar and Plain-language check.
- The guide is in `docs/WRITING.md`, with the rule and model notes for contributors.

### LaTeX editor
- The equation editor has a one-tap symbol palette: fractions, roots, powers, products, integrals, Greek letters, relations, sets and more. Symbols insert at the caret and park the cursor inside the first pair of braces.
- Empty LaTeX drafts show starter cards for Article, Math homework, AMS paper, Thesis and Slides, plus a math scratchpad and Paste LaTeX.
- Imported text and the math examples turn `$…$`, `$$…$$`, `\(…\)` and `\[…\]` into real equations.
- New examples: Linear algebra notes and a complete amsart theorem paper with a proof.
- The source Templates menu and the empty-state starter cards share the same templates.
- The linter understands the optional shared-counter argument in `\newtheorem{env}[counter]{Title}`.

### App feel
- Fluid page and preview entrances, softer hover lifts, smoother preview zoom and equation-symbol animations.
- Starter cards animate in with a small stagger and respond on hover.
- The editor text area no longer draws a focus ring.
- Tooltips close when their control is removed or when the pointer moves between controls.

### Releases
- Downloads include the static web app (`SlopSans-web-*.zip`), the Windows portable build (`SlopSans-windows-*.zip`) and the installer (`SlopSans-Setup-*.exe`).

## 0.0.3

### Writing
- Press Esc to select the current block, then use the arrow keys to move, Shift+arrows to extend, Enter to edit again and Delete to remove. Alt-click the + handle to insert a block above.
- Focus view (full screen), a word goal with a progress chip, and a writing timer that counts new words.
- Version history: automatic snapshots (up to 20 per draft) with restore.

### Organizing
- Pin drafts to the top from the right-click menu.
- The command palette can jump to any draft and run the new writing tools.
- Friendlier empty states in the sidebar.

### LaTeX
- A References panel lists and searches your citations, inserts `\cite{...}`, and saves new entries to `references.bib`.
- Double-click text in the page preview to jump to it in the source.

### Assistant
- New Assistant panel that talks to coding agents over the Agent Client Protocol (Claude Code, Gemini CLI, Codex). The agent asks before it changes your draft, and you can insert its reply. Experimental: needs the agent installed and signed in.

### Polish
- Shared popup animation, shadows and focus rings.

### Project
- Release notes on GitHub now come from this changelog.
## 0.0.2

### LaTeX editor
- New source editor: line numbers, folding, bracket matching, search, undo history, and snippets.
- Autocomplete for commands, environments, packages, document classes, labels, citations (from `.bib` files) and file names.
- Hover docs for commands, environments, packages and classes, with math previews.
- A Problems panel with a red triangle button. It checks the document structure, packages, environments, math mode, braces, references, citations, files, tables and more, and it can fix many problems for you, one at a time or all at once.
- Symbols, Insert, Outline, Templates and Wrap menus.
- Offline page preview that renders sections, lists, tables, figures, theorems, math, citations and the bibliography, with images from your project files. "PDF (page preview)" exports it.
- Project files live in a Files menu on the toolbar, and the toolbar shares one row with the editor to leave more room for your document.

### Writing
- Text effects: small caps, uppercase, spaced, shadow, glow, wavy, dotted, gradient, outline and blur. They stack.
- Focus mode, typewriter scrolling and line spacing options.
- Corrected words get a soft highlight that fades after 3 seconds.
- "N min read" in the footer.
- New draft is one button with a Text or LaTeX choice.

### App feel
- Our own right-click menu with spelling suggestions, Add to dictionary, cut/copy/paste. The browser menu, Inspect and password prompts are gone.
- Our own dialogs everywhere, so nothing says "localhost". Destructive actions use press-and-hold with a "Done!" animation.
- Every error appears as a clear, plain-language popup (wrong file type, storage, import, clipboard and more).
- Native spellcheck underlines are off in text fields.

### Fixes
- Hover and focus states in the new dialogs, and text centered on dialog buttons.
