// Bolke Bharo parser: turns a spoken Hindi / English / Hinglish sentence into
// bank slip fields. Pure functions, no DOM, no network. Shared by the browser
// and by `node --test`.

// ---------- number vocabularies ----------

// Hindi 1 to 99, romanised. Index = value. Several spellings per number
// because speech engines and people spell Hinglish differently.
const HI_ROMAN = [
  [], ['ek'], ['do'], ['teen', 'tin'], ['char', 'chaar'], ['paanch', 'panch'],
  ['chhe', 'chhah', 'chah', 'che', 'chhai'], ['saat', 'sat'], ['aath', 'ath'], ['nau'], ['das', 'dus'],
  ['gyarah', 'gyara', 'gyaarah'], ['barah', 'bara', 'baarah'], ['terah', 'tera'], ['chaudah', 'chauda'],
  ['pandrah', 'pandra', 'pandhrah'], ['solah', 'sola'], ['satrah', 'satra'], ['atharah', 'attharah', 'athara'],
  ['unnis', 'unees', 'unnees'], ['bees', 'bis'], ['ikkis', 'ikkees'], ['bais', 'baees', 'baais'],
  ['teis', 'teyis'], ['chaubis', 'chaubees'], ['pachchis', 'pachis', 'pachees'], ['chhabbis', 'chabbis'],
  ['sattais', 'sattaees'], ['atthais', 'athais'], ['untis', 'unatis'], ['tees', 'tis'],
  ['ikattis', 'iktis'], ['battis', 'batis'], ['taintis', 'tentis'], ['chauntis', 'chautis'],
  ['paintis', 'pentis'], ['chhattis', 'chattis'], ['saintis', 'sentis'], ['adtis', 'artis'],
  ['untalis', 'untaalis'], ['chalis', 'chaalis'], ['iktalis', 'iktaalis'], ['bayalis', 'bayaalis'],
  ['tentalis', 'taintalis'], ['chavalis', 'chauvalis'], ['paintalis', 'pentalis'], ['chhiyalis', 'chiyalis'],
  ['saintalis', 'sentalis'], ['adtalis', 'artalis'], ['unchas', 'unchaas'], ['pachas', 'pachaas', 'pachaas'],
  ['ikyavan', 'ikyaavan'], ['bavan', 'baavan'], ['tirpan', 'tirepan'], ['chauvan', 'chauvvan'],
  ['pachpan'], ['chhappan', 'chappan'], ['sattavan', 'sattaavan'], ['atthavan', 'athavan'],
  ['unsath', 'unsaath'], ['saath', 'sath'], ['iksath', 'iksaath'], ['basath', 'baasath'],
  ['tirsath', 'tiresath'], ['chausath', 'chaunsath'], ['painsath', 'pensath'], ['chhiyasath', 'chiyasath'],
  ['sadsath', 'sarsath'], ['adsath', 'arsath'], ['unhattar', 'unhatar'], ['sattar', 'sattar'],
  ['ikhattar', 'ikahattar'], ['bahattar', 'bahatar'], ['tihattar', 'tihatar'], ['chauhattar', 'chauhatar'],
  ['pachhattar', 'pachattar'], ['chhihattar', 'chihattar'], ['satattar', 'sathattar'], ['athhattar', 'athattar'],
  ['unasi', 'unnasi', 'unyasi'], ['assi', 'asi'], ['ikyasi', 'ikyaasi'], ['bayasi', 'bayaasi'],
  ['tirasi', 'tiraasi'], ['chaurasi', 'chauraasi'], ['pachasi', 'pachaasi'], ['chhiyasi', 'chiyasi'],
  ['sattasi', 'sataasi'], ['athasi', 'atthasi'], ['navasi', 'nawasi'], ['nabbe', 'nabbey'],
  ['ikyanve', 'ikyaanve'], ['banve', 'baanve'], ['tiranve', 'tiraanve'], ['chauranve', 'chauraanve'],
  ['pachanve', 'pachaanve'], ['chhiyanve', 'chiyanve'], ['sattanve', 'sattaanve'], ['atthanve', 'athanve'],
  ['ninyanve', 'ninnyanve'],
];

// Hindi 1 to 99 in Devanagari, as Chrome's hi-IN recogniser writes them.
const HI_DEVA = (
  'एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस ' +
  'इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस ' +
  'सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास ' +
  'इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ ' +
  'अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी ' +
  'बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे ' +
  'सत्तानवे अट्ठानवे निन्यानवे'
).split(' ');
const HI_DEVA_EXTRA = { 'छः': 6, 'छै': 6, 'छे': 6, 'शून्य': 0, 'जीरो': 0, 'सुन्न': 0 };

const EN_SMALL = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

// Multipliers. 100 multiplies the running group, the others close it.
const MULT = {
  sau: 100, sao: 100, hundred: 100, 'सौ': 100,
  hazar: 1e3, hajar: 1e3, hazaar: 1e3, thousand: 1e3, 'हजार': 1e3,
  lakh: 1e5, lac: 1e5, lakhs: 1e5, lacs: 1e5, laakh: 1e5, 'लाख': 1e5,
  crore: 1e7, crores: 1e7, karod: 1e7, karor: 1e7, 'करोड': 1e7,
};
// Fraction words: dedh (1.5), dhai (2.5) are numbers; sava, sadhe, paune modify the next one.
const FRACTION_NUM = { dedh: 1.5, derh: 1.5, dhed: 1.5, 'डेढ': 1.5, dhai: 2.5, dhaai: 2.5, 'ढाई': 2.5 };
const FRACTION_MOD = { sava: 0.25, savaa: 0.25, sawa: 0.25, 'सवा': 0.25, sadhe: 0.5, saadhe: 0.5, sade: 0.5, saade: 0.5, 'साढे': 0.5, paune: -0.25, pone: -0.25, 'पौने': -0.25 };

const DIGIT_WORDS = {
  zero: 0, oh: 0, o: 0, shunya: 0, shoonya: 0, sunya: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9,
};
const REPEAT = { double: 2, dabal: 2, triple: 3, tripal: 3, 'डबल': 2, 'ट्रिपल': 3 };

// ---------- keyword vocabularies ----------

const KEYWORDS = {
  name: ['naam', 'name', 'नाम'],
  account: ['account', 'acount', 'khata', 'khaata', 'khate', 'खाता', 'खाते', 'अकाउंट', 'एकाउंट', 'अकाउट', 'एकाउट'],
  mobile: ['mobile', 'phone', 'fone', 'contact', 'मोबाइल', 'फोन'],
  ifsc: ['ifsc', 'आईएफएससी'],
  date: ['date', 'tarikh', 'tareekh', 'dinank', 'तारीख', 'दिनाक', 'डेट'],
  amount: ['amount', 'amt', 'rakam', 'rashi', 'राशि', 'रकम', 'अमाउंट', 'अमाउट'],
};
const DEPOSIT = ['jama', 'deposit', 'dalna', 'daalna', 'dalne', 'daalne', 'credit', 'जमा', 'डालना', 'डालने', 'डिपॉजिट'];
const WITHDRAW = ['nikalna', 'nikaalna', 'nikalne', 'nikaalne', 'nikal', 'nikaal', 'nikasi', 'withdraw', 'withdrawal',
  'nikalvana', 'निकालना', 'निकालने', 'निकाल', 'निकासी', 'निकलवाना'];
const RUPEE = ['rupaye', 'rupaiye', 'rupay', 'rupe', 'rupees', 'rupee', 'rs', 'inr', 'rupiya', 'rupaya', '₹', 'रुपये', 'रुपए', 'रुपया', 'रूपये', 'रूपए'];
const FILLER = ['number', 'no', 'nambar', 'nmbr', 'code', 'hai', 'he', 'h', 'is', 'ka', 'ki', 'ke', 'mera', 'meri', 'mere',
  'my', 'the', 'sahi', 'नंबर', 'नबर', 'कोड', 'है', 'का', 'की', 'के', 'मेरा', 'मेरी', 'मेरे', 'सही'];
const STOP = ['aur', 'and', 'or', 'और', 'तथा', 'karna', 'karni', 'karo', 'करना', 'करनी', 'करो'];
const CORRECTION = ['galat', 'galt', 'wrong', 'incorrect', 'badlo', 'badal', 'change', 'गलत', 'बदलो', 'बदल'];
const TODAY = ['aaj', 'today', 'आज'];
const MONTHS = [
  ['january', 'jan', 'जनवरी'], ['february', 'feb', 'फरवरी'], ['march', 'mar', 'मार्च'], ['april', 'apr', 'अप्रैल'],
  ['may', 'मई'], ['june', 'jun', 'जून'], ['july', 'jul', 'जुलाई'], ['august', 'aug', 'अगस्त'],
  ['september', 'sep', 'sept', 'सितंबर', 'सितम्बर'], ['october', 'oct', 'अक्टूबर', 'अक्तूबर'],
  ['november', 'nov', 'नवंबर', 'नवम्बर'], ['december', 'dec', 'दिसंबर', 'दिसम्बर'],
];
// Spoken letter names, for IFSC codes said letter by letter in Devanagari.
const DEVA_LETTERS = {
  'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D', 'ई': 'E', 'एफ': 'F', 'जी': 'G', 'एच': 'H', 'आई': 'I', 'जे': 'J',
  'के': 'K', 'एल': 'L', 'एम': 'M', 'एन': 'N', 'ओ': 'O', 'पी': 'P', 'क्यू': 'Q', 'आर': 'R', 'एस': 'S', 'टी': 'T',
  'यू': 'U', 'वी': 'V', 'डब्ल्यू': 'W', 'एक्स': 'X', 'वाई': 'Y', 'जेड': 'Z',
};

// ---------- normalisation ----------

const isDeva = (t) => /[ऀ-ॿ]/.test(t);
// Devanagari: drop nukta, chandrabindu, anusvara, visarga so spelling variants meet.
function devKey(t) {
  return t.normalize('NFD').replace(/[़ँंः]/g, '').normalize('NFC');
}
// Latin: collapse doubled letters, z->j, w->v so "hazaar", "hajar", "hazar" meet.
function latKey(t) {
  return t.toLowerCase().replace(/z/g, 'j').replace(/w/g, 'v').replace(/(.)\1+/g, '$1');
}
export function key(t) {
  return isDeva(t) ? devKey(t) : latKey(t);
}

function buildMap(entries) {
  const m = new Map();
  for (const [word, val] of entries) m.set(key(word), val);
  return m;
}
// Fillers must match exactly: "meera" is a name, not the filler "mera".
const exactKey = (t) => (isDeva(t) ? devKey(t) : t.toLowerCase());
function exactSet(words) {
  return new Set(words.map(exactKey));
}
function setOf(words) {
  return new Set(words.map(key));
}

const HI_NUM = buildMap([
  ...HI_ROMAN.flatMap((words, n) => words.map((w) => [w, n])),
  ...HI_DEVA.map((w, i) => [w, i + 1]),
  ...Object.entries(HI_DEVA_EXTRA),
]);
const EN_NUM = new Map([...EN_SMALL.map((w, i) => [w, i]), ...Object.entries(EN_TENS)]);
const MULT_MAP = buildMap(Object.entries(MULT));
const FRAC_NUM_MAP = buildMap(Object.entries(FRACTION_NUM));
const FRAC_MOD_MAP = buildMap(Object.entries(FRACTION_MOD));
const REPEAT_MAP = buildMap(Object.entries(REPEAT));
const DIGIT_MAP = new Map(Object.entries(DIGIT_WORDS));
const KW = Object.fromEntries(Object.entries(KEYWORDS).map(([f, w]) => [f, setOf(w)]));
const S = {
  deposit: setOf(DEPOSIT), withdraw: setOf(WITHDRAW), rupee: setOf(RUPEE), filler: exactSet(FILLER),
  stop: exactSet(STOP), correction: setOf(CORRECTION), today: setOf(TODAY),
};
const MONTH_MAP = buildMap(MONTHS.flatMap((names, i) => names.map((n) => [n, i + 1])));
// Romanised words that are easy to mishear for each other (saat 7 / saath 60).
const AMBIGUOUS = setOf(['saat', 'sat', 'saath', 'sath', 'teen', 'tees', 'char', 'chalis']);

/** Value of a single 0-99 word in English or Hindi (romanised or Devanagari), else null. */
export function smallNumber(tok) {
  const lower = tok.toLowerCase();
  if (EN_NUM.has(lower)) return EN_NUM.get(lower);
  const k = key(tok);
  return HI_NUM.has(k) ? HI_NUM.get(k) : null;
}

/** Single spoken digit 0-9 (for account and mobile numbers). */
function digitOf(tok) {
  const lower = tok.toLowerCase();
  if (DIGIT_MAP.has(lower)) return DIGIT_MAP.get(lower);
  const n = smallNumber(tok);
  return n !== null && n <= 9 ? n : null;
}

const DEVA_DIGITS = '०१२३४५६७८९';

/** Lowercase, Devanagari digits to ASCII, "50,000" to "50000", then split into tokens. */
export function tokenize(text) {
  const clean = String(text || '')
    .normalize('NFC')
    .replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)))
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/\ba\/c\b/gi, 'account')
    .replace(/\brs\.?/gi, ' rs ')
    .replace(/₹/g, ' ₹ ')
    .toLowerCase();
  return clean.match(/\d+(?:\.\d+)?|₹|[\p{L}\p{M}\p{N}]+/gu) || [];
}

// ---------- token classification ----------

function fieldKeyword(tok) {
  const k = key(tok);
  for (const f of Object.keys(KW)) if (KW[f].has(k)) return f;
  return null;
}
const has = (set, tok) => set.has(key(tok));
const isFiller = (tok) => S.filler.has(exactKey(tok));
const isStop = (tok) => S.stop.has(exactKey(tok));
const isDigits = (tok) => /^\d+(\.\d+)?$/.test(tok);
const isMultiplier = (tok) => MULT_MAP.has(key(tok));
const isNumberish = (tok) =>
  isDigits(tok) || smallNumber(tok) !== null || isMultiplier(tok) || FRAC_NUM_MAP.has(key(tok)) || FRAC_MOD_MAP.has(key(tok));
const CONNECT = new Set(['aur', 'and', 'और']);
const isIntent = (tok) => has(S.deposit, tok) || has(S.withdraw, tok);
const isAmountCue = (tok) => has(S.rupee, tok) || isIntent(tok);

// ---------- sub-parsers ----------

/**
 * Parse an amount phrase starting at tokens[i]. Indian system:
 * "ek lakh pachas hazaar", "dhai sau", "sadhe teen hazaar", "2 lakh 50 hazaar", "fifty thousand".
 * Returns { value, end, ambiguous } or null.
 */
export function parseAmountAt(tokens, i) {
  let total = 0;
  let current = null;
  let frac = 0;
  let lastWasTens = false;
  let ambiguous = false;
  let used = 0;
  let j = i;
  for (; j < tokens.length; j++) {
    const t = tokens[j];
    const k = key(t);
    if (MULT_MAP.has(k)) {
      const m = MULT_MAP.get(k);
      let base = current === null ? 1 + frac : current;
      if (current === null && frac < 0) base = 1 + frac; // "paune lakh" = 0.75 lakh
      if (m === 100) current = base * 100;
      else { total += base * m; current = null; }
      frac = 0; lastWasTens = false; used++;
      continue;
    }
    if (FRAC_MOD_MAP.has(k)) { frac = FRAC_MOD_MAP.get(k); used++; continue; }
    let n = null;
    if (FRAC_NUM_MAP.has(k)) n = FRAC_NUM_MAP.get(k);
    else if (isDigits(t)) n = parseFloat(t);
    else n = smallNumber(t);
    if (n !== null) {
      if (current !== null) {
        // "twenty five": tens followed by a unit joins; anything else ends the phrase.
        if (lastWasTens && n < 10) { current += n; lastWasTens = false; used++; continue; }
        if (current >= 100 && current % 100 === 0 && n < 100) { current += n; used++; continue; }
        break;
      }
      if (AMBIGUOUS.has(k) && !isDeva(t)) ambiguous = true;
      current = n + frac;
      frac = 0;
      lastWasTens = EN_TENS[t] !== undefined;
      used++;
      continue;
    }
    // "ek lakh aur pachas hazaar": a connector between two number groups.
    if (CONNECT.has(t) && used > 0 && j + 1 < tokens.length && isNumberish(tokens[j + 1])) continue;
    break;
  }
  if (!used) return null;
  const value = total + (current || 0);
  if (!value && value !== 0) return null;
  return { value: Math.round(value * 100) / 100, end: j, ambiguous, words: used, hasMult: tokens.slice(i, j).some(isMultiplier) };
}

/** Read a spoken digit string: "1 2 3 4", "double five", "नौ आठ सात", "98765 43210". */
function parseDigitsAt(tokens, i) {
  let out = '';
  let repeat = 1;
  let j = i;
  for (; j < tokens.length; j++) {
    const t = tokens[j];
    if (REPEAT_MAP.has(key(t))) { repeat = REPEAT_MAP.get(key(t)); continue; }
    if (isDigits(t) && !t.includes('.')) {
      // A number right before "rupaye" / "hazaar" is the amount, not part of the account.
      const next = tokens[j + 1];
      if (out && next && (isAmountCue(next) || isMultiplier(next))) break;
      out += repeat > 1 ? t[0].repeat(repeat - 1) + t : t;
      repeat = 1;
      continue;
    }
    const d = digitOf(t);
    if (d !== null) {
      const next = tokens[j + 1];
      if (next && isMultiplier(next)) break;
      out += String(d).repeat(repeat);
      repeat = 1;
      continue;
    }
    if (!out && isFiller(t)) continue;
    break;
  }
  return { digits: out, end: j };
}

/** IFSC: 4 letters, 0, 6 letters or digits. Accepts "abcd0123456" or letter-by-letter speech. */
function parseIfscAt(tokens, i) {
  let out = '';
  let j = i;
  for (; j < tokens.length && out.length < 11; j++) {
    const t = tokens[j];
    if (!out && isFiller(t)) continue;
    if (/^[a-z0-9]+$/.test(t) && (t.length === 1 || /\d/.test(t) || t.length === 11 || (!out && t.length === 4))) { out += t.toUpperCase(); continue; }
    if (DEVA_LETTERS[t]) { out += DEVA_LETTERS[t]; continue; }
    const d = digitOf(t);
    if (d !== null && t.length > 1) { out += String(d); continue; }
    break;
  }
  if (out.length >= 5 && out[4] === 'O') out = out.slice(0, 4) + '0' + out.slice(5);
  return { code: out.slice(0, 11), end: j };
}

function titleCase(s) {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Name: words after "naam" until "hai", "aur", a number, or another field keyword. */
function parseNameAt(tokens, i) {
  const words = [];
  let j = i;
  for (; j < tokens.length; j++) {
    const t = tokens[j];
    if (!words.length && isFiller(t)) continue;
    const next = tokens[j + 1];
    // A number word ends the name only when it starts an amount ("pachas hazaar"), so "Ramesh Das" stays a name.
    const joins = smallNumber(t) !== null && (parseAmountAt(tokens, j)?.end > j + 1 || (next && isAmountCue(next)));
    const numberStart = isDigits(t) || isMultiplier(t) || FRAC_NUM_MAP.has(key(t)) || FRAC_MOD_MAP.has(key(t)) ||
      joins || (smallNumber(t) !== null && !words.length && !next);
    if (fieldKeyword(t) || numberStart || isIntent(t) || has(S.rupee, t) || isStop(t) || has(S.correction, t)) break;
    if (isFiller(t)) break;
    words.push(t);
  }
  return { name: titleCase(words.join(' ')), words: words.length, end: j };
}

function pad(n) {
  return String(n).padStart(2, '0');
}
function fmtDate(d, m, y) {
  return `${pad(d)}/${pad(m)}/${y}`;
}
function todayStr(today) {
  const d = today || new Date();
  return fmtDate(d.getDate(), d.getMonth() + 1, d.getFullYear());
}

/** "27 november", "27 नवंबर 2026", "27 11 2026". */
function parseDateAt(tokens, i, today) {
  const year = (today || new Date()).getFullYear();
  let j = i;
  while (j < tokens.length && isFiller(tokens[j])) j++;
  if (j < tokens.length && has(S.today, tokens[j])) return { date: todayStr(today), end: j + 1 };
  const dayTok = tokens[j];
  const day = dayTok && (isDigits(dayTok) ? parseInt(dayTok, 10) : smallNumber(dayTok));
  if (!day || day > 31) return null;
  const monTok = tokens[j + 1];
  let month = monTok && MONTH_MAP.get(key(monTok));
  if (!month && monTok && isDigits(monTok)) month = parseInt(monTok, 10);
  if (!month || month > 12) return null;
  let y = year;
  let end = j + 2;
  const yTok = tokens[j + 2];
  if (yTok && /^\d{4}$/.test(yTok)) { y = parseInt(yTok, 10); end++; }
  return { date: fmtDate(day, month, y), end };
}

// ---------- main parser ----------

export const FIELDS = ['type', 'name', 'account', 'amount', 'mobile', 'ifsc', 'date'];

function field(value, confidence, extra = {}) {
  return { value, confidence: Math.round(confidence * 100) / 100, ...extra };
}

function accountConfidence(d) {
  return d.length >= 9 && d.length <= 18 ? 0.95 : 0.5;
}
function mobileConfidence(d) {
  return /^[6-9]\d{9}$/.test(d) ? 0.95 : 0.45;
}
function ifscConfidence(c) {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(c) ? 0.95 : 0.4;
}

/**
 * Scan tokens with an optional forced field (used for corrections).
 * Returns a partial map of field -> { value, confidence }.
 */
function scan(tokens, opts = {}) {
  const found = {};
  const amounts = [];
  let mode = opts.mode || null;
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const kw = fieldKeyword(t);
    if (kw) { mode = kw; i++; continue; }
    if (has(S.deposit, t)) found.type = field('deposit', 0.95);
    if (has(S.withdraw, t)) found.type = field('withdraw', 0.95);
    // Keyword with nothing after it but fillers ("account number"): leave it pending for the next chunk.
    if (mode && tokens.slice(i).every(isFiller)) break;
    if (has(S.today, t) && mode !== 'name') { found.date = field(todayStr(opts.today), 1); i++; continue; }

    if (mode === 'account' || mode === 'mobile') {
      const r = parseDigitsAt(tokens, i);
      if (r.digits) {
        found[mode] = field(r.digits, mode === 'account' ? accountConfidence(r.digits) : mobileConfidence(r.digits));
        mode = null; i = r.end; continue;
      }
      mode = null;
    } else if (mode === 'ifsc') {
      const r = parseIfscAt(tokens, i);
      if (r.code) { found.ifsc = field(r.code, ifscConfidence(r.code)); mode = null; i = r.end; continue; }
      mode = null;
    } else if (mode === 'name') {
      const r = parseNameAt(tokens, i);
      if (r.words) {
        found.name = field(r.name, r.words <= 4 && r.name.length > 1 ? 0.9 : 0.5);
        mode = null; i = r.end; continue;
      }
      mode = null;
    } else if (mode === 'date') {
      const r = parseDateAt(tokens, i, opts.today);
      if (r) { found.date = field(r.date, 0.9); mode = null; i = r.end; continue; }
      mode = null;
    }

    if (isNumberish(t)) {
      const r = parseAmountAt(tokens, i);
      if (r) {
        const prev = tokens[i - 1];
        const next = tokens[r.end];
        const next2 = tokens[r.end + 1];
        const cued = mode === 'amount' || (prev && has(S.rupee, prev)) ||
          (next && isAmountCue(next)) || (next2 && isAmountCue(next2) && has(S.rupee, next));
        amounts.push({ ...r, cued });
        i = r.end;
        if (mode === 'amount') mode = null;
        continue;
      }
    }
    i++;
  }

  // Pick the amount: a cued one wins (last said wins), else a lone sizeable number.
  const usable = amounts.filter((a) => a.cued || a.hasMult || (a.value >= 10 && a.value < 1e8));
  const cued = usable.filter((a) => a.cued);
  const pick = cued.length ? cued[cued.length - 1] : usable.length === 1 ? usable[0] : null;
  if (pick && pick.value > 0) {
    let conf = pick.cued ? 0.95 : 0.65;
    if (pick.ambiguous) conf = Math.min(conf, 0.6);
    if (pick.value > 1e7) conf = Math.min(conf, 0.5);
    found.amount = field(pick.value, conf, pick.ambiguous ? { note: 'saat/saath' } : {});
  }
  if (mode && !opts.noPending) found._pending = mode;
  return found;
}

/**
 * Parse one utterance and merge it into the previous form state.
 * Corrections ("amount galat hai, saath hazaar") only touch the named field.
 * @param {string} text  what the user said
 * @param {object} prev  previous state, field -> { value, confidence }
 * @param {object} opts  { today: Date, mode: field left pending by the previous chunk }
 * @returns {{ fields: object, changed: string[], correction: string|null, pending: string|null }}
 */
export function parse(text, prev = {}, opts = {}) {
  let raw = String(text || '');
  const extra = {};
  // Numeric dates like 27/11/2026 are pulled out before tokenising.
  const dm = raw.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b/);
  if (dm && +dm[1] <= 31 && +dm[2] <= 12) {
    const y = dm[3].length === 2 ? 2000 + +dm[3] : +dm[3];
    extra.date = field(fmtDate(+dm[1], +dm[2], y), 0.95);
    raw = raw.replace(dm[0], ' ');
  }
  const tokens = tokenize(raw);
  const ci = tokens.findIndex((t) => has(S.correction, t));
  let found;
  let correction = null;
  if (ci >= 0) {
    // Field named near the correction word, before it ("amount galat hai") or after ("galat amount").
    const window = [...tokens.slice(0, ci).reverse(), ...tokens.slice(ci + 1, ci + 3)];
    const named = window.map(fieldKeyword).find(Boolean) ||
      (window.some((t) => has(S.rupee, t)) ? 'amount' : null);
    if (named) {
      correction = named;
      let rest = tokens.slice(ci + 1);
      const kwPos = rest.findIndex((t) => fieldKeyword(t) === named);
      if (kwPos >= 0 && kwPos < 2) rest = rest.slice(kwPos + 1);
      const scanned = scan(rest, { mode: named, today: opts.today, noPending: true });
      found = scanned[named] ? { [named]: scanned[named] } : {};
      if (named === 'amount' && !found.amount) {
        const nIdx = rest.findIndex(isNumberish);
        const r = nIdx >= 0 ? parseAmountAt(rest, nIdx) : null;
        if (r) found.amount = field(r.value, r.ambiguous ? 0.6 : 0.9);
      }
    } else {
      found = {};
    }
  } else {
    found = { ...extra, ...scan(tokens, { today: opts.today, mode: opts.mode }) };
  }
  // A sentence that ends on "account number" (speaker paused) hands that field to the next chunk.
  const pending = found._pending || null;
  delete found._pending;
  const fields = { ...prev };
  const changed = [];
  for (const [f, v] of Object.entries(found)) {
    fields[f] = v;
    changed.push(f);
  }
  return { fields, changed, correction, pending };
}

// ---------- yes / no for voice confirmation ----------

const YES = setOf(['haan', 'han', 'ha', 'haa', 'yes', 'yeah', 'theek', 'thik', 'correct', 'ok', 'okay', 'confirm',
  'हाँ', 'हां', 'हा', 'ठीक', 'जी', 'सही', 'sahi', 'right', 'bilkul', 'बिल्कुल']);
const NO = setOf(['nahi', 'nahin', 'nai', 'no', 'galat', 'wrong', 'नहीं', 'नही', 'गलत', 'ना', 'mat']);

/** 'yes' | 'no' | null. "sahi nahi hai" is a no. */
export function detectYesNo(text) {
  const tokens = tokenize(text);
  if (tokens.some((t) => NO.has(key(t)))) return 'no';
  if (tokens.some((t) => YES.has(key(t)))) return 'yes';
  return null;
}

// ---------- amount in words (printed on the slip) ----------

const EN_TENS_LIST = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function enUnder100(n) {
  if (n < 20) return EN_SMALL[n].replace(/^./, (c) => c.toUpperCase());
  return (EN_TENS_LIST[Math.floor(n / 10)] + (n % 10 ? ' ' + enUnder100(n % 10) : '')).trim();
}
function hiUnder100(n) {
  return n === 0 ? '' : HI_DEVA[n - 1];
}
function indianGroups(n) {
  return [
    [Math.floor(n / 1e7), 'crore'], [Math.floor(n / 1e5) % 100, 'lakh'],
    [Math.floor(n / 1e3) % 100, 'thousand'], [Math.floor(n / 100) % 10, 'hundred'], [n % 100, ''],
  ];
}
const HI_UNIT = { crore: 'करोड़', lakh: 'लाख', thousand: 'हज़ार', hundred: 'सौ', '': '' };
const EN_UNIT = { crore: 'Crore', lakh: 'Lakh', thousand: 'Thousand', hundred: 'Hundred', '': '' };

/** 150000 -> "One Lakh Fifty Thousand Rupees Only" / "एक लाख पचास हज़ार रुपये मात्र". */
export function amountInWords(amount, lang = 'en') {
  const n = Math.floor(Number(amount) || 0);
  if (!n) return '';
  if (n >= 1e9) return lang === 'hi' ? `${n} रुपये` : `Rupees ${n} Only`;
  const all = indianGroups(n).filter(([v]) => v);
  const words = all.map(([v, u]) => lang === 'hi'
    ? `${hiUnder100(v)} ${HI_UNIT[u]}`.trim()
    : `${enUnder100(v)} ${EN_UNIT[u]}`.trim());
  return lang === 'hi' ? `${words.join(' ')} रुपये मात्र` : `${words.join(' ')} Rupees Only`;
}

/** "1234" -> "1 2 3 4" so speech synthesis reads digits one at a time. */
export function spellDigits(s) {
  return String(s || '').split('').join(' ');
}

// Shared with the OPD parser (opd.js).
export { parseDigitsAt, isDeva, devKey, titleCase, todayStr, exactKey, isDigits };
