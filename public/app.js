import { detectYesNo } from './parser.js';
import { FORMS, FORM_ORDER, LOW } from './forms.js';
import { doubtsFor, readBackText, askAgain, finalQuestion, LABELS } from './voice.js';

const state = {
  form: 'opd',
  lang: 'hi',
  fields: FORMS.opd.fresh(),
  lastText: '',
  pending: null,
  listening: false,
  // What a spoken answer means right now: null (filling), { kind: 'doubt', d }, { kind: 'confirm' }, { kind: 'value', field }.
  step: null,
  asked: {},
  llm: false,
};
const form = () => FORMS[state.form];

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
const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'slip-icon');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
};

const EMPTY_HEARD = 'Abhi kuch nahi suna. / Nothing yet.';

function setStatus(msg, kind = '') {
  const s = $('#status');
  s.className = `status ${kind}`.trim();
  s.textContent = msg;
}
const label = (id) => (LABELS[id]?.en || id);
const hasValue = (f) => f && f.value !== '' && f.value != null && !(Array.isArray(f.value) && !f.value.length);

// ---------- building the screen for the chosen form ----------

const GROW = new Set(['opd:name', 'opd:area', 'opd:symptoms', 'opd:since', 'opd:conditions', 'bank:name']);

function buildForm() {
  const f = form();
  // Form-specific choice under the form picker: who is speaking, or deposit/withdraw.
  const sub = $('#sub-picker');
  sub.replaceChildren(
    el('legend', { class: 'sub-legend', text: f.sub.legend }),
    el('div', { class: 'picker-options' }, ...f.sub.options.map((o) => {
      const input = el('input', { type: 'radio', name: f.sub.name, value: o.value });
      input.addEventListener('change', () => { state.fields = f.sub.write(state.fields, o.value); render(); });
      return el('label', { class: 'slip-option' }, input,
        el('span', { class: 'slip-face' }, svg(o.icon),
          el('span', {}, el('span', { class: 'opt-hi', lang: 'hi', text: o.hi }), el('span', { class: 'opt-en', text: o.en }))));
    })));
  $('#example').textContent = f.example;
  $('#type-input').placeholder = f.placeholder;
  $('#correction-hint').textContent = f.correctionHint;
  $('#confirm').replaceChildren(el('span', { lang: 'hi', text: f.confirmLabel.hi }), el('span', { class: 'en', text: f.confirmLabel.en }));
  $('#ai-row').hidden = state.form !== 'bank';

  const list = $('#field-list');
  list.replaceChildren();
  for (const def of f.fields) {
    const describedBy = `s-${def.id} c-${def.id}`;
    const input = def.multiline
      ? el('textarea', { id: `f-${def.id}`, rows: '3', autocomplete: 'off', 'aria-describedby': describedBy })
      : GROW.has(`${f.id}:${def.id}`)
        // One-line values that can run long on a phone: a box that grows instead of cutting the text off.
        ? el('textarea', { id: `f-${def.id}`, rows: '1', class: 'grow', inputmode: def.mode, autocomplete: 'off', 'aria-describedby': describedBy })
        : el('input', { id: `f-${def.id}`, type: 'text', inputmode: def.mode, autocomplete: 'off', 'aria-describedby': describedBy });
    if (input.classList.contains('grow')) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    input.addEventListener('input', () => onManualEdit(def, input.value));
    list.append(el('div', { class: 'field', id: `w-${def.id}`, 'data-state': 'empty' },
      el('div', { class: 'field-head' },
        el('label', { for: `f-${def.id}` }, el('span', { lang: 'hi', text: def.hi }), ' ', el('span', { class: 'en', text: def.en })),
        el('span', { class: 'chip', id: `c-${def.id}` })),
      input,
      el('p', { class: 'field-sub', id: `s-${def.id}` })));
  }
  for (const tab of document.querySelectorAll('input[name="formType"]')) tab.checked = tab.value === state.form;
  $('#out-section').hidden = true;
}

function render(fields = state.fields, changed = []) {
  const f = form();
  for (const def of f.fields) {
    const fv = fields[def.id];
    const wrap = $(`#w-${def.id}`);
    const input = $(`#f-${def.id}`);
    const has = hasValue(fv);
    const st = !has ? 'empty' : fv.confidence < LOW ? 'low' : 'ok';
    // A guess (gender from how it was said) is shown as "check this" even when confident.
    wrap.dataset.state = st === 'ok' && fv.source === 'guess' ? 'guess' : st;
    if (document.activeElement !== input) input.value = has ? (def.show ? def.show(fv) : String(fv.value)) : '';
    input.setAttribute('aria-invalid', st === 'low' ? 'true' : 'false');
    $(`#c-${def.id}`).textContent = st === 'empty'
      ? (def.required ? 'बाकी / Needed' : 'Optional')
      : st === 'low' ? 'जाँचिए / Please check'
        : fv.source === 'guess' ? 'अंदाज़ा / Guessed'
        : fv.source === 'default' ? 'अपने आप / Auto'
          : fv.source === 'typed' ? 'आपने लिखा / Typed'
            : fv.source === 'confirmed' ? 'पक्का / Confirmed' : 'सुन लिया / Heard';
    $(`#s-${def.id}`).textContent = st === 'empty' ? '' : fv.source === 'ai' ? 'Filled by AI help. Please check.' : f.subText(def.id, fv, st);
    if (changed.includes(def.id)) {
      wrap.classList.remove('flash');
      void wrap.offsetWidth;
      wrap.classList.add('flash');
    }
  }
  const current = f.sub.read(fields);
  for (const radio of document.querySelectorAll(`input[name="${f.sub.name}"]`)) radio.checked = radio.value === current;
}

// ---------- applying speech or typed text ----------

function applyText(text, { mode } = {}) {
  const clean = text.trim();
  if (!clean) return { changed: [] };
  state.lastText = clean;
  const r = form().parse(clean, state.fields, { mode: mode || state.pending });
  state.fields = r.fields;
  state.pending = r.pending;
  render(state.fields, r.changed);
  const shown = r.changed.filter((c) => form().fields.some((d) => d.id === c));
  if (r.pending && !r.changed.length) {
    setStatus(`Boliye / Go on: ${label(r.pending)}...`);
  } else if (shown.length) {
    const names = shown.map(label).join(', ');
    setStatus(r.correction ? `Theek kiya / Corrected: ${names}.` : `Bhar diya / Filled: ${names}.`);
  } else if (!r.changed.length) {
    setStatus(state.llm && state.form === 'bank'
      ? 'Samajh nahi aaya. Phir se boliye, ya "Try AI fill" dabaiye. / Could not understand that.'
      : 'Samajh nahi aaya. Phir se boliye ya likhiye. / Could not understand that, please try again.', 'warn');
  }
  return r;
}

function onManualEdit(def, raw) {
  const value = def.edit ? def.edit(raw) : raw.trim();
  state.fields[def.id] = { value, confidence: 1, source: 'typed' };
  render();
}

// ---------- speech recognition ----------

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const recLang = () => (state.lang === 'hi' ? 'hi-IN' : 'en-IN');

function setMic(on) {
  state.listening = on;
  $('#mic').setAttribute('aria-pressed', String(on));
  $('#mic-label').innerHTML = on
    ? '<span lang="hi">सुन रहे हैं...</span><span class="en">Listening, tap to stop</span>'
    : '<span lang="hi">दबाकर बोलिए</span><span class="en">Tap to speak</span>';
}

/** Listen. In "answer" mode one sentence is taken and handed to onAnswer. */
function startListening({ answer = false } = {}) {
  if (!SR) return;
  stopListening();
  if (!answer) state.step = null;
  const mine = new SR();
  rec = mine;
  rec.lang = recLang();
  rec.interimResults = true;
  rec.continuous = !answer;
  rec.maxAlternatives = 1;
  let finals = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) {
        finals += `${t} `;
        if (state.step) onAnswer(t);
        else applyText(t);
      } else interim += t;
    }
    showTranscript(finals, interim);
    if (interim && !state.step) render(form().parse(interim, state.fields, { mode: state.pending }).fields);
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
    if (!answer) setStatus('Boliye... / Speak now.');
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
  p.classList.toggle('is-empty', finals === EMPTY_HEARD && !interim);
  if (interim) p.append(' ', el('span', { class: 'interim', text: interim }));
}

// ---------- speaking: read-back, then one question per doubt ----------

function pickVoice(lang) {
  const voices = speechSynthesis.getVoices();
  return voices.find((x) => x.lang === lang) || voices.find((x) => x.lang.startsWith(lang.slice(0, 2))) || null;
}

/** Say something, show it, then run `then` (usually: listen for the answer). */
function say(text, then, kind = '') {
  setStatus(text, kind);
  if (!('speechSynthesis' in window)) {
    setStatus(`${text} (Is browser mein awaaz nahi chalti. / Speech output not supported.)`, 'warn');
    if (then) then();
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = recLang();
  const voice = pickVoice(u.lang);
  if (voice) u.voice = voice;
  u.rate = 0.9;
  if (then) u.onend = then;
  speechSynthesis.speak(u);
}

const listenForAnswer = () => { if (SR) startListening({ answer: true }); };

function readBack() {
  stopListening();
  state.asked = {};
  const miss = form().missing(state.fields);
  const text = readBackText(state.form, state.fields, state.lang, miss);
  if (miss.length) { state.step = null; say(text); return; }
  say(text, nextQuestion);
}

/** Ask the next open doubt out loud and wait; when none are left, ask the final yes/no. */
function nextQuestion() {
  const d = doubtsFor(state.form, state.fields, state.lang).find((x) => (state.asked[x.key] || 0) < 2);
  if (d) {
    state.asked[d.key] = (state.asked[d.key] || 0) + 1;
    state.step = { kind: 'doubt', d };
    say(d.say, listenForAnswer, 'ask');
    return;
  }
  state.step = { kind: 'confirm' };
  say(finalQuestion(state.lang), listenForAnswer, 'ask');
}

function onAnswer(text) {
  const step = state.step;
  stopListening();
  // "umar galat hai, saath saal" is a correction whatever we just asked.
  if (form().parse(text, state.fields).correction) {
    applyText(text);
    nextQuestion();
    return;
  }
  const ans = detectYesNo(text);
  if (step.kind === 'doubt') {
    const { d } = step;
    if (ans === 'yes') {
      state.fields = d.yes(state.fields);
      render(state.fields, [d.field]);
      nextQuestion();
    } else if (ans === 'no') {
      const r = d.no(state.fields);
      if (r.fields) { state.fields = r.fields; render(state.fields, [d.field]); nextQuestion(); return; }
      state.step = { kind: 'value', field: d.field };
      say(askAgain(d.field, state.lang), listenForAnswer, 'ask');
    } else {
      takeValue(d.field, text);
    }
  } else if (step.kind === 'value') {
    takeValue(step.field, text);
  } else if (step.kind === 'confirm') {
    if (ans === 'yes') { state.step = null; confirmOutput(); }
    else if (ans === 'no') {
      state.step = null;
      say(state.lang === 'hi' ? 'क्या गलत है? बोलिए, जैसे उम्र गलत है, साठ साल।' : 'What is wrong? Say it like: age is wrong, sixty years.', () => startListening());
    } else { applyText(text); nextQuestion(); }
  }
}

/** The user answered a question with the value itself ("saat hazaar"). They chose it, so it is no longer a doubt. */
function takeValue(fieldId, text) {
  const r = applyText(text, { mode: fieldId });
  if (r.changed?.includes(fieldId) && state.fields[fieldId]) {
    state.fields[fieldId] = { ...state.fields[fieldId], confidence: Math.max(state.fields[fieldId].confidence, 0.9) };
    render(state.fields, [fieldId]);
  }
  nextQuestion();
}

// ---------- output ----------

function confirmOutput() {
  stopListening();
  const miss = form().missing(state.fields);
  if (miss.length) {
    setStatus(`Pehle yeh bhariye / Please fill: ${miss.map(label).join(', ')}.`, 'error');
    // On a phone the status box is far up the page, so flash the missing fields and bring the first one into view.
    render(state.fields, miss);
    const first = $(`#f-${miss[0]}`);
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  const lows = form().fields.filter((d) => hasValue(state.fields[d.id]) && state.fields[d.id].confidence < LOW);
  const out = $('#slip');
  // replaceChildren() turns null into the text "null", so drop absent parts first.
  out.replaceChildren(...form().render(el, state.fields).filter(Boolean));
  out.className = `slip slip-${state.form}`;
  const t = form().outTitle;
  $('#slip-heading').replaceChildren(el('span', { lang: 'hi', text: t.hi }), ' ', el('span', { class: 'en', text: t.en }));
  const sec = $('#out-section');
  sec.hidden = false;
  $('#slip-heading').focus();
  sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  setStatus(lows.length
    ? `Parchi ban gayi. Yeh dobara dekh lijiye / Ready, but please double-check: ${lows.map((d) => d.en).join(', ')}.`
    : 'Parchi ban gayi. Print kijiye ya PDF save kijiye. / Ready to print.', lows.length ? 'warn' : '');
}

// ---------- optional AI fallback (bank slip only) ----------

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
    setStatus(changed.length ? `AI ne bhara, jaanch lijiye / AI filled: ${changed.map(label).join(', ')}.` : 'AI ko bhi kuch nahi mila. / AI found nothing.', 'warn');
  } catch {
    setStatus('AI help is not reachable. Local parser is still working.', 'warn');
  }
}

// ---------- wiring ----------

function reset(message) {
  stopListening();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  state.fields = form().fresh();
  state.lastText = '';
  state.pending = null;
  state.step = null;
  $('#out-section').hidden = true;
  showTranscript(EMPTY_HEARD, '');
  render();
  if (message) setStatus(message);
}

function switchForm(id) {
  if (!FORMS[id] || id === state.form) return;
  state.form = id;
  buildForm();
  reset();
  setStatus(`${FORMS[id].tab.hi} / ${FORMS[id].tab.en}`);
}

function init() {
  // ?form=bank opens the bank slip directly (handy for a QR at a bank counter).
  const wanted = new URLSearchParams(location.search).get('form');
  if (FORMS[wanted]) { state.form = wanted; state.fields = FORMS[wanted].fresh(); }
  const tabs = $('#form-tabs');
  tabs.replaceChildren(...FORM_ORDER.map((id) => {
    const input = el('input', { type: 'radio', name: 'formType', value: id });
    input.addEventListener('change', () => switchForm(id));
    return el('label', { class: 'slip-option' }, input,
      el('span', { class: 'slip-face' },
        svg(id === 'opd' ? 'M12 4v16M4 12h16' : 'M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18M12 3l9 5H3l9-5Z'),
        el('span', {}, el('span', { class: 'opt-hi', lang: 'hi', text: FORMS[id].tab.hi }), el('span', { class: 'opt-en', text: FORMS[id].tab.en }))));
  }));
  buildForm();
  render();
  if (!SR) {
    $('#mic').disabled = true;
    $('#mic-label').innerHTML = '<span lang="hi">आवाज़ उपलब्ध नहीं</span><span class="en">Voice not available</span>';
    setStatus('Is browser mein bolkar bharna nahi chalta. Chrome ya Edge kholiye, ya neeche likhiye. / Voice input needs Chrome or Edge. You can still type.', 'warn');
  }
  $('#mic').addEventListener('click', () => (state.listening ? stopListening() : startListening()));
  $('#type-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#type-input');
    if (state.step) onAnswer(input.value); else applyText(input.value);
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
  $('#readback').addEventListener('click', readBack);
  $('#confirm').addEventListener('click', confirmOutput);
  $('#print').addEventListener('click', () => window.print());
  $('#ai-btn').addEventListener('click', aiFill);
  $('#reset').addEventListener('click', () => reset('Naya form shuru. / Started a new form.'));
  checkAi();
}

init();
