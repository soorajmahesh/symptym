# Symptym at Pitch Night by Rho

Friday, November 13, 2026 · 6:30 to 8:00 PM · STEW 314 · first place $200.
Pitchers are drawn at random through the night, so be ready from 6:30.
The event page does not give a time limit or say whether slides or demos are
allowed. Ask at sign-in, and be ready to pitch with nothing but your voice.

Deck: https://claude.ai/artifact/T1mok5TL9sHcpG5LaHhu1N (the same script is in
each slide's speaker notes).

## The pitch (about 2 minutes 30 seconds with the demo)

**Hook.** It's 11 PM, you feel awful, and you have three options: wait days for
an appointment, sit in urgent care, or ask Google and convince yourself you're
dying. I'm building the fourth option. It's called Symptym: the health clinic on
your phone. Telemedicine and medicine delivery.

**Problem.** Basic care is broken four ways. Check-ups kill time and waste
money: people wait weeks for an appointment. It's so inconvenient that people
just don't go. Nothing is personalized, even though your body generates health
data every day that nobody is listening to. And when you turn to the internet
instead, it just makes you anxious.

**Solution.** Every visit starts the same way: you're sick, you talk to the
voice agent, it asks questions and writes a report. Then one of three things
happens. If it's minor, it recommends an over-the-counter medicine you can order
right there. If you need a doctor, you get a video visit where the doctor has
already read the report and only needs a few yes-or-no questions. If you need to
be seen in person, it books that, and the doctor still walks in with the report.
Every path ends with medicine at your door.

**Demo.** Let me show you. *(See the run-of-show below.)* That report is what the
doctor reads before the call.

**Safety.** The AI never plays doctor. Obvious emergencies are caught on the
phone before any AI is called, and sent to 911. The interview follows 25 triage
protocols. The most the AI does alone is recommend an over-the-counter medicine;
a licensed doctor makes every diagnosis and writes every prescription.

**Where it stands.** What you saw is real code on a real phone: voice intake,
the report, a doctor-side app with queues, and live video between patient and
doctor. Next is the regulated part: licensed doctors, a pharmacy partner,
payments, and HIPAA-grade hosting.

**Business.** We earn twice per visit: a visit fee split with the doctor, and a
margin on the medicine we deliver. Intake is already done, so a doctor sees more
patients per hour. *(Add your price, margin and first market.)*

**Close.** Symptym: a doctor who already knows. If you know a physician who'd
advise us, or you want to try it, come find me.

### 60-second version (if they cut the time)

It's 11 PM and you feel awful. Your options are to wait days, sit in urgent
care, or Google it. Symptym is the fourth: the health clinic on your phone. You
talk to it for three minutes. It asks what a nurse would, picks the right
specialist, and writes the doctor's notes, so the doctor on your video call
already knows your story. They prescribe, and the medicine is delivered. The AI
never diagnoses: emergencies go straight to 911, and a licensed doctor makes
every call. The app works today, with voice intake, a doctor app and live
video. Next I need a physician advisor and a pharmacy partner. Symptym: a doctor
who already knows.

## Demo run-of-show (45 to 60 seconds)

Use your real iPhone if the dev build is on it; voice is the whole point and a
simulator on a laptop will not carry in a room.

Before you leave for the event:

1. Sign in on the demo device and finish onboarding. The app currently opens on
   the welcome screen, and sign-in sends a real SMS code, so do not do this on
   stage.
2. Do one full practice triage so the speech model (about 190 MB) is already
   downloaded.
3. The app talks to the triage server on your Mac over the same Wi-Fi. Campus
   Wi-Fi often blocks device-to-device traffic. Bring the Mac, put both on your
   phone's hotspot, and test there. If the server is unreachable the app falls
   back to its built-in offline interview, which still demos.
4. Record a screen recording of a clean run as a backup.
5. Volume up, Do Not Disturb on, screen brightness up, auto-lock off.

On stage:

1. Home screen. "How are you feeling today?" Tap the orb.
2. Say: "I've had a sore throat and a fever for two days."
3. Answer two or three questions out loud. Keep answers short.
4. To save time, have a finished report from your practice run ready, and open
   it from the Care tab instead of waiting for the interview to end.
5. Point at: main concern, severity, the specialty and doctor it chose.
6. Say "that's what the doctor sees before the call" and go back to the slides.

Do not show the video call unless you have a second phone signed in as a doctor
and have tested it on that network; it uses STUN only and can fail on strict
Wi-Fi. Avoid the words "chest pain", "trouble breathing" or "passed out" unless
you want the emergency screen. When asked about breathing, answer "No, none of
those" rather than repeating the words.

Rehearsed on the simulator on Nov 12 (typed, "Chat instead"): the sore-throat
script below took seven answers and about two minutes, and produced a General
Practice video-visit report.

1. I've had a sore throat and a fever for two days
2. No, none of those *(drooling, swallowing, breathing)*
3. No cough and no runny nose
4. 101.5 this morning with an oral thermometer
5. About a 6, and it's the same on both sides
6. Yes, white patches on my tonsils and my neck glands feel swollen. No rash
7. I can drink fine. My roommate had strep last week

The questions can vary from run to run. With no doctor signed in, the report
shows "General Practice doctor" and a "Join queue" button. If you sign a doctor
in on a second device first, the home screen shows them as online.

## Likely questions

**Is this legal? Are you practicing medicine?** No. The AI gathers history and
drafts notes, like a medical scribe or intake nurse. Diagnosis and prescribing
are done by licensed doctors, each in the states where they're licensed.

**What if the AI gets it wrong?** Three layers. A rule-based emergency check
runs on the phone before any AI. The interview follows written triage protocols
and is told to treat anything uncertain as an emergency. And the doctor reads
the full transcript-based report and makes the decision. I also run the intake
against scripted patient scenarios to check urgency and specialty routing.

**How is this different from Teladoc or a symptom checker?** Symptom checkers
stop at "see a doctor." Telehealth apps start the visit at zero. Symptym joins
the two: the interview is the first half of the visit, and it continues through
to delivery.

**Where do the doctors come from?** *(Your answer. Honest version: none are
signed yet; the doctor app is built, and the first step is one physician
advisor who helps recruit.)*

**HIPAA?** Not production-ready yet and I won't take real patients until it is:
that means a HIPAA-eligible backend with signed agreements, encryption and
audit logs. Video is already peer-to-peer and encrypted.

**How do you make money?** Visit fee plus pharmacy margin. *(Your numbers.)*

**Who's on the team? Why you?** *(Your answer.)*

**What would you do with $200?** *(Have one concrete sentence ready.)*

## Fill in before Friday

- Price per visit, pharmacy margin, first market (slide 8)
- Your ask and contact line (slide 9)
- Your own story for the problem slide, if you have one
- Answers to the three questions marked *(Your answer)*
