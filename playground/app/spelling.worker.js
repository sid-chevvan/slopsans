import nspell from 'nspell';

async function read(ext) {
  const result = await fetch('/english.' + ext);
  if (!result.ok) throw new Error('Dictionary unavailable');
  return result.text();
}
const dictionary = Promise.all([read('aff'), read('dic')]).then(([aff,dic]) => nspell(aff,dic));
const common = {
  teh:'the', ths:'this', taht:'that', dont:"don't", isnt:"isn't", wontt:"won't", alot:'a lot',
  adn:'and', becuase:'because', abotu:'about', wich:'which', tehre:'there', recieve:'receive',
  woudl:'would', coudl:'could', shoudl:'should', youre:"you're", yuo:'you', im:"I'm",
  thier:'their', sned:'send', fotn:'font', definately:'definitely', seperate:'separate', occured:'occurred',
  untill:'until', wierd:'weird', freind:'friend', beleive:'believe', tommorow:'tomorrow', accomodate:'accommodate',
  adress:'address', goverment:'government', enviroment:'environment', embarass:'embarrass', neccessary:'necessary',
  succesful:'successful', publically:'publicly', refered:'referred', existance:'existence', occurence:'occurrence',
  independant:'independent', maintainance:'maintenance', calender:'calendar', wich:'which', whihc:'which',
  waht:'what', hte:'the', jsut:'just', realy:'really', probly:'probably', diffrent:'different', intresting:'interesting',
};
const letters = "abcdefghijklmnopqrstuvwxyz'";
// Every string one edit away (delete, swap, replace, insert), checked against the dictionary.
function near(word, spell) {
  const out = new Set();
  const w = word.toLowerCase();
  const test = (s) => { if (s && s !== w && spell.correct(s)) out.add(s); };
  for (let i = 0; i <= w.length; i++) {
    const l = w.slice(0, i), r = w.slice(i);
    if (r) test(l + r.slice(1));
    if (r.length > 1) test(l + r[1] + r[0] + r.slice(2));
    for (const c of letters) { if (r) test(l + c + r.slice(1)); test(l + c + r); }
  }
  return out;
}
function distance(a, b) {
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1);
  }
  return d[a.length][b.length];
}
function best(spell, word) {
  const lower = word.toLowerCase();
  const plain = word.replaceAll('’', "'");
  const known = Object.hasOwn(common, lower) ? [common[lower]] : [];
  const pool = new Set([...known, ...near(plain, spell), ...spell.suggest(plain)]);
  const key = plain.toLowerCase();
  const scored = [...pool].map((s) => {
    const t = s.toLowerCase();
    // Cheapest edits first; a kept first letter, same sound-alike length and an exact common-typo hit all help.
    let score = distance(key, t) * 10 + Math.abs(t.length - key.length);
    if (t[0] !== key[0]) score += 6;
    if (known.includes(s)) score -= 40;
    if (/^[A-Z]/.test(s) && !/^[A-Z]/.test(word)) score += 4;
    return [s, score];
  }).sort((x, y) => x[1] - y[1]).map(([s]) => s);
  const cased = (s) => /^[A-Z][a-z]/.test(word) && /^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) :
    /^[A-Z]+$/.test(word) && word.length > 1 ? s.toUpperCase() : s;
  return [...new Set(scored.map(cased))];
}
self.onmessage = async ({data}) => {
  try {
    const spell = await dictionary;
    const {words, word, fix, id} = data;
    if (words) {
      const errors = words.filter((w) => !spell.correct(w.replaceAll('’',"'")));
      self.postMessage({errors, id});
    } else if (fix) {
      self.postMessage({fixes: Object.fromEntries(fix.map((w) => [w, best(spell, w)[0] || null])), id});
    } else {
      self.postMessage({suggestions: best(spell, word).slice(0, 5), id});
    }
  } catch {
    self.postMessage({error:true});
  }
};
