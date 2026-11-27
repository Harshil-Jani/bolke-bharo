# Bolke Bharo, demo script (about 2:30)

For the video. Every spoken line is exact. Four voices:

- **NARRATOR**: Harshil, talking to the viewer. Never recorded while the app's mic is on.
- **KAMLA**: the patient, speaking into the phone. She speaks Hindi. Lines are given in Devanagari (what Chrome writes on screen) with a romanised version for pronunciation.
- **APP**: the app's own Hindi voice. These lines come from the app code, so they play by themselves. Do not re-record them.
- **SON**: holds the phone and taps. He does not speak.

Kamla Devi is an illustrative person, not a real patient. Show "Illustrative" on screen the first time her name appears.

## Setup (not in the video)

- Open https://bolke-bharo.harshiljani2002.workers.dev in Chrome (Android phone if Hindi speech works there, laptop Chrome if not). Allow the mic once before recording.
- Language toggle on **हिंदी**. Form on **अस्पताल पर्ची / Hospital OPD**. Speaker on **मरीज़ खुद / The patient**.
- Volume up, quiet room.
- **The mic hears everything while it shows "Listening, tap to stop".** Tap it off before every NARRATOR line. After the APP asks a question, the first word said must be KAMLA's answer.
- Fallback for any take: type KAMLA's exact Devanagari line into "या यहाँ लिखिए / or type it here" and press Bharo / Fill. Same logic, same result.
- Rehearse the full OPD flow once before recording. The main sentence and the "khansi nahi hai" question are covered by the app's tests in romanised form; the Devanagari "खांसी नहीं है" version follows the same rule but has not been tried on a real mic.

## 0:00 to 0:12. The problem

On screen: the app's start screen, OPD selected.

NARRATOR:
"At a hospital OPD, a patient who cannot read the form says what is wrong out loud, and someone else types it. Bolke Bharo lets her say it to a phone instead."

## 0:12 to 0:22. Who holds the phone

On screen: point at **मरीज़ खुद / The patient**, then at the big mic button. Caption: "Kamla Devi, 62 (illustrative). Her son holds the phone."

NARRATOR:
"Kamla Devi is sixty-two. Her son holds the phone. She only has to speak."

## 0:22 to 0:50. Kamla speaks

On screen: SON taps the mic. Fields fill live while she talks. SON taps the mic again to stop.

KAMLA:
"मेरा नाम कमला देवी है, उम्र बासठ साल, तीन दिन से बुखार है और सिर में दर्द, शुगर की दवाई लेती हूं, खांसी नहीं है"
(mera naam Kamla Devi hai, umar baasath saal, teen din se bukhar hai aur sar mein dard, sugar ki dawai leti hun, khansi nahi hai)

Hold on the filled fields for 2 seconds: name कमला देवी, age 62, Female, fever and headache, 3 days, diabetes (sugar), on medicine. The symptoms field is amber because of "खांसी नहीं है".

NARRATOR (mic off):
"One sentence, the way she would tell a person. Name, age, symptoms, since when, and her sugar medicine are filled."

## 0:50 to 1:30. Read-back, one spoken doubt, and haan

On screen: SON taps **सुनाइए / Read it back to me**. Everyone stays silent.

APP:
"ओपीडी पर्ची। नाम, कमला देवी। उम्र, 62 साल। महिला। तकलीफ, बुखार, सिर में दर्द, 3 दिन से। पहले से, शुगर, दवाई चल रही है।"

APP:
"क्या खांसी है? हाँ या नहीं बताइए।"

KAMLA:
"नहीं"
(nahi)

APP:
"क्या सब सही है? हाँ या नहीं बताइए।"

KAMLA:
"हाँ"
(haan)

On screen: the OPD card opens.

NARRATOR (mic off):
"It read everything back, and where it was not sure, it asked her. She never had to read a word."

## 1:30 to 1:50. The card for the doctor

On screen: scroll slowly over the card. Pause on each of these: "Kamla Devi (कमला देवी)", "62 years / Female", the English complaint line (it should read "Fever and headache for 3 days. Says no cough."), the "PATIENT'S OWN WORDS" box with her Hindi words, "Diabetes (sugar), on medicine", then the footer line.

NARRATOR:
"The doctor gets an English card, with her own words right beside it. It does not diagnose, triage or suggest any medicine. It only records what she said."

## 1:50 to 2:10. Same engine, a bank slip

On screen: tap **Naya form / Start over**, then **बैंक पर्ची / Bank slip**. Tap the mic.

NARRATOR (speaking into the mic this time, mic on):
"पचास हज़ार जमा करना है, खाता नंबर एक दो तीन चार पांच छह सात आठ नौ शून्य, नाम रमेश कुमार"
(pachas hazaar jama karna hai, khata number ek do teen char paanch chhah saat aath nau shunya, naam Ramesh Kumar)

On screen: tap the mic off. Fields fill: रमेश कुमार, 1234567890, 50,000. Tap **सही है, पर्ची बनाइए / Correct, make my slip**. The deposit slip shows for 2 seconds.

NARRATOR (mic off):
"The same engine fills a bank slip. Any paper form is just a new config."

## 2:10 to 2:30. No key, runs anywhere

On screen: a plain title card with three lines:
`No AI key. No cost per use.`
`docker compose up`
`bolke-bharo.harshiljani2002.workers.dev`

NARRATOR:
"There is no AI key here. Speech to text is built into Chrome, and the understanding is our own rules, so it costs nothing per use. Anyone can run it with docker compose up. Bolke Bharo. Bolo, aur form bhar gaya."

## Timing

| Section | Length |
|---|---|
| Problem | 12 s |
| Who holds the phone | 10 s |
| Kamla speaks | 28 s |
| Read-back, doubt, haan | 40 s |
| Card for the doctor | 20 s |
| Bank slip | 20 s |
| No key, close | 20 s |
| **Total** | **2:30** |

If the read-back runs long, shorten the NARRATOR line after it. Never cut the APP lines.

## If a take goes wrong

- The mic hears nothing: the app shows "Kuch sunai nahi diya". Tap the mic again.
- The amber symptoms field does not appear (Chrome dropped "नहीं"): the app will skip the खांसी question and go straight to "क्या सब सही है?". Either retake, or type the Devanagari line into the text box.
- A field comes out wrong: fix it by voice with "उम्र गलत है, बासठ साल" (umar galat hai, baasath saal), then tap सुनाइए again.
- "हाँ" is not picked up: tap **सही है, पर्ची बनाइए / Correct, make the OPD card**. Same card.
- Someone spoke with the mic on and a field changed: tap **Naya form / Start over** and redo that section.
