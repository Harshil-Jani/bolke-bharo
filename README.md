# Bolke Bharo (बोलके भरो)

**Try it live:** https://bolke-bharo.harshiljani2002.workers.dev (open in Chrome, allow the mic)

Speak, and your bank slip fills itself. Say what you want in Hindi, English or Hinglish
(for example "pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar")
and a cash deposit or withdrawal slip fills in front of you, reads itself back, and prints.

![Main screen on a phone](docs/screenshots/main-390.png)

## Who it is for

People who find bank forms hard: elderly customers, people who read Hindi better than English,
people with low literacy or poor eyesight, and anyone standing at a branch counter asking a
stranger to fill their slip. They can say it the way they would say it to a person.

The UI shows Hindi and English together, uses big buttons (56 to 168 px), high contrast colours,
and works on a phone first.

## Run it

```bash
docker compose up --build
```

Open http://localhost:3000 in **Chrome** (or Edge). That is all. No keys, no `.env`, no install.

Without Docker (Node 20 or newer, no dependencies):

```bash
npm start          # serves on http://localhost:3000
npm test           # parser unit tests (node --test)
```

The microphone works on `localhost` or on HTTPS. If you open the app from a phone over your
LAN IP (plain http), Chrome blocks the mic; typing still works.

## How it works

1. **Pick a slip**: cash deposit or cash withdrawal. Saying "jama" or "nikalna" also switches it.
2. **Tap the mic and talk.** The browser's Web Speech API (`SpeechRecognition`, `hi-IN` or `en-IN`,
   switchable at the top) turns speech into text. Interim results fill the form live as you talk.
3. **A local parser** (`public/parser.js`, no AI, no network) pulls out the fields:
   - **Amount** from Indian number words: pachas hazaar, dedh lakh, dhai sau, sava lakh,
     paune do lakh, sadhe teen hazaar, ek lakh aur bees hazaar, English (fifty thousand,
     one lakh twenty thousand), Devanagari (पचास हज़ार, डेढ़ लाख) and digits (₹50,000, ५०,०००).
     Hindi 1 to 99 is covered in both scripts with common spelling variants.
   - **Account and mobile numbers** from spoken digits: "1 2 3 4", "double five", "triple seven",
     Hindi digit words (nau aath saat, नौ आठ सात), and Devanagari numerals.
   - **Name**, **IFSC** (also spelled letter by letter), **date** (aaj, 5 december, 27/11/2026)
     and **deposit or withdraw** intent.
4. **Low-confidence fields are highlighted** in amber with a reason: a 4 digit account number,
   a 9 digit mobile, a malformed IFSC, or "saat (7) or saath (60)?" when that pair was heard in
   romanised Hindi, which speech engines confuse.
5. **Fix one field by voice**: "amount galat hai, saath hazaar" or "naam galat hai, Suresh Kumar"
   changes only that field. You can also type into any box.
   If you pause after "account number", the next thing you say goes into that field.
6. **Read back and confirm**: the app reads the slip aloud with `speechSynthesis` in the chosen
   language (account and mobile numbers digit by digit), then listens for haan / nahi.
7. **Printable slip**: a generic slip with the account number in boxes, amount in figures and
   in words (English and Hindi), a denomination table for deposits, and signature lines.
   Print it or save it as PDF from the browser.

There is also a text box ("or type it here") that goes through the exact same parser, for
browsers without speech input, for denied mic permission, and for demos in a noisy room.

## What it depends on, and what happens if that breaks

| Dependency | Cost today | If it gets costly or stops working |
|---|---|---|
| Chrome's Web Speech API for speech to text | Free, no key | It runs on Google's servers, not on the device, so audio leaves the browser. If Google limits it or the network fails, the app shows a clear message and the typing box keeps working. The parser does not care where the text came from, so a self-hosted engine (for example Whisper or an Indic model such as IndicConformer) can be dropped in behind the same `applyText()` call. |
| Browser `speechSynthesis` for read-back | Free, uses the voices the browser offers (some Chrome voices are network voices) | If a Hindi voice is missing, the browser falls back to its default voice. The slip still shows everything on screen. |
| Optional LLM fallback (`OPENAI_API_KEY`) | Paid per call, only if you set a key | Off by default. Without a key the UI shows "Local parser in use. AI help is off (key not set)." and hides the AI button. If the key is set but the API fails or times out (15 s), the app says so and keeps the local result. Any OpenAI-compatible endpoint works via `OPENAI_BASE_URL`. |
| Google Fonts (Roboto, Noto Sans Devanagari) | Free | Offline, the browser falls back to system fonts. |

The core of the product, understanding what was said, is the local parser. It costs nothing to
run, works offline once it has text, and keeps account numbers off any AI service.

### Optional AI help

```bash
cp .env.example .env    # then put your key in OPENAI_API_KEY
docker compose up --build
```

The key stays on the server. The browser only calls `/api/parse-llm`, and AI-filled values are
always marked "please check".

## Project layout

```
server.js            tiny Node server (built-ins only) + /api/status + /api/parse-llm
public/parser.js     the parser: Hindi / English / Hinglish to fields (shared by browser and tests)
public/app.js        UI: speech, live fill, corrections, read-back, slip
public/index.html    page markup
public/styles.css    design tokens and styles, including print styles for the slip
test/parser.test.js  parser tests with real Hinglish and Devanagari phrasings
scripts/screenshot.mjs  headless screenshots (needs `npm install` for Playwright)
```

## Screenshots

| | Phone (390 px) | Desktop (1440 px) |
|---|---|---|
| Start | [main-390](docs/screenshots/main-390.png) | [main-1440](docs/screenshots/main-1440.png) |
| After speaking and one correction | [filled-390](docs/screenshots/filled-390.png) | [filled-1440](docs/screenshots/filled-1440.png) |
| Printable slip | [slip-390](docs/screenshots/slip-390.png) | [slip-1440](docs/screenshots/slip-1440.png) |
| Print view (what the printer gets) | | [print-preview](docs/screenshots/print-preview.png) |

The "after speaking" shots were made by typing the sentence into the text box, which runs the
same parser as the microphone. Headless browsers cannot use a real mic.

## Limits, honestly

- Speech recognition quality depends on Chrome's recogniser. Names in particular may come back
  in Devanagari when the language is set to Hindi; the slip prints them as heard.
- Only one form family (cash deposit / withdrawal). NEFT and account opening are not built yet.
- The slip is generic and not issued by any bank. Branches may ask for their own printed form;
  the filled slip then works as a ready reference to copy from.
- Firefox and Safari have little or no `SpeechRecognition` support. The app says so and the
  typing box still works.
- Nothing is stored on the server. The optional AI call sends the sentence to the configured provider.

## License

MIT
