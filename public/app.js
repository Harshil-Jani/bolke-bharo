import { parse, detectYesNo, amountInWords, spellDigits } from './parser.js';

// ---------- form definition ----------

const FIELD_DEFS = [
  { id: 'name', hi: 'खाताधारक का नाम', en: 'Account holder name', mode: 'text', required: true },
  { id: 'account', hi: 'खाता नंबर', en: 'Account number', mode: 'numeric', required: true },
  { id: 'amount', hi: 'रकम (₹)', en: 'Amount in rupees', mode: 'numeric', required: true },
  { id: 'mobile', hi: 'मोबाइल नंबर', en: 'Mobile number', mode: 'tel' },
  { id: 'ifsc', hi: 'IFSC कोड', en: 'Branch IFSC code', mode: 'text' },
  { id: 'date', hi: 'तारीख', en: 'Date (DD/MM/YYYY)', mode: 'text' },
];
const LOW = 0.8;
const SLIP = {
  deposit: { en: 'CASH DEPOSIT SLIP', hi: 'नकद जमा पर्ची', who: ['जमाकर्ता के हस्ताक्षर', "Depositor's signature"], speakHi: 'जमा', speakEn: 'deposit' },
  withdraw: { en: 'CASH WITHDRAWAL SLIP', hi: 'नकद निकासी पर्ची', who: ['खाताधारक के हस्ताक्षर', "Account holder's signature"], speakHi: 'निकासी', speakEn: 'withdrawal' },
};

function today() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function freshFields() {
  return { type: { value: 'deposit', confidence: 1 }, date: { value: today(), confidence: 1, source: 'default' } };
}

const state = {
  lang: 'hi',
  fields: freshFields(),
  lastText: '',
  pending: null,
  listening: false,
  confirmMode: false,
  llm: false,
};

// ---------- DOM helpers ----------

const $ = (sel) => document.querySelector(sel);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const kid of kids) if (kid != null) n.append(kid);
  return n;
};

function setStatus(msg, kind = '') {
  const s = $('#status');
  s.className = `status ${kind}`.trim();
  s.textContent = msg;
}

const fmtINR = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// ---------- rendering ----------

function buildFields() {
  const list = $('#field-list');
  for (const def of FIELD_DEFS) {
    const input = el('input', {
      id: `f-${def.id}`, type: 'text', inputmode: def.mode, autocomplete: 'off', 'aria-describedby': `s-${def.id} c-${def.id}`,
    });
    input.addEventListener('input', () => onManualEdit(def.id, input.value));
    list.append(el('div', { class: 'field', id: `w-${def.id}`, 'data-state': 'empty' },
      el('div', { class: 'field-head' },
        el('label', { for: `f-${def.id}` }, el('span', { lang: 'hi', text: def.hi }), ' ', el('span', { class: 'en', text: def.en })),
        el('span', { class: 'chip', id: `c-${def.id}` })),
      input,
      el('p', { class: 'field-sub', id: `s-${def.id}` })));
  }
}

function displayValue(id, f) {
  if (!f || f.value === '' || f.value == null) return '';
  return id === 'amount' ? fmtINR(f.value) : String(f.value);
}

function render(fields = state.fields, changed = []) {
  for (const def of FIELD_DEFS) {
    const f = fields[def.id];
    const wrap = $(`#w-${def.id}`);
    const input = $(`#f-${def.id}`);
    const chip = $(`#c-${def.id}`);
    const sub = $(`#s-${def.id}`);
    const has = f && f.value !== '' && f.value != null;
    const st = !has ? 'empty' : f.confidence < LOW ? 'low' : 'ok';
    wrap.dataset.state = st;
    if (document.activeElement !== input) input.value = displayValue(def.id, f);
    input.setAttribute('aria-invalid', st === 'low' ? 'true' : 'false');
    chip.textContent = st === 'empty'
      ? (def.required ? 'बाकी / Needed' : 'Optional')
      : st === 'low' ? 'जाँचिए / Please check' : f.source === 'default' ? 'अपने आप / Auto' : f.source === 'typed' ? 'आपने लिखा / Typed' : 'सुन लिया / Heard';
    sub.textContent = subText(def.id, f, st);
    if (changed.includes(def.id)) {
      wrap.classList.remove('flash');
      void wrap.offsetWidth;
      wrap.classList.add('flash');
    }
  }
  const type = fields.type?.value || 'deposit';
  const radio = document.querySelector(`input[name="slipType"][value="${type}"]`);
  if (radio) radio.checked = true;
}

function subText(id, f, st) {
  if (st === 'empty') return '';
  if (id === 'amount') {
    const words = amountInWords(f.value, 'hi');
    return f.note === 'saat/saath' ? `${words}. Saat (7) ya saath (60)? Jaanch lijiye.` : words;
  }
  if (id === 'account' && st === 'low') return `${String(f.value).length} digits. Account numbers usually have 9 to 18.`;
  if (id === 'mobile' && st === 'low') return 'Mobile number should be 10 digits starting with 6, 7, 8 or 9.';
  if (id === 'ifsc' && st === 'low') return 'IFSC looks like ABCD0123456 (11 characters).';
  if (id === 'date' && f.source === 'default') return 'Aaj ki tareekh / Today';
  if (f.source === 'ai') return 'Filled by AI help. Please check.';
  return '';
}

// ---------- applying speech or typed text ----------

const LABEL = Object.fromEntries(FIELD_DEFS.map((d) => [d.id, d.en.toLowerCase()]));
LABEL.type = 'slip type';

function applyText(text) {
  const clean = text.trim();
  if (!clean) return;
  state.lastText = clean;
  const r = parse(clean, state.fields, { mode: state.pending });
  state.fields = r.fields;
  state.pending = r.pending;
  render(state.fields, r.changed);
  if (r.pending && !r.changed.length) {
    setStatus(`Boliye / Go on: ${LABEL[r.pending]}...`);
  } else if (r.changed.length) {
    const names = r.changed.map((c) => LABEL[c]).join(', ');
    setStatus(r.correction ? `Theek kiya / Corrected: ${names}.` : `Bhar diya / Filled: ${names}.`);
  } else {
    setStatus(state.llm
      ? 'Samajh nahi aaya. Phir se boliye, ya "Try AI fill" dabaiye. / Could not understand that.'
      : 'Samajh nahi aaya. Phir se boliye ya likhiye. / Could not understand that, please try again.', 'warn');
  }
}

function onManualEdit(id, raw) {
  let value = raw.trim();
  if (id === 'amount') value = value.replace(/[^\d.]/g, '') ? Number(value.replace(/[^\d.]/g, '')) : '';
  if (id === 'account' || id === 'mobile') value = value.replace(/\D/g, '');
  if (id === 'ifsc') value = value.toUpperCase();
  state.fields[id] = { value, confidence: 1, source: 'typed' };
  render();
}

// ---------- speech recognition ----------

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function recLang() {
  return state.lang === 'hi' ? 'hi-IN' : 'en-IN';
}

function setMic(on) {
  state.listening = on;
  const mic = $('#mic');
  mic.setAttribute('aria-pressed', String(on));
  $('#mic-label').innerHTML = on
    ? '<span lang="hi">सुन रहे हैं...</span><span class="en">Listening, tap to stop</span>'
    : '<span lang="hi">दबाकर बोलिए</span><span class="en">Tap to speak</span>';
}

function startListening({ confirm = false } = {}) {
  if (!SR) return;
  stopListening();
  state.confirmMode = confirm;
  const mine = new SR();
  rec = mine;
  rec.lang = recLang();
  rec.interimResults = true;
  rec.continuous = !confirm;
  rec.maxAlternatives = 1;
  let finals = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) {
        finals += `${t} `;
        if (state.confirmMode) handleYesNo(t);
        else applyText(t);
      } else interim += t;
    }
    showTranscript(finals, interim);
    if (interim && !state.confirmMode) render(parse(interim, state.fields, { mode: state.pending }).fields);
  };
  rec.onerror = (e) => {
    const msg = {
      'not-allowed': 'Mic ki permission nahi mili. Browser mein mic allow kijiye, ya neeche likhiye. / Microphone blocked.',
      'service-not-allowed': 'Mic ki permission nahi mili. Neeche likhiye. / Microphone blocked.',
      'no-speech': 'Kuch sunai nahi diya. Phir se dabaakar boliye. / No speech heard.',
      network: 'Awaaz pehchanne wali service tak nahi pahunch paaye. Internet check kijiye, ya neeche likhiye. / Speech service unreachable.',
      'audio-capture': 'Koi mic nahi mila. Neeche likhiye. / No microphone found.',
      'language-not-supported': 'Yeh bhasha is browser mein nahi chalti. Doosri bhasha chuniye. / Language not supported.',
    }[e.error];
    if (msg) setStatus(msg, 'error');
  };
  // Only the current recogniser may reset the mic; an old one ending after a language switch must not.
  rec.onend = () => { if (rec === mine) { setMic(false); rec = null; } };
  try {
    rec.start();
    setMic(true);
    setStatus(confirm ? 'Haan ya nahi boliye. / Say yes or no.' : 'Boliye... / Speak now.');
  } catch {
    setStatus('Mic shuru nahi hua. Phir se dabaiye. / Could not start the microphone.', 'error');
  }
}

function stopListening() {
  if (rec) { try { rec.stop(); } catch { /* already stopped */ } }
}

function showTranscript(finals, interim) {
  const p = $('#transcript');
  p.textContent = finals.trim();
  if (interim) p.append(' ', el('span', { class: 'interim', text: interim }));
}

// ---------- read-back and confirm ----------

function missing() {
  return FIELD_DEFS.filter((d) => d.required && !(state.fields[d.id]?.value)).map((d) => d.id);
}

function readBackText() {
  const f = state.fields;
  const v = (id) => f[id]?.value;
  const slip = SLIP[v('type') || 'deposit'];
  const miss = missing();
  if (state.lang === 'hi') {
    const parts = [`${slip.speakHi} पर्ची।`];
    if (v('name')) parts.push(`नाम, ${v('name')}।`);
    if (v('account')) parts.push(`खाता नंबर, ${spellDigits(v('account'))}।`);
    if (v('amount')) parts.push(`रकम, ${v('amount')} रुपये।`);
    if (v('mobile')) parts.push(`मोबाइल, ${spellDigits(v('mobile'))}।`);
    if (miss.length) parts.push(`${miss.map((m) => FIELD_DEFS.find((d) => d.id === m).hi).join(', ')} बाकी है। कृपया बोलिए।`);
    else parts.push('क्या यह सही है? हाँ या नहीं बोलिए।');
    return parts.join(' ');
  }
  const parts = [`Cash ${slip.speakEn} slip.`];
  if (v('name')) parts.push(`Name, ${v('name')}.`);
  if (v('account')) parts.push(`Account number, ${spellDigits(v('account'))}.`);
  if (v('amount')) parts.push(`Amount, ${v('amount')} rupees.`);
  if (v('mobile')) parts.push(`Mobile, ${spellDigits(v('mobile'))}.`);
  if (miss.length) parts.push(`Still needed: ${miss.map((m) => LABEL[m]).join(', ')}. Please say it.`);
  else parts.push('Is this correct? Say yes or no.');
  return parts.join(' ');
}

function pickVoice(lang) {
  const voices = speechSynthesis.getVoices();
  return voices.find((x) => x.lang === lang) || voices.find((x) => x.lang.startsWith(lang.slice(0, 2))) || null;
}

function readBack() {
  stopListening();
  const text = readBackText();
  if (!('speechSynthesis' in window)) {
    setStatus(`${text} (Is browser mein awaaz nahi chalti. / Speech output not supported.)`, 'warn');
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = recLang();
  const voice = pickVoice(u.lang);
  if (voice) u.voice = voice;
  u.rate = 0.9;
  u.onend = () => { if (!missing().length && SR) startListening({ confirm: true }); };
  speechSynthesis.speak(u);
  setStatus(text);
}

function handleYesNo(text) {
  // "amount galat hai, saath hazaar" at the confirm prompt is a correction, not just a no.
  if (parse(text, state.fields).correction) {
    applyText(text);
    readBack();
    return;
  }
  const ans = detectYesNo(text);
  if (ans === 'yes') confirmSlip();
  else if (ans === 'no') {
    stopListening();
    setTimeout(() => startListening(), 300);
    setTimeout(() => setStatus('Kya galat hai? Boliye, jaise "amount galat hai, saath hazaar". / What is wrong? Say it like "amount galat hai, saath hazaar".', 'warn'), 350);
  } else applyText(text);
}

function confirmSlip() {
  stopListening();
  const miss = missing();
  if (miss.length) {
    setStatus(`Pehle yeh bhariye / Please fill: ${miss.map((m) => LABEL[m]).join(', ')}.`, 'error');
    $(`#f-${miss[0]}`).focus();
    return;
  }
  const lows = FIELD_DEFS.filter((d) => state.fields[d.id]?.value && state.fields[d.id].confidence < LOW);
  renderSlip();
  const sec = $('#slip-section');
  sec.hidden = false;
  $('#slip-heading').focus();
  sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  setStatus(lows.length
    ? `Parchi ban gayi. Yeh dobara dekh lijiye / Slip ready, but please double-check: ${lows.map((d) => d.en).join(', ')}.`
    : 'Parchi ban gayi. Print kijiye ya PDF save kijiye. / Slip ready to print.', lows.length ? 'warn' : '');
}

function renderSlip() {
  const f = state.fields;
  const v = (id) => f[id]?.value ?? '';
  const type = v('type') || 'deposit';
  const s = SLIP[type];
  const row = (hi, en, value, cls) => el('div', { class: 'slip-row' },
    el('dt', {}, el('span', { lang: 'hi', text: hi }), el('span', { text: en })),
    typeof value === 'string' ? el('dd', { class: cls || '', text: value || '-' }) : el('dd', {}, value));
  const boxes = el('div', { class: 'boxes', 'aria-label': String(v('account')) },
    ...String(v('account')).split('').map((d) => el('span', { text: d })));
  const dl = el('dl', {},
    row('तारीख', 'Date', v('date')),
    row('खाता नंबर', 'Account number', boxes),
    row('खाताधारक का नाम', 'Account holder name', v('name')),
    row('रकम (अंकों में)', 'Amount (figures)', `₹ ${fmtINR(v('amount'))}`),
    row('रकम (शब्दों में)', 'Amount (words)', `${amountInWords(v('amount'))} / ${amountInWords(v('amount'), 'hi')}`, 'words'),
    row('मोबाइल नंबर', 'Mobile number', v('mobile')),
    row('IFSC कोड', 'Branch IFSC', v('ifsc')));
  const slip = $('#slip');
  // replaceChildren() turns null into the text "null", so drop absent parts first.
  slip.replaceChildren(...[
    el('div', { class: 'slip-head' },
      el('div', { class: 'slip-bank' },
        el('div', {}, 'Bank: ', el('span', { class: 'blank' })),
        el('div', {}, 'Branch / शाखा: ', el('span', { class: 'blank' }))),
      el('div', { class: 'slip-title' }, s.en, el('span', { lang: 'hi', text: s.hi }))),
    dl,
    type === 'deposit' ? denominations() : null,
    el('div', { class: 'signs' },
      el('div', {}, el('span', { lang: 'hi', text: s.who[0] }), ' / ', s.who[1]),
      el('div', {}, 'Cashier / कैशियर')),
    el('p', { class: 'slip-note', text: 'Filled by voice with Bolke Bharo. Please check every detail before handing it at the counter. Not issued by any bank.' }),
  ].filter(Boolean));
}

function denominations() {
  const notes = ['500', '200', '100', '50', '20', '10', 'Coins'];
  return el('table', { class: 'denoms' },
    el('caption', { class: 'sr-only', text: 'Cash denominations' }),
    el('thead', {}, el('tr', {}, el('th', { text: 'Note / नोट' }), ...notes.map((n) => el('th', { text: n })))),
    el('tbody', {}, el('tr', {}, el('th', { text: 'Count / संख्या' }), ...notes.map(() => el('td', { text: ' ' })))));
}

// ---------- optional AI fallback ----------

async function checkAi() {
  const pill = $('#ai-status');
  const btn = $('#ai-btn');
  try {
    const r = await fetch('/api/status');
    const data = await r.json();
    state.llm = Boolean(data.llm);
  } catch {
    state.llm = false;
  }
  pill.classList.toggle('on', state.llm);
  pill.textContent = state.llm ? 'AI help: on' : 'Local parser in use. AI help is off (key not set).';
  btn.disabled = !state.llm;
  btn.hidden = !state.llm;
  btn.title = state.llm ? 'Send the last sentence to the AI helper' : 'OPENAI_API_KEY is not set on the server';
}

async function aiFill() {
  if (!state.llm) { setStatus('AI help: key not set. Local parser is still working.', 'warn'); return; }
  if (!state.lastText) { setStatus('Pehle kuch boliye ya likhiye. / Say or type something first.', 'warn'); return; }
  setStatus('AI se pooch rahe hain... / Asking the AI helper...');
  try {
    const r = await fetch('/api/parse-llm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: state.lastText }),
    });
    const data = await r.json();
    if (!data.ok) {
      setStatus(data.reason === 'key_not_set' ? 'AI help: key not set.' : 'AI help is not available right now. Local parser is still working.', 'warn');
      return;
    }
    const changed = [];
    for (const [k, value] of Object.entries(data.fields)) {
      if (state.fields[k]?.source === 'typed') continue;
      state.fields[k] = { value, confidence: 0.7, source: 'ai' };
      changed.push(k);
    }
    render(state.fields, changed);
    setStatus(changed.length ? `AI ne bhara, jaanch lijiye / AI filled: ${changed.map((c) => LABEL[c]).join(', ')}.` : 'AI ko bhi kuch nahi mila. / AI found nothing.', 'warn');
  } catch {
    setStatus('AI help is not reachable. Local parser is still working.', 'warn');
  }
}

// ---------- wiring ----------

function init() {
  buildFields();
  render();
  if (!SR) {
    const mic = $('#mic');
    mic.disabled = true;
    $('#mic-label').innerHTML = '<span lang="hi">आवाज़ उपलब्ध नहीं</span><span class="en">Voice not available</span>';
    setStatus('Is browser mein bolkar bharna nahi chalta. Chrome ya Edge kholiye, ya neeche likhiye. / Voice input needs Chrome or Edge. You can still type.', 'warn');
  }
  $('#mic').addEventListener('click', () => (state.listening ? stopListening() : startListening()));
  $('#type-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#type-input');
    applyText(input.value);
    showTranscript(input.value, '');
    input.value = '';
  });
  for (const btn of document.querySelectorAll('.lang-btn')) {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      for (const b of document.querySelectorAll('.lang-btn')) b.setAttribute('aria-pressed', String(b === btn));
      if (state.listening) startListening();
    });
  }
  for (const radio of document.querySelectorAll('input[name="slipType"]')) {
    radio.addEventListener('change', () => { state.fields.type = { value: radio.value, confidence: 1, source: 'typed' }; });
  }
  $('#readback').addEventListener('click', readBack);
  $('#confirm').addEventListener('click', confirmSlip);
  $('#print').addEventListener('click', () => window.print());
  $('#ai-btn').addEventListener('click', aiFill);
  $('#reset').addEventListener('click', () => {
    stopListening();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    state.fields = freshFields();
    state.lastText = '';
    state.pending = null;
    $('#slip-section').hidden = true;
    showTranscript('Abhi kuch nahi suna. / Nothing yet.', '');
    render();
    setStatus('Naya form shuru. / Started a new form.');
  });
  checkAi();
}

init();
