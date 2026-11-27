// What the app says out loud: the read-back, and one question per doubt.
// Pure functions so they can be tested without a browser.
import { amountInWords, spellDigits } from './parser.js';
import { toLatin, hasDevanagari } from './translit.js';

const LOW = 0.8;
const hiNum = (n) => amountInWords(n, 'hi').replace(/ रुपये मात्र$/, '');
const enNum = (n) => amountInWords(n, 'en').replace(/ Rupees Only$/, '').toLowerCase();
const ASK_HI = 'हाँ या नहीं बताइए।';
const ASK_EN = 'Say yes or no.';
const isLow = (f) => f && f.value !== '' && f.value != null && f.confidence < LOW;
const nameFor = (v, lang) => (lang === 'en' && hasDevanagari(v) ? toLatin(v) : v);
const confirmed = (fields, id) => ({ ...fields, [id]: { ...fields[id], confidence: 1, source: 'confirmed' } });

export const LABELS = {
  name: { hi: 'नाम', en: 'name' },
  account: { hi: 'खाता नंबर', en: 'account number' },
  amount: { hi: 'रकम', en: 'amount' },
  mobile: { hi: 'मोबाइल नंबर', en: 'mobile number' },
  ifsc: { hi: 'IFSC कोड', en: 'IFSC code' },
  date: { hi: 'तारीख', en: 'date' },
  age: { hi: 'उम्र', en: 'age' },
  gender: { hi: 'महिला या पुरुष', en: 'gender' },
  area: { hi: 'गांव या इलाका', en: 'village or area' },
  complaint: { hi: 'तकलीफ', en: 'complaint' },
  symptoms: { hi: 'तकलीफ', en: 'symptoms' },
  since: { hi: 'कब से', en: 'since when' },
  conditions: { hi: 'पुरानी बीमारी', en: 'known illness' },
  speaker: { hi: 'कौन बोल रहा है', en: 'who is speaking' },
};

/** A doubt the user must answer: say this, then yes keeps it, no changes or re-asks. */
function doubt(field, say, extra = {}) {
  return {
    key: extra.key || field,
    field,
    say,
    yes: extra.yes || ((fields) => confirmed(fields, field)),
    // null fields means "ask for the right value and listen".
    no: extra.no || (() => ({ fields: null })),
  };
}

function digitsDoubt(id, f, lang) {
  const n = String(f.value).length;
  return lang === 'hi'
    ? doubt(id, `${LABELS[id].hi} में ${n} अंक सुने: ${spellDigits(f.value)}। सही है? ${ASK_HI}`)
    : doubt(id, `I heard ${n} digits for the ${LABELS[id].en}: ${spellDigits(f.value)}. Is that right? ${ASK_EN}`);
}

function bankDoubts(fields, lang) {
  const out = [];
  const f = fields;
  if (isLow(f.name)) out.push(lang === 'hi' ? doubt('name', `नाम ${f.name.value} सुना। सही है? ${ASK_HI}`) : doubt('name', `I heard the name ${nameFor(f.name.value, lang)}. Is that right? ${ASK_EN}`));
  if (isLow(f.account)) out.push(digitsDoubt('account', f.account, lang));
  if (isLow(f.amount)) {
    const a = f.amount;
    if (a.note === 'saat/saath') {
      out.push(lang === 'hi'
        ? doubt('amount', `रकम ${hiNum(a.value)} सुनी। सात या साठ? ${ASK_HI}`)
        : doubt('amount', `I heard the amount as ${enNum(a.value)} rupees. Seven or sixty? ${ASK_EN}`));
    } else {
      out.push(lang === 'hi'
        ? doubt('amount', `रकम ${hiNum(a.value)} रुपये सुनी। सही है? ${ASK_HI}`)
        : doubt('amount', `I heard the amount as ${enNum(a.value)} rupees. Is that right? ${ASK_EN}`));
    }
  }
  if (isLow(f.mobile)) out.push(digitsDoubt('mobile', f.mobile, lang));
  if (isLow(f.ifsc)) out.push(lang === 'hi' ? doubt('ifsc', `IFSC कोड ${spellDigits(f.ifsc.value)} सुना। सही है? ${ASK_HI}`) : doubt('ifsc', `I heard the IFSC code ${spellDigits(f.ifsc.value)}. Is that right? ${ASK_EN}`));
  return out;
}

const GENDER = { female: { hi: 'महिला', en: 'a woman' }, male: { hi: 'पुरुष', en: 'a man' } };

function opdDoubts(fields, lang) {
  const out = [];
  const f = fields;
  if (isLow(f.name)) out.push(lang === 'hi' ? doubt('name', `नाम ${f.name.value} सुना। सही है? ${ASK_HI}`) : doubt('name', `I heard the name ${nameFor(f.name.value, lang)}. Is that right? ${ASK_EN}`));
  if (isLow(f.age)) {
    const n = f.age.value;
    const what = f.age.note === 'saat/saath'
      ? (lang === 'hi' ? `उम्र ${hiNum(n)} साल सुनी। सात या साठ? ${ASK_HI}` : `I heard the age as ${enNum(n)} years. Seven or sixty? ${ASK_EN}`)
      : (lang === 'hi' ? `उम्र ${n} साल सुनी। सही है? ${ASK_HI}` : `I heard the age as ${n} years. Is that right? ${ASK_EN}`);
    out.push(doubt('age', what));
  }
  if (isLow(f.gender) && GENDER[f.gender.value]) {
    const g = GENDER[f.gender.value];
    const flip = f.gender.value === 'female' ? 'male' : 'female';
    out.push(doubt('gender', lang === 'hi' ? `मरीज़ ${g.hi} हैं, सही? ${ASK_HI}` : `The patient is ${g.en}, right? ${ASK_EN}`, {
      no: (fields) => ({ fields: { ...fields, gender: { value: flip, confidence: 1, source: 'confirmed' } } }),
    }));
  }
  for (const s of (f.symptoms?.value || []).filter((x) => x.negated && !x.denied)) {
    // "khansi nahi hai" was heard. Ask plainly instead of guessing which way it went.
    const setSym = (fields, patch) => {
      const list = fields.symptoms.value.map((x) => (x.id === s.id ? { ...x, ...patch } : x));
      const open = list.some((x) => x.negated && !x.denied);
      return { ...fields, symptoms: { ...fields.symptoms, value: list, confidence: open ? 0.6 : 0.95 } };
    };
    out.push(doubt('symptoms', lang === 'hi' ? `क्या ${s.hi} है? ${ASK_HI}` : `Does the patient have ${s.en}? ${ASK_EN}`, {
      key: `symptoms:${s.id}`,
      yes: (fields) => setSym(fields, { negated: false }),
      no: (fields) => ({ fields: setSym(fields, { denied: true }) }),
    }));
  }
  if (isLow(f.mobile)) out.push(digitsDoubt('mobile', f.mobile, lang));
  return out;
}

/** Every doubt still open, in the order they will be asked. */
export function doubtsFor(formId, fields, lang = 'hi') {
  return formId === 'bank' ? bankDoubts(fields, lang) : opdDoubts(fields, lang);
}

/** "Please say the right X." */
export function askAgain(field, lang = 'hi') {
  const l = LABELS[field] || { hi: field, en: field };
  return lang === 'hi' ? `ठीक है। सही ${l.hi} बोलिए।` : `Okay. Please say the right ${l.en}.`;
}

export function finalQuestion(lang = 'hi') {
  return lang === 'hi' ? `क्या सब सही है? ${ASK_HI}` : `Is everything correct? ${ASK_EN}`;
}

function bankReadBack(f, lang) {
  const v = (id) => f[id]?.value;
  const type = v('type') === 'withdraw' ? { hi: 'निकासी', en: 'withdrawal' } : { hi: 'जमा', en: 'deposit' };
  const parts = [];
  if (lang === 'hi') {
    parts.push(`${type.hi} पर्ची।`);
    if (v('name')) parts.push(`नाम, ${v('name')}।`);
    if (v('account')) parts.push(`खाता नंबर, ${spellDigits(v('account'))}।`);
    if (v('amount')) parts.push(`रकम, ${v('amount')} रुपये।`);
    if (v('mobile')) parts.push(`मोबाइल, ${spellDigits(v('mobile'))}।`);
  } else {
    parts.push(`Cash ${type.en} slip.`);
    if (v('name')) parts.push(`Name, ${nameFor(v('name'), lang)}.`);
    if (v('account')) parts.push(`Account number, ${spellDigits(v('account'))}.`);
    if (v('amount')) parts.push(`Amount, ${v('amount')} rupees.`);
    if (v('mobile')) parts.push(`Mobile, ${spellDigits(v('mobile'))}.`);
  }
  return parts;
}

function opdReadBack(f, lang) {
  const v = (id) => f[id]?.value;
  const sym = (v('symptoms') || []).filter((s) => !s.denied && !s.negated);
  const since = v('since') || [];
  const cond = v('conditions') || [];
  const parts = [];
  if (lang === 'hi') {
    parts.push('ओपीडी पर्ची।');
    if (v('name')) parts.push(`नाम, ${v('name')}।`);
    if (v('age')) parts.push(`उम्र, ${v('age')} साल।`);
    if (GENDER[v('gender')]) parts.push(`${GENDER[v('gender')].hi}।`);
    if (sym.length) parts.push(`तकलीफ, ${sym.map((s) => s.hi).join(', ')}${since.length ? `, ${since.map((d) => d.hi).join(', ')}` : ''}।`);
    if (cond.length) parts.push(cond[0].id === 'none' ? 'कोई पुरानी बीमारी नहीं।' : `पहले से, ${cond.map((c) => c.hi + (c.meds ? ', दवाई चल रही है' : '')).join(', ')}।`);
    if (v('mobile')) parts.push(`मोबाइल, ${spellDigits(v('mobile'))}।`);
  } else {
    parts.push('OPD card.');
    if (v('name')) parts.push(`Name, ${nameFor(v('name'), lang)}.`);
    if (v('age')) parts.push(`Age, ${v('age')} years.`);
    if (GENDER[v('gender')]) parts.push(`${v('gender') === 'female' ? 'Female' : 'Male'}.`);
    if (sym.length) parts.push(`Complaint, ${sym.map((s) => s.en).join(', ')}${since.length ? `, ${since.map((d) => d.en).join(', ')}` : ''}.`);
    if (cond.length) parts.push(cond[0].id === 'none' ? 'No known illness.' : `Known illness, ${cond.map((c) => c.en + (c.meds ? ', on medicine' : '')).join(', ')}.`);
    if (v('mobile')) parts.push(`Mobile, ${spellDigits(v('mobile'))}.`);
  }
  return parts;
}

/** The summary read aloud, plus what is still missing. Doubts are asked after this, one at a time. */
export function readBackText(formId, fields, lang = 'hi', missing = []) {
  const parts = formId === 'bank' ? bankReadBack(fields, lang) : opdReadBack(fields, lang);
  if (missing.length) {
    parts.push(lang === 'hi'
      ? `${missing.map((m) => LABELS[m]?.hi || m).join(', ')} बाकी है। कृपया बोलिए।`
      : `Still needed: ${missing.map((m) => LABELS[m]?.en || m).join(', ')}. Please say it.`);
  }
  return parts.join(' ');
}
