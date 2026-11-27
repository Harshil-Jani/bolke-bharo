// Devanagari to plain English letters, for names and places on the doctor's card.
// "कमला देवी" -> "Kamla Devi", "रामपुर" -> "Rampur". Rule based: it drops the
// silent "a" at word end and between a vowel-consonant and consonant-vowel,
// which is how most Hindi names are spoken. Not perfect, so the card always
// shows the Devanagari too.

const CONS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
};
// With a nukta dot under them.
const NUKTA = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f', 'य': 'y' };
const VOWELS = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
const MATRAS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o' };
const VIRAMA = '्';
const NUKTA_SIGN = '़';

/** Split one Devanagari word into units: { c: consonant letters, v: vowel letters, schwa: inherent a? } */
function units(word) {
  const chars = [...word.normalize('NFD')];
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (CONS[ch]) {
      let c = CONS[ch];
      if (chars[i + 1] === NUKTA_SIGN) { c = NUKTA[ch] || c; i++; }
      const u = { c, v: 'a', schwa: true };
      const next = chars[i + 1];
      if (next === VIRAMA) { u.v = ''; u.schwa = false; i++; }
      else if (MATRAS[next]) { u.v = MATRAS[next]; u.schwa = false; i++; }
      out.push(u);
    } else if (VOWELS[ch]) {
      out.push({ c: '', v: VOWELS[ch], schwa: false });
    } else if (ch === 'ं' || ch === 'ँ') {
      if (out.length) out[out.length - 1].nasal = true;
    } else if (ch === 'ः') {
      if (out.length) out[out.length - 1].v += 'h';
    } else if (/[a-z0-9]/i.test(ch)) {
      out.push({ c: ch, v: '', schwa: false });
    }
  }
  return out;
}

function wordToLatin(word) {
  const u = units(word);
  if (!u.length) return '';
  // Silent final a: "रमेश" -> Ramesh. Keep it for one-letter words.
  const last = u[u.length - 1];
  if (u.length > 1 && last.schwa && !last.nasal) last.v = '';
  // Silent medial a between vowel+consonant and consonant+vowel: "कमला" -> Kamla.
  for (let i = 1; i < u.length - 1; i++) {
    const prev = u[i - 1];
    const next = u[i + 1];
    if (u[i].schwa && !u[i].nasal && prev.v && !prev.nasal && next.c && next.v) u[i].v = '';
  }
  const s = u.map((x) => x.c + x.v + (x.nasal ? 'n' : '')).join('');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Transliterate a phrase. Latin words pass through with title case. */
export function toLatin(text) {
  return String(text || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/[ऀ-ॿ]/.test(w) ? wordToLatin(w) : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

export const hasDevanagari = (s) => /[ऀ-ॿ]/.test(String(s || ''));
