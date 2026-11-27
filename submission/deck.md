# Bolke Bharo (बोलके भरो) deck

Scaler x Wispr Flow hackathon, Round 2. Harshil Jani.
Track: Healthcare access.

---

## Slide 1. Bolke Bharo

**Say what is wrong, in your own language. The doctor gets a clear card.**

Bolke Bharo fills a paper form by speaking. At a hospital OPD the patient says who they are and what is wrong, in Hindi, English or Hinglish. The phone reads it back, asks out loud about anything it is not sure of, and the doctor gets an English card with the patient's own words printed beside it.

Track: **Healthcare access.** The person who struggles most at the OPD counter is the one who cannot read the form, and here they only ever speak and listen.

---

## Slide 2. The problem

**At the OPD, the patient's own words get lost.**

Kamla Devi is 62 (an illustrative scene and person, not a real patient). She has come from her village to the district hospital with her son. She reads very little.

- At registration, a clerk asks her questions out loud and types the answers.
- Then the doctor asks the same questions again.
- What is wrong with her is said out loud, never written in her words. Whatever reaches the doctor has passed through someone else's ears and spelling.
- People who read Hindi better than English, older patients and people with weak eyesight cannot check what was written about them.

---

## Slide 3. The solution

**She speaks. She listens. She says haan.**

1. **Her son holds his Android phone and taps the mic.** No install, no account.
2. **She speaks Hindi.** "मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं". Name, age, symptoms, since when and known illness fill in live.
3. **The phone reads it back in Hindi.** "नाम, कमला देवी। उम्र, 62 साल। महिला। तकलीफ, बुखार, सिर में दर्द, 3 दिन से।"
4. **It asks about every doubt, out loud.** If it heard "khansi nahi hai", it asks "क्या खांसी है?" instead of guessing. She answers haan or nahi, or just says the right value.
5. **"क्या सब सही है?" She says haan.** The card is ready to show at the counter and to the doctor.

---

## Slide 4. What the doctor gets

**An English card, with her own words beside it.**

- Kamla Devi (कमला देवी), 62 years, Female.
- The complaint in English. "Fever and headache for 3 days."
- Known illness. "Diabetes (sugar), on medicine."
- Her own words, untouched. "तीन दिन से बुखार है और सिर में दर्द".
- Who gave the information, the patient or a family member.
- Blank lines for the doctor's notes.

**It never diagnoses, triages or suggests medicine.** It records what was said, tags the symptom words it recognised in simple English, and always shows the patient's words next to them. There is no "urgent" flag, because a missed case would be worse than no flag. The card footer says this.

---

## Slide 5. Doesn't ABHA already do this?

**ABHA tells the hospital who you are. Bolke Bharo tells the doctor what is wrong.**

**4 crore** OPD registration tokens have been generated through ABHA Scan and Share, across 579 districts in 35 states and Union Territories, according to the National Health Authority (reported 2 August 2024).
Source: PTI via ThePrint. https://theprint.in/india/abhas-scan-and-share-service-facilitates-4-crore-opd-registrations-nationwide/2205025/

- Scan and Share lets a patient scan a QR at the OPD registration counter and share their ABHA profile to register. That number shows that patients already scan a QR at the OPD.
- It shares the ABHA profile, which says who the patient is. It does not capture the complaint in the patient's own words and language.
- The two fit together. Scan and Share fills the identity part, Bolke Bharo fills what is wrong.

---

## Slide 6. Who it is for, and how many

**Patients who find forms hard, and the family member standing next to them.**

**149 million** Indians were aged 60 or above in 2022, about 10.5 percent of the country. That is projected to reach **347 million** (20.8 percent) by 2050.
Source: India Ageing Report 2023, UNFPA India and IIPS, page 2. https://india.unfpa.org/sites/default/files/pub-pdf/iar_2023_rgb_web.pdf

Nobody has published how many OPD patients cannot read their registration form, so we do not guess it. The pilot will count it at a real OPD.

**One engine, any form.** The same app also fills a bank cash deposit or withdrawal slip from speech, with Indian number words like pachas hazaar and dedh lakh. Forms are a config, not a rewrite.

---

## Slide 7. What it depends on

**The understanding runs on our own rules. No AI key, no cost per use.**

| Part | Today | If it gets costly or stops |
|---|---|---|
| Speech to text | Chrome's built-in speech recognition. Free, no key. It runs on Google's servers, so the spoken audio goes to Google and it needs the internet. Chrome for Android is listed as partial support (https://caniuse.com/speech-recognition). | The typing box keeps working with the same logic. The rules only take text, so a self-hosted Indian-language speech model can be plugged in behind the same call. |
| Understanding the sentence | Our own rule-based parsers for the OPD card and the bank slip. No AI, no network, no cost. | Nothing to switch off. The OPD text is never sent to an AI model. |
| Read-back and questions | The browser's built-in voice. Free. | If no Hindi voice is installed, the browser uses its default voice. Every question is also shown on screen. |
| AI help (optional) | Bank slip only, off by default, needs a key. The OPD card never uses AI. | Without a key, or if the service fails, the app says so and keeps the local result. |
| Hosting | A static page and a tiny server. | Runs anywhere with Docker. |

---

## Slide 8. Launch plan

**Meet patients in the queue, where they already wait with a phone.**

1. **QR poster in the OPD registration queue.** Scan, speak, show the card at the counter. No install, no account.
2. **Assisted mode.** A family member, an Arogya Mitra at the help desk, or a hospital volunteer holds the phone. The patient only speaks and listens. The app records who gave the information.
3. **First pilot.** One district hospital OPD, with the hospital's permission. Measure the time to a finished card, how many questions the app had to ask, how many cards were confirmed on the first haan, and whether the doctor asked fewer repeat questions.
4. **Next, WhatsApp voice notes.** Send a voice note, get the card back. This is the most natural channel for this patient. It needs the paid WhatsApp Business API and server-side speech to text, so it is planned for the finale, not built yet.
5. **No native app.** It would add an install step for exactly the person who will not install anything. The web app does what this flow needs.

---

## Slide 9. Limits, and try it

**Open it on a phone and speak.**

**Limits, said plainly**
- Speech quality depends on Chrome's recogniser. Hindi on Android Chrome has to be checked on each device.
- The symptom word list is small on purpose. Anything outside it stays in the patient's words without an English tag.
- When the app has only one clue to gender, such as "leti hun", it asks aloud instead of guessing.
- The card and slip are generic, not issued by any hospital or bank. Nothing is stored on the server.

**Try it**
- Live: https://bolke-bharo.harshiljani2002.workers.dev (open in Chrome, allow the mic)
- Code: https://github.com/Harshil-Jani/bolke-bharo
- Run it yourself with `docker compose up`. No keys, no setup.

Harshil Jani. Built for the Scaler x Wispr Flow hackathon.
