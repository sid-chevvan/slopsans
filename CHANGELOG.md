# Changelog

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
