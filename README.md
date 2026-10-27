# Symptym

Voice-first AI telemedicine for iPhone and Android, built with React Native and Expo.

You talk to Symptym. It asks the questions a doctor would and writes a report.
Then it connects you to a doctor on video who already has that report. The
doctor prescribes, and you order the medicines in the app for delivery within
hours. Reminders follow the doctor's dosing schedule. If something sounds like an
emergency, the app sends you to emergency services instead.

## Run it

```bash
npm install
npx expo run:ios       # iPhone simulator (development build, voice input works)
npx expo run:android   # Android emulator or device
```

`npx expo start` + Expo Go also works, but voice *input* needs the native
speech-recognition module, so in Expo Go you type your answers. Voice output
works everywhere.

### Claude-powered triage (optional)

Without a server the app uses a built-in offline interview. To use Claude:

```bash
cd server && npm install
ANTHROPIC_API_KEY=sk-ant-... npm run dev     # http://localhost:8787
```

Then copy `.env.example` to `.env` (use `http://10.0.2.2:8787` on the Android
emulator, or your computer's LAN IP on a real phone) and restart Expo.

The server exposes:
- `POST /triage`: the next interview turn, as structured JSON (`reply`, `done`, `urgency`, `report`)
- `POST /labs/analyze`: reads an uploaded lab PDF or photo into flagged values

It uses `claude-opus-5-5` at low effort for fast spoken replies, with server-side
refusal fallbacks enabled.

## What's in it

| Flow | Where |
|---|---|
| Voice triage conversation | `app/triage.tsx`, `lib/triage.ts`, `lib/voice.ts` |
| On-device emergency red-flag check | `lib/redFlags.ts`, `app/emergency.tsx` |
| Doctor report and next steps | `app/report/[id].tsx` |
| Video visit | `app/call/[id].tsx` |
| Prescription, pharmacy checkout, delivery tracking | `app/pharmacy/[rxId].tsx`, `app/order/[id].tsx` |
| Medicine schedule and reminders | `app/(tabs)/meds.tsx`, `lib/care.ts` |
| Lab reports and wearables | `app/(tabs)/health.tsx` |
| Profile, allergies, conditions | `app/(tabs)/profile.tsx` |
| Claude backend | `server/src/index.ts` |

## Demo stand-ins to replace for production

- **Video**: the doctor tile is a placeholder; your own camera is live. Add a
  WebRTC provider (LiveKit, Daily, Agora, Twilio) in `app/call/[id].tsx`.
- **Doctor side**: when the call ends, the doctor's prescription is made from
  the AI's suggested medicines (`prescriptionFromConsult` in `lib/care.ts`).
  A real doctor portal should replace this, so doctors review, edit and sign.
- **Pharmacy and payment**: prices, checkout and the compressed delivery
  timeline are mock data. Connect a pharmacy partner API and Stripe.
- **Wearables**: "Sync" makes demo numbers. Use `react-native-health` (iOS) and
  `react-native-health-connect` (Android) in a development build.
- **Data**: everything is stored on the device with AsyncStorage. Health data
  in production needs a HIPAA-compliant backend, auth, encryption and audit logs.
- **Emergency number**: `911` in `app/emergency.tsx`; make it region-aware.
