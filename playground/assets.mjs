import { copyFile, mkdir } from 'node:fs/promises';

await mkdir('public', { recursive: true });
for (const file of [
  'SlopSans.woff2',
  'SlopSans.ttf',
  'OFL.txt',
  'EcoGPT-LICENSE.txt',
  'Spare-Key.mp4',
  'Spare-Key.vtt',
  'poster.jpg',
  'GeistAuto-Regular.woff2',
  'GeistAuto-OFL.txt',
  'GeistAuto-typos-LICENSE.txt',
  'GeistAuto-SymSpell-LICENSE.txt',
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
