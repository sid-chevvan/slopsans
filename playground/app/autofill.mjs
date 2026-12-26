// Local, private autofill. It learns from the drafts already on this device,
// never sends text anywhere, and refuses to suggest anything on the font's
// cliché list. Tab accepts; typing replaces the grey suggestion.

import { SLOP_WORDS } from './slop.mjs';

const WORDS = /\p{L}[\p{L}\p{N}]*(?:['’]\p{L}[\p{L}\p{N}]*)*|\p{N}+|[.,;:!?%…]/gu;
const LAST_WORD = /[\p{L}\p{N}][\p{L}\p{N}'’\-]*$/u;
const MAX_WORDS = 40000;

const norm = (s) => s.replaceAll('’', "'").toLowerCase();
const isPunctuation = (token) => /^[.,;:!?%…]$/.test(token);

export function tokensOf(text) {
  const out = [];
  for (const match of text.matchAll(WORDS)) {
    out.push({ text: norm(match[0]), raw: match[0], from: match.index, to: match.index + match[0].length });
  }
  return out;
}

export function textFromJson(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'equation' || node.type === 'pageLink') return ' ';
  const inner = (node.content || []).map(textFromJson).join('');
  return node.type === 'doc' ? inner : inner + '\n';
}

export function plainFromTex(source) {
  return source
    .replace(/%.*$/gm, ' ')
    .replace(/\\[a-zA-Z@]+\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/[{}]/g, ' ')
    .replace(/\s+/g, ' ');
}

function seedWords() {
  return `
    the and of to in is that for it as with was on be at by this had not are but from or have an
    they which one you were all we when your can said there use each she do how their if will up
    other about out many then them these so some her would make like him into time has look two
    more write go see number no way could people my than first been call who now find long down day
    did get come made may part over new sound take only little work know place year live me back
    give most very after thing our just name good sentence man think say great where help through
    much before line right too mean old any same tell boy follow came want show also around form
    three small set put end does another well large must big even such because turn here why ask went
    men read need land different home us move try kind hand picture again change off play spell air
    away animal house point page letter mother answer found study still learn should America world
    high every near add food between own below country plant last school father keep tree never start
    city earth eye light thought head under story saw left don't few while along might close something
    seem next hard open example begin life always those both paper together got group often run important
    until children side feet car mile night walk white sea began grow took river four carry state once
    book hear stop without second later miss idea enough eat face watch far really almost let above girl
    sometimes mountain cut young talk soon list song being leave family it's

    about above accept across actually add admit after again against age ago agree air all allow almost
    alone along already also although always among amount analysis and animal another answer any anyone
    anything appear apply approach area argue argument around arrive art article as ask assume assumption
    at attack attempt attention author available avoid away base basic basis be because become before begin
    behavior behind being believe below best better between beyond both bring build business but buy by
    calculate call can cannot case catch cause cell center certain chance change chapter check choose
    claim class clear close code collect common compare complete complex compute concept conclude conclusion
    condition consider consistent constant construct contain content continue control convert correct cost
    could count country course create current data deal decide decision define definition degree demonstrate
    describe design detail determine develop difference different difficult direct discuss discussion do
    document does done down draw during each early easy edge effect either element else end enough ensure
    enter entire equal equation error estimate evaluate even event ever every everyone everything example
    except exercise exist expect experience explain expression extend face fact factor fail fall family
    far fast few field figure final find first follow for force form formal find found four free from
    function further general get give given go good graph great group grow had half hand happen has have
    he head help her here high him his hold home how however idea identify if image imagine imply important
    improve include increase independent indicate individual information inside instead interest interpret
    into introduce is issue it item its itself just keep key kind know large last late later lead learn
    least leave left less let level lie life light like likely line list little live local long look lose
    low main maintain major make man many mark match matter may mean measure meet member method might mind
    minor model more most move much must name natural near need negative new next no none nor not note
    nothing notice now number object observe obtain obvious occur of off offer often old on once one only
    open operate opinion or order other our out over own page paper part particular pass past pattern
    people perhaps period person place plan play point polynomial positive possible power practice present
    preserve previous print probability problem process produce product program proof prove provide
    proposition public pull purpose push put question quite raise range rate rather reach read real reason
    receive reduce refer reference relation remain remark remember repeat replace require result return
    reveal right role rule run same save say scale school second section see seem select sense sentence
    sequence series set several she short should show side sign similar simple since small so some solve
    something sometimes space special specific square stand standard start state statement step still
    stop story straight strong structure student study subject such suggest sum suppose sure system take
    talk task term test than that the their them themselves then theorem theory there therefore these they
    thing think this those though thought three through thus time to together too top total toward treat
    true try turn two type under understand union unique unit until up upon use usual value variable
    vector very via view want way we well were what when where whether which while who whole why will
    with within without work would write year yet you your zero matrix angle axis bound coefficient
    convergent derivative diagonal discrete distribution domain eigenvalue element equals finite formula
    fraction geometry identity inequality infinite integral interval inverse limit linear map negative
    notation norm notation plane positive sequence series solution subspace sum tangent term vector
    theorem lemma corollary proposition definition proof example exercise problem section chapter figure
    table appendix reference citation abstract introduction conclusion discussion result method analysis
    approach argument assumption claim computation condition constant construction definition derivation
    equation estimate evaluation expression factor function graph hypothesis interpretation lemma model
    observation operation parameter polynomial procedure proposition relation remark solution statement
    structure substitution theorem variable verify yield apply compute check choose consider denote
    determine establish evaluate examine explain find follow formulate give hold imply improve include
    increase indicate introduce justify maintain make note obtain prove recall reduce require show solve
    state study suggest suppose use verify write above across after again against almost alone along
    already also although always among another answer any around ask available away because before
    behind below beside between beyond both bring build carry cause change choose clear close common
    complete consider continue create decide describe different difficult direct early easy enough
    especially even event ever every example expect explain fact family far fast feel few final find
    first follow form free friend full general get give good great group grow half hand happen hard
    help here high hold home hope house idea important include increase interest keep kind know large
    last late learn leave less life light like list little live long look lose low main make many
    mean meet might more most move much must name near need never new next night often old once only
    open order other over part people place plan play point possible problem put question quite rather
    reach read ready real reason remember result right room run same school second see seem sense
    several short show side simple since small some start still stop story strong student study sure
    take talk teach tell test than think though through time today together too toward try turn under
    understand until use usual value very view visit wait walk want watch way week well what when
    where whether which while whole why will with within without word work world would write year
    young zero
  `;
}

export const SEED = [...new Set(seedWords().trim().split(/\s+/))].filter(Boolean);

// Hand-built continuations for the places where a personal corpus is sparse.
// Longer, more specific entries come first so they win over single words.
export const BANK = {
  in: ['the', 'this', 'a', 'order to', 'fact', 'general', 'particular', 'contrast', 'addition', 'practice', 'theory', 'the same'],
  to: ['the', 'a', 'be', 'show that', 'prove that', 'see that', 'make', 'do', 'use', 'find', 'take', 'give', 'have', 'write', 'define', 'compute', 'check', 'verify', 'apply', 'consider', 'note that'],
  for: ['the', 'a', 'example', 'all', 'every', 'each', 'any', 'some', 'this', 'that', 'instance', 'now'],
  with: ['the', 'a', 'this', 'that', 'respect to', 'regard to', 'no', 'some', 'each', 'every', 'all', 'our', 'their', 'its'],
  by: ['the', 'a', 'induction', 'definition', 'contradiction', 'assumption', 'construction', 'applying', 'using', 'setting', 'taking', 'choosing', 'letting', 'writing', 'combining', 'noting'],
  from: ['the', 'this', 'that', 'a', 'which', 'here', 'there', 'above', 'below', 'now on', 'time to time'],
  on: ['the', 'a', 'this', 'that', 'the other hand', 'average', 'the contrary', 'top', 'bottom'],
  at: ['the', 'least', 'most', 'first', 'last', 'once', 'this', 'that', 'a', 'any', 'all', 'times', 'the same time'],
  as: ['a', 'the', 'well', 'shown', 'follows', 'above', 'before', 'in', 'we', 'such', 'long', 'much', 'many', 'soon', 'expected', 'required', 'desired'],
  of: ['the', 'a', 'this', 'these', 'all', 'course', 'them', 'it', 'which', 'what'],
  let: ['us consider', 'x be', 'a be', 'f be', 'ε > 0', 'the', 'n be'],
  this: ['is', 'means', 'shows', 'gives', 'implies', 'section', 'paper', 'chapter', 'case', 'setting', 'result', 'the', 'a', 'we'],
  these: ['are', 'results', 'conditions', 'values', 'points', 'functions', 'sets', 'two', 'three'],
  those: ['are', 'results', 'conditions', 'values', 'points', 'functions', 'sets', 'two', 'three'],
  it: ['is', 'was', 'has', 'can', 'will', 'would', 'may', 'might', 'must', 'does', 'do', 'did', 'follows', 'remains', 'suffices', 'turns', 'seems', 'appears'],
  its: ['own', 'value', 'values', 'definition', 'proof', 'result', 'use', 'role', 'importance'],
  their: ['own', 'values', 'work', 'results', 'use', 'role', 'importance', 'proof'],
  our: ['own', 'work', 'results', 'use', 'role', 'goal', 'aim'],
  they: ['are', 'were', 'have', 'can', 'will', 'would', 'may', 'might', 'must', 'do', 'did', 'show that', 'give', 'form', 'satisfy'],
  you: ['can', 'will', 'would', 'may', 'might', 'should', 'must', 'need to', 'have', 'see', 'get', 'use'],
  i: ['have', 'can', 'will', 'would', 'may', 'might', 'should', 'must', 'need to', 'think', 'believe', 'see', 'use'],
  he: ['is', 'was', 'has', 'can', 'will', 'would', 'may', 'might', 'must', 'does', 'did', 'shows', 'gives', 'uses'],
  she: ['is', 'was', 'has', 'can', 'will', 'would', 'may', 'might', 'must', 'does', 'did', 'shows', 'gives', 'uses'],
  we: ['show that', 'can see that', 'have seen that', 'consider the', 'assume that', 'define', 'write', 'need to', 'want to', 'will use', 'are interested in', 'now turn to'],
  'we can': ['see that', 'write', 'show that', 'assume that', 'apply', 'use', 'take', 'choose', 'define', 'conclude that'],
  'we have': ['seen that', 'already seen', 'shown that', 'a', 'the', 'no', 'to', 'so', 'thus', 'therefore'],
  'we will': ['show that', 'see that', 'use', 'assume', 'consider', 'define', 'prove', 'need', 'first', 'now'],
  'we need': ['to show that', 'to prove that', 'to check', 'to verify', 'to define', 'to consider', 'only', 'a'],
  'we need to': ['show that', 'prove that', 'check', 'verify', 'compute', 'define', 'consider', 'use', 'apply', 'note that'],
  'we show': ['that the', 'that this', 'that a', 'that there', 'how', 'why'],
  'we prove': ['that the', 'that this', 'that a', 'the following', 'by'],
  'it follows': ['that the', 'that this', 'that a', 'that there', 'from', 'immediately', 'directly'],
  'it follows that': ['the', 'there', 'we', 'if', 'a', 'this', 'for', 'every', 'any'],
  'it remains': ['to show that', 'to prove that', 'to check', 'only'],
  'it remains to': ['show that', 'prove that', 'check', 'verify', 'consider', 'define'],
  'it suffices': ['to show that', 'to prove that', 'to check', 'that', 'for'],
  'it suffices to': ['show that', 'prove that', 'check', 'verify', 'consider', 'define'],
  'let us': ['consider the', 'define', 'assume that', 'write', 'take', 'choose', 'set', 'denote', 'show that', 'first'],
  'let x': ['be', 'denote', 'range', 'vary'],
  'let a': ['be', 'denote'],
  'let f': ['be', 'denote', ':'],
  'suppose': ['that the', 'that we', 'that a', 'that there', 'for contradiction', 'the'],
  'suppose that': ['the', 'we', 'x', 'a', 'f', 'there', 'for'],
  'assume': ['that the', 'that we', 'that a', 'that there', 'the', 'for'],
  'assume that': ['the', 'we', 'x', 'a', 'f', 'there', 'for'],
  'define': ['the', 'a', 'f', 'x', 'by', 'a function'],
  'consider': ['the', 'a', 'this', 'that', 'we', 'the function', 'the matrix', 'the set', 'the sequence'],
  'for all': ['x', 'n', 'a', 'the', 'ε', 'δ', 'i', 'j', 'k', 'm', 'real', 'positive', 'integers', 'elements', 'such that'],
  'for every': ['x', 'n', 'a', 'the', 'ε', 'δ', 'i', 'j', 'k', 'm', 'real', 'positive', 'integer', 'element', 'such that'],
  'there exists': ['a', 'an', 'the', 'some', 'no', 'x', 'n', 'ε', 'δ', 'a unique', 'at least', 'exactly'],
  'if and only if': ['the', 'a', 'there', 'we', 'it', 'x', 'n', 'for', 'every'],
  'such that': ['the', 'a', 'we', 'there', 'x', 'n', 'for', 'every', 'no', 'it'],
  'by induction': ['on n', ', we', 'we', 'the', 'hypothesis', 'that'],
  'by induction on': ['n', 'the', 'x', 'k', 'm'],
  'by definition': [',', 'of', 'the', 'we', 'a', 'this'],
  'by contradiction': [', assume', ', suppose', 'we', 'the'],
  'without loss of generality': [', assume', ', suppose', ', we', ', let'],
  'the proof': ['is complete', 'follows', 'of', 'uses', 'shows', 'proceeds', 'relies', 'depends'],
  'the proof is': ['complete', 'similar', 'straightforward', 'omitted', 'by', 'based', 'given', 'now'],
  'for example': [', consider', ', the', ', if', ', we', ', take', ', let', ', suppose'],
  'in particular': [', the', ', we', ', if', ', for', ', when', ', this'],
  'on the other hand': [', the', ', we', ', if', ', it', ', there'],
  'as a result': [', the', ', we', ', there', ', it', 'of'],
  'in this': ['section, we', 'paper, we', 'chapter, we', 'case, we', 'setting, we', 'article, we'],
  'in this section': [', we', ', the', ', I', ', it'],
  'in this paper': [', we', ', the', ', I', ', it'],
  'the following': ['theorem', 'lemma', 'definition', 'proposition', 'corollary', 'result', 'example', 'problem', 'exercise', 'statement', 'form'],
  'this section': [', we', ', the', 'shows', 'describes', 'presents', 'discusses', 'introduces'],
  'the rest of the': ['paper', 'section', 'chapter', 'proof', 'argument', 'book', 'course', 'same'],
  'a set of': ['points', 'numbers', 'functions', 'equations', 'solutions', 'elements', 'vertices', 'edges', 'rules', 'conditions', 'values', 'vectors', 'matrices'],
  'the set of': ['all', 'the', 'points', 'numbers', 'functions', 'equations', 'solutions', 'elements', 'vertices', 'edges', 'rules', 'conditions', 'values', 'vectors', 'matrices'],
  'a sequence of': ['real numbers', 'functions', 'numbers', 'events', 'sets', 'points', 'vectors', 'matrices', 'integers'],
  'the number of': ['elements', 'vertices', 'edges', 'solutions', 'ways', 'points', 'functions', 'terms', 'components', 'iterations', 'steps'],
  'a number of': ['elements', 'solutions', 'ways', 'points', 'functions', 'terms', 'components', 'iterations', 'steps'],
  'one of the': ['most', 'following', 'main', 'key', 'first', 'best', 'few', 'many', 'two', 'three', 'solutions', 'elements', 'reasons', 'ways'],
  'some of the': ['most', 'following', 'main', 'key', 'first', 'best', 'few', 'many', 'two', 'three', 'solutions', 'elements', 'reasons', 'ways'],
  'most of the': ['time', 'work', 'following', 'main', 'key', 'first', 'best', 'few', 'many', 'two', 'three', 'solutions', 'elements', 'reasons', 'ways'],
  'part of the': ['same', 'following', 'main', 'key', 'first', 'best', 'few', 'many', 'two', 'three', 'solutions', 'elements', 'reasons', 'ways'],
  'at least': ['one', 'two', 'three', 'the', 'a', 'one of', 'as', 'in', 'for', 'when'],
  'at most': ['one', 'two', 'three', 'the', 'a', 'one of', 'as', 'in', 'for', 'when'],
  'no more than': ['one', 'two', 'three', 'the', 'a', 'n', 'k'],
  'the same': ['way', 'time', 'result', 'argument', 'reason', 'holds', 'is true', 'as'],
  'with respect to': ['the', 'a', 'this', 'that', 'x', 'n', 'the basis', 'the standard'],
  'as well as': ['the', 'a', 'this', 'that', 'other', 'the following', 'those'],
  'due to': ['the', 'a', 'this', 'that', 'its', 'their', 'our', 'his', 'her', 'lack', 'fact'],
  'in fact': [', the', ', we', ', it', ', this', ', there', ', a'],
  'of course': [', the', ', we', ', it', ', this', ', there', ', a'],
  'however': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'therefore': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'thus': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'hence': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'moreover': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'furthermore': [', the', ', we', ', it', ', there', ', this', ', if', ', when'],
  'note that': ['the', 'this', 'we', 'if', 'when', 'a', 'there', 'it', 'since', 'because', 'for'],
  'observe that': ['the', 'this', 'we', 'if', 'when', 'a', 'there', 'it'],
  'notice that': ['the', 'this', 'we', 'if', 'when', 'a', 'there', 'it'],
  'recall that': ['the', 'this', 'we', 'if', 'when', 'a', 'there', 'it'],
  'to see this': [', note', ', observe', ', consider', ', suppose', ', let'],
  'this means': ['that the', 'that we', 'that a', 'that there', 'the'],
  'this shows': ['that the', 'that we', 'that a', 'that there', 'the'],
  'this gives': ['the', 'a', 'us', 'that'],
  'this implies': ['that the', 'that we', 'that a', 'that there', 'the'],
  'there is': ['a', 'no', 'only', 'also', 'still', 'now', 'not', 'nothing', 'something', 'one', 'an', 'the'],
  'there are': ['many', 'several', 'two', 'three', 'no', 'some', 'few', 'only', 'also', 'still', 'now', 'multiple', 'numerous'],
  'we also': ['have', 'need', 'see', 'note', 'show', 'use', 'know', 'get'],
  'we now': ['have', 'show', 'prove', 'turn', 'consider', 'define', 'need', 'see'],
  'we first': ['show', 'prove', 'note', 'observe', 'define', 'consider', 'give'],
  'we then': ['have', 'show', 'prove', 'turn', 'consider', 'define', 'need', 'see'],
  'one can': ['see that', 'show that', 'write', 'check', 'verify', 'use', 'apply', 'take'],
  'one might': ['expect', 'think', 'ask', 'wonder', 'argue', 'suppose'],
  'it is': ['a', 'the', 'not', 'also', 'easy', 'clear', 'important', 'possible', 'necessary', 'true', 'false', 'well', 'worth', 'given', 'known', 'defined'],
  'it is not': ['a', 'the', 'clear', 'obvious', 'true', 'false', 'possible', 'necessary', 'difficult', 'hard', 'easy'],
  'it is easy': ['to see that', 'to check', 'to verify', 'to show that', 'to prove that'],
  'it is clear': ['that the', 'that we', 'that this', 'that a', 'that there'],
  'it is important': ['to note that', 'to remember that', 'to recognize that', 'that the', 'that we'],
  'it is worth': ['noting that', 'remembering that', 'mentioning that', 'considering'],
  'this is': ['a', 'the', 'not', 'also', 'because', 'why', 'true', 'false', 'important', 'possible', 'clear', 'easy', 'well', 'still', 'only', 'just', 'now', 'what', 'how'],
  'this is because': ['the', 'we', 'it', 'there', 'a', 'this'],
  'this is not': ['a', 'the', 'true', 'false', 'possible', 'necessary', 'always', 'the case'],
  'that is': [', the', ', we', ', it', ', this', ', there', ', a', 'why', 'because'],
  'there is no': ['need', 'reason', 'way', 'doubt', 'evidence', 'solution', 'unique', 'such'],
  'as shown': ['above', 'below', 'in the', 'by', 'in Figure', 'in Table'],
  'as follows': [':', ',', 'from', 'by'],
  'the first': ['step', 'part', 'case', 'term', 'one', 'two', 'three', 'time', 'section', 'chapter', 'example'],
  'the second': ['step', 'part', 'case', 'term', 'one', 'two', 'three', 'time', 'section', 'chapter', 'example'],
  'the last': ['step', 'part', 'case', 'term', 'one', 'two', 'three', 'time', 'section', 'chapter', 'example'],
  'the next': ['step', 'part', 'case', 'term', 'one', 'two', 'three', 'time', 'section', 'chapter', 'example'],
  'in order': ['to', 'that', 'for'],
  'so that': ['the', 'we', 'it', 'there', 'a', 'this', 'they'],
  'even if': ['the', 'we', 'it', 'there', 'a', 'this', 'they'],
  'even though': ['the', 'we', 'it', 'there', 'a', 'this', 'they'],
  'as long as': ['the', 'we', 'it', 'there', 'a', 'this', 'they'],
  'in general': [', the', ', we', ', it', ', this', ', there', ', a'],
  'in practice': [', the', ', we', ', it', ', this', ', there', ', a'],
  'in theory': [', the', ', we', ', it', ', this', ', there', ', a'],
  'at first': [', the', ', we', ', it', ', this', ', there', ', a'],
  'at the same time': [', the', ', we', ', it', ', this', ', there', ', a'],
  'on average': [', the', ', we', ', it', ', this', ', there', ', a'],
  'to begin': [', we', ', the', ', note', ', consider', 'with'],
  'to summarize': [', the', ', we', ', it', ', this', ', there', ', a'],
  'in summary': [', the', ', we', ', it', ', this', ', there', ', a'],
  'what is more': [', the', ', we', ', it', ', this', ', there', ', a'],
  'for instance': [', consider', ', the', ', if', ', we', ', take', ', let', ', suppose'],
  'in addition': [', the', ', we', ', it', ', this', ', there', ', a'],
  'in contrast': [', the', ', we', ', it', ', this', ', there', ', a'],
  'by contrast': [', the', ', we', ', it', ', this', ', there', ', a'],
  'compared with': ['the', 'a', 'this', 'that', 'previous', 'the previous'],
  'according to': ['the', 'this', 'that', 'a', 'our', 'their'],
  'based on': ['the', 'this', 'that', 'a', 'our', 'their', 'these'],
  'depending on': ['the', 'this', 'that', 'a', 'our', 'their', 'these'],
  'related to': ['the', 'this', 'that', 'a', 'our', 'their', 'these'],
  'similar to': ['the', 'this', 'that', 'a', 'our', 'their', 'these'],
  'different from': ['the', 'this', 'that', 'a', 'our', 'their', 'these'],
  'equal to': ['the', 'a', 'zero', 'one', 'x', 'n', 'the sum'],
  'greater than': ['the', 'a', 'zero', 'one', 'x', 'n'],
  'less than': ['the', 'a', 'zero', 'one', 'x', 'n'],
  'if we': ['assume that', 'suppose that', 'let', 'take', 'define', 'consider', 'write', 'use', 'apply'],
  'if the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement', 'proof'],
  'if a': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'when we': ['consider', 'define', 'write', 'take', 'use', 'apply', 'assume'],
  'when the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'since the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'because the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'while the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'where the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'which is': ['a', 'the', 'not', 'also', 'called', 'defined', 'given', 'equal', 'true', 'false', 'important', 'possible', 'clear', 'easy', 'well', 'still', 'only', 'just', 'now'],
  'which are': ['the', 'not', 'also', 'called', 'defined', 'given', 'equal', 'true', 'false', 'important', 'possible', 'clear', 'easy', 'well', 'still', 'only', 'just', 'now'],
  'that the': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement', 'proof', 'same', 'following'],
  'that this': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement', 'proof', 'is', 'gives'],
  'that a': ['function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement', 'proof'],
  'such as': ['the', 'a', 'this', 'that', 'those', 'these', 'x', 'n'],
  'as an': ['example', 'alternative', 'exercise', 'application', 'illustration', 'approximation'],
  'as a': ['result', 'consequence', 'function of', 'whole', 'matter of fact', 'way to', 'means of', 'first step'],
  'for a': ['given', 'fixed', 'function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'for each': ['x', 'n', 'a', 'the', 'ε', 'δ', 'i', 'j', 'k', 'm', 'element', 'point', 'function'],
  'for any': ['x', 'n', 'a', 'the', 'ε', 'δ', 'i', 'j', 'k', 'm', 'element', 'point', 'function'],
  'for some': ['x', 'n', 'a', 'the', 'ε', 'δ', 'i', 'j', 'k', 'm', 'element', 'point', 'function'],
  'to the': ['left', 'right', 'same', 'point', 'extent', 'contrary', 'next', 'reader'],
  'of the': ['same', 'following', 'form', 'above', 'problem', 'paper', 'theorem', 'proof', 'matrix', 'function', 'set', 'group', 'space', 'field', 'series', 'sequence', 'system', 'equation', 'solution', 'result', 'statement'],
  'in the': ['same', 'following', 'case', 'first', 'second', 'last', 'next', 'previous', 'present', 'sense', 'usual', 'form', 'interval', 'limit', 'plane', 'space', 'paper', 'section'],
  'for the': ['same', 'following', 'first', 'second', 'last', 'next', 'case', 'most part', 'rest of', 'sake of', 'purpose of'],
  'with a': ['given', 'fixed', 'function', 'sequence', 'set', 'matrix', 'value', 'result', 'condition', 'statement'],
  'with the': ['same', 'following', 'first', 'second', 'last', 'next', 'case', 'other', 'help of'],
  'from the': ['same', 'following', 'first', 'second', 'last', 'next', 'case', 'other', 'definition', 'assumption'],
  'by the': ['same', 'following', 'first', 'second', 'last', 'next', 'case', 'other', 'definition', 'assumption'],
  'on the': ['same', 'following', 'first', 'second', 'last', 'next', 'case', 'other hand', 'contrary', 'left', 'right', 'other'],
};

function addCount(map, key, amount = 1) {
  map.set(key, (map.get(key) || 0) + amount);
}

export function buildModel(texts) {
  const freq = new Map();
  const forms = new Map();
  const bi = new Map();
  const tri = new Map();
  let budget = MAX_WORDS;
  for (const text of texts) {
    if (!text || budget <= 0) continue;
    const tokens = tokensOf(text);
    const take = Math.min(tokens.length, budget);
    const start = tokens.length - take;
    budget -= take;
    for (let i = start; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.text.length > 1 || /[a-z]/i.test(token.text)) {
        addCount(freq, token.text);
        if (!forms.has(token.text) || token.raw.length > 1) forms.set(token.text, token.raw);
      }
      if (i > start) {
        let map = bi.get(tokens[i - 1].text);
        if (!map) bi.set(tokens[i - 1].text, (map = new Map()));
        addCount(map, token.text);
      }
      if (i > start + 1) {
        const key = tokens[i - 2].text + ' ' + tokens[i - 1].text;
        let map = tri.get(key);
        if (!map) tri.set(key, (map = new Map()));
        addCount(map, token.text);
      }
    }
  }
  const rank = new Map();
  SEED.forEach((word, i) => {
    if (!freq.has(word)) freq.set(word, 2);
    if (!forms.has(word)) forms.set(word, word);
    rank.set(word, SEED.length - i);
  });
  return { freq, forms, bi, tri, rank };
}

export const EMPTY_MODEL = buildModel([]);

function top(map) {
  let best = null;
  for (const [text, count] of map) if (!best || count > best.count) best = { text, count };
  return best;
}

function predict(model, context) {
  if (!model) return null;
  if (context.length >= 2) {
    const map = model.tri.get(context.slice(-2).join(' '));
    const best = map && top(map);
    if (best && best.count >= 1) return best;
  }
  if (context.length >= 1) {
    const map = model.bi.get(context[context.length - 1]);
    const best = map && top(map);
    if (best && best.count >= 2) return best;
  }
  return null;
}

function candidates(model, context) {
  if (!model) return [];
  const out = [];
  const seen = new Set();
  if (context.length >= 2) {
    const map = model.tri.get(context.slice(-2).join(' '));
    if (map) for (const [text, count] of map) {
      if (count >= 1 && !seen.has(text)) { seen.add(text); out.push({ text, count, order: 0 }); }
    }
  }
  if (context.length >= 1) {
    const map = model.bi.get(context[context.length - 1]);
    if (map) for (const [text, count] of map) {
      if (count >= 2 && !seen.has(text)) { seen.add(text); out.push({ text, count, order: 1 }); }
    }
  }
  out.sort((a, b) => b.count - a.count || a.order - b.order);
  return out.slice(0, 8);
}

function detokenize(tokens) {
  let out = '';
  for (const token of tokens) {
    if (!out) out = token;
    else if (isPunctuation(token) || token === ')' || token === ']' || token === '}' || token === "'" || token === '’') out += token;
    else if (token === '(' || token === '[' || token === '{') out += token;
    else out += ' ' + token;
  }
  return out;
}

function slopIn(text, slop) {
  if (slop?.has(text)) return true;
  for (const token of tokensOf(text)) if (SLOP_WORDS.has(token.text)) return true;
  return false;
}

function wordFor(model, word) {
  return model?.forms.get(word) || word;
}

function completeWord(prefix, models, slop) {
  if (prefix.length < 3) return null;
  const lower = prefix.toLowerCase();
  let best = null;
  for (const model of models) {
    if (!model) continue;
    for (const [word, count] of model.freq) {
      if (word.length <= lower.length || !word.startsWith(lower)) continue;
      if (SLOP_WORDS.has(word)) continue;
      if (count < 2 && !model.rank?.has(word)) continue;
      const score = (model.rank?.get(word) || 0) * 100 + count * 10 - word.length;
      if (!best || score > best.score) best = { word, score, model };
    }
  }
  if (!best) return null;
  const form = wordFor(best.model, best.word);
  const suffix = form.slice(lower.length);
  if (!suffix || slopIn(prefix + suffix, slop)) return null;
  return suffix;
}

function lastWords(text, limit) {
  const words = [];
  for (const token of tokensOf(text)) if (/[\p{L}\p{N}]/u.test(token.text)) words.push(token.text);
  return words.slice(-limit);
}

function continuationFromDoc(docText, docCaret, tail, context, slop) {
  if (!docText || docCaret == null) return null;
  const docTokens = tokensOf(docText).filter((t) => /[\p{L}\p{N}]/u.test(t.text));
  const limit = Math.min(6, tail.length);
  for (let size = limit; size >= 3; size--) {
    const want = tail.slice(-size);
    let hits = 0;
    for (let i = 0; i + size <= docTokens.length; i++) {
      let match = true;
      for (let j = 0; j < size; j++) {
        if (docTokens[i + j].text !== want[j]) { match = false; break; }
      }
      if (!match) continue;
      const end = docTokens[i + size - 1].to;
      if (end >= docCaret - 2) continue;
      const rest = docText.slice(end).replace(/^[ \t]+/, '');
      const stop = rest.search(/[.!?;\n]/);
      let phrase = (stop < 0 ? rest : rest.slice(0, stop)).trim();
      if (!phrase) continue;
      const words = phrase.split(/\s+/).slice(0, 5).join(' ').slice(0, 34);
      if (words.length < 2) continue;
      if (slopIn(context + ' ' + words, slop)) continue;
      hits++;
      return { text: words, score: size * 10 + hits };
    }
  }
  return null;
}

function continuationFromBank(tail, context, slop) {
  for (let size = Math.min(4, tail.length); size >= 1; size--) {
    const found = BANK[tail.slice(-size).join(' ')];
    if (!found) continue;
    for (const text of found) {
      if (!text || slopIn(context + ' ' + text, slop)) continue;
      return { text, score: size * 20 };
    }
  }
  return null;
}

export function continuationFromModel(models, tail, context, slop) {
  let best = null;
  for (const model of models) {
    if (!model) continue;
    const pageContext = tail.slice(-2);
    for (const next of candidates(model, pageContext)) {
      const tokens = [wordFor(model, next.text)];
      let ctx = [...pageContext, next.text];
      for (let i = 1; i < 3; i++) {
        const more = predict(model, ctx.slice(-2));
        if (!more || more.count < 2) break;
        const word = wordFor(model, more.text);
        if (isPunctuation(more.text)) { tokens.push(word); break; }
        tokens.push(word);
        ctx = [...ctx, more.text];
      }
      const text = detokenize(tokens);
      if (!text || slopIn(context + ' ' + text, slop)) continue;
      const score = next.count - (isPunctuation(text) ? 5 : 0);
      if (!best || score > best.score) best = { text, score };
    }
  }
  return best;
}

export function complete({ before, after, docText, docCaret, models, slop }) {
  if (after && after.trim()) return null;
  if (!before || !before.trim()) return null;
  if (/[\uFFFC]$/.test(before)) return null;
  const modelsList = [...models, EMPTY_MODEL].filter(Boolean);

  if (/[.!?]\s*$/.test(before)) return null;
  const spaced = /\s$/.test(before);
  if (/[,;:]\s*$/.test(before) && !spaced) return null;
  const word = before.match(LAST_WORD);
  const prefix = spaced || !word ? '' : word[0];
  const lower = prefix.toLowerCase();
  const known = prefix.length > 1 && modelsList.some((model) => model.freq.has(lower));
  const suffix = prefix ? completeWord(prefix, modelsList, slop) : null;
  const tail = lastWords(before, 6);

  if (!spaced && prefix && !known && tail.length < 2) {
    return suffix ? { text: suffix, kind: 'word' } : null;
  }

  const context = tail.join(' ');
  const pick = tail.length ? (continuationFromDoc(docText, docCaret, tail, context, slop)
    || continuationFromBank(tail, context, slop)
    || continuationFromModel(modelsList, tail, context, slop)) : null;
  if (pick) {
    let text = pick.text.trim();
    if (spaced) {
      if (/^[,;:!?%…]/.test(text)) return null;
    } else if (!/^[,;:!?%…]/.test(text)) {
      text = ' ' + text;
    }
    if (text.length < 2 || text.length > 44) return null;
    if (slopIn(before.slice(-120) + ' ' + text, slop)) return null;
    return { text, kind: 'phrase' };
  }
  if (suffix) return { text: suffix, kind: 'word' };
  return null;
}
