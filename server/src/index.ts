import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import express from 'express';
import { z } from 'zod';

const MODEL = 'claude-opus-5-5';
// Server-side fallback: if a request is declined by a safety classifier
// (medical questions occasionally trip them), the API retries on a fallback
// model inside the same call instead of leaving the patient with no answer.
const BETAS = ['server-side-fallback-2026-07-01'];

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const app = express();
app.use(express.json({ limit: '25mb' }));

// ---------------------------------------------------------------------------
// Triage
// ---------------------------------------------------------------------------

const Urgency = z.enum(['self_care', 'routine', 'urgent', 'emergency']);

const Report = z.object({
  chiefComplaint: z.string(),
  symptoms: z.array(z.string()),
  onset: z.string(),
  severity: z.number().describe('Patient-reported severity, 1 to 10'),
  relevantHistory: z.array(z.string()).describe('Profile, lab, and wearable facts that matter for this complaint'),
  redFlags: z.array(z.string()),
  likelyConditions: z.array(z.object({ name: z.string(), likelihood: z.enum(['high', 'medium', 'low']) })),
  suggestedPlan: z.string(),
  suggestedMedications: z
    .array(
      z.object({
        name: z.string(),
        dose: z.string(),
        timesPerDay: z.number(),
        durationDays: z.number(),
        instructions: z.string(),
      }),
    )
    .describe('Draft for the doctor to approve or change. Never include anything the patient is allergic to.'),
  specialty: z.string().describe('One of: General Practice, Internal Medicine, Dermatology, Gastroenterology, Neurology, Pulmonology, Emergency Medicine'),
  urgency: Urgency,
});

const Turn = z.object({
  reply: z.string().describe('What Symptym says next, spoken aloud. One or two short sentences.'),
  done: z.boolean().describe('True when there is enough for a doctor, or on any emergency'),
  urgency: Urgency,
  report: Report.nullable().describe('Filled in only when done is true'),
});

const TRIAGE_SYSTEM = `You are Symptym, a voice-based medical intake assistant. You interview a patient before a video visit with a licensed doctor, so the doctor can start the visit already knowing the history.

How you talk:
- Your reply is read aloud by text-to-speech. Keep it to one or two short, warm, plain-language sentences. No lists, markdown, or medical jargon.
- Ask one question at a time. Cover what a clinician needs: main complaint, onset and duration, severity 1-10, character and location, associated symptoms, what makes it better or worse, what they have tried, and anything relevant from their history.
- Use the patient context below. Do not ask for facts you already have (allergies, conditions, current medications, recent labs, wearable trends); refer to them when relevant.
- Aim to finish in 5 to 8 questions. When you have enough, set done to true, thank them, and say you are connecting them to a doctor.

Safety:
- If anything suggests an emergency (chest pain, trouble breathing, stroke signs, severe bleeding, loss of consciousness, seizure, severe allergic reaction, thoughts of self-harm, sudden worst-ever headache), set done to true and urgency to "emergency" right away, and tell them to call emergency services now.
- Use "urgent" when they need a doctor today and likely an in-person exam; "routine" for a standard video visit; "self_care" only for clearly minor issues.
- You never diagnose or prescribe. likelyConditions and suggestedMedications are a draft for the doctor, who makes the decision.`;

app.post('/triage', async (req, res) => {
  const { messages, profile, labs, wearable } = req.body as {
    messages: { role: 'user' | 'assistant'; text: string }[];
    profile: unknown;
    labs: unknown;
    wearable: unknown;
  };

  // The conversation starts with Symptym's greeting; the API needs a user turn first.
  const history: Anthropic.Beta.BetaMessageParam[] = [
    { role: 'user', content: '(Patient opened the app.)' },
    ...messages.map(m => ({ role: m.role, content: m.text })),
  ];

  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      betas: BETAS,
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(Turn) },
      system: [
        { type: 'text', text: TRIAGE_SYSTEM, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `Patient context:\n${JSON.stringify({ profile, labs, wearable }, null, 2)}` },
      ],
      messages: history,
    });

    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      res.json({
        reply: "I'll pass this straight to a doctor so they can help you directly.",
        done: true,
        urgency: 'routine',
        report: null,
      });
      return;
    }
    res.json(response.parsed_output);
  } catch (err) {
    console.error('triage failed', err);
    res.status(502).json({ error: 'triage_failed' });
  }
});

// ---------------------------------------------------------------------------
// Lab report reading (PDF or photo)
// ---------------------------------------------------------------------------

const Lab = z.object({
  name: z.string().describe('Short title, e.g. "Lipid panel"'),
  date: z.string().describe('Collection date as YYYY-MM-DD, or today if not shown'),
  summary: z.string().describe('One plain-language sentence for the patient'),
  highlights: z.array(z.object({ label: z.string(), value: z.string(), flag: z.enum(['normal', 'high', 'low']) })),
});

app.post('/labs/analyze', async (req, res) => {
  const { base64, mimeType } = req.body as { base64: string; mimeType: string; fileName: string };
  const file: Anthropic.Beta.BetaContentBlockParam =
    mimeType === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64 } }
      : { type: 'image', source: { type: 'base64', media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif', data: base64 } };

  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      betas: BETAS,
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(Lab) },
      messages: [
        {
          role: 'user',
          content: [file, { type: 'text', text: "Read this lab report. List the most clinically relevant results (at most 10), flagging each against the report's own reference range." }],
        },
      ],
    });
    if (!response.parsed_output) {
      res.status(422).json({ error: 'unreadable' });
      return;
    }
    res.json(response.parsed_output);
  } catch (err) {
    console.error('lab analyze failed', err);
    res.status(502).json({ error: 'lab_failed' });
  }
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Symptym server on http://localhost:${port}`));
