import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseOpd, opdSummary, complaintWords } from '../public/opd.js';
import { toLatin } from '../public/translit.js';

const f = (text, prev) => parseOpd(text, prev).fields;
const ids = (field) => (field?.value || []).map((x) => x.id);
const ens = (field) => (field?.value || []).map((x) => x.en);

// Ten OPD sentences: five romanised Hinglish, five in Devanagari (what Chrome's hi-IN recogniser writes).
describe('OPD sentences, romanised Hinglish', () => {
  test('Kamla Devi: fever and headache, on diabetes medicine', () => {
    const r = f('mera naam Kamla Devi hai, umar baasath saal, teen din se bukhar hai aur sar mein dard, sugar ki dawai leti hun');
    assert.equal(r.name.value, 'Kamla Devi');
    assert.equal(r.age.value, 62);
    assert.equal(r.gender.value, 'female');
    assert.deepEqual(ens(r.symptoms), ['fever', 'headache']);
    assert.deepEqual(ens(r.since), ['for 3 days']);
    assert.deepEqual(ids(r.conditions), ['diabetes']);
    assert.equal(r.conditions.value[0].meds, true);
    assert.equal(r.complaint.value, 'teen din se bukhar hai aur sar mein dard');
    assert.equal(r.speaker, undefined);
  });

  test('son speaking for his mother: cough and breathlessness, on BP tablets', () => {
    const r = f('meri maa ka naam Shanti Devi hai, unki umar sattar saal hai, do hafte se khansi hai aur saans phoolti hai, BP ki goli khati hain, mobile 9876543210');
    assert.equal(r.name.value, 'Shanti Devi');
    assert.equal(r.age.value, 70);
    assert.equal(r.gender.value, 'female');
    assert.equal(r.speaker.value.who, 'family');
    assert.match(r.speaker.value.en, /mother/);
    assert.deepEqual(ens(r.symptoms), ['cough', 'breathing difficulty']);
    assert.deepEqual(ens(r.since), ['for 2 weeks']);
    assert.deepEqual(ids(r.conditions), ['bp']);
    assert.equal(r.mobile.value, '9876543210');
    assert.equal(r.complaint.value, 'do hafte se khansi hai aur saans phoolti hai');
  });

  test('stomach pain and vomiting since last night, village after the keyword', () => {
    const r = f('naam Ramesh Kumar, 45 saal, kal raat se pet mein dard aur ulti ho rahi hai, gaon Rampur');
    assert.equal(r.name.value, 'Ramesh Kumar');
    assert.equal(r.age.value, 45);
    assert.equal(r.area.value, 'Rampur');
    assert.deepEqual(ens(r.symptoms), ['stomach pain', 'vomiting']);
    assert.deepEqual(ens(r.since), ['since last night']);
    assert.equal(r.complaint.value, 'kal raat se pet mein dard aur ulti ho rahi hai');
  });

  test('pregnant woman: dizziness and weakness, "pet se hun" is not a stomach complaint', () => {
    const r = f('main Sunita hun, 28 saal ki hun, pet se hun, paanch din se chakkar aa rahe hain aur kamzori hai');
    assert.equal(r.name.value, 'Sunita');
    assert.equal(r.age.value, 28);
    assert.equal(r.gender.value, 'female');
    assert.deepEqual(ids(r.conditions), ['pregnant']);
    assert.deepEqual(ids(r.symptoms), ['dizzy', 'weak']);
    assert.deepEqual(ens(r.since), ['for 5 days']);
  });

  test('parent speaking for a child, "khansi nahi hai" is flagged, not tagged as cough', () => {
    const r = f('mera beta hai, naam Aman, umar 8 saal, kal se tez bukhar hai, khansi nahi hai');
    assert.equal(r.name.value, 'Aman');
    assert.equal(r.age.value, 8);
    assert.equal(r.gender.value, 'male');
    assert.equal(r.speaker.value.who, 'family');
    assert.deepEqual(ens(r.since), ['since yesterday']);
    const cough = r.symptoms.value.find((s) => s.id === 'cough');
    assert.equal(cough.negated, true);
    assert.ok(r.symptoms.confidence < 0.8, 'a "nahi" near a symptom must be asked, not guessed');
  });
});

describe('OPD sentences, Devanagari', () => {
  test('कमला देवी: बुखार और सिर दर्द, शुगर की दवाई', () => {
    const r = f('मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं');
    assert.equal(r.name.value, 'कमला देवी');
    assert.equal(r.age.value, 62);
    assert.equal(r.gender.value, 'female');
    assert.deepEqual(ens(r.symptoms), ['fever', 'headache']);
    assert.deepEqual(ens(r.since), ['for 3 days']);
    assert.equal(r.conditions.value[0].id, 'diabetes');
    assert.equal(r.complaint.value, 'तीन दिन से बुखार है और सिर में दर्द');
  });

  test('माँ के लिए: दो हफ्ते से खांसी, बीपी की दवा', () => {
    const r = f('मेरी माँ का नाम शांति देवी है, उम्र सत्तर साल, दो हफ्ते से खांसी है, बीपी की दवा खाती हैं');
    assert.equal(r.name.value, 'शांति देवी');
    assert.equal(r.age.value, 70);
    assert.equal(r.speaker.value.who, 'family');
    assert.deepEqual(ens(r.symptoms), ['cough']);
    assert.deepEqual(ens(r.since), ['for 2 weeks']);
    assert.deepEqual(ids(r.conditions), ['bp']);
    assert.equal(r.conditions.value[0].meds, true);
  });

  test('कल रात से पेट दर्द और उल्टी, गांव रामपुर', () => {
    const r = f('नाम रमेश कुमार, उम्र 45 साल, कल रात से पेट में दर्द और उल्टी हो रही है, गांव रामपुर');
    assert.equal(r.name.value, 'रमेश कुमार');
    assert.equal(r.age.value, 45);
    assert.equal(r.area.value, 'रामपुर');
    assert.deepEqual(ens(r.symptoms), ['stomach pain', 'vomiting']);
    assert.deepEqual(ens(r.since), ['since last night']);
  });

  test('एक महीने से घुटने में दर्द और सूजन, कोई बीमारी नहीं', () => {
    const r = f('मैं सुनीता हूं, 28 साल की हूं, एक महीने से घुटने में दर्द है और सूजन भी है, कोई बीमारी नहीं');
    assert.equal(r.name.value, 'सुनीता');
    assert.equal(r.age.value, 28);
    assert.equal(r.gender.value, 'female');
    assert.deepEqual(ens(r.symptoms), ['knee pain', 'swelling']);
    assert.deepEqual(ens(r.since), ['for 1 month']);
    assert.deepEqual(ids(r.conditions), ['none']);
  });

  test('पिताजी के लिए: पेशाब में जलन, शुगर और बीपी दोनों', () => {
    const r = f('मेरे पिताजी का नाम मोहन लाल है, उम्र पचहत्तर साल, चार दिन से पेशाब में जलन है, शुगर और बीपी दोनों हैं, मोबाइल 9123456789');
    assert.equal(r.name.value, 'मोहन लाल');
    assert.equal(r.age.value, 75);
    assert.equal(r.gender.value, 'male');
    assert.deepEqual(ens(r.symptoms), ['burning while passing urine']);
    assert.deepEqual(ids(r.conditions), ['diabetes', 'bp']);
    assert.equal(r.mobile.value, '9123456789');
  });
});

describe('OPD details', () => {
  test('durations: hafte, mahine, dedh, for N days', () => {
    assert.deepEqual(ens(f('do hafte se khansi').since), ['for 2 weeks']);
    assert.deepEqual(ens(f('dedh mahine se kamar mein dard').since), ['for 1.5 months']);
    assert.deepEqual(ens(f('fever for three days').since), ['for 3 days']);
    assert.deepEqual(ens(f('subah se ulti ho rahi hai').since), ['since this morning']);
  });
  test('two durations attach to their own symptoms', () => {
    const r = f('teen din se bukhar hai aur do din se khansi');
    assert.deepEqual(r.since.value.map((d) => `${d.of}: ${d.short}`), ['fever: 3 days', 'cough: 2 days']);
  });
  test('"do saal se" is a duration, "do saal ka" is an age', () => {
    assert.equal(f('do saal se khansi hai').age, undefined);
    assert.equal(f('beta do saal ka hai, bukhar hai').age.value, 2);
  });
  test('"blood pressure" is a known illness, not bleeding', () => {
    const r = f('blood pressure ki dawai chal rahi hai');
    assert.deepEqual(ids(r.conditions), ['bp']);
    assert.equal(r.symptoms, undefined);
  });
  test('romanised saat / saath age is flagged', () => {
    assert.ok(f('umar saath saal').age.confidence < 0.8);
  });
  test('a pause after "umar" hands the age to the next chunk', () => {
    const a = parseOpd('mera naam Kamla Devi, umar', {});
    assert.equal(a.pending, 'age');
    const b = parseOpd('baasath', a.fields, { mode: a.pending });
    assert.equal(b.fields.age.value, 62);
  });
  test('correction: umar galat hai, saath saal', () => {
    const base = f('naam Kamla Devi, umar 62 saal, bukhar hai');
    const r = parseOpd('umar galat hai, saath saal', base);
    assert.equal(r.correction, 'age');
    assert.deepEqual(r.changed, ['age']);
    assert.equal(r.fields.age.value, 60);
    assert.equal(r.fields.name.value, 'Kamla Devi');
  });
  test('a second utterance adds symptoms and words instead of replacing them', () => {
    const first = f('teen din se bukhar hai');
    const second = f('aur khansi bhi hai', first);
    assert.deepEqual(ids(second.symptoms), ['fever', 'cough']);
    assert.match(second.complaint.value, /bukhar.*\.\.\..*khansi/);
  });
  test('a symptom with no body part nearby stays plain', () => {
    assert.deepEqual(ens(f('bahut kamzori aur chakkar').symptoms), ['weakness, tiredness', 'dizziness']);
  });
  test('the summary for the doctor uses only what was said', () => {
    const r = f('mera naam Kamla Devi hai, teen din se bukhar hai aur sar mein dard, sugar ki dawai leti hun');
    assert.equal(opdSummary(r), 'Fever and headache for 3 days. Known: diabetes (sugar), on medicine.');
    assert.equal(opdSummary(r, { conditions: false }), 'Fever and headache for 3 days.');
  });
  test('complaint words skip the name and age', () => {
    assert.equal(complaintWords('naam Ramesh, umar 45 saal, do din se khansi hai'), 'do din se khansi hai');
  });
});

describe('the patient\'s own words keep "nahi"', () => {
  test('Devanagari: ... खांसी नहीं है', () => {
    const r = f('मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं, खांसी नहीं है');
    assert.equal(r.complaint.value, 'तीन दिन से बुखार है और सिर में दर्द ... खांसी नहीं है');
    assert.equal(r.symptoms.value.find((s) => s.id === 'cough').negated, true);
  });
  test('romanised: ... khansi nahi hai', () => {
    const r = f('mera naam Kamla Devi hai, umar baasath saal, teen din se bukhar hai aur sar mein dard, sugar ki dawai leti hun, khansi nahi hai');
    assert.equal(r.complaint.value, 'teen din se bukhar hai aur sar mein dard ... khansi nahi hai');
  });
  test('"bukhar nahin" with nothing after it keeps the nahin', () => {
    assert.equal(complaintWords('do din se khansi hai, bukhar nahin'), 'do din se khansi hai, bukhar nahin');
  });
});

describe('Devanagari names in English letters for the doctor', () => {
  const cases = [['कमला देवी', 'Kamla Devi'], ['रमेश कुमार', 'Ramesh Kumar'], ['सुनीता', 'Sunita'], ['रामपुर', 'Rampur'],
    ['मोहन लाल', 'Mohan Lal'], ['अंजलि', 'Anjali'], ['कमल', 'Kamal'], ['Ramesh', 'Ramesh']];
  for (const [hi, en] of cases) test(`${hi} -> ${en}`, () => assert.equal(toLatin(hi), en));
});
