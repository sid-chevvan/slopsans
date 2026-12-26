import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMatcher } from './app/slop.mjs';
import { findIssues } from './app/writing-rules.mjs';
import { buildModel, complete, textFromJson } from './app/autofill.mjs';

const lines = [];
for (const name of ['phrases.txt', 'cues.txt', 'mined.txt']) {
  for (const line of readFileSync(new URL('../source/' + name, import.meta.url), 'utf8').split('\n')) {
    if (line.trim()) lines.push(line.trim());
  }
}
const slop = buildMatcher(lines);
const fixes = (text) => findIssues(text, slop).map((issue) => [issue.text, issue.replacements, issue.remove]);
const grammarOnly = (text) => findIssues(text, null).map((issue) => [issue.text, issue.replacements, issue.remove]);

test('cliché matcher finds the font cues and leaves plain prose alone', () => {
  assert.equal(slop.has('Let that sink in.'), true);
  assert.equal(slop.has("In today's fast-paced world, teams need to move."), true);
  assert.equal(slop.has('The cat sat on the mat.'), false);
  assert.ok(slop.match("we must delve into the intricacies of the problem").length > 0);
});

test('grammar rules are precise and preserve sentence case', () => {
  assert.deepEqual(fixes('He dont know the the answer.'), [
    ['He dont', ['He doesn’t'], false],
    ['the the', ['the'], false],
  ]);
  assert.deepEqual(fixes('a apple and an user'), [
    ['a apple', ['an apple'], false],
    ['an user', ['a user'], false],
  ]);
  assert.deepEqual(fixes('could of gone'), [['could of', ['could have'], false]]);
  assert.deepEqual(fixes('There is many reasons.'), [['There is many', ['There are many'], false]]);
  assert.deepEqual(fixes('more then that'), [['more then', ['more than'], false]]);
  assert.deepEqual(fixes('I am here and it is correct.'), []);
  assert.deepEqual(fixes('a university and an hour'), []);
  assert.deepEqual(grammarOnly('There are a few reasons.'), []);
  assert.deepEqual(grammarOnly('If he were here, we would start.'), []);
  assert.deepEqual(grammarOnly('A NASA dataset is ready.'), []);
  assert.deepEqual(grammarOnly('An historic result.'), []);
  assert.deepEqual(grammarOnly('He were happy.'), [['He were', ['He was'], false]]);
});

test('plain-language rules and the cliché list meet in one pass', () => {
  assert.deepEqual(fixes("In today's fast-paced world, we leverage tools."), [
    ["In today's fast-paced world", ['Today'], false],
    ['leverage', ['use'], false],
  ]);
  const slopOnly = findIssues('Let that sink in. The cat sat on the mat.', slop);
  assert.equal(slopOnly.length, 1);
  assert.equal(slopOnly[0].kind, 'slop');
  assert.equal(slopOnly[0].text, 'Let that sink in');
});

const corpus = [
  'We show that the matrix is invertible exactly when the determinant is nonzero.',
  'The determinant is the signed volume scaling of the linear map.',
  'For a diagonal matrix the eigenvalues sit on the diagonal.',
  'The characteristic polynomial is det(lambda I - A).',
].join(' ');
const model = buildModel([corpus]);
const ask = (before, after = '') => complete({
  before, after, docText: corpus, docCaret: corpus.length, models: [model], slop,
});

test('completion uses the phrase bank, the page, and word endings', () => {
  assert.equal(ask('We').text, ' show that');
  assert.equal(ask('in ').text, 'the');
  assert.equal(ask('let x').text, ' be');
  assert.equal(ask('the determinant is').text, ' nonzero');
  assert.equal(ask('repre'), null);
});

test('completion disappears mid-block, after a sentence, and on clichés', () => {
  assert.equal(ask('We show', ' that the matrix is'), null);
  assert.equal(ask('Done. '), null);
  assert.equal(ask("in today's "), null);
});

test('anti-slop ranking skips the cliché and takes the next candidate', () => {
  const mixed = 'We must delve into the intricacies of innovation. We must examine the data carefully.';
  const mixedModel = buildModel([mixed]);
  const result = complete({
    before: 'We must ', after: '', docText: mixed, docCaret: mixed.length,
    models: [mixedModel], slop,
  });
  assert.equal(result.text, 'examine');
});

test('word completion learns repeated terms and rejects clichés', () => {
  const repeated = 'The representation is useful. Another representation is also useful.';
  const repeatedModel = buildModel([repeated]);
  const result = complete({
    before: 'repre', after: '', docText: repeated, docCaret: repeated.length,
    models: [repeatedModel], slop,
  });
  assert.equal(result.text, 'sentation');
});

test('textFromJson keeps paragraphs readable', () => {
  const text = textFromJson({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
    ],
  });
  assert.equal(text, 'Hello world\nSecond\n');
});
