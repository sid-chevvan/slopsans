import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

await mkdir('public', { recursive: true });
const phrases = new Set();
for (const name of ['mined.txt', 'cues.txt', 'phrases.txt']) {
  for (const line of (await readFile('../source/' + name, 'utf8')).split('\n')) {
    const text = line.trim();
    if (text) phrases.add(text);
  }
}
await writeFile('public/slop-model.json', JSON.stringify({ phrases: [...phrases] }));
for (const file of [
  'SlopSans.woff2',
  'SlopSans.ttf',
  'OFL.txt',
  'EcoGPT-LICENSE.txt',
  'Spare-Key.mp4',
  'Spare-Key.vtt',
  'poster.jpg',
]) {
  await copyFile('../dist/' + file, 'public/' + file);
}

await mkdir('public/benchmarks', { recursive: true });
await copyFile('../eval/report.html', 'public/benchmarks/index.html');
await mkdir('public/docs/assets', { recursive: true });
await copyFile('../docs/assets/benchmark.svg', 'public/docs/assets/benchmark.svg');

if (process.env.NEXT_PUBLIC_BUSY_TEX === '1') {
  await mkdir('public/busytex', { recursive: true });
  await copyFile('compile.js', 'public/busytex/compile.js');
}
await copyFile('node_modules/katex/LICENSE', 'public/KaTeX-LICENSE.txt');

await copyFile('node_modules/@heroicons-animated/react/LICENSE', 'public/Animated-Heroicons-LICENSE.txt');
await copyFile('node_modules/nspell/license', 'public/nspell-LICENSE.txt');
await copyFile('node_modules/dictionary-en/license', 'public/dictionary-en-LICENSE.txt');
for (const ext of ['dic','aff']) {
  await copyFile('node_modules/dictionary-en/index.' + ext, 'public/english.' + ext);
}
