# Symptym

**Voice-first AI telemedicine app: describe your symptoms out loud, get a doctor-ready report, and see the right specialist on video, all from your phone.**

## The Problem

Getting care for an everyday health problem is slow and confusing. People don't know which kind of doctor to see. They wait days for an appointment, then spend the first part of a short visit repeating their history while the doctor types. And when something actually is an emergency, a booking app or a symptom checker rarely says so clearly.

Symptym aims to fix the front of that process. You talk to the app the way you would talk to a nurse. It asks the follow-up questions a doctor would ask, checks for emergency warning signs, and writes a structured report. Then it matches you to a doctor of the right specialty, who already has that report when the video call starts. The doctor can prescribe during the call, you order the medicine in the app, and reminders follow the dosing schedule. If anything sounds like an emergency, the app sends you to emergency services instead of a video visit.

## How It Works

![Symptym system diagram](docs/system-diagram.svg)

*The diagram shows the architecture as built. The [original plan](docs/system-diagram.png) used AWS Cognito, a FastAPI backend and PostgreSQL on AWS. During the build I switched to Supabase for auth, database and realtime, wrote the server in Node/TypeScript, and moved speech-to-text onto the phone.*

1. **Sign in and onboarding.** The patient signs in with a phone number and one-time code (Supabase Auth). They add their age, sex, height and weight, and can upload lab reports and connect Apple Health.
2. **Voice interview.** The patient talks to the app. Speech is detected with Silero VAD and transcribed on the phone with Whisper, so raw audio never leaves the device. Each answer is first checked on the phone against a list of emergency red flags (chest pain, stroke signs, trouble breathing and so on). If one fires, the app goes straight to the emergency screen.
3. **Triage on the server.** The transcript goes to the Symptym server (`POST /triage`). The server sends it to an LLM along with 25 written clinical protocols and gets back the next question. When the interview ends (it is capped at 3 minutes), the server fills in a structured intake form, routes the patient to one of 13 specialties, and writes a doctor report and a plain-language patient summary. Replies are spoken with ElevenLabs, or with the phone's built-in voice if no key is set.
4. **Matching and video visit.** The patient joins that specialty's queue. Doctors see the queue in the doctor app (kept on the [`doctor-app`](https://github.com/soorajmahesh/symptym/tree/doctor-app) branch), open the patient's chart and report, and start the call. Video is peer-to-peer WebRTC; Supabase Realtime only relays the short setup messages on a private channel.
5. **Prescription and follow-up.** The doctor prescribes during the call. The patient checks out in the in-app pharmacy (demo data for now), tracks delivery, and gets local notifications at each dose.

## Tech Stack

| Layer | What I used |
| --- | --- |
| Languages | TypeScript (app and server), SQL (database migrations), Markdown (clinical protocols and prompt) |
| Mobile app | React Native 0.88, Expo SDK 58, Expo Router, react-native-svg, expo-audio, expo-notifications, expo-secure-store |
| On-device speech | whisper.rn (Whisper speech-to-text), Silero VAD, @fugood/react-native-audio-pcm-stream (16 kHz audio) |
| Video | react-native-webrtc (peer-to-peer), public STUN servers |
| Health data | @kingstinct/react-native-healthkit (Apple Health, iOS only) |
| Server | Node.js, Express 5, zod (structured outputs), tsx |
| External services | Anthropic API (LLM for the interview, report and lab reading), ElevenLabs (text-to-speech, optional), Supabase (auth, database, realtime) |
| Data storage | Supabase PostgreSQL with row-level security (profiles, consults, doctors, visits, specialty queues); AsyncStorage on the phone for offline use; session tokens in the iOS Keychain / Android Keystore |
| Testing | node:test (red-flag and specialty-routing tests), scripted patient evals |

## Setup

### Prerequisites

- **Node.js 22.9 or newer** and npm (`node -v` to check)
- **Git**
- An **Anthropic API key** (needed for the AI interview)
- Optional: an ElevenLabs API key (nicer voice), a Supabase project (sign-in, cloud sync, video)
- To run the app: the **Expo Go** app on a phone, or Xcode (iOS simulator) / Android Studio (Android emulator) for a full development build

### 1. Clone and install

```bash
git clone https://github.com/soorajmahesh/symptym.git
cd symptym
npm install
cd server && npm install && cd ..
```

### 2. Fastest check (about 2 minutes): run the tests and talk to the triage server

This needs no phone, no simulator and no database.

```bash
cd server
npm test                     # red-flag and specialty-routing tests, offline and free
cp .env.example .env         # then open server/.env and paste your ANTHROPIC_API_KEY
npm run dev                  # starts the server on http://localhost:8787
```

In a **second terminal**:

```bash
cd symptym/server
curl http://localhost:8787/health    # -> {"ok":true}
npm run chat                         # talk to the triage interview in the terminal
```

### 3. Run the mobile app

Copy the app's environment file:

```bash
cp .env.example .env
```

| Variable | What it's for |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | The server from step 2. `http://localhost:8787` on the iOS simulator, `http://10.0.2.2:8787` on the Android emulator, or your computer's LAN IP (e.g. `http://192.168.1.20:8787`) on a real phone. Leave unset to use the built-in offline interview. |
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL (optional). |
| `EXPO_PUBLIC_SUPABASE_KEY` | Your Supabase anon key (optional). |

Without the Supabase values, sign-in, cloud sync and video visits are turned off and data stays on the phone. Everything else works.

**Quick look in Expo Go (under 5 minutes):**

```bash
npx expo start
```

Scan the QR code with the Expo Go app (or press `i` for the iOS simulator / `a` for Android). Expo Go doesn't include the native modules for voice, video and Apple Health, so in Expo Go you **type** your answers instead of speaking, and video calls don't connect.

**Full development build (voice, video, Apple Health):**

```bash
npx expo run:ios        # iPhone simulator or a connected iPhone (needs Xcode)
npx expo run:android    # Android emulator or a connected device (needs Android Studio)
```

The first native build takes several minutes. The Whisper and VAD models download once, the first time you use voice.

### 4. Optional: Supabase (sign-in, video visits)

1. Create a Supabase project.
2. Run the SQL files in `supabase/migrations/` in order (`0001` to `0008`) in the SQL editor. They create the tables, row-level security policies and private realtime channels.
3. In **Authentication → Providers**, turn on a phone provider (sign-in uses a one-time code).
4. Put the project URL and anon key in `.env` and restart the app.
5. The doctor app is not on `main`. To take a video visit as a doctor, check out the `doctor-app` branch, run it on a second phone or simulator, and tap **"Sign in as a doctor"** on the welcome screen. Migration `0008` approves new doctors automatically, for testing.

## Examples

### Emergency red-flag check (runs on the phone, no network)

These pairs come straight from `server/test/redFlags.test.ts`, which `npm test` runs:

| Patient says | Result |
| --- | --- |
| "I have crushing chest pain going down my left arm" | **Chest pain or pressure** → emergency screen |
| "my face is drooping on the left" | **Possible stroke signs** → emergency screen |
| "my 6 week old has a fever of 100.6" | **Fever in an infant under 3 months** → emergency screen |
| "I don't have chest pain, just a cough" | No flag → interview continues |
| "my 4 month old has a fever of 101" | No flag → interview continues |

### Triage interview in the terminal (`npm run chat`)

Input is whatever you type after `You:`. The test patient is a 34-year-old man. The model's wording changes from run to run, but a session looks like this:

```text
[0:00] Symptym: Hi Test, I'm Symptym. What's going on?
You: I've had a sore throat and a fever for three days
[0:05] Symptym: (asks a follow-up, e.g. how high the fever is and whether swallowing hurts)
You: about 101, and yes it hurts to swallow
...
--- Done in 1:40 · 5 replies · urgency routine · <matched specialty> ---
```

When the interview finishes, `POST /triage` returns JSON with `reply`, `done`, `urgency`, the doctor `report`, and the full structured `intake` form.

### In the app

Open the app, finish onboarding, tap the orb on the home screen and describe a symptom. When the interview ends you see the report, the urgency, next steps and the matched doctor.

## Project Structure

```text
app/                  Screens (Expo Router): onboarding, home, triage, report, call, pharmacy
components/           Shared UI: voice orb, video stage, drug picker, intro animation
lib/                  App logic: triage client, voice, red flags, video calls, Supabase sync, HealthKit
server/src/           Express server, intake schemas, interview prompt, 25 clinical protocols
server/test/          Red-flag and specialty-routing tests
server/evals/         Scripted patient scenarios run against the live model (npm run eval, uses API credits)
supabase/migrations/  Database tables, row-level security, realtime channels
docs/                 System diagrams, Eisenhower Matrix, project doc
src/, tests/          Placeholder folders from the planning stage (READMEs only)
```

Other server commands: `npm run typecheck`, `npm run eval`. App: `npm run typecheck`, `npm run lint`.

## Roadmap

- [x] Write the project goal, MVP scope, future plans and planned tech stack
- [x] Draw the system diagram and prioritize features with an Eisenhower Matrix
- [x] Build the first Expo app with the voice interview flow and MVP styling
- [x] Rebuild the UI on a Symptym design system
- [x] Add the first-launch heartbeat intro animation
- [x] Build the triage server: interview turns, structured intake form, 13-specialty routing, doctor report and patient summary
- [x] Write 25 clinical triage protocols and the interview prompt
- [x] Add on-device emergency red-flag detection with tests
- [x] Read uploaded lab reports (PDF or photo) into flagged values
- [x] Move speech-to-text on device (Whisper + Silero VAD) and add ElevenLabs voice
- [x] Add phone-number sign-in and cloud sync with Supabase
- [x] Add Apple Health onboarding and readings
- [x] Build the doctor side: profile setup, patient queue, online presence, patient chart (now on the `doctor-app` branch)
- [x] Add WebRTC video visits with Supabase signaling and specialty queues
- [x] Add prescribing, pharmacy checkout, delivery tracking and dose reminders
- [x] Add the insurance tab
- [x] Write scripted patient evals for the triage interview
- [x] Update the system diagram to match the final code and write this README
- [ ] Verify doctors' medical licenses (remove auto-approve migration `0008`)
- [ ] Connect a real pharmacy partner and payment provider (currently demo data in `lib/mockData.ts`)
- [ ] Add a TURN relay so video works on networks that block direct connections
- [ ] Check insurance with the insurer and bill visits to it
- [ ] HIPAA-ready setup: signed agreements with hosting providers, audit logs, encryption and access review
- [ ] Make the emergency number region-aware (911 is hard-coded)
- [ ] Web version

## Demo

Video walkthrough: **[ADD VIDEO LINK HERE]**

## License

See [LICENSE](LICENSE).
