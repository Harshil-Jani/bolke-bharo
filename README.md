# Bolke Bharo (बोलके भरो)

**Try it live:** https://bolke-bharo.harshiljani2002.workers.dev (open in Chrome, allow the mic)

Any paper form, filled by speaking. The patient says who they are and what is wrong, in Hindi,
English or Hinglish. The app reads it back, asks out loud about anything it is not sure of, and
the doctor gets a clean OPD card in English with the patient's own words printed beside it.
The same engine fills a bank deposit or withdrawal slip, as the second form.

```text
"मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं"
```

becomes a card that says **Kamla Devi (कमला देवी), 62 years / Female. Fever and headache for 3 days.
Known: diabetes (sugar), on medicine.** Next to it, in the patient's own words:
*"तीन दिन से बुखार है और सिर में दर्द"*.

![OPD card on a phone](docs/screenshots/opd-card-390.png)

## Who it is for

People who find forms hard: elderly patients, people who read Hindi better than English, people
with low literacy or poor eyesight. At a district hospital OPD the clerk asks questions out loud
and types, then the doctor asks the same questions again. Here the patient only ever speaks and
listens. They never have to read or write.

**Assisted mode, the real way it gets used.** A family member, an Arogya Mitra or a help-desk
volunteer holds an Android phone and taps the mic. The patient speaks. The phone reads it back in
Hindi, asks "उम्र साठ साल सुनी। सात या साठ?" where it is unsure, the patient says "haan" or
corrects it, and the card is shown at the counter and to the doctor. The "Who is speaking?"
switch records whether the patient or a family member gave the information.

**How it reaches people:** a QR code poster in the OPD registration queue. People already stand
there for a while with a phone in hand. Scan, speak, show the card. No install, no account.
A bank counter can use `?form=bank` in the QR link to open the bank slip directly.

**What it never does:** diagnose, triage or suggest medicine. It records what was said, tags the
symptom words it recognised in simple English, and always shows the patient's own words beside
them. There is no "urgent" flag: a missed case would be worse than no flag. The card footer says this.

The UI shows Hindi and English together, is built for a phone first (390 px), uses big tap
targets and AA contrast, and works with the typing box when speech is not available.

## Run it

```bash
docker compose up --build
```

Open http://localhost:3000 in **Chrome** (or Edge). That is all. No keys, no `.env`, no install.

Without Docker (Node 20 or newer, no dependencies):

```bash
npm start          # serves on http://localhost:3000
npm test           # parser, OPD and voice tests (node --test)
```

The microphone works on `localhost` or on HTTPS. If you open the app from a phone over your
LAN IP (plain http), Chrome blocks the mic; typing still works. The live link above is HTTPS.

## How it works

1. **Pick a form**: hospital OPD card (default) or bank slip. Then say who is speaking
   (the patient or a family member), or deposit / withdrawal for the slip.
2. **Tap the mic and talk.** The browser's Web Speech API (`SpeechRecognition`, `hi-IN` or `en-IN`,
   switchable at the top) turns speech into text. Interim results fill the form live as you talk.
   If you pause after "umar" or "account number", the next thing you say goes into that field.
3. **Local parsers, no AI, no network:**
   - **OPD** (`public/opd.js`): name, age ("umar baasath saal", "62 saal ki hun"), gender
     (said, or from a relation like "meri maa", or guessed from "leti hun" and then asked), mobile,
     village or area ("gaon Rampur", "Rampur gaon se"), who is speaking ("meri maa ka naam...",
     "mera beta hai"), **since when** ("teen din se", "do hafte se", "dedh mahine se", "kal raat se",
     "subah se", "for three days"), **symptoms** from a small two-script dictionary (about 23 symptoms
     and 15 body parts: "sar mein dard" becomes headache, "pet mein dard" stomach pain, "peshab mein
     jalan" burning while passing urine) and **known illness** ("sugar hai", "BP ki goli", "thyroid",
     "pet se hun" for pregnant, "koi bimari nahi"), with "on medicine" when dawai or goli is said
     nearby. The complaint is kept **word for word** as spoken, Hindi or Hinglish.
   - **Bank slip** (`public/parser.js`): amounts from Indian number words (pachas hazaar, dedh lakh,
     dhai sau, sava lakh, paune do lakh, Devanagari, ₹50,000), account and mobile numbers from spoken
     digits ("double five", नौ आठ सात), name, IFSC, date and deposit or withdraw intent.
4. **Doubts are highlighted and spoken.** Amber fields carry a reason: "saat (7) or saath (60)?"
   heard in romanised Hindi, a 9 digit mobile, a gender that was only guessed, or "khansi nahi hai"
   (a "no" near a symptom is never silently turned into a tag either way).
5. **Read back, then one question per doubt** (`public/voice.js`): the app reads the card aloud in the
   chosen language, then asks each doubt and waits: "रकम साठ हज़ार सुनी। सात या साठ? हाँ या नहीं
   बताइए।" Haan keeps it, nahi asks for the right value (or flips a guessed gender), and answering with
   the value itself ("saat hazaar") fixes it directly. Then "क्या सब सही है?" and haan makes the card.
6. **Fix one field by voice** at any time: "umar galat hai, saath saal", "amount galat hai, saath hazaar".
   You can also type into any box.
7. **Printable output**: the OPD card (English summary and tags for the doctor, the patient's own words
   beside it, Devanagari names also written in English letters, blank lines for the doctor's notes) or
   the bank slip. Print it or save it as PDF from the browser.

The text box ("or type it here") goes through exactly the same parser and the same questions, for
browsers without speech input, denied mic permission, and noisy rooms.

## What it depends on, and what happens if that breaks

| Dependency | Cost today | If it gets costly or stops working |
|---|---|---|
| Chrome's Web Speech API for speech to text | Free, no key | It runs on Google's servers, not on the device, so audio leaves the browser and it does not work offline. If Google limits it or the network fails, the app shows a clear message and the typing box keeps working. The parsers only take text, so a self-hosted engine (for example Whisper or an Indic model such as IndicConformer) can be dropped in behind the same `applyText()` call. Hindi on Android Chrome should be checked on a real device before relying on it. |
| Browser `speechSynthesis` for read-back and questions | Free, uses the voices the browser offers (some Chrome voices are network voices) | If a Hindi voice is missing, the browser falls back to its default voice. Every question is also shown on screen. |
| Optional LLM fallback (`OPENAI_API_KEY`) | Paid per call, only if you set a key | Bank slip only, off by default. Without a key the UI says "Local parser in use. AI help is off (key not set)." and hides the AI button. If the key is set but the API fails or times out (15 s), the app says so and keeps the local result. The OPD card never uses AI. |
| Google Fonts (Roboto, Noto Sans Devanagari) | Free | Offline, the browser falls back to system fonts. |

The core of the product, understanding what was said, is local rules. It costs nothing to run,
works offline once it has text, and keeps health details and account numbers off any AI service.

### Optional AI help

```bash
cp .env.example .env    # then put your key in OPENAI_API_KEY
docker compose up --build
```

The key stays on the server. The browser only calls `/api/parse-llm`, and AI-filled values are
always marked "please check".

## Project layout

```
server.js               tiny Node server (built-ins only) + /api/status + /api/parse-llm
worker.js               Cloudflare Worker for the live demo: serves public/, answers /api/status (AI off)
public/parser.js        number words, digits and the bank slip parser
public/opd.js           OPD parser: symptoms, durations, known illness, who is speaking, own words
public/voice.js         read-back text and the spoken doubt questions
public/translit.js      Devanagari names to English letters for the doctor
public/forms.js         form registry: fields, display, printable OPD card and bank slip
public/app.js           UI: speech, live fill, questions, corrections, output
public/index.html       page markup
public/styles.css       design tokens and styles, including print styles
test/                   parser, OPD and voice tests with real Hinglish and Devanagari sentences
scripts/screenshot.mjs  headless screenshots (needs `npm install` for Playwright)
scripts/voice-flow.mjs  headless check of the spoken questions, with fake speech in and out
```

## Screenshots

| | Phone (390 px) | Desktop (1440 px) |
|---|---|---|
| Start | [main-390](docs/screenshots/main-390.png) | [main-1440](docs/screenshots/main-1440.png) |
| OPD form after speaking | [opd-filled-390](docs/screenshots/opd-filled-390.png) | [opd-filled-1440](docs/screenshots/opd-filled-1440.png) |
| OPD card | [opd-card-390](docs/screenshots/opd-card-390.png) | [opd-card-1440](docs/screenshots/opd-card-1440.png) |
| OPD print view | | [opd-print-preview](docs/screenshots/opd-print-preview.png) |
| Bank slip after speaking and one correction | [filled-390](docs/screenshots/filled-390.png) | [filled-1440](docs/screenshots/filled-1440.png) |
| Bank slip | [slip-390](docs/screenshots/slip-390.png) | [slip-1440](docs/screenshots/slip-1440.png) |
| Bank print view | | [print-preview](docs/screenshots/print-preview.png) |

The "after speaking" shots were made by typing the sentence into the text box, which runs the
same parser as the microphone. Headless browsers cannot use a real mic. `scripts/voice-flow.mjs`
checks the spoken questions with a fake recogniser and a fake voice; it proves the app logic,
not the quality of Chrome's speech engines.

## Limits, honestly

- Speech recognition quality depends on Chrome's recogniser. Symptom words that Chrome mishears
  will not be tagged; the patient's own words are still shown, so the doctor sees what was heard.
- The symptom dictionary is small on purpose (common OPD complaints). Anything outside it stays in
  the patient's words without an English tag.
- Gender from "leti hun" or a name like "Devi" is only a guess, marked amber and asked aloud.
- Devanagari names are written in English letters by simple rules; unusual names may be spelled
  oddly, which is why the Devanagari is printed next to them.
- The OPD card and slip are generic and not issued by any hospital or bank.
- Firefox and Safari have little or no `SpeechRecognition` support. The app says so and the
  typing box still works.
- Nothing is stored on the server. The optional AI call sends the sentence to the configured provider.

## License

MIT
