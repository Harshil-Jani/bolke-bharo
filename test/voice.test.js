import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../public/parser.js';
import { parseOpd } from '../public/opd.js';
import { doubtsFor, readBackText, askAgain } from '../public/voice.js';

const bank = (t) => parse(t, {}).fields;
const opd = (t) => parseOpd(t, {}).fields;

describe('doubts are spoken, not just shown', () => {
  test('bank: saath hazaar asks "saat ya saath" in Hindi', () => {
    const d = doubtsFor('bank', bank('saath hazaar jama karna hai account 1234567890 naam Ramesh'), 'hi');
    assert.equal(d.length, 1);
    assert.equal(d[0].field, 'amount');
    assert.equal(d[0].say, 'रकम साठ हज़ार सुनी। सात या साठ? हाँ या नहीं बताइए।');
  });
  test('bank: the same doubt in English', () => {
    const d = doubtsFor('bank', bank('saath hazaar jama'), 'en');
    assert.equal(d[0].say, 'I heard the amount as sixty thousand rupees. Seven or sixty? Say yes or no.');
  });
  test('bank: a short account number is read back digit by digit', () => {
    const d = doubtsFor('bank', bank('account number 1234'), 'hi');
    assert.equal(d[0].say, 'खाता नंबर में 4 अंक सुने: 1 2 3 4। सही है? हाँ या नहीं बताइए।');
  });
  test('bank: nothing to ask when everything is clear', () => {
    assert.deepEqual(doubtsFor('bank', bank('pachas hazaar jama account 1234567890 naam Ramesh Kumar'), 'hi'), []);
  });
  test('yes confirms the field, so the doubt is gone', () => {
    const fields = bank('saath hazaar jama');
    const [d] = doubtsFor('bank', fields, 'hi');
    const after = d.yes(fields);
    assert.equal(after.amount.confidence, 1);
    assert.deepEqual(doubtsFor('bank', after, 'hi'), []);
  });
  test('no on a number asks for the right value', () => {
    const [d] = doubtsFor('bank', bank('saath hazaar jama'), 'hi');
    assert.equal(d.no(bank('saath hazaar jama')).fields, null);
    assert.equal(askAgain('amount', 'hi'), 'ठीक है। सही रकम बोलिए।');
  });
  test('OPD: a guessed gender is asked, and "no" flips it', () => {
    const fields = opd('naam Ramesh Kumar, bukhar hai');
    const d = doubtsFor('opd', fields, 'hi').find((x) => x.field === 'gender');
    assert.equal(d.say, 'मरीज़ पुरुष हैं, सही? हाँ या नहीं बताइए।');
    assert.equal(d.no(fields).fields.gender.value, 'female');
  });
  test('OPD: "khansi nahi hai" becomes a plain question', () => {
    const fields = opd('naam Aman, umar 8 saal, bukhar hai, khansi nahi hai, mera beta hai');
    const d = doubtsFor('opd', fields, 'hi').find((x) => x.key === 'symptoms:cough');
    assert.equal(d.say, 'क्या खांसी है? हाँ या नहीं बताइए।');
    const denied = d.no(fields).fields;
    assert.equal(denied.symptoms.value.find((s) => s.id === 'cough').denied, true);
    assert.ok(denied.symptoms.confidence >= 0.8);
    const present = d.yes(fields);
    assert.equal(present.symptoms.value.find((s) => s.id === 'cough').negated, false);
  });
  test('OPD: romanised saath saal age is asked as saat ya saath', () => {
    const d = doubtsFor('opd', opd('umar saath saal'), 'hi').find((x) => x.field === 'age');
    assert.equal(d.say, 'उम्र साठ साल सुनी। सात या साठ? हाँ या नहीं बताइए।');
  });
});

describe('read-back', () => {
  test('OPD in Hindi', () => {
    const fields = opd('मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं');
    assert.equal(readBackText('opd', fields, 'hi'),
      'ओपीडी पर्ची। नाम, कमला देवी। उम्र, 62 साल। महिला। तकलीफ, बुखार, सिर में दर्द, 3 दिन से। पहले से, शुगर, दवाई चल रही है।');
  });
  test('OPD in English writes a Devanagari name in English letters', () => {
    const fields = opd('मेरा नाम कमला देवी है, तीन दिन से बुखार है');
    assert.match(readBackText('opd', fields, 'en'), /^OPD card\. Name, Kamla Devi\./);
  });
  test('missing fields are asked for', () => {
    assert.match(readBackText('opd', opd('bukhar hai'), 'hi', ['name', 'age']), /नाम, उम्र बाकी है। कृपया बोलिए।$/);
  });
  test('bank reads account and mobile digit by digit', () => {
    assert.equal(readBackText('bank', bank('pachas hazaar jama account 1234567890 naam Ramesh Kumar'), 'en'),
      'Cash deposit slip. Name, Ramesh Kumar. Account number, 1 2 3 4 5 6 7 8 9 0. Amount, 50000 rupees.');
  });
});
