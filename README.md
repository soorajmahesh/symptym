# Symptym

Voice-first AI telemedicine for iPhone and Android, built with React Native and Expo.

You talk to Symptym. It asks the questions a doctor would and writes a report.
Then it connects you to a doctor of the right specialty on video, who already
has that report. The doctor prescribes during the call, and you order the
medicines in the app for delivery. Reminders follow the doctor's dosing
schedule. If something sounds like an emergency, the app sends you to emergency
services instead.

The same app has a doctor side: doctors sign in, see a queue of waiting
patients, open each patient's chart and report, and run the video visit.

## To Run

```bash
npm install
npx expo run:ios       # iPhone simulator (development build)
npx expo run:android   # Android emulator or device
```

Use a development build, not Expo Go. Voice input, video calls and Apple Health
all need native modules that Expo Go doesn't include. In Expo Go the app still
opens, but you type your answers and video calls don't connect.

### Environment

Copy `.env.example` to `.env` and fill in:

| Variable | What it's for |
|---|---|
| `EXPO_PUBLIC_API_URL` | The Symptym server (below). `http://localhost:8787` on the iOS simulator, `http://10.0.2.2:8787` on the Android emulator, or your computer's LAN IP on a real phone. Leave unset to use the built-in offline interview. |
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL. |
| `EXPO_PUBLIC_SUPABASE_KEY` | Your Supabase anon key. |

Without the Supabase values, sign-in, cloud sync, the doctor side and video
visits are turned off and data stays on the phone.

### Supabase

Apply the migrations in `supabase/migrations/` in order (`0001` to `0008`).
They create the profiles, consults, doctors, visits and specialty-queue tables,
their row-level security policies, and the private realtime channels used for
call setup. Sign-in is by phone number with a one-time code, so turn on a
phone provider in Supabase Auth.

### Server

The server runs the AI interview, reads lab reports, and speaks Symptym's
replies.

```bash
cd server
npm install
cp .env.example .env   # add ANTHROPIC_API_KEY, and ELEVENLABS_API_KEY if you want the ElevenLabs voice
npm run dev            # http://localhost:8787
```

| Endpoint | What it does |
|---|---|
| `POST /triage` | The next interview turn. Fills in a structured intake form, routes to one of 13 specialties, and returns the doctor report and patient summary when done. |
| `POST /labs/analyze` | Reads an uploaded lab PDF or photo into flagged values. |
| `GET` / `POST /tts` | Speaks a reply with ElevenLabs. Without a key, the app uses the phone's built-in voice. |
| `GET /health` | Health check. |

It uses `claude-opus-5-5`. The interview follows the clinical protocols in
`server/src/protocols/` (25 protocols plus a how-to-use guide) and the prompt in
`server/src/prompts/`.

Other server scripts:

```bash
npm test           # red-flag and specialty-routing tests
npm run eval       # scripted patient scenarios against the live model (uses API credits)
npm run chat       # talk to the triage interview in the terminal
npm run typecheck
```

## What's in it

### Patient app

| Flow | Where |
|---|---|
| First-launch intro animation | `components/HeroIntro.tsx` |
| Onboarding: phone sign-in, name, age, gender, labs, height/weight, Apple Health | `app/onboarding/` |
| Home: voice orb, or chat instead | `app/(tabs)/index.tsx`, `components/MicOrb.tsx` |
| Voice interview | `app/triage.tsx`, `lib/triage.ts`, `lib/voice.ts` |
| On-device emergency red-flag check | `lib/redFlags.ts`, `app/emergency.tsx` |
| Report, next steps and the matched doctor | `app/report/[id].tsx`, `app/physician.tsx` |
| Video visit | `app/call/[id].tsx`, `lib/videoCall.ts`, `components/VideoStage.tsx` |
| Upcoming visits | `app/(tabs)/care.tsx` |
| Today's doses, deliveries and prescriptions | `app/(tabs)/orders.tsx`, `lib/care.ts` |
| Pharmacy checkout and delivery tracking | `app/pharmacy/[rxId].tsx`, `app/order/[id].tsx` |
| Insurance card details | `app/(tabs)/insurance.tsx` |
| Profile, allergies, conditions | `app/(tabs)/profile.tsx` |

### Doctor app

| Flow | Where |
|---|---|
| Sign in ("Sign in as a doctor" on the welcome screen) | `app/onboarding/welcome.tsx`, `app/onboarding/otp.tsx` |
| Profile setup: name, specialty, license state and number, NPI | `app/doctor/setup.tsx` |
| Patient queue and online presence | `app/doctor/index.tsx`, `lib/doctor.ts`, `lib/presence.ts` |
| Patient chart | `app/doctor/consult/[id].tsx`, `components/ChartSections.tsx` |
| Video visit and prescribing | `app/doctor/call/[id].tsx`, `components/DrugPicker.tsx` |

### How the pieces work

- **Voice input** runs entirely on the phone. The app records 16 kHz audio,
  detects speech with Silero VAD, and transcribes it with Whisper
  (`whisper.rn`). The models download once on first use.
- **Video** is peer-to-peer WebRTC (`react-native-webrtc`). Audio and video go
  directly between the two phones. Supabase only relays the short setup
  messages, on a private channel for that visit's patient and doctor.
- **Data** syncs to Supabase when you're signed in (`lib/cloud.ts`). The
  sign-in session is kept in the iOS keychain / Android keystore.
- **Apple Health** readings come from HealthKit on iOS (`lib/health.ts`).
  Android builds run without it.
- **Reminders** are local notifications scheduled from the prescription's
  dosing schedule.

## Before launch

- **Doctor verification**: `0008_auto_verify_doctors.sql` approves every new
  doctor automatically, for testing. Remove it and verify medical licenses
  before launch.
- **Pharmacy and payment**: prices and checkout are demo data
  (`lib/mockData.ts`), and the delivery timeline is sped up so you can watch it
  move. Connect a pharmacy partner and a payment provider.
- **Test doctor**: `lib/mockData.ts` still includes a placeholder doctor for
  testing.
- **Video on strict networks**: only STUN servers are configured. Add a TURN
  relay in `lib/videoCall.ts` for networks that block direct connections.
- **Insurance**: details are saved but not checked with the insurer, and
  nothing is billed to it yet.
- **Compliance**: health data needs a HIPAA-ready setup: a signed agreement
  with your hosting providers, audit logs, and an encryption and access review.
- **Emergency number**: `911` is hard-coded in `app/emergency.tsx`. Make it
  region-aware.
- **Web**: the app is iOS and Android only. Voice, video and Apple Health have
  no web versions yet.

## DELETE BEFORE SUBMITTING : GO CLAIM AWS CREDITS !!!!!