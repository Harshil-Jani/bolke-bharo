# Bolke Bharo, demo script (2:45)

Screen recording plus your own voice. Lines under "You say to the app" go into the mic.
Lines under "Voiceover" are you talking to the viewer.

## Before you hit record

- Run `npm start` and open http://localhost:3000 in Chrome (the mic only works on localhost or HTTPS).
- **Never talk to the viewer while the mic is listening.** The app treats everything it hears as slip details. The mic button reads "Listening, tap to stop" while it is on. Tap it to stop before every voiceover line.
- Language toggle at the top right on **हिंदी**. Chrome will write what you say in Devanagari, which the app reads. Names will appear as रमेश कुमार.
- Rehearse the correction on both toggles (हिंदी and English) and keep the one that works better for your voice. The app's tests cover the romanised sentence "amount galat hai, saath hazaar". The Devanagari version has not been tried on a real mic.
- Allow the microphone once before recording, so the permission popup is not in the video.
- Turn the system volume up so the read-back is audible in the recording.
- Quiet room. Speak at normal speed, with a small pause between the parts of the sentence.
- Do one full dry run. If the mic mishears something on a take, type the same sentence into the "या यहाँ लिखिए / or type it here" box. It runs the same logic.
- Do not say a mobile number. It is optional, and the read-back would spend another 10 seconds on it.

## 0:00 to 0:15. The problem (start screen visible)

Voiceover:
"Bank slips have tiny boxes and want the amount twice. So many people hand their account number to a stranger for help. Bolke Bharo lets them just say it."

## 0:15 to 0:25. Pick the slip

On screen: tap **पैसे जमा / Cash deposit**.

Voiceover:
"I am depositing cash. I could also just say jama or nikalna."

## 0:25 to 0:55. Speak the whole thing

On screen: tap the big blue mic button.

You say to the app:
"pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar"

On screen: tap the mic again to stop. Let the viewer see the filled fields for a second.

Voiceover:
"One sentence, the way I would say it to a person. Name, account number, amount and today's date are filled. Pachas hazaar became fifty thousand rupees."

## 0:55 to 1:25. One correction

Voiceover:
"Say I got the amount wrong. I do not start over."

On screen: tap the mic.

You say to the app:
"amount galat hai, saath hazaar"

On screen: tap the mic again to stop. The note "Theek kiya / Corrected: amount in rupees." appears and only the amount changes to 60,000. Move the cursor to the amount box.

Voiceover (mic is off now):
"Only the amount changed. Everything else stayed. When the app is not sure about a box, it marks it in amber and says why."

## 1:25 to 2:00. Read-back and confirm

On screen: tap **सुनाइए / Read it back to me**. Stay silent while it reads. It reads the account number one digit at a time and ends with "हाँ या नहीं बोलिए".

As soon as it stops, the app is listening. Your first word must be the answer.

You say to the app:
"haan"

The slip opens. Only now talk to the viewer.

Voiceover:
"It reads everything back, so someone who cannot read the form can still check it, and confirm by saying haan."

## 2:00 to 2:25. The slip and print

On screen: scroll slowly over the slip: account number in boxes, ₹ 60,000, amount in words in English and Hindi, note table, signature lines. Then click Print and show Chrome's print dialog with the slip preview. Cancel or save as PDF.

Voiceover:
"This is the slip you take to the counter. Amount in figures and in words, in English and Hindi. Print it, or save it on the phone."

## 2:25 to 2:45. What it runs on, and close

On screen: scroll back up to the small grey line "AI help: key not set (local parser in use)".

Voiceover:
"There is no AI key here. Speech to text is built into Chrome, and the understanding is our own rules, running on the device, so it costs nothing to run. If the mic does not work, you can type the same sentence. Bolke Bharo. Bolo, aur parchi tayyar."

## Timing check

| Section | Length |
|---|---|
| Problem | 15 s |
| Pick slip | 10 s |
| Speak | 30 s |
| Correction | 30 s |
| Read-back and haan | 35 s |
| Slip and print | 25 s |
| Dependencies and close | 20 s |
| **Total** | **2:45** |

If the read-back runs long, shorten the voiceover after it, not the read-back itself.

## If something goes wrong on a take

- Mic hears nothing: the app shows "Kuch sunai nahi diya". Tap the mic again.
- A field comes out wrong: that is fine to keep in the video. Fix it by voice with "naam galat hai, Ramesh Kumar" or "khata number galat hai, sahi number 1234567890". It shows the correction feature twice.
- "haan" is not picked up: tap **सही है, पर्ची बनाइए / Correct, make my slip**. Same result.
- You spoke to the viewer with the mic on and a field changed: tap **Naya form / Start over** and redo that section.
