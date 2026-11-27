// The forms the app can fill. Each form says which fields it has, how to parse speech
// into them, how to show and edit each field, and how to draw the printable output.
import { parse as parseBank, amountInWords } from './parser.js';
import { parseOpd, opdSummary } from './opd.js';
import { toLatin, hasDevanagari } from './translit.js';

export const LOW = 0.8;
const fmtINR = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pad = (n) => String(n).padStart(2, '0');
function today() {
  const d = new Date();
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function nowTime() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** "कमला देवी" -> "Kamla Devi (कमला देवी)" so the doctor can read it and the patient still sees their own spelling. */
const english = (s) => (hasDevanagari(s) ? `${toLatin(s)} (${s})` : String(s || ''));
const listEn = (f) => (f?.value || []).map((x) => x.en).join(', ');
const listFromText = (raw) => raw.split(',').map((x) => x.trim()).filter(Boolean).map((x) => ({ id: `typed:${x}`, en: x, hi: x }));

/** True when a value was heard but never made certain (amber on screen, question not answered). */
export const unsure = (f) => !!f && f.value !== '' && f.value != null && f.confidence < LOW && f.source !== 'confirmed' && f.source !== 'typed';
export const NOT_CONFIRMED = 'not confirmed / पक्का नहीं';
/** "7 years" -> "7 years (not confirmed / पक्का नहीं)" when that field is still unsure, so the doctor knows. */
export const markUnsure = (text, f) => (text && unsure(f) ? `${text} (${NOT_CONFIRMED})` : text);

const GENDER_TEXT = { female: 'Female / महिला', male: 'Male / पुरुष', other: 'Other / अन्य' };
function genderFromText(raw) {
  const t = raw.trim().toLowerCase();
  if (/^(f|female|woman|mahila|aurat|महिला|औरत)/.test(t)) return 'female';
  if (/^(m|male|man|purush|aadmi|पुरुष|आदमी)/.test(t)) return 'male';
  return t ? 'other' : '';
}

// ---------- OPD registration + complaint card (default form) ----------

const opd = {
  id: 'opd',
  tab: { hi: 'अस्पताल पर्ची', en: 'Hospital OPD' },
  example: 'mera naam Kamla Devi hai, umar baasath saal, teen din se bukhar hai aur sar mein dard, sugar ki dawai leti hun',
  placeholder: 'do din se khansi hai, umar 40 saal',
  correctionHint: 'umar galat hai, saath saal',
  outTitle: { hi: 'ओपीडी पर्ची तैयार है', en: 'Your OPD card is ready' },
  confirmLabel: { hi: 'सही है, पर्ची बनाइए', en: 'Correct, make the OPD card' },
  sub: {
    legend: 'Who is speaking? / कौन बोल रहा है?',
    name: 'speaker',
    options: [
      { value: 'self', hi: 'मरीज़ खुद', en: 'The patient', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0' },
      { value: 'family', hi: 'परिवार वाले', en: 'A family member', icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15h3a5 5 0 0 0-4-4.9' },
    ],
    read: (fields) => fields.speaker?.value?.who || 'self',
    write: (fields, value) => ({
      ...fields,
      speaker: { value: value === 'family' ? { who: 'family', en: 'family member', hi: 'परिवार वाले' } : { who: 'self', en: 'patient (self)', hi: 'मरीज़ खुद' }, confidence: 1, source: 'typed' },
    }),
  },
  fields: [
    { id: 'name', hi: 'मरीज़ का नाम', en: 'Patient name', mode: 'text', required: true },
    { id: 'age', hi: 'उम्र (साल)', en: 'Age in years', mode: 'numeric', required: true,
      edit: (raw) => (raw.replace(/\D/g, '') ? Number(raw.replace(/\D/g, '')) : '') },
    { id: 'gender', hi: 'महिला / पुरुष', en: 'Gender', mode: 'text',
      show: (f) => GENDER_TEXT[f.value] || String(f.value), edit: genderFromText },
    { id: 'mobile', hi: 'मोबाइल नंबर', en: 'Mobile number', mode: 'tel', edit: (raw) => raw.replace(/\D/g, '') },
    { id: 'area', hi: 'गांव / इलाका', en: 'Village or area', mode: 'text' },
    { id: 'complaint', hi: 'तकलीफ, मरीज़ के शब्दों में', en: "Complaint in the patient's own words", mode: 'text', multiline: true, required: true },
    { id: 'symptoms', hi: 'तकलीफ (डॉक्टर के लिए)', en: 'Symptoms for the doctor', mode: 'text',
      show: (f) => (f.value || []).map((s) => (s.denied ? `no ${s.en}` : s.negated ? `${s.en}?` : s.en)).join(', '), edit: listFromText },
    { id: 'since', hi: 'कब से', en: 'Since when', mode: 'text',
      show: (f) => (f.value || []).map((d) => (d.of ? `${d.of}: ${d.short}` : d.short)).join('; '), edit: listFromText },
    { id: 'conditions', hi: 'पुरानी बीमारी', en: 'Known illness', mode: 'text',
      show: (f) => (f.value || []).map((c) => (c.meds ? `${c.en}, on medicine` : c.en)).join('; '), edit: listFromText },
  ],
  fresh: () => ({ speaker: { value: { who: 'self', en: 'patient (self)', hi: 'मरीज़ खुद' }, confidence: 1, source: 'default' } }),
  parse: (text, prev, opts) => parseOpd(text, prev, opts),
  subText(id, f, st) {
    if (id === 'symptoms') {
      const neg = (f.value || []).filter((s) => s.negated && !s.denied);
      const hi = (f.value || []).map((s) => s.hi).join(', ');
      return neg.length ? `"Nahi" ke paas suna: ${neg.map((s) => s.hi).join(', ')}. Jaanch lijiye. / Heard "no" near it, please check.` : hi;
    }
    if (id === 'since') return (f.value || []).map((d) => d.hi).join(', ');
    if (id === 'conditions') return (f.value || []).map((c) => c.hi + (c.meds ? ', दवाई चल रही है' : '')).join(', ');
    if (id === 'age' && f.note === 'saat/saath') return 'Saat (7) ya saath (60)? Jaanch lijiye.';
    if (id === 'gender' && f.source === 'guess') return 'Bolne ke tareeke se andaaza. Jaanch lijiye. / A guess from how it was said.';
    if (id === 'mobile' && st === 'low') return 'Mobile number should be 10 digits starting with 6, 7, 8 or 9.';
    if (id === 'name' && hasDevanagari(f.value)) return `Card par: ${toLatin(f.value)}`;
    if (id === 'area' && hasDevanagari(f.value)) return `Card par: ${toLatin(f.value)}`;
    return '';
  },
  missing(fields) {
    const has = (id) => {
      const v = fields[id]?.value;
      return Array.isArray(v) ? v.length > 0 : v !== '' && v != null;
    };
    const out = [];
    if (!has('name')) out.push('name');
    if (!has('age')) out.push('age');
    if (!has('complaint') && !has('symptoms')) out.push('complaint');
    return out;
  },
  render(el, fields) {
    const v = (id) => fields[id]?.value;
    const speaker = v('speaker');
    const g = v('gender');
    const ageSex = [markUnsure(v('age') ? `${v('age')} years` : '', fields.age),
      markUnsure(g === 'female' ? 'Female' : g === 'male' ? 'Male' : g ? String(g) : '', fields.gender)].filter(Boolean).join(' / ');
    const row = (hi, en, value) => el('div', { class: 'slip-row' },
      el('dt', {}, el('span', { lang: 'hi', text: hi }), el('span', { text: en })),
      el('dd', { text: value || '-' }));
    const summary = opdSummary(fields, { conditions: false }) || listEn(fields.symptoms) || '-';
    const tags = [...(v('symptoms') || []).map((s) => (s.denied ? `no ${s.en}` : s.negated ? `${s.en}? (ask)` : s.en)), ...(v('since') || []).map((d) => d.short)];
    const words = v('complaint') || '';
    return [
      el('div', { class: 'slip-head' },
        el('div', { class: 'slip-bank' },
          el('div', {}, 'Hospital: ', el('span', { class: 'blank' })),
          el('div', {}, `Date: ${today()}, ${nowTime()}`),
          el('div', {}, 'OPD No: ', el('span', { class: 'blank short' }))),
        el('div', { class: 'slip-title' }, 'OPD REGISTRATION CARD', el('span', { lang: 'hi', text: 'ओपीडी पंजीकरण और तकलीफ पर्ची' }))),
      el('dl', {},
        row('मरीज़ का नाम', 'Patient name', markUnsure(english(v('name')), fields.name)),
        row('उम्र / लिंग', 'Age / Sex', ageSex),
        row('मोबाइल', 'Mobile', markUnsure(v('mobile'), fields.mobile)),
        row('गांव / इलाका', 'Village / area', markUnsure(english(v('area')), fields.area)),
        row('जानकारी दी', 'Information given by', speaker?.who === 'family' ? cap(speaker.en) : 'Patient (self)')),
      el('div', { class: 'opd-complaint' },
        el('div', { class: 'opd-col' },
          el('h3', {}, 'Complaint, in English', el('span', { lang: 'hi', text: 'तकलीफ (अंग्रेज़ी में)' })),
          el('p', { class: 'opd-summary', text: summary }),
          tags.length ? el('ul', { class: 'opd-tags', 'aria-label': 'Symptom tags' }, ...tags.map((t) => el('li', { text: t }))) : null),
        el('div', { class: 'opd-col opd-words' },
          el('h3', {}, "Patient's own words", el('span', { lang: 'hi', text: 'मरीज़ के अपने शब्द' })),
          el('blockquote', { lang: hasDevanagari(words) ? 'hi' : 'en', text: words ? `"${words}"` : '-' }))),
      el('dl', {},
        row('पुरानी बीमारी', 'Known illness', markUnsure((v('conditions') || []).map((c) => (c.meds ? `${cap(c.en)}, on medicine` : cap(c.en))).join('; '), fields.conditions))),
      el('div', { class: 'opd-notes' },
        el('span', { text: "Doctor's notes / डॉक्टर के नोट्स" }),
        el('i'), el('i'), el('i'), el('i')),
      el('p', { class: 'slip-note', text: 'Recorded by voice with Bolke Bharo, from what the patient or family said. It does not diagnose, triage or suggest any medicine. The doctor decides everything. Not issued by any hospital.' }),
    ];
  },
};
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

// ---------- bank deposit / withdrawal slip ----------

const SLIP = {
  deposit: { en: 'CASH DEPOSIT SLIP', hi: 'नकद जमा पर्ची', who: ['जमाकर्ता के हस्ताक्षर', "Depositor's signature"] },
  withdraw: { en: 'CASH WITHDRAWAL SLIP', hi: 'नकद निकासी पर्ची', who: ['खाताधारक के हस्ताक्षर', "Account holder's signature"] },
};

const bank = {
  id: 'bank',
  tab: { hi: 'बैंक पर्ची', en: 'Bank slip' },
  example: 'pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar',
  placeholder: 'dedh lakh nikalna hai',
  correctionHint: 'amount galat hai, saath hazaar',
  outTitle: { hi: 'आपकी पर्ची तैयार है', en: 'Your slip is ready' },
  confirmLabel: { hi: 'सही है, पर्ची बनाइए', en: 'Correct, make my slip' },
  sub: {
    legend: 'Slip type / पर्ची',
    name: 'slipType',
    options: [
      { value: 'deposit', hi: 'पैसे जमा', en: 'Cash deposit', icon: 'M12 3v11m0 0-4-4m4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4' },
      { value: 'withdraw', hi: 'पैसे निकालना', en: 'Cash withdrawal', icon: 'M12 14V3m0 0L8 7m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4' },
    ],
    read: (fields) => fields.type?.value || 'deposit',
    write: (fields, value) => ({ ...fields, type: { value, confidence: 1, source: 'typed' } }),
  },
  fields: [
    { id: 'name', hi: 'खाताधारक का नाम', en: 'Account holder name', mode: 'text', required: true },
    { id: 'account', hi: 'खाता नंबर', en: 'Account number', mode: 'numeric', required: true, edit: (raw) => raw.replace(/\D/g, '') },
    { id: 'amount', hi: 'रकम (₹)', en: 'Amount in rupees', mode: 'numeric', required: true,
      show: (f) => fmtINR(f.value), edit: (raw) => (raw.replace(/[^\d.]/g, '') ? Number(raw.replace(/[^\d.]/g, '')) : '') },
    { id: 'mobile', hi: 'मोबाइल नंबर', en: 'Mobile number', mode: 'tel', edit: (raw) => raw.replace(/\D/g, '') },
    { id: 'ifsc', hi: 'IFSC कोड', en: 'Branch IFSC code', mode: 'text', edit: (raw) => raw.trim().toUpperCase() },
    { id: 'date', hi: 'तारीख', en: 'Date (DD/MM/YYYY)', mode: 'text' },
  ],
  fresh: () => ({ type: { value: 'deposit', confidence: 1 }, date: { value: today(), confidence: 1, source: 'default' } }),
  parse: (text, prev, opts) => parseBank(text, prev, opts),
  subText(id, f, st) {
    if (id === 'amount') {
      const words = amountInWords(f.value, 'hi');
      return f.note === 'saat/saath' ? `${words}. Saat (7) ya saath (60)? Jaanch lijiye.` : words;
    }
    if (id === 'account' && st === 'low') return `${String(f.value).length} digits. Account numbers usually have 9 to 18.`;
    if (id === 'mobile' && st === 'low') return 'Mobile number should be 10 digits starting with 6, 7, 8 or 9.';
    if (id === 'ifsc' && st === 'low') return 'IFSC looks like ABCD0123456 (11 characters).';
    if (id === 'date' && f.source === 'default') return 'Aaj ki tareekh / Today';
    return '';
  },
  missing(fields) {
    return this.fields.filter((d) => d.required && !(fields[d.id]?.value)).map((d) => d.id);
  },
  render(el, fields) {
    const v = (id) => fields[id]?.value ?? '';
    const type = v('type') || 'deposit';
    const s = SLIP[type];
    const row = (hi, en, value, cls) => el('div', { class: 'slip-row' },
      el('dt', {}, el('span', { lang: 'hi', text: hi }), el('span', { text: en })),
      typeof value === 'string' ? el('dd', { class: cls || '', text: value || '-' }) : el('dd', {}, value));
    const boxes = el('div', { class: 'boxes', 'aria-label': String(v('account')) },
      ...String(v('account')).split('').map((d) => el('span', { text: d })));
    const notes = ['500', '200', '100', '50', '20', '10', 'Coins'];
    const denoms = el('table', { class: 'denoms' },
      el('caption', { class: 'sr-only', text: 'Cash denominations' }),
      el('thead', {}, el('tr', {}, el('th', { text: 'Note / नोट' }), ...notes.map((n) => el('th', { text: n })))),
      el('tbody', {}, el('tr', {}, el('th', { text: 'Count / संख्या' }), ...notes.map(() => el('td', { text: ' ' })))));
    return [
      el('div', { class: 'slip-head' },
        el('div', { class: 'slip-bank' },
          el('div', {}, 'Bank: ', el('span', { class: 'blank' })),
          el('div', {}, 'Branch / शाखा: ', el('span', { class: 'blank' }))),
        el('div', { class: 'slip-title' }, s.en, el('span', { lang: 'hi', text: s.hi }))),
      el('dl', {},
        row('तारीख', 'Date', v('date')),
        row('खाता नंबर', 'Account number', unsure(fields.account) ? el('div', {}, boxes, el('span', { class: 'unsure', text: `(${NOT_CONFIRMED})` })) : boxes),
        row('खाताधारक का नाम', 'Account holder name', markUnsure(english(v('name')), fields.name)),
        row('रकम (अंकों में)', 'Amount (figures)', markUnsure(`₹ ${fmtINR(v('amount'))}`, fields.amount)),
        row('रकम (शब्दों में)', 'Amount (words)', `${amountInWords(v('amount'))} / ${amountInWords(v('amount'), 'hi')}`, 'words'),
        row('मोबाइल नंबर', 'Mobile number', markUnsure(v('mobile'), fields.mobile)),
        row('IFSC कोड', 'Branch IFSC', markUnsure(v('ifsc'), fields.ifsc))),
      type === 'deposit' ? denoms : null,
      el('div', { class: 'signs' },
        el('div', {}, el('span', { lang: 'hi', text: s.who[0] }), ' / ', s.who[1]),
        el('div', {}, 'Cashier / कैशियर')),
      el('p', { class: 'slip-note', text: 'Filled by voice with Bolke Bharo. Please check every detail before handing it at the counter. Not issued by any bank.' }),
    ];
  },
};

export const FORMS = { opd, bank };
export const FORM_ORDER = ['opd', 'bank'];
