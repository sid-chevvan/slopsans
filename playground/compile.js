// A fresh worker and in-memory file system for each compilation.
importScripts('busytex_pipeline.js', 'busytex_biber.js');

self.onmessage = async ({ data: { text, engine, files = [] } }) => {
  try {
    const packages = ['texlive-basic.js', 'texlive-recommended.js', 'texlive-extra.js'];
    const pipeline = new BusytexPipeline(
      'busytex.js', 'busytex.wasm', packages, [packages[0]], [],
      () => {}, () => {}, true, BusytexPipeline.ScriptLoaderWorker,
      'biber.js', 'biber.wasm', 'biber.data',
    );
    const runtime = await pipeline.Module;
    const extras = files.map((file) => ({ path: file.name, contents: file.bytes }));
    let result;
    if (engine === 'Plain TeX') {
      runtime.FS.chdir(pipeline.project_dir);
      runtime.FS.writeFile('main.tex', text);
      for (const extra of extras) runtime.FS.writeFile(extra.path, extra.contents);
      result = runtime.callMainWithRedirects([
        'pdflatex', '--ini', '--no-shell-escape', '--interaction=nonstopmode',
        '--halt-on-error', '--jobname=main', '--output-format=pdf',
        '\\input pdftexconfig.tex \\input plain.tex \\pdfoutput=1 \\input main.tex \\end',
      ]);
      result.pdf = pipeline.read_all_bytes(runtime.FS, 'main.pdf');
      result.log = result.stdout;
    } else {
      const drivers = {
        pdfLaTeX: 'pdftex_bibtex8',
        XeLaTeX: 'xetex_bibtex8_dvipdfmx',
        LuaLaTeX: 'luahbtex_bibtex8',
      };
      result = await pipeline.compile(
        [{ path: 'main.tex', contents: text }, ...extras], 'main.tex',
        null, null, null, true, 'silent', drivers[engine], null, '', false,
      );
    }
    if (result.exit_code !== 0 || !result.pdf?.length) {
      const log = result.logs?.at(-1)?.log || result.log || '';
      throw new Error(log.match(/^! [^\n]+(?:\n[^\n]*){0,5}/m)?.[0] || log.slice(-400) || 'No PDF produced.');
    }
    self.postMessage({ pdf: result.pdf });
  } catch (err) {
    self.postMessage({ error: err.message || 'Compilation failed.' });
  }
};
