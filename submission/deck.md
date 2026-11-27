# Bolke Bharo (बोलके भरो) deck

Scaler x Wispr Flow hackathon, Round 2. Harshil Jani.
Track: Everyday access for all.

---

## Slide 1. Bolke Bharo

**Speak, and your bank slip fills itself.**

Say it in Hindi, English or Hinglish, the way you would say it to a person. The cash deposit or withdrawal slip fills in front of you, reads itself back for you to confirm, and prints for the branch counter.

Track: **Everyday access for all.** Filling a bank slip is a basic, everyday task, and the people it shuts out are shut out by language, reading and eyesight, not by what they do for a living.

---

## Slide 2. The problem

**A cash slip asks for a lot from someone who finds forms hard.**

- The slip has small print and small boxes to write in.
- It wants the account number digit by digit, the amount in figures and again in words, a name, a date and a signature.
- People who read Hindi better than English, older customers, people with weak eyesight and people who never learnt to read well often ask a stranger at the branch to fill it.
- That means handing an account number and an amount to someone they do not know, or waiting for a busy staff member.
- One wrong digit in the account number can get the slip sent back, or worse, and the person cannot check what was written.

---

## Slide 3. The solution

**Talk, check, print. No typing, no English needed.**

1. **Pick a slip.** Deposit or withdrawal. Saying "jama" or "nikalna" also picks it.
2. **Tap the mic and speak.** For example "pachas hazaar jama karna hai, account number 1 2 3 4 5 6 7 8 9 0, naam Ramesh Kumar". The fields fill live while you talk.
3. **Fix one thing by voice.** "amount galat hai, saath hazaar" changes only the amount. Anything the app is unsure of is marked in amber with the reason, for example "saat (7) or saath (60)?".
4. **Hear it back.** The app reads the slip aloud in Hindi or English, account number digit by digit, then waits for "haan" or "nahi".
5. **Print.** A clean slip with the account number in boxes, the amount in figures and in words (English and Hindi), a note table for deposits, and signature lines.

---

## Slide 4. Who it is for, and how many

**Anyone who uses a bank account but struggles with the paper form.**

**59.74 crore** people have a Jan Dhan bank account. 46.35 crore of them hold it at a rural or semi-urban branch, and 33.32 crore are women. (Figures as on 11/11/2026.)
Source: https://pmjdy.gov.in/account

**149 million** Indians were aged 60 or above in 2022, about 10.5 percent of the country. That is projected to reach **347 million** (20.8 percent) by 2050.
Source: India Ageing Report 2023, UNFPA India and IIPS, page 2. https://india.unfpa.org/sites/default/files/pub-pdf/iar_2023_rgb_web.pdf

These groups overlap, so we do not add them up. Nobody has published a count of how many people need help with a bank slip. Our pilots will measure that at real branches instead of guessing it.

---

## Slide 5. What works today

**A working web app, not a mock-up.**

- Understands Indian ways of saying money, such as pachas hazaar, dedh lakh, dhai sau, sava lakh, paune do lakh and ek lakh aur bees hazaar, in Roman script, in Devanagari and in digits.
- Understands spoken digits such as "double five", "triple seven", nau aath saat, and Devanagari numerals.
- Picks out name, account number, mobile, branch IFSC code, date, and whether it is a deposit or a withdrawal.
- Flags weak spots, such as a 4 digit account number, a 9 digit mobile, a code with the wrong shape, or "saat or saath".
- Hindi and English side by side, big buttons, high contrast, phone first.
- A typing box goes through the same logic, for noisy rooms or a blocked microphone.
- Parser tests cover real Hinglish and Devanagari sentences. Runs with one command, no keys.

---

## Slide 6. What it depends on

**The core costs nothing to run and needs no AI.**

| Part | Today | If it gets costly or stops |
|---|---|---|
| Speech to text | Chrome's built-in speech recognition. Free, no key. Audio goes to Google's servers. | The typing box keeps working. The understanding step does not care where the text came from, so a self-hosted Indian-language speech model can be plugged in behind the same call. |
| Understanding the sentence | Our own rule-based parser, on the device. No AI, no network, no cost. | Nothing to switch off. With AI help off, account numbers never go to an AI service. |
| Read-back voice | The browser's built-in voice. Free. | If no Hindi voice is installed, the browser uses its default voice, and the full slip is always on screen. |
| AI help (optional) | Off by default. Works only if a key is set and the person taps "Try AI fill". That sentence then goes to the AI provider, and AI-filled values are marked "please check". | Without a key, or if the service fails, the app says so and keeps the local result. Any compatible provider can be used. |
| Fonts | Roboto and Noto Sans Devanagari. Free. | Offline, the browser uses system fonts. |

---

## Slide 7. Launch plan

**Start at the branch, where the slips are filled.**

1. **First 100 users, in person.** Sit near two or three branches in Mumbai, with the branch manager's permission, with a phone and a small printer. Offer to fill slips by voice for anyone who asks for help. Write down every mistake the app makes.
2. **What we measure.** Time to a finished slip, how many corrections each slip needed, how many slips were confirmed on the first read-back, and how many the counter accepted.
3. **Families.** Share the web link with the younger family members who already fill slips for parents and grandparents, so the older person can do it alone next time.
4. **People who already help.** Bank Mitras, senior citizen groups and adult literacy volunteers already help with forms. Give them the link and a printed sheet of example sentences.
5. **Grow with branches.** Show the pilot numbers to banks and offer a counter tablet or kiosk version, with the bank's own slip layout.

No paid ads. The app is a static page and a tiny server, so hosting stays cheap as usage grows.

---

## Slide 8. Limits, said plainly

**What it does not do yet.**

- Speech quality depends on Chrome's recogniser. Names may come back in Devanagari when Hindi is chosen, and print as heard.
- Only cash deposit and withdrawal slips today. Money transfer and account opening forms are next.
- The slip is generic and not issued by any bank. Where a branch wants its own form, the printed slip works as a ready reference to copy from.
- Firefox and Safari have little or no speech input. The app says so and the typing box still works.
- Nothing is stored on the server.

---

## Slide 9. Next

**Speak in your own language, walk to the counter with a correct slip.**

- Next 4 weeks. Branch pilot, fix what real voices break, add the money transfer slip.
- After that. More Indian languages through the same parser approach, and a counter version for banks.

Harshil Jani. Built for the Scaler x Wispr Flow hackathon.
