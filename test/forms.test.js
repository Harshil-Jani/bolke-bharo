import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, markUnsure, unsure } from '../public/forms.js';
import { parseOpd } from '../public/opd.js';
import { parse } from '../public/parser.js';
import { doubtsFor } from '../public/voice.js';

// A stand-in for the DOM builder: keeps only the text, so the printed card can be read in a test.
const el = (tag, attrs = {}, ...kids) => ({ text: [attrs.text || '', ...kids.filter(Boolean).map((k) => (typeof k === 'string' ? k : k.text))].join(' ') });
const cardText = (form, fields) => FORMS[form].render(el, fields).filter(Boolean).map((n) => n.text).join(' ');

test('an unanswered "saat saal" prints as not confirmed on the doctor\'s card', () => {
  const fields = parseOpd('naam Ramesh Kumar, umar saat saal, do din se bukhar hai', {}).fields;
  assert.ok(unsure(fields.age));
  const text = cardText('opd', fields);
  assert.match(text, /7 years \(not confirmed \/ पक्का नहीं\)/);
  assert.match(text, /Male \(not confirmed \/ पक्का नहीं\)/, 'a guessed gender is marked too');
});

test('once the question is answered "haan", the card prints it plainly', () => {
  let fields = parseOpd('naam Ramesh Kumar, umar saat saal, do din se bukhar hai', {}).fields;
  for (const d of doubtsFor('opd', fields, 'hi')) fields = d.yes(fields);
  const text = cardText('opd', fields);
  assert.match(text, /7 years \/ Male/);
  assert.doesNotMatch(text, /not confirmed/);
});

test('clear values are never marked', () => {
  const fields = parseOpd('मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है, मैं महिला हूं', {}).fields;
  assert.doesNotMatch(cardText('opd', fields), /not confirmed/);
});

test('bank slip: an unanswered saath hazaar is marked', () => {
  const fields = parse('saath hazaar jama account 1234567890 naam Ramesh Kumar', {}).fields;
  assert.match(cardText('bank', fields), /₹ 60,000 \(not confirmed/);
});

test('typed values are the helper\'s own, so they are not marked', () => {
  assert.equal(markUnsure('7 years', { value: 7, confidence: 1, source: 'typed' }), '7 years');
  assert.equal(markUnsure('', { value: '', confidence: 0.5 }), '');
});
