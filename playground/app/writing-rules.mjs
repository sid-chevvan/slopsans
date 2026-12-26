// High-precision grammar and plain-language checks. Everything runs on the
// text of one block at a time, so a suggestion can never escape its paragraph.

const ALLOWED_DUPLICATES = new Set(['had', 'that', 'very', 'really', 'no', 'so', 'bye', 'ha', 'yay']);
const PARTICIPLES = {
  went: 'gone', saw: 'seen', came: 'come', became: 'become', ran: 'run',
  did: 'done', ate: 'eaten', wrote: 'written', took: 'taken', gave: 'given',
  spoke: 'spoken', broke: 'broken', chose: 'chosen', drove: 'driven',
  rode: 'ridden', rose: 'risen', fell: 'fallen', knew: 'known',
  threw: 'thrown', flew: 'flown', grew: 'grown', drew: 'drawn',
  blew: 'blown', shook: 'shaken', stole: 'stolen', woke: 'woken',
  wore: 'worn', tore: 'torn', swore: 'sworn', hid: 'hidden', bit: 'bitten',
  forbade: 'forbidden', forgave: 'forgiven', forgot: 'forgotten',
  drank: 'drunk', sang: 'sung', sank: 'sunk', rang: 'rung', swam: 'swum',
  began: 'begun',
};
const CONTRACTIONS = {
  cant: 'can’t', wont: 'won’t', dont: 'don’t', isnt: 'isn’t', arent: 'aren’t',
  wasnt: 'wasn’t', werent: 'weren’t', hasnt: 'hasn’t', havent: 'haven’t',
  hadnt: 'hadn’t', doesnt: 'doesn’t', didnt: 'didn’t', couldnt: 'couldn’t',
  shouldnt: 'shouldn’t', wouldnt: 'wouldn’t', mustnt: 'mustn’t', neednt: 'needn’t',
  aint: 'ain’t',
};
const VOWEL_SOUND_CONSONANT = /^(hour|honest|honor|honour|heir|herb|homage|historic)/i;
const CONSONANT_SOUND_VOWEL = /^(uni|use|usu|uti|ure|ura|one|once|eu|ewe)/i;
const UN_PREFIX_EXCEPTION = /^un(identif|intend|interest|import|inform|invit|install|insur|interrupt|impress|imagin|intellig|improved)/i;

function keepCase(original, replacement) {
  if (!replacement) return replacement;
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

function articleFor(word) {
  if (!/^[A-Za-z]/.test(word)) return null;
  if (word.length > 1 && word === word.toUpperCase()) return null;
  if (VOWEL_SOUND_CONSONANT.test(word)) return 'an';
  if (UN_PREFIX_EXCEPTION.test(word)) return 'an';
  if (CONSONANT_SOUND_VOWEL.test(word)) return 'a';
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

function add(issues, text, from, to, kind, title, message, replacements = [], remove = false) {
  if (from >= to) return;
  const raw = text.slice(from, to);
  if (!raw.trim()) return;
  issues.push({ from, to, kind, title, message, replacements, remove, text: raw });
}

function each(text, re, fn) {
  for (const match of text.matchAll(re)) fn(match);
}

function plain(issues, text, re, message, replacement) {
  each(text, re, (match) => {
    const value = typeof replacement === 'function' ? replacement(match) : replacement;
    if (value == null) return;
    if (value.toLowerCase() === match[0].toLowerCase()) return;
    const from = match.index;
    const to = from + match[0].length;
    if (!value) {
      add(issues, text, from, to, 'style', 'Plain wording', message(match[0], ''), [], true);
    } else {
      add(issues, text, from, to, 'style', 'Plain wording', message(match[0], value), [keepCase(match[0], value)]);
    }
  });
}

const plainMessage = (before, after) => after
  ? `“${before}” → “${after}”. Shorter and plainer.`
  : `Cut “${before}”. It rarely adds meaning.`;

function grammar(issues, text, re, title, message, replacement) {
  each(text, re, (match) => {
    const value = typeof replacement === 'function' ? replacement(match) : replacement;
    if (!value || value.toLowerCase() === match[0].toLowerCase()) return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', title, message, [value]);
  });
}

function rules(text) {
  const issues = [];

  each(text, /\b([A-Za-z][A-Za-z'’\-]*)[ \t]+\1\b/gi, (match) => {
    if (ALLOWED_DUPLICATES.has(match[1].toLowerCase())) return;
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Repeated word',
      `“${match[0]}” repeats a word.`, [match[1]]);
  });

  each(text, /\b(a|an)[ \t]+([A-Za-z][A-Za-z'’\-]*)/gi, (match) => {
    const want = articleFor(match[2]);
    if (!want || want.toLowerCase() === match[1].toLowerCase()) return;
    const replacement = keepCase(match[1], want) + match[0].slice(match[1].length);
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'A or an',
      want === 'an' ? 'Use “an” before a vowel sound.' : 'Use “a” before a consonant sound.', [replacement]);
  });

  grammar(issues, text, /\b(could|should|would|must|might|may)[ \t]+of\b/gi, 'Could of',
    'Write “have,” not “of.”', (match) => `${match[1]} have`);

  each(text, /\bthere[ \t]+(is|was)[ \t]+(many|several|few|both|multiple|numerous|two|three|four|five|six|seven|eight|nine|ten|a few|a number of)\b/gi, (match) => {
    const verb = match[1].toLowerCase() === 'is' ? 'are' : 'were';
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'There is / there are',
      `Use “there ${verb}” with a plural.`, [`${match[0][0] === 'T' ? 'There' : 'there'} ${verb} ${match[2]}`]);
  });

  const agreement = [
    [/\b(he|she|it)[ \t]+(don['’]?t|do not)\b/gi, (m) => `${m[1]} ${/^don['’]?t$/i.test(m[2]) ? 'doesn’t' : 'does not'}`],
    [/\b(he|she|it)[ \t]+(aren['’]?t|are not)\b/gi, (m) => `${m[1]} ${/^aren['’]?t$/i.test(m[2]) ? 'isn’t' : 'is not'}`],
    [/\b(he|she|it)[ \t]+(weren['’]?t|were not)\b/gi, (m) => `${m[1]} ${/^weren['’]?t$/i.test(m[2]) ? 'wasn’t' : 'was not'}`],
    [/\b(he|she|it)[ \t]+(haven['’]?t|have not)\b/gi, (m) => `${m[1]} ${/^haven['’]?t$/i.test(m[2]) ? 'hasn’t' : 'has not'}`],
    [/\b(he|she|it)[ \t]+(are|were|have)\b/gi, (m) => {
      if (m[2].toLowerCase() === 'were') {
        const before = m.input.slice(Math.max(0, m.index - 18), m.index);
        if (/\b(if|if only|as if|as though|wish|suppose|supposing|unless|whether|even if)\s+$/i.test(before)) return m[0];
      }
      return `${m[1]} ${({ are: 'is', were: 'was', have: 'has' })[m[2].toLowerCase()]}`;
    }],
    [/\b(he|she|it)[ \t]+do\b/gi, (m) => `${m[1]} does`],
    [/\b(i)[ \t]+(is|are|am)\b/gi, (m) => `${m[1]} am`],
    [/\b(i)[ \t]+has\b/gi, (m) => `${m[1]} have`],
    [/\b(i)[ \t]+does\b/gi, (m) => `${m[1]} do`],
    [/\b(you|we|they)[ \t]+(is|was|has|does|doesn['’]?t|isn['’]?t)\b/gi, (m) => {
      const verb = m[2].toLowerCase().replaceAll('’', "'");
      const map = { is: 'are', was: 'were', has: 'have', does: 'do', "doesn't": 'don’t', "isn't": 'aren’t' };
      return `${m[1]} ${map[verb]}`;
    }],
  ];
  for (const [re, replacement] of agreement) {
    grammar(issues, text, re, 'Subject and verb',
      'The subject and verb don’t agree.', replacement);
  }

  grammar(issues, text, /\b(have|has|had)[ \t]+(went|saw|came|became|ran|did|ate|wrote|took|gave|spoke|broke|chose|drove|rode|rose|fell|knew|threw|flew|grew|drew|blew|shook|stole|woke|wore|tore|swore|hid|bit|forbade|forgave|forgot|drank|sang|sank|rang|swam|began)\b/gi,
    'Past participle', 'Use the past participle after “have.”',
    (m) => `${m[1]} ${PARTICIPLES[m[2].toLowerCase()]}`);

  grammar(issues, text, /\b(more|less|rather|other|sooner|better|worse|greater|fewer)[ \t]+then\b/gi,
    'Then or than', 'Use “than” for comparisons.', (m) => `${m[1]} than`);

  grammar(issues, text, /\bfor all intensive purposes\b/gi, 'Intensive purposes',
    'The phrase is “for all intents and purposes.”', () => 'for all intents and purposes');

  grammar(issues, text, /\bcould care less\b/gi, 'Couldn’t care less',
    'The phrase is “couldn’t care less.”', () => 'couldn’t care less');

  grammar(issues, text, /\bbetween you and I\b/gi, 'Between you and me',
    'Use “me” after “between.”', () => 'between you and me');

  grammar(issues, text, /\balot\b/gi, 'A lot', 'Write “a lot” as two words.', () => 'a lot');

  each(text, /\b(cant|wont|dont|isnt|arent|wasnt|werent|hasnt|havent|hadnt|doesnt|didnt|couldnt|shouldnt|wouldnt|mustnt|neednt|aint)\b/gi, (match) => {
    const replacement = keepCase(match[1], CONTRACTIONS[match[1].toLowerCase()]);
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Apostrophe',
      'Add the apostrophe.', [replacement]);
  });

  each(text, /[ \t]+([,.;:!?])/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Spacing',
      'Remove the space before punctuation.', [match[1]]);
  });

  each(text, /(,)([A-Za-z])/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Spacing',
      'Add a space after the comma.', [`${match[1]} ${match[2]}`]);
  });

  each(text, /([,;:])\1+/g, (match) => {
    add(issues, text, match.index, match.index + match[0].length, 'grammar', 'Extra punctuation',
      'Remove the extra punctuation.', [match[1]]);
  });

  plain(issues, text, /\bin order to\b/gi, plainMessage, 'to');
  plain(issues, text, /\bdue to the fact that\b/gi, plainMessage, 'because');
  plain(issues, text, /\bat this point in time\b/gi, plainMessage, 'now');
  plain(issues, text, /\bat the present time\b/gi, plainMessage, 'now');
  plain(issues, text, /\bin the near future\b/gi, plainMessage, 'soon');
  plain(issues, text, /\bon a daily basis\b/gi, plainMessage, 'daily');
  plain(issues, text, /\bin the event that\b/gi, plainMessage, 'if');
  plain(issues, text, /\bprior to\b/gi, plainMessage, 'before');
  plain(issues, text, /\bsubsequent to\b/gi, plainMessage, 'after');
  plain(issues, text, /\butiliz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1]]);
  plain(issues, text, /\bleverag(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1]]);
  plain(issues, text, /\bfacilitat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'help', es: 'helps', ed: 'helped', ing: 'helping' })[m[1]]);
  plain(issues, text, /\bcommenc(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'start', es: 'starts', ed: 'started', ing: 'starting' })[m[1]]);
  plain(issues, text, /\bterminat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'end', es: 'ends', ed: 'ended', ing: 'ending' })[m[1]]);
  plain(issues, text, /\bascertain\b/gi, plainMessage, 'find out');
  plain(issues, text, /\ba large number of\b/gi, plainMessage, 'many');
  plain(issues, text, /\ba great deal of\b/gi, plainMessage, 'much');
  plain(issues, text, /\ba majority of\b/gi, plainMessage, 'most');
  plain(issues, text, /\b(a plethora of|a myriad of)\b/gi, plainMessage, 'many');
  plain(issues, text, /\bin close proximity to\b/gi, plainMessage, 'near');
  plain(issues, text, /\b(has|have|had) the ability to\b/gi, plainMessage, (m) => ({ has: 'can', have: 'can', had: 'could' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(is|are|was|were) able to\b/gi, plainMessage, (m) => ({ is: 'can', are: 'can', was: 'could', were: 'could' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(make|makes|made|making) a decision\b/gi, plainMessage, (m) => ({ make: 'decide', makes: 'decides', made: 'decided', making: 'deciding' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(provide|provides|provided|providing) assistance\b/gi, plainMessage, (m) => ({ provide: 'help', provides: 'helps', provided: 'helped', providing: 'helping' })[m[1].toLowerCase()]);
  plain(issues, text, /\bgive consideration to\b/gi, plainMessage, 'consider');
  plain(issues, text, /\btake into consideration\b/gi, plainMessage, 'consider');
  plain(issues, text, /\bin spite of the fact that\b/gi, plainMessage, 'although');
  plain(issues, text, /\bdespite the fact that\b/gi, plainMessage, 'although');
  plain(issues, text, /\bfor the purpose of\b/gi, plainMessage, 'to');
  plain(issues, text, /\bwith regard to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bin relation to\b/gi, plainMessage, 'about');
  plain(issues, text, /\bas a matter of fact\b/gi, plainMessage, 'in fact');
  plain(issues, text, /\bwhether or not\b/gi, plainMessage, 'whether');
  plain(issues, text, /\beach and every\b/gi, plainMessage, 'every');
  plain(issues, text, /\bfirst and foremost\b/gi, plainMessage, 'first');
  plain(issues, text, /\bend result\b/gi, plainMessage, 'result');
  plain(issues, text, /\bpast history\b/gi, plainMessage, 'history');
  plain(issues, text, /\bfuture plans\b/gi, plainMessage, 'plans');
  plain(issues, text, /\bclose proximity\b/gi, plainMessage, 'proximity');
  plain(issues, text, /\badvance planning\b/gi, plainMessage, 'planning');
  plain(issues, text, /\bfree gift\b/gi, plainMessage, 'gift');
  plain(issues, text, /\badded bonus\b/gi, plainMessage, 'bonus');
  plain(issues, text, /\bbrief summary\b/gi, plainMessage, 'summary');
  plain(issues, text, /\bgeneral consensus\b/gi, plainMessage, 'consensus');
  plain(issues, text, /\bnew innovation\b/gi, plainMessage, 'innovation');
  plain(issues, text, /\bexact replica\b/gi, plainMessage, 'replica');
  plain(issues, text, /\bunexpected surprise\b/gi, plainMessage, 'surprise');
  plain(issues, text, /\bsad tragedy\b/gi, plainMessage, 'tragedy');
  plain(issues, text, /\brepeat again\b/gi, plainMessage, 'repeat');
  plain(issues, text, /\brevert back\b/gi, plainMessage, 'revert');
  plain(issues, text, /\brefer back\b/gi, plainMessage, 'refer');
  plain(issues, text, /\bcombine together\b/gi, plainMessage, 'combine');
  plain(issues, text, /\bjoin together\b/gi, plainMessage, 'join');
  plain(issues, text, /\bplan ahead\b/gi, plainMessage, 'plan');
  plain(issues, text, /\bopen up\b/gi, plainMessage, 'open');
  plain(issues, text, /\bvery unique\b/gi, plainMessage, 'unique');
  plain(issues, text, /\bcompletely unique\b/gi, plainMessage, 'unique');
  plain(issues, text, /\babsolutely essential\b/gi, plainMessage, 'essential');
  plain(issues, text, /\bbasic fundamentals\b/gi, plainMessage, 'fundamentals');
  plain(issues, text, /\bit is important to note that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bit should be noted that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bit is worth noting that\b/gi, plainMessage, 'note that');
  plain(issues, text, /\bneedless to say\b/gi, plainMessage, 'Clearly');
  plain(issues, text, /\bat the end of the day\b/gi, plainMessage, 'Ultimately');
  plain(issues, text, /\bin today['’]s fast-paced world\b/gi, plainMessage, 'Today');
  plain(issues, text, /\bin today['’]s digital age\b/gi, plainMessage, 'Today');
  plain(issues, text, /\bin the realm of\b/gi, plainMessage, 'in');
  plain(issues, text, /\b(is|are|was|were) a testament to\b/gi, plainMessage, (m) => ({ is: 'shows', are: 'show', was: 'showed', were: 'showed' })[m[1].toLowerCase()]);
  plain(issues, text, /\b(serves|serve|served) as a testament to\b/gi, plainMessage, (m) => ({ serves: 'shows', serve: 'show', served: 'showed' })[m[1].toLowerCase()]);
  plain(issues, text, /\ba testament to\b/gi, plainMessage, 'shows');
  plain(issues, text, /\bplay(s|ed|ing)? a pivotal role in\b/gi, plainMessage, (m) => {
    const form = m[1] || '';
    return { '': 'is central to', s: 'is central to', ed: 'was central to', ing: 'being central to' }[form];
  });
  plain(issues, text, /\ba game-changer\b/gi, plainMessage, 'a big change');
  plain(issues, text, /\bgame-changing\b/gi, plainMessage, 'important');
  plain(issues, text, /\bcutting-edge\b/gi, plainMessage, 'new');
  plain(issues, text, /\bstate-of-the-art\b/gi, plainMessage, 'new');
  plain(issues, text, /\bbest-in-class\b/gi, plainMessage, 'best');
  plain(issues, text, /\bworld-class\b/gi, plainMessage, 'excellent');
  plain(issues, text, /\bseamless(ly)?\b/gi, plainMessage, (m) => (m[1] ? 'smoothly' : 'smooth'));
  plain(issues, text, /\binnovative\b/gi, plainMessage, 'new');
  plain(issues, text, /\btransformative\b/gi, plainMessage, 'major');
  plain(issues, text, /\bimpactful\b/gi, plainMessage, 'effective');
  plain(issues, text, /\bactionable\b/gi, plainMessage, 'practical');
  plain(issues, text, /\bholistic\b/gi, plainMessage, 'complete');
  plain(issues, text, /\bpivotal\b/gi, plainMessage, 'key');
  plain(issues, text, /\bcrucial\b/gi, plainMessage, 'important');
  plain(issues, text, /\bvital\b/gi, plainMessage, 'important');
  plain(issues, text, /\bdelv(e|es|ed|ing) into\b/gi, plainMessage, (m) => ({ e: 'explore', es: 'explores', ed: 'explored', ing: 'exploring' })[m[1]]);
  plain(issues, text, /\bnavigate the complexities of\b/gi, plainMessage, 'deal with');
  plain(issues, text, /\bunlock the (full )?potential of\b/gi, plainMessage, 'help');
  plain(issues, text, /\bfoster(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'encourage', s: 'encourages', ed: 'encouraged', ing: 'encouraging' })[m[1] || '']);
  plain(issues, text, /\bempower(s|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'help', s: 'helps', ed: 'helped', ing: 'helping' })[m[1] || '']);
  plain(issues, text, /\bstreamlin(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'simplify', es: 'simplifies', ed: 'simplified', ing: 'simplifying' })[m[1]]);
  plain(issues, text, /\boptimiz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\belevat(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\bsupercharg(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'improve', es: 'improves', ed: 'improved', ing: 'improving' })[m[1]]);
  plain(issues, text, /\bharness(es|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'use', es: 'uses', ed: 'used', ing: 'using' })[m[1] || '']);
  plain(issues, text, /\bunleash(es|ed|ing)?\b/gi, plainMessage, (m) => ({ '': 'release', es: 'releases', ed: 'released', ing: 'releasing' })[m[1] || '']);
  plain(issues, text, /\brevolutioniz(e|es|ed|ing)\b/gi, plainMessage, (m) => ({ e: 'change', es: 'changes', ed: 'changed', ing: 'changing' })[m[1]]);
  plain(issues, text, /\bparadigm shift\b/gi, plainMessage, 'major change');
  plain(issues, text, /\bsynerg(y|ies)\b/gi, plainMessage, 'cooperation');

  return issues;
}

function prune(issues) {
  issues.sort((a, b) => a.from - b.from
    || (b.to - b.from) - (a.to - a.from)
    || (a.kind === 'grammar' ? -1 : 1));
  const out = [];
  let end = -1;
  for (const issue of issues) {
    if (issue.from < end) continue;
    out.push(issue);
    end = issue.to;
  }
  return out;
}

export function findIssues(text, slop) {
  if (!text || !text.trim()) return [];
  const issues = rules(text);
  if (slop) {
    for (const match of slop.match(text)) {
      const covered = issues.some((issue) => issue.from < match.to && issue.to > match.from);
      if (covered) continue;
      const phrase = text.slice(match.from, match.to).trim();
      if (!phrase) continue;
      issues.push({
        from: match.from, to: match.to, kind: 'slop', title: 'AI cliché',
        message: `“${phrase}” is on the Slop Sans cliché list. Try your own wording.`,
        replacements: [], remove: true, text: text.slice(match.from, match.to),
      });
    }
  }
  return prune(issues);
}
