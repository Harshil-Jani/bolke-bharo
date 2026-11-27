import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, parseAmountAt, tokenize, amountInWords, detectYesNo, spellDigits, smallNumber } from '../public/parser.js';

const TODAY = new Date(2026, 10, 27); // 27 Nov 2026
const p = (text, prev) => parse(text, prev, { today: TODAY }).fields;
const amount = (text) => {
  const t = tokenize(text);
  return parseAmountAt(t, 0)?.value;
};

describe('amounts: Hinglish number words', () => {
  const cases = [
    ['pachas hazaar', 50000],
    ['pachaas hajaar', 50000],
    ['dedh lakh', 150000],
    ['dhai sau', 250],
    ['dhai lakh', 250000],
    ['sava lakh', 125000],
    ['paune do lakh', 175000],
    ['sadhe teen hazaar', 3500],
    ['ek lakh pachas hazaar', 150000],
    ['do hazaar paanch sau', 2500],
    ['pachchis hazaar', 25000],
    ['saath hazaar', 60000],
    ['ek crore', 10000000],
    ['2 lakh 50 hazaar', 250000],
    ['1.5 lakh', 150000],
    ['50 hazar', 50000],
    ['ek lakh aur bees hazaar', 120000],
    ['nabbe hazaar', 90000],
  ];
  for (const [text, want] of cases) test(text, () => assert.equal(amount(text), want));
});

describe('amounts: English', () => {
  const cases = [
    ['fifty thousand', 50000],
    ['one lakh twenty thousand', 120000],
    ['two thousand five hundred', 2500],
    ['twenty five thousand', 25000],
    ['ten thousand', 10000],
    ['five hundred and fifty', 550],
  ];
  for (const [text, want] of cases) test(text, () => assert.equal(amount(text), want));
});

describe('amounts: Devanagari (Chrome hi-IN output)', () => {
  const cases = [
    ['पचास हज़ार', 50000],
    ['पचास हजार', 50000],
    ['डेढ़ लाख', 150000],
    ['ढाई सौ', 250],
    ['साढ़े तीन हज़ार', 3500],
    ['पाँच सौ', 500],
    ['पांच सौ', 500],
    ['५०,००० रुपये', 50000],
    ['50,000', 50000],
    ['एक करोड़', 10000000],
  ];
  for (const [text, want] of cases) test(text, () => assert.equal(amount(text), want));
});

describe('full sentences', () => {
  test('the hero sentence, romanised Hinglish', () => {
    const f = p('pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar');
    assert.equal(f.type.value, 'deposit');
    assert.equal(f.amount.value, 50000);
    assert.equal(f.account.value, '1234567890');
    assert.equal(f.name.value, 'Ramesh Kumar');
    assert.ok(f.amount.confidence >= 0.9);
  });

  test('the hero sentence, Devanagari with formatted digits', () => {
    const f = p('₹50,000 जमा करना है खाता नंबर 1234 5678 90 नाम रमेश कुमार');
    assert.equal(f.type.value, 'deposit');
    assert.equal(f.amount.value, 50000);
    assert.equal(f.account.value, '1234567890');
    assert.equal(f.name.value, 'रमेश कुमार');
  });

  test('Devanagari words for everything', () => {
    const f = p('मेरा नाम सुनीता देवी है, मेरे खाते से डेढ़ लाख रुपये निकालने हैं, खाता नंबर नौ आठ सात छह पांच चार तीन दो एक शून्य');
    assert.equal(f.name.value, 'सुनीता देवी');
    assert.equal(f.type.value, 'withdraw');
    assert.equal(f.amount.value, 150000);
    assert.equal(f.account.value, '9876543210');
  });

  test('English sentence with mobile and IFSC', () => {
    const f = p('I want to deposit twenty five thousand rupees, my name is Anita Sharma, account number 5566778899, mobile 9876543210, IFSC ABCD0123456');
    assert.equal(f.type.value, 'deposit');
    assert.equal(f.amount.value, 25000);
    assert.equal(f.name.value, 'Anita Sharma');
    assert.equal(f.account.value, '5566778899');
    assert.equal(f.mobile.value, '9876543210');
    assert.equal(f.ifsc.value, 'ABCD0123456');
    assert.ok(f.ifsc.confidence > 0.9);
  });

  test('withdrawal in romanised Hindi', () => {
    const f = p('mujhe dus hazaar nikalna hai khata 3344556677');
    assert.equal(f.type.value, 'withdraw');
    assert.equal(f.amount.value, 10000);
    assert.equal(f.account.value, '3344556677');
  });

  test('spoken "double" and "triple" in account numbers', () => {
    const f = p('account number double five triple seven 1 2 3 4 5');
    assert.equal(f.account.value, '5577712345');
  });

  test('Hindi digit words in a mobile number', () => {
    const f = p('mobile nau aath saat chhe paanch char teen do ek zero');
    assert.equal(f.mobile.value, '9876543210');
    assert.ok(f.mobile.confidence > 0.9);
  });

  test('IFSC spoken letter by letter, with "oh" for zero', () => {
    const f = p('ifsc code a b c d o 1 2 3 4 5 6');
    assert.equal(f.ifsc.value, 'ABCD0123456');
  });

  test('amount digits after the account are not swallowed into it', () => {
    const f = p('account 12345678901 50000 rupaye jama');
    assert.equal(f.account.value, '12345678901');
    assert.equal(f.amount.value, 50000);
  });

  test('"kar do" at the end is not read as amount 2', () => {
    const f = p('saat sau rupaye jama kar do');
    assert.equal(f.amount.value, 700);
  });

  test('date: aaj, spoken, and numeric', () => {
    assert.equal(p('aaj ki date').date.value, '27/11/2026');
    assert.equal(p('tarikh 5 december').date.value, '05/12/2026');
    assert.equal(p('तारीख 3 जनवरी 2027').date.value, '03/01/2027');
    assert.equal(p('date 28/11/2026').date.value, '28/11/2026');
  });
});

describe('confidence flags', () => {
  test('a short account number is low confidence', () => {
    assert.ok(p('account number 1234').account.confidence < 0.8);
  });
  test('a 9 digit mobile is low confidence', () => {
    assert.ok(p('mobile 987654321').mobile.confidence < 0.8);
  });
  test('romanised saat / saath is flagged as easy to mishear', () => {
    assert.ok(p('saath hazaar jama').amount.confidence < 0.8);
  });
  test('Devanagari साठ is not ambiguous', () => {
    assert.ok(p('साठ हज़ार जमा').amount.confidence >= 0.9);
  });
  test('an amount with no rupee or jama cue is medium confidence', () => {
    const c = p('pachas hazaar').amount.confidence;
    assert.ok(c < 0.8 && c > 0.5);
  });
  test('a malformed IFSC is low confidence', () => {
    assert.ok(p('ifsc abc123').ifsc.confidence < 0.8);
  });
});

describe('corrections touch one field only', () => {
  const base = p('pachas hazaar jama karna hai account number 1234567890 naam Ramesh Kumar');

  test('amount galat hai, saath hazaar', () => {
    const r = parse('amount galat hai, saath hazaar', base, { today: TODAY });
    assert.equal(r.correction, 'amount');
    assert.deepEqual(r.changed, ['amount']);
    assert.equal(r.fields.amount.value, 60000);
    assert.equal(r.fields.account.value, '1234567890');
    assert.equal(r.fields.name.value, 'Ramesh Kumar');
  });

  test('naam galat hai, Suresh Kumar', () => {
    const r = parse('naam galat hai, Suresh Kumar', base, { today: TODAY });
    assert.equal(r.fields.name.value, 'Suresh Kumar');
    assert.equal(r.fields.amount.value, 50000);
  });

  test('रकम गलत है, सत्तर हज़ार', () => {
    const r = parse('रकम गलत है, सत्तर हज़ार', base, { today: TODAY });
    assert.equal(r.fields.amount.value, 70000);
  });

  test('khata number galat hai, sahi number 9988776655', () => {
    const r = parse('khata number galat hai, sahi number 9988776655', base, { today: TODAY });
    assert.equal(r.fields.account.value, '9988776655');
    assert.equal(r.fields.amount.value, 50000);
  });

  test('galat with no field named changes nothing', () => {
    const r = parse('ye galat hai', base, { today: TODAY });
    assert.deepEqual(r.changed, []);
  });

  test('a later plain utterance merges into earlier state', () => {
    const r = parse('mobile 9123456789', base, { today: TODAY });
    assert.equal(r.fields.mobile.value, '9123456789');
    assert.equal(r.fields.name.value, 'Ramesh Kumar');
  });
});

describe('speech arrives in chunks (pauses)', () => {
  const opts = { today: TODAY };
  test('"account number" then a pause, then the digits', () => {
    const first = parse('pachas hazaar jama karna hai account number', {}, opts);
    assert.equal(first.pending, 'account');
    const second = parse('1234567890', first.fields, { ...opts, mode: first.pending });
    assert.equal(second.fields.account.value, '1234567890');
    assert.equal(second.fields.amount.value, 50000);
  });
  test('the same with digits spoken one by one', () => {
    const first = parse('pachas hazaar jama karna hai account number', {}, opts);
    const second = parse('1 2 3 4 5 6 7 8 9 0', first.fields, { ...opts, mode: first.pending });
    assert.equal(second.fields.account.value, '1234567890');
  });
  test('"naam" then a pause, then the name', () => {
    const first = parse('mera naam', {}, opts);
    const second = parse('Kamla Devi', first.fields, { ...opts, mode: first.pending });
    assert.equal(second.fields.name.value, 'Kamla Devi');
  });
  test('a bare 10 digit string with no cue is never taken as the amount', () => {
    const prev = p('pachas hazaar jama');
    assert.equal(p('1234567890', prev).amount.value, 50000);
  });
  test('a complete sentence leaves nothing pending', () => {
    assert.equal(parse('naam Ramesh Kumar', {}, opts).pending, null);
  });
});

describe('names and codes that look like other things', () => {
  test('surname Das is not the number ten', () => {
    const f = p('naam Ramesh Das');
    assert.equal(f.name.value, 'Ramesh Das');
    assert.equal(f.amount, undefined);
  });
  test('Das before an amount still ends cleanly', () => {
    const f = p('naam Ramesh Das pachas hazaar jama');
    assert.equal(f.name.value, 'Ramesh Das');
    assert.equal(f.amount.value, 50000);
  });
  test('Meera is a name, not the filler "mera"', () => {
    assert.equal(p('naam Meera Devi').name.value, 'Meera Devi');
  });
  test('IFSC said in two parts', () => {
    const f = p('ifsc ABCD 0123456');
    assert.equal(f.ifsc.value, 'ABCD0123456');
    assert.equal(f.amount, undefined);
  });
});

describe('helpers', () => {
  test('amount in words, English', () => {
    assert.equal(amountInWords(150000), 'One Lakh Fifty Thousand Rupees Only');
    assert.equal(amountInWords(2550), 'Two Thousand Five Hundred Fifty Rupees Only');
    assert.equal(amountInWords(10000000), 'One Crore Rupees Only');
  });
  test('amount in words, Hindi', () => {
    assert.equal(amountInWords(50000, 'hi'), 'पचास हज़ार रुपये मात्र');
    assert.equal(amountInWords(250, 'hi'), 'दो सौ पचास रुपये मात्र');
  });
  test('yes / no detection', () => {
    assert.equal(detectYesNo('haan sahi hai'), 'yes');
    assert.equal(detectYesNo('हाँ'), 'yes');
    assert.equal(detectYesNo('nahi, galat hai'), 'no');
    assert.equal(detectYesNo('sahi nahi hai'), 'no');
    assert.equal(detectYesNo('hmm'), null);
  });
  test('digits are spelled out for read-back', () => {
    assert.equal(spellDigits('1234'), '1 2 3 4');
  });
  test('Hindi number table covers 1 to 99 in both scripts', () => {
    assert.equal(smallNumber('ninyanve'), 99);
    assert.equal(smallNumber('निन्यानवे'), 99);
    assert.equal(smallNumber('इक्यावन'), 51);
    assert.equal(smallNumber('chhattis'), 36);
  });
});
