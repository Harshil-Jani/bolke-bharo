// Hospital OPD registration and complaint card: the patient (or a family member)
// says who they are and what is wrong, in Hindi, English or Hinglish.
// Local rules only, no AI. It records and tags what was said; it never diagnoses.
import { tokenize, key, smallNumber, parseAmountAt, parseDigitsAt, isDeva, exactKey, isDigits, titleCase } from './parser.js';

const keySet = (words) => new Set(words.map(key));
const exact = (words) => new Set(words.map(exactKey));
const inSet = (set, t) => t !== undefined && set.has(key(t));
const inExact = (set, t) => t !== undefined && set.has(exactKey(t));

// ---------- vocabulary ----------

const KW = {
  name: keySet(['naam', 'name', 'नाम']),
  age: keySet(['umar', 'umr', 'umra', 'age', 'aayu', 'उम्र', 'उमर', 'आयु']),
  mobile: keySet(['mobile', 'phone', 'fone', 'contact', 'मोबाइल', 'फोन']),
  area: keySet(['gaon', 'gaanv', 'gav', 'gaav', 'village', 'gram', 'mohalla', 'area', 'ilaka', 'pata', 'address',
    'colony', 'basti', 'jila', 'district', 'गांव', 'गाँव', 'ग्राम', 'मोहल्ला', 'इलाका', 'पता', 'बस्ती', 'जिला', 'कॉलोनी']),
};
const CORRECTION = keySet(['galat', 'galt', 'wrong', 'badlo', 'change', 'गलत', 'बदलो']);
const YEAR = keySet(['saal', 'sal', 'years', 'year', 'yrs', 'varsh', 'baras', 'साल', 'वर्ष', 'बरस']);
const UNITS = [
  { en: 'hour', hi: 'घंटे', words: keySet(['ghanta', 'ghante', 'hour', 'hours', 'घंटा', 'घंटे']) },
  { en: 'day', hi: 'दिन', words: keySet(['din', 'dino', 'dinon', 'day', 'days', 'दिन', 'दिनों']) },
  { en: 'week', hi: 'हफ्ते', words: keySet(['hafta', 'hafte', 'hafton', 'week', 'weeks', 'saptah', 'हफ्ता', 'हफ्ते', 'हफ्तों', 'सप्ताह']) },
  { en: 'month', hi: 'महीने', words: keySet(['mahina', 'mahine', 'mahino', 'month', 'months', 'महीना', 'महीने', 'महीनों']) },
  { en: 'year', hi: 'साल', words: YEAR },
];
const DUR_AFTER = exact(['se', 'से', 'ho', 'hue', 'hua', 'हो', 'हुए', 'हुआ', 'pehle', 'pahle', 'पहले', 'tak', 'तक']);
const DUR_BEFORE = exact(['for', 'since', 'pichhle', 'pichle', 'पिछले', 'last']);
// Spoken "since when" phrases without a number. Longest first.
const SINCE_PHRASES = [
  { words: ['kal', 'raat', 'se'], en: 'since last night', hi: 'कल रात से' },
  { words: ['कल', 'रात', 'से'], en: 'since last night', hi: 'कल रात से' },
  { words: ['kal', 'subah', 'se'], en: 'since yesterday morning', hi: 'कल सुबह से' },
  { words: ['कल', 'सुबह', 'से'], en: 'since yesterday morning', hi: 'कल सुबह से' },
  { words: ['aaj', 'subah', 'se'], en: 'since this morning', hi: 'आज सुबह से' },
  { words: ['आज', 'सुबह', 'से'], en: 'since this morning', hi: 'आज सुबह से' },
  { words: ['kai', 'din', 'se'], en: 'for several days', hi: 'कई दिन से' },
  { words: ['कई', 'दिन', 'से'], en: 'for several days', hi: 'कई दिन से' },
  { words: ['bahut', 'din', 'se'], en: 'for many days', hi: 'बहुत दिन से' },
  { words: ['बहुत', 'दिन', 'से'], en: 'for many days', hi: 'बहुत दिन से' },
  { words: ['since', 'last', 'night'], en: 'since last night', hi: 'कल रात से' },
  { words: ['since', 'yesterday'], en: 'since yesterday', hi: 'कल से' },
  { words: ['since', 'morning'], en: 'since this morning', hi: 'सुबह से' },
  { words: ['kal', 'se'], en: 'since yesterday', hi: 'कल से' },
  { words: ['कल', 'से'], en: 'since yesterday', hi: 'कल से' },
  { words: ['parso', 'se'], en: 'for 2 days', hi: 'परसों से' },
  { words: ['परसों', 'से'], en: 'for 2 days', hi: 'परसों से' },
  { words: ['subah', 'se'], en: 'since this morning', hi: 'सुबह से' },
  { words: ['सुबह', 'से'], en: 'since this morning', hi: 'सुबह से' },
  { words: ['raat', 'se'], en: 'since last night', hi: 'रात से' },
  { words: ['रात', 'से'], en: 'since last night', hi: 'रात से' },
].map((p) => ({ ...p, keys: p.words.map(key) }));

// Symptoms. "loc" ones can take a body part: "sar mein dard" -> headache.
const SYMPTOMS = [
  { id: 'fever', en: 'fever', hi: 'बुखार', words: ['bukhar', 'bukhaar', 'bhukhar', 'taap', 'jwar', 'jvar', 'fever', 'temperature', 'बुखार', 'ज्वर', 'ताप'] },
  { id: 'cough', en: 'cough', hi: 'खांसी', words: ['khansi', 'khaansi', 'khasi', 'khaasi', 'cough', 'coughing', 'खांसी', 'खासी'] },
  { id: 'cold', en: 'cold, runny nose', hi: 'जुकाम', words: ['jukam', 'zukam', 'jukaam', 'zukaam', 'nazla', 'sardi', 'जुकाम', 'नजला', 'सर्दी'] },
  { id: 'pain', en: 'pain', hi: 'दर्द', loc: true, words: ['dard', 'dardh', 'pain', 'ache', 'aching', 'peeda', 'pida', 'दर्द', 'पीडा'] },
  { id: 'vomiting', en: 'vomiting', hi: 'उल्टी', words: ['ulti', 'ultee', 'ultiyan', 'vomit', 'vomiting', 'vomits', 'उल्टी', 'उलटी', 'उल्टियां'] },
  { id: 'nausea', en: 'nausea', hi: 'जी मिचलाना', words: ['matli', 'machli', 'michli', 'machlana', 'michlana', 'nausea', 'मतली', 'मिचली', 'मितली', 'मिचलाना'] },
  { id: 'uneasy', en: 'uneasiness', hi: 'घबराहट', words: ['ghabrahat', 'ghabrahat', 'घबराहट'] },
  { id: 'loose', en: 'loose motions', hi: 'दस्त', words: ['dast', 'diarrhoea', 'diarrhea', 'loose', 'दस्त'] },
  { id: 'breath', en: 'breathing difficulty', hi: 'सांस की तकलीफ', words: ['saans', 'sans', 'breathless', 'breathlessness', 'breathing', 'सांस'] },
  { id: 'dizzy', en: 'dizziness', hi: 'चक्कर', words: ['chakkar', 'chakar', 'dizzy', 'dizziness', 'giddiness', 'चक्कर'] },
  { id: 'weak', en: 'weakness, tiredness', hi: 'कमजोरी', words: ['kamzori', 'kamjori', 'kamzoori', 'weakness', 'weak', 'thakan', 'thakaan', 'fatigue', 'tired', 'कमजोरी', 'थकान'] },
  { id: 'burning', en: 'burning', hi: 'जलन', loc: true, words: ['jalan', 'burning', 'जलन'] },
  { id: 'itching', en: 'itching', hi: 'खुजली', loc: true, words: ['khujli', 'khujali', 'itching', 'itch', 'खुजली'] },
  { id: 'swelling', en: 'swelling', hi: 'सूजन', loc: true, words: ['sujan', 'soojan', 'sojan', 'swelling', 'swollen', 'सूजन'] },
  { id: 'rash', en: 'rash', hi: 'दाने', words: ['daane', 'dane', 'rash', 'chakatte', 'दाने', 'चकत्ते'] },
  { id: 'bleeding', en: 'bleeding', hi: 'खून आना', loc: true, words: ['khoon', 'khun', 'bleeding', 'खून'] },
  { id: 'injury', en: 'injury', hi: 'चोट', loc: true, words: ['chot', 'injury', 'injured', 'चोट'] },
  { id: 'constipation', en: 'constipation', hi: 'कब्ज', words: ['kabz', 'kabj', 'kabji', 'constipation', 'कब्ज'] },
  { id: 'sore', en: 'soreness', hi: 'खराश', loc: true, words: ['kharash', 'खराश'] },
  { id: 'headache', en: 'headache', hi: 'सिर दर्द', words: ['headache', 'sirdard', 'sardard', 'सिरदर्द', 'सरदर्द'] },
  { id: 'stomachache', en: 'stomach pain', hi: 'पेट दर्द', words: ['stomachache', 'bellyache'] },
  { id: 'backache', en: 'back pain', hi: 'कमर दर्द', words: ['backache'] },
  { id: 'toothache', en: 'tooth pain', hi: 'दांत दर्द', words: ['toothache'] },
].map((s) => ({ ...s, set: keySet(s.words) }));

// Body parts with the Hindi form used before "में" ("सिर में दर्द").
const BODY = [
  { id: 'head', en: 'head', hi: 'सिर', words: ['sar', 'sir', 'head', 'सर', 'सिर'] },
  { id: 'stomach', en: 'stomach', hi: 'पेट', words: ['pet', 'stomach', 'belly', 'abdomen', 'पेट'] },
  { id: 'chest', en: 'chest', hi: 'सीने', words: ['seena', 'seene', 'sina', 'sine', 'chhati', 'chati', 'chest', 'सीना', 'सीने', 'छाती'] },
  { id: 'lowerback', en: 'lower back', hi: 'कमर', words: ['kamar', 'waist', 'कमर'] },
  { id: 'back', en: 'back', hi: 'पीठ', words: ['peeth', 'pith', 'back', 'पीठ'] },
  { id: 'knee', en: 'knee', hi: 'घुटने', words: ['ghutna', 'ghutne', 'ghutnon', 'knee', 'knees', 'घुटना', 'घुटने', 'घुटनों'] },
  { id: 'leg', en: 'leg', hi: 'पैर', words: ['pair', 'pairon', 'taang', 'tang', 'leg', 'legs', 'foot', 'feet', 'पैर', 'पैरों', 'टांग'] },
  { id: 'hand', en: 'hand, arm', hi: 'हाथ', words: ['haath', 'hath', 'hand', 'arm', 'हाथ'] },
  { id: 'throat', en: 'throat', hi: 'गले', words: ['gala', 'gale', 'throat', 'गला', 'गले'] },
  { id: 'ear', en: 'ear', hi: 'कान', words: ['kaan', 'kan', 'ear', 'ears', 'कान'] },
  { id: 'eye', en: 'eye', hi: 'आंख', words: ['aankh', 'ankh', 'aankhon', 'eye', 'eyes', 'आंख', 'आंखों'] },
  { id: 'tooth', en: 'tooth', hi: 'दांत', words: ['daant', 'dant', 'daanton', 'tooth', 'teeth', 'दांत', 'दांतों'] },
  { id: 'neck', en: 'neck', hi: 'गर्दन', words: ['gardan', 'neck', 'गर्दन'] },
  { id: 'joints', en: 'joints', hi: 'जोड़ों', words: ['jodon', 'jodo', 'joints', 'joint', 'जोडों', 'जोड'] },
  { id: 'urine', en: 'urination', hi: 'पेशाब', words: ['peshab', 'pesab', 'urine', 'urination', 'पेशाब'] },
].map((b) => ({ ...b, set: keySet(b.words) }));
// Plain-English names for common pairs.
const PAIR_NAMES = {
  'head:pain': 'headache', 'stomach:pain': 'stomach pain', 'chest:pain': 'chest pain',
  'urine:burning': 'burning while passing urine', 'throat:sore': 'sore throat', 'lowerback:pain': 'lower back pain',
};

const CONDITIONS = [
  { id: 'diabetes', en: 'diabetes (sugar)', hi: 'शुगर', words: [['sugar'], ['shugar'], ['diabetes'], ['diabetic'], ['madhumeh'], ['शुगर'], ['डायबिटीज'], ['मधुमेह']] },
  { id: 'bp', en: 'high blood pressure', hi: 'बीपी', words: [['bp'], ['b', 'p'], ['blood', 'pressure'], ['hypertension'], ['बीपी'], ['ब्लड', 'प्रेशर'], ['रक्तचाप']] },
  { id: 'thyroid', en: 'thyroid', hi: 'थायराइड', words: [['thyroid'], ['thairoid'], ['थायराइड'], ['थाइराइड']] },
  { id: 'asthma', en: 'asthma', hi: 'दमा', words: [['asthma'], ['dama'], ['दमा']] },
  { id: 'tb', en: 'TB', hi: 'टीबी', words: [['tb'], ['t', 'b'], ['tibi'], ['tuberculosis'], ['टीबी']] },
  { id: 'pregnant', en: 'pregnant', hi: 'गर्भवती', words: [['pregnant'], ['garbhvati'], ['garbhavati'], ['गर्भवती'], ['pet', 'se', 'hun'], ['pet', 'se', 'hoon'], ['पेट', 'से', 'हूं'], ['pet', 'se', 'hai'], ['पेट', 'से', 'है']] },
  { id: 'heart', en: 'heart problem', hi: 'दिल की बीमारी', words: [['heart', 'problem'], ['heart', 'disease'], ['dil', 'ki', 'bimari'], ['dil', 'ki', 'beemari'], ['दिल', 'की', 'बीमारी'], ['heart', 'patient']] },
  { id: 'kidney', en: 'kidney problem', hi: 'गुर्दे की बीमारी', words: [['kidney'], ['gurde'], ['गुर्दे'], ['किडनी']] },
].map((c) => ({ ...c, seqs: c.words.map((w) => w.map(key)) }));
const MEDS = keySet(['dawai', 'dawa', 'davai', 'dava', 'goli', 'goliyan', 'medicine', 'medicines', 'tablet', 'tablets', 'insulin', 'दवाई', 'दवा', 'गोली', 'गोलियां', 'इंसुलिन']);
const NONE_SEQS = [['koi', 'bimari', 'nahi'], ['koi', 'beemari', 'nahi'], ['कोई', 'बीमारी', 'नहीं'], ['no', 'disease'], ['no', 'other', 'illness']].map((s) => s.map(key));

const NEG = exact(['nahi', 'nahin', 'nai', 'no', 'not', 'नहीं', 'नही', 'ना']);
const FEMALE = keySet(['aurat', 'mahila', 'stree', 'female', 'woman', 'lady', 'ladki', 'महिला', 'औरत', 'स्त्री', 'लड़की', 'लडकी']);
const MALE = keySet(['aadmi', 'purush', 'male', 'mard', 'ladka', 'आदमी', 'पुरुष', 'मर्द', 'लड़का', 'लडका']);
const FEM_VERB = exact(['ki', 'की', 'leti', 'karti', 'rehti', 'rahti', 'hoti', 'khati', 'khaati', 'aayi', 'aai', 'gayi', 'sakti', 'jaati', 'jati',
  'लेती', 'करती', 'रहती', 'होती', 'खाती', 'आई', 'आयी', 'गई', 'सकती', 'जाती']);
const MASC_VERB = exact(['ka', 'का', 'leta', 'karta', 'rehta', 'rahta', 'hota', 'khata', 'khaata', 'aaya', 'gaya', 'sakta', 'jaata', 'jata',
  'लेता', 'करता', 'रहता', 'होता', 'खाता', 'आया', 'गया', 'सकता', 'जाता']);
const FIRST_PERSON = exact(['hun', 'hu', 'hoon', 'hoo', 'हूं', 'हूँ', 'हू']);
const FEM_NAME = exact(['devi', 'kumari', 'bai', 'begum', 'bano', 'ben', 'देवी', 'कुमारी', 'बाई', 'बेगम', 'बानो']);
const MASC_NAME = exact(['kumar', 'lal', 'prasad', 'nath', 'कुमार', 'लाल', 'प्रसाद', 'नाथ']);
const RELATIONS = [
  { en: 'mother', hi: 'माँ', g: 'female', words: ['maa', 'ma', 'mummy', 'mata', 'mataji', 'amma', 'मां', 'माँ', 'माता', 'मम्मी'] },
  { en: 'father', hi: 'पिता', g: 'male', words: ['papa', 'pita', 'pitaji', 'babuji', 'abba', 'father', 'पापा', 'पिता', 'पिताजी'] },
  { en: 'wife', hi: 'पत्नी', g: 'female', words: ['patni', 'wife', 'biwi', 'पत्नी', 'बीवी'] },
  { en: 'husband', hi: 'पति', g: 'male', words: ['pati', 'husband', 'पति'] },
  { en: 'son', hi: 'बेटा', g: 'male', words: ['beta', 'son', 'बेटा', 'बेटे'] },
  { en: 'daughter', hi: 'बेटी', g: 'female', words: ['beti', 'daughter', 'बेटी'] },
  { en: 'grandmother', hi: 'दादी', g: 'female', words: ['dadi', 'nani', 'grandmother', 'दादी', 'नानी'] },
  { en: 'grandfather', hi: 'दादा', g: 'male', words: ['dada', 'nana', 'grandfather', 'दादा', 'नाना'] },
  { en: 'brother', hi: 'भाई', g: 'male', words: ['bhai', 'brother', 'भाई'] },
  { en: 'sister', hi: 'बहन', g: 'female', words: ['behen', 'bahan', 'behan', 'sister', 'बहन'] },
  { en: 'mother-in-law', hi: 'सास', g: 'female', words: ['saas', 'सास'] },
  { en: 'father-in-law', hi: 'ससुर', g: 'male', words: ['sasur', 'ससुर'] },
  { en: 'child', hi: 'बच्चा', g: null, words: ['bachcha', 'baccha', 'bacha', 'child', 'बच्चा', 'बच्चे'] },
].map((r) => ({ ...r, set: exact(r.words) }));
const POSSESSIVE = exact(['meri', 'mere', 'mera', 'hamari', 'hamare', 'hamara', 'my', 'our', 'मेरी', 'मेरे', 'मेरा', 'हमारी', 'हमारे', 'हमारा']);
const RELATION_AFTER = exact(['ko', 'ka', 'ki', 'ke', 'को', 'का', 'की', 'के']);
const THIRD_PERSON = exact(['inka', 'inki', 'inke', 'unka', 'unki', 'unke', 'patient', 'mareez', 'marij', 'इनका', 'इनकी', 'इनके', 'उनका', 'उनकी', 'मरीज']);
const MAIN = exact(['main', 'मैं', 'mai']);
const LIVE = exact(['rehte', 'rehti', 'rehta', 'rahte', 'rahti', 'rahta', 'रहते', 'रहती', 'रहता']);
const CAME = exact(['aaye', 'aayi', 'aaya', 'aai', 'aye', 'आए', 'आये', 'आई', 'आया']);

// Small words that end a name or a place.
const GRAMMAR = exact(['hai', 'hain', 'he', 'h', 'hun', 'hu', 'hoon', 'है', 'हैं', 'हूं', 'हूँ', 'se', 'से', 'ka', 'ki', 'ke', 'का', 'की', 'के',
  'mein', 'me', 'mai', 'में', 'aur', 'and', 'और', 'is', 'the', 'of', 'my', 'mera', 'meri', 'mere', 'मेरा', 'मेरी', 'मेरे', 'main', 'मैं',
  'ko', 'को', 'bhi', 'भी', 'ji', 'जी', 'number', 'नंबर', 'wala', 'wali', 'वाला', 'वाली', 'ho', 'हो', 'gaye', 'gayi', 'गए', 'raha', 'rahi', 'रहा', 'रही',
  'karna', 'karta', 'karti', 'करना', 'leti', 'leta', 'लेती', 'लेता', 'nahi', 'नहीं', 'hua', 'hui', 'हुआ', 'हुई', 'kuch', 'कुछ', 'sahab', 'साहब']);

// ---------- helpers ----------

function field(value, confidence, extra = {}) {
  return { value, confidence: Math.round(confidence * 100) / 100, ...extra };
}
const symptomOf = (t) => SYMPTOMS.find((s) => inSet(s.set, t));
const bodyOf = (t) => BODY.find((b) => inSet(b.set, t));
const unitOf = (t) => UNITS.find((u) => inSet(u.words, t));
const isNumberWord = (t) => isDigits(t) || smallNumber(t) !== null || ['dedh', 'dhai', 'डेढ', 'ढाई', 'sava', 'सवा', 'sadhe', 'साढे'].includes(key(t));
const isKeyword = (t) => Object.values(KW).some((s) => inSet(s, t));
const isVocab = (t) => isKeyword(t) || !!symptomOf(t) || !!bodyOf(t) || !!unitOf(t) || inSet(MEDS, t) || inSet(FEMALE, t) ||
  inSet(MALE, t) || inSet(CORRECTION, t) || RELATIONS.some((r) => inExact(r.set, t)) || CONDITIONS.some((c) => c.seqs.some((s) => s.length === 1 && s[0] === key(t)));
const ends = (t) => inExact(GRAMMAR, t) || isNumberWord(t) || isVocab(t);
const seqAt = (tokens, i, seq) => seq.every((k, j) => tokens[i + j] !== undefined && key(tokens[i + j]) === k);
function titleWords(words) {
  return words.map((w) => (isDeva(w) ? w : titleCase(w))).join(' ');
}

/** Words for a name or place, starting at i, until a grammar word, number or known vocabulary. */
function wordsAt(tokens, i, max = 4) {
  const out = [];
  let j = i;
  while (j < tokens.length && !out.length && inExact(GRAMMAR, tokens[j]) && !isNumberWord(tokens[j])) j++;
  for (; j < tokens.length && out.length < max; j++) {
    if (ends(tokens[j])) break;
    out.push(tokens[j]);
  }
  return { words: out, end: j };
}

function parseAgeAt(tokens, i) {
  let j = i;
  while (j < tokens.length && inExact(GRAMMAR, tokens[j]) && !isNumberWord(tokens[j])) j++;
  if (j >= tokens.length || !isNumberWord(tokens[j])) return null;
  const r = parseAmountAt(tokens, j);
  if (!r) return null;
  let end = r.end;
  if (inSet(YEAR, tokens[end])) end++;
  return { ...r, end };
}

function ageField(r) {
  let conf = 0.95;
  const extra = {};
  if (r.ambiguous) { conf = 0.6; extra.note = 'saat/saath'; }
  if (r.value > 110 || r.value < 0) conf = 0.4;
  return field(r.value, conf, extra);
}

function mobileField(d) {
  return field(d, /^[6-9]\d{9}$/.test(d) ? 0.95 : 0.45);
}

/** "3 days" / "1.5 months" */
function durationText(n, unit) {
  const en = `${n} ${unit.en}${n === 1 ? '' : 's'}`;
  return { en: `for ${en}`, hi: `${n} ${unit.hi} से`, short: en };
}

// ---------- the scan ----------

function scan(tokens, opts = {}) {
  const found = {};
  const used = new Set(); // token indexes claimed by a phrase
  const claim = (a, b) => { for (let k = a; k < b; k++) used.add(k); };
  let mode = opts.mode || null;

  // 1. Fields introduced by a keyword: name, age, mobile, area.
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const kw = Object.keys(KW).find((f) => inSet(KW[f], t));
    if (kw) {
      mode = kw;
      // "Rampur gaon se": the place came before the keyword.
      if (kw === 'area' && i > 0 && !ends(tokens[i - 1]) && !found.area) {
        const words = [tokens[i - 1]];
        if (i > 1 && !ends(tokens[i - 2]) && !used.has(i - 2) && !KW.name.has(key(tokens[i - 3] || ''))) words.unshift(tokens[i - 2]);
        found.area = field(titleWords(words), 0.85);
        claim(i - words.length, i + 1);
        mode = null;
      } else claim(i, i + 1);
      i++;
      continue;
    }
    if (mode && tokens.slice(i).every((x) => inExact(GRAMMAR, x) && !isNumberWord(x))) break; // value comes in the next chunk
    if (mode === 'name') {
      const r = wordsAt(tokens, i);
      mode = null;
      if (r.words.length) { found.name = field(titleWords(r.words), r.words.length <= 4 ? 0.9 : 0.5); claim(i, r.end); i = r.end; continue; }
    } else if (mode === 'age') {
      const r = parseAgeAt(tokens, i);
      mode = null;
      if (r) { found.age = ageField(r); claim(i, r.end); i = r.end; continue; }
    } else if (mode === 'mobile') {
      const r = parseDigitsAt(tokens, i);
      mode = null;
      if (r.digits) { found.mobile = mobileField(r.digits); claim(i, r.end); i = r.end; continue; }
    } else if (mode === 'area') {
      const r = wordsAt(tokens, i, 3);
      mode = null;
      if (r.words.length) { found.area = field(titleWords(r.words), 0.85); claim(i, r.end); i = r.end; continue; }
    }
    i++;
  }
  if (mode && !opts.noPending) found._pending = mode;

  // 2. "main Kamla Devi hun": a name without the word naam.
  if (!found.name) {
    const m = tokens.findIndex((t) => inExact(MAIN, t));
    if (m >= 0) {
      const r = wordsAt(tokens, m + 1, 3);
      if (r.words.length && inExact(FIRST_PERSON, tokens[r.end])) { found.name = field(titleWords(r.words), 0.85); claim(m, r.end + 1); }
    }
  }

  // 3. Conditions first, so "blood pressure" is not read as bleeding and "pet se hun" not as stomach.
  const conditions = [];
  const none = NONE_SEQS.some((seq) => tokens.some((_, k) => seqAt(tokens, k, seq)));
  for (let k = 0; k < tokens.length; k++) {
    if (used.has(k)) continue;
    for (const c of CONDITIONS) {
      const seq = c.seqs.find((s) => seqAt(tokens, k, s));
      if (!seq) continue;
      const near = tokens.slice(Math.max(0, k - 4), k + seq.length + 5);
      const meds = near.some((t) => inSet(MEDS, t));
      if (!conditions.some((x) => x.id === c.id)) conditions.push({ id: c.id, en: c.en, hi: c.hi, meds });
      claim(k, k + seq.length);
      break;
    }
  }
  if (conditions.length) found.conditions = field(conditions, 0.9);
  else if (none) found.conditions = field([{ id: 'none', en: 'none reported', hi: 'कोई बीमारी नहीं' }], 0.9);

  // 4. Durations: "teen din se", "do hafte se", "kal raat se", "for 3 days".
  const durations = [];
  for (let k = 0; k < tokens.length; k++) {
    if (used.has(k)) continue;
    const phrase = SINCE_PHRASES.find((p) => seqAt(tokens, k, p.keys));
    if (phrase) {
      durations.push({ en: phrase.en, hi: phrase.hi, short: phrase.en.replace(/^for /, ''), at: k });
      claim(k, k + phrase.keys.length);
      k += phrase.keys.length - 1;
      continue;
    }
    if (!isNumberWord(tokens[k])) continue;
    const r = parseAmountAt(tokens, k);
    if (!r) continue;
    const unit = unitOf(tokens[r.end]);
    if (!unit) continue;
    const after = tokens[r.end + 1];
    const before = tokens[k - 1];
    const isDuration = inExact(DUR_AFTER, after) || inExact(DUR_BEFORE, before);
    if (isDuration) {
      durations.push({ ...durationText(r.value, unit), at: k });
      claim(k, r.end + 2);
      k = r.end + 1;
    } else if (unit.en === 'year' && !found.age && !opts.noAge) {
      // "62 saal ki hun": years without "se" is the age.
      found.age = ageField(r);
      claim(k, r.end + 1);
      k = r.end;
    }
  }

  // 5. Symptoms, with a body part nearby ("sar mein dard", "dard ghutne mein").
  const symptoms = [];
  const symptomAt = [];
  for (let k = 0; k < tokens.length; k++) {
    if (used.has(k)) continue;
    const s = symptomOf(tokens[k]);
    if (!s) continue;
    if (s.id === 'loose' && !['motion', 'motions', 'मोशन'].includes(exactKey(tokens[k + 1] || ''))) continue;
    if (s.id === 'breath' && exactKey(tokens[k]) === 'breathing' && !tokens.slice(k + 1, k + 4).some((t) => /problem|difficult|trouble|dikkat|taklif/.test(t))) continue;
    let part = null;
    if (s.loc) {
      for (const d of [-1, -2, -3, 1, 2, 3]) {
        const b = bodyOf(tokens[k + d] || '');
        if (b && !used.has(k + d)) { part = b; claim(k + d, k + d + 1); break; }
      }
    }
    const negated = tokens.slice(k + 1, k + 3).some((t) => inExact(NEG, t));
    const id = part ? `${part.id}:${s.id}` : s.id;
    const en = part ? (PAIR_NAMES[id] || `${part.en} ${s.en}`) : s.en;
    const hi = part ? `${part.hi} में ${s.hi}` : s.hi;
    if (!symptoms.some((x) => x.id === id)) symptoms.push({ id, en, hi, ...(negated ? { negated: true } : {}) });
    symptomAt.push({ k, id });
    claim(k, k + 1);
  }
  // A body part said on its own ("aankh lal hai") is still worth showing the doctor.
  for (let k = 0; k < tokens.length; k++) {
    if (used.has(k)) continue;
    const b = bodyOf(tokens[k]);
    if (!b || b.id === 'back' || symptoms.some((x) => x.id.startsWith(`${b.id}:`))) continue;
    if (!symptoms.some((x) => x.id === b.id)) symptoms.push({ id: b.id, en: `${b.en} problem`, hi: `${b.hi} में तकलीफ` });
    symptomAt.push({ k, id: b.id });
  }
  if (symptoms.length) found.symptoms = field(symptoms, symptoms.some((s) => s.negated) ? 0.6 : 0.9);

  // Each duration belongs to the nearest symptom.
  if (durations.length) {
    const list = durations.map((d) => {
      // Hindi puts the duration first ("teen din se bukhar"), so prefer the next symptom
      // before the next duration; otherwise the nearest one ("bukhar teen din se").
      const nextDur = durations.find((x) => x.at > d.at)?.at ?? Infinity;
      const after = symptomAt.filter((x) => x.k > d.at && x.k < nextDur).sort((a, b) => a.k - b.k)[0];
      const near = after || symptomAt.slice().sort((a, b) => Math.abs(a.k - d.at) - Math.abs(b.k - d.at))[0];
      const sym = near && symptoms.find((s) => s.id === near.id);
      return { en: d.en, hi: d.hi, short: d.short, ...(sym && durations.length > 1 ? { of: sym.en, ofHi: sym.hi } : {}) };
    });
    found.since = field(list, 0.9);
  }

  // 6. Who is speaking, and the patient's gender.
  let relation = null;
  for (let k = 0; k < tokens.length; k++) {
    const r = RELATIONS.find((x) => inExact(x.set, tokens[k]));
    if (!r) continue;
    const prev = tokens[k - 1];
    const next = tokens[k + 1];
    // "meri maa ko bukhar hai": the patient is the speaker's mother.
    if (inExact(POSSESSIVE, prev) && !inExact(FIRST_PERSON, next)) { relation = { rel: r, speakerIs: null }; break; }
    // "main inki beti hun": the speaker is the patient's daughter.
    if (inExact(FIRST_PERSON, next)) { relation = { rel: r, speakerIs: r }; break; }
  }
  if (relation && !relation.speakerIs) {
    found.speaker = field({ who: 'family', en: `family member (patient is the speaker's ${relation.rel.en})`, hi: `परिवार वाले (मरीज़: ${relation.rel.hi})` }, 0.9);
    if (relation.rel.g) found.gender = field(relation.rel.g, 0.9, { source: 'relation' });
  } else if (relation) {
    found.speaker = field({ who: 'family', en: `family member (the patient's ${relation.rel.en})`, hi: `परिवार वाले (${relation.rel.hi})` }, 0.9);
  } else if (tokens.some((t) => inExact(THIRD_PERSON, t))) {
    found.speaker = field({ who: 'family', en: 'family member', hi: 'परिवार वाले' }, 0.8);
  }

  const fem = tokens.some((t) => inSet(FEMALE, t));
  const masc = tokens.some((t) => inSet(MALE, t));
  if (fem !== masc) found.gender = field(fem ? 'female' : 'male', 0.95);
  else if (conditions.some((c) => c.id === 'pregnant')) found.gender = field('female', 0.95);
  else if (!found.gender && !found.speaker && !opts.speakerIsFamily) {
    // Speaking about themselves: "dawai leti hun" is a woman speaking. A guess, so it is asked back.
    const f = tokens.some((t, k) => inExact(FEM_VERB, t) && inExact(FIRST_PERSON, tokens[k + 1]));
    const m = tokens.some((t, k) => inExact(MASC_VERB, t) && inExact(FIRST_PERSON, tokens[k + 1]));
    if (f !== m) found.gender = field(f ? 'female' : 'male', 0.7, { source: 'guess' });
  }
  if (found.name && !opts.genderKnown && (!found.gender || found.gender.source === 'guess')) {
    const byName = tokens.find((t) => inExact(FEM_NAME, t)) ? 'female' : tokens.find((t) => inExact(MASC_NAME, t)) ? 'male' : null;
    // Name and verb agree: still a guess, but a strong one.
    if (byName && found.gender?.value === byName) found.gender = field(byName, 0.85, { source: 'guess' });
    else if (byName && !found.gender) found.gender = field(byName, 0.7, { source: 'guess' });
  }

  // 7. A bare 10 digit mobile number with no keyword.
  if (!found.mobile) {
    const k = tokens.findIndex((t, n) => !used.has(n) && /^[6-9]\d{9}$/.test(t));
    if (k >= 0) found.mobile = field(tokens[k], 0.85);
  }
  return found;
}

// ---------- the patient's own words ----------

const LINK = exact(['aa', 'आ', 'rahe', 'रहे', 'aur', 'and', 'और', 'mein', 'me', 'में', 'se', 'से', 'ki', 'ka', 'ke', 'की', 'का', 'के', 'bhi', 'भी', 'hai', 'है',
  'hain', 'हैं', 'ho', 'हो', 'raha', 'rahi', 'रहा', 'रही', 'bahut', 'बहुत', 'tez', 'तेज', 'halka', 'हल्का', 'lal', 'लाल']);
const TAIL = exact(['phoolti', 'phulti', 'phoolta', 'फूलती', 'फूलता', 'aati', 'aata', 'आती', 'आता', 'aa', 'आ', 'hoti', 'होती', 'hai', 'hain', 'है', 'हैं', 'ho', 'हो', 'raha', 'rahi', 'rahe', 'रहा', 'रही', 'रहे', 'hua', 'हुआ', 'hui', 'हुई', 'gaya', 'gayi', 'गया', 'गई', 'lagta', 'lagti', 'लगता', 'लगती']);

/**
 * The complaint as the patient said it, word for word: the stretch of the sentence
 * that holds symptoms, body parts and "since when". Clusters far apart are joined with " ... ".
 */
export function complaintWords(text) {
  const raw = [...String(text || '').matchAll(/\S+/g)].map((m) => m[0]);
  const flags = raw.map((w, idx) => {
    const toks = tokenize(w);
    const first = (n) => tokenize(raw[n] || '')[0] || '';
    const durationUnit = (n) => unitOf(first(n)) && (inExact(DUR_AFTER, first(n + 1)) || inExact(DUR_BEFORE, first(n - 2)));
    return toks.some((t) => symptomOf(t) || bodyOf(t)) || (toks.some((t) => unitOf(t)) && durationUnit(idx)) ||
      (toks.some(isNumberWord) && durationUnit(idx + 1)) ||
      (SINCE_PHRASES.some((p) => toks.some((t) => key(t) === p.keys[0]) && tokenize(raw.slice(idx, idx + p.keys.length).join(' ')).every((t, n) => key(t) === p.keys[n])));
  });
  const clusters = [];
  let cur = null;
  let gap = 0;
  raw.forEach((w, idx) => {
    if (flags[idx]) {
      if (cur && gap <= 3) cur.end = idx;
      else { cur = { start: idx, end: idx }; clusters.push(cur); }
      gap = 0;
    } else if (cur) {
      gap += inExact(LINK, tokenize(w)[0] || '') ? 0 : 1;
    }
  });
  return clusters.map((c) => {
    let end = c.end;
    // Keep "nahi hai" after a symptom: "khansi nahi hai" cut to "khansi" would read as a cough.
    const tail = (w) => { const t = tokenize(w)[0] || ''; return inExact(TAIL, t) || inExact(NEG, t); };
    while (end + 1 < raw.length && tail(raw[end + 1])) end++;
    return raw.slice(c.start, end + 1).join(' ').replace(/[,.;।|]+$/, '');
  }).filter(Boolean).join(' ... ');
}

// ---------- public API ----------

export const OPD_FIELDS = ['name', 'age', 'gender', 'mobile', 'area', 'speaker', 'complaint', 'since', 'symptoms', 'conditions'];
const LIST_FIELDS = ['symptoms', 'since', 'conditions'];
const OPD_KEYWORD_FIELDS = { ...KW };

function mergeList(a = [], b = []) {
  const out = [...a];
  for (const x of b) {
    const i = out.findIndex((y) => (y.id && y.id === x.id) || (!y.id && y.en === x.en));
    if (i >= 0) out[i] = x; else out.push(x);
  }
  return out.filter((x, _, arr) => x.id !== 'none' || arr.length === 1);
}

/**
 * Parse one utterance into OPD fields and merge with what was already heard.
 * Lists (symptoms, durations, conditions) grow; the complaint text is appended.
 * @returns {{ fields, changed: string[], correction: string|null, pending: string|null }}
 */
export function parseOpd(text, prev = {}, opts = {}) {
  const tokens = tokenize(text);
  const ci = tokens.findIndex((t) => inSet(CORRECTION, t));
  let found = {};
  let correction = null;
  if (ci >= 0) {
    const window = [...tokens.slice(0, ci).reverse(), ...tokens.slice(ci + 1, ci + 3)];
    const named = window.map((t) => Object.keys(OPD_KEYWORD_FIELDS).find((f) => inSet(KW[f], t))).find(Boolean);
    if (named) {
      correction = named;
      let rest = tokens.slice(ci + 1);
      const kw = rest.findIndex((t) => inSet(KW[named], t));
      if (kw >= 0 && kw < 2) rest = rest.slice(kw + 1);
      const s = scan(rest, { mode: named, noPending: true, noAge: named !== 'age' });
      if (s[named]) found[named] = s[named];
    }
  } else {
    found = scan(tokens, { mode: opts.mode, speakerIsFamily: prev.speaker?.value?.who === 'family', genderKnown: prev.gender?.confidence >= 0.9 });
    const words = complaintWords(text);
    if (words) found.complaint = field(prev.complaint?.value ? `${prev.complaint.value} ... ${words}` : words, 0.9);
  }
  const pending = found._pending || null;
  delete found._pending;
  const fields = { ...prev };
  const changed = [];
  for (const [f, v] of Object.entries(found)) {
    if (f === 'gender' && prev.gender && prev.gender.confidence > v.confidence) continue; // a guess never beats what was said
    if (LIST_FIELDS.includes(f) && prev[f]?.value && !correction) {
      const merged = mergeList(prev[f].value, v.value);
      fields[f] = { ...v, value: merged, confidence: Math.min(v.confidence, merged.some((x) => x.negated) ? 0.6 : 1) };
    } else fields[f] = v;
    changed.push(f);
  }
  return { fields, changed, correction, pending };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function joinAnd(list) {
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** One plain-English line for the doctor, built only from what was said. */
export function opdSummary(fields, { conditions = true } = {}) {
  const parts = [];
  const all = fields.symptoms?.value || [];
  const sym = all.filter((s) => !s.negated).map((s) => s.en);
  const neg = all.filter((s) => s.negated && !s.denied).map((s) => s.en);
  const denied = all.filter((s) => s.denied).map((s) => s.en);
  const since = fields.since?.value || [];
  if (sym.length) {
    let line = cap(joinAnd(sym));
    if (since.length === 1) line += ` ${since[0].en}`;
    else if (since.length > 1) line += ` (${since.map((d) => (d.of ? `${d.of} ${d.en}` : d.en)).join('; ')})`;
    parts.push(`${line}.`);
  } else if (since.length) parts.push(`Complaint ${since[0].en}.`);
  if (denied.length) parts.push(`Says no ${joinAnd(denied)}.`);
  if (neg.length) parts.push(`Said "no" near: ${joinAnd(neg)}. Please ask.`);
  const cond = conditions ? (fields.conditions?.value || []) : [];
  if (cond.length && cond[0].id === 'none') parts.push('No known illness reported.');
  else if (cond.length) parts.push(`Known: ${joinAnd(cond.map((c) => (c.meds ? `${c.en}, on medicine` : c.en)))}.`);
  return parts.join(' ');
}
