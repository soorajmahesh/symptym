import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import express from 'express';
import { readdirSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { Final, FormOnly, Turn, toReport, type Intake } from './intake.js';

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

// The intake interview instructions live in their own file so they're easy to edit.
const TRIAGE_SYSTEM = readFileSync(new URL('./prompts/triage.md', import.meta.url), 'utf8');

// Per-complaint triage protocols (server/src/protocols/*.md), loaded in file
// order and sent as one cached block so they cost little after the first call.
const PROTOCOLS_DIR = new URL('./protocols/', import.meta.url);
const TRIAGE_PROTOCOLS = readdirSync(PROTOCOLS_DIR)
  .filter(f => f.endsWith('.md'))
  .sort()
  .map(f => readFileSync(new URL(f, PROTOCOLS_DIR), 'utf8').trim())
  .join('\n\n---\n\n');

// The whole intake is capped at 3 minutes. Past WRAP_UP_AT, Opus is told to
// finish on this turn; past SESSION_LIMIT, the server finishes it regardless.
const SESSION_LIMIT = 180;
const WRAP_UP_AT = 150;

app.post('/triage', async (req, res) => {
  const { messages, profile, labs, wearable, elapsedSeconds = 0 } = req.body as {
    messages: { role: 'user' | 'assistant'; text: string }[];
    profile: unknown;
    labs: unknown;
    wearable: unknown;
    elapsedSeconds?: number;
  };
  const timeUp = elapsedSeconds >= WRAP_UP_AT;

  // The conversation starts with Symptym's greeting; the API needs a user turn first.
  const history: Anthropic.Beta.BetaMessageParam[] = [
    { role: 'user', content: '(Patient opened the app.)' },
    ...messages.map(m => ({ role: m.role, content: m.text })),
  ];

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: 'text', text: TRIAGE_SYSTEM },
    {
      type: 'text',
      text: `# Triage protocols\n\n${TRIAGE_PROTOCOLS}`,
      // One-hour cache: the prompt and protocols are stored once an hour, not every 5 minutes.
      cache_control: { type: 'ephemeral', ttl: '1h' },
    },
    {
      type: 'text',
      text: `Patient context:\n${JSON.stringify({ profile, labs, wearable }, null, 2)}`,
    },
    {
      type: 'text',
      text: timeUp
        ? 'Time is up. Finish now: set status to "complete" and give the final reply.'
        : `Time left in the session: about ${Math.max(0, Math.round(SESSION_LIMIT - elapsedSeconds))} seconds.`,
    },
  ];
  const request = (msgs: Anthropic.Beta.BetaMessageParam[]) => ({
    model: MODEL,
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: 'default' as const,
    system,
    messages: msgs,
  });
  const refused = (r: { stop_reason: string | null; parsed_output: unknown }) => r.stop_reason === 'refusal' || !r.parsed_output;
  const handoff = {
    reply: "I'll pass this straight to a doctor so they can help you directly.",
    done: true,
    urgency: 'routine',
    report: null,
  };

  const started = Date.now();
  try {
    // 1. The interview turn: only the next thing to say, so it's quick.
    const turn = await client.beta.messages.parse({ ...request(history), output_config: { effort: 'low', format: betaZodOutputFormat(Turn) } });
    if (refused(turn)) return void res.json(handoff);
    const t = turn.parsed_output!;
    if (t.status === 'in_progress' && elapsedSeconds >= SESSION_LIMIT) {
      t.status = 'complete';
      t.reply = "That's all the time we have. I've sent what you told me to the doctor.";
    }
    let intake: Intake = { ...t, form: null, routing: null, doctorReport: null, patientSummary: null };
    const usage = [turn.usage];

    // 2. Once the interview ends, fill in the form and write the routing,
    //    doctor report and patient summary. Two calls side by side: faster,
    //    and each output format stays small enough for structured outputs.
    if (t.status !== 'in_progress') {
      const finished = [...history, { role: 'assistant' as const, content: t.reply }];
      const instruction = (what: string) => ({ role: 'user' as const, content: `(The intake is finished. ${what})` });
      const [form, final] = await Promise.all([
        client.beta.messages.parse({
          ...request([...finished, instruction('Fill in the intake form (section 4) from the whole conversation, profile, labs and wearable data.')]),
          output_config: { effort: 'low', format: betaZodOutputFormat(FormOnly) },
        }),
        client.beta.messages.parse({
          ...request([...finished, instruction('Write the routing, doctor report and patient summary now, following sections 5-7.')]),
          output_config: { effort: 'low', format: betaZodOutputFormat(Final) },
        }),
      ]);
      usage.push(form.usage, final.usage);
      if (!refused(form)) intake = { ...intake, form: form.parsed_output!.form };
      if (!refused(final)) intake = { ...intake, ...final.parsed_output! };
    }

    console.log(`triage turn ${messages.length}: ${t.status}, ${t.urgency}, ${Math.round(elapsedSeconds)} s in, ${Date.now() - started} ms`);
    // The app reads reply/done/urgency/report; the full intake form rides along.
    res.json({
      reply: t.reply,
      done: t.status !== 'in_progress',
      urgency: t.urgency,
      report: toReport(intake),
      intake,
      usage,
    });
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
  highlights: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      flag: z.enum(['normal', 'high', 'low']),
    }),
  ),
});

app.post('/labs/analyze', async (req, res) => {
  const { base64, mimeType } = req.body as {
    base64: string;
    mimeType: string;
    fileName: string;
  };
  const file: Anthropic.Beta.BetaContentBlockParam =
    mimeType === 'application/pdf'
      ? {
          type: 'document',
          source: {
            type: 'base64',
            media_type: 'application/pdf',
            data: base64,
          },
        }
      : {
          type: 'image',
          source: {
            type: 'base64',
            media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
            data: base64,
          },
        };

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
          content: [
            file,
            {
              type: 'text',
              text: "Read this lab report. List the most clinically relevant results (at most 10), flagging each against the report's own reference range.",
            },
          ],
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

// ---------------------------------------------------------------------------
// Voice: ElevenLabs text-to-speech. The key stays here; the app gets MP3 bytes.
// What Symptym says can include health details, so this needs a BAA with
// ElevenLabs before real patients use it.
// ---------------------------------------------------------------------------

// Sarah (built-in "Mature, Reassuring"). Free ElevenLabs plans can't use Voice Library voices over the API.
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID ?? 'EXAVITQu4vr4xnSDxMaL';
const VOICE_MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2';

// GET /tts?text=... streams the audio, so the app can hand the URL straight to
// its audio player and start playing before the whole clip has arrived.
// POST { text } returns the same audio.
async function tts(rawText: unknown, res: express.Response) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return void res.status(503).json({ error: 'tts_not_configured' });
  const text = typeof rawText === 'string' ? rawText.trim().slice(0, 1000) : '';
  if (!text) return void res.status(400).json({ error: 'text_required' });
  try {
    const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}/stream?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: VOICE_MODEL }),
    });
    if (!upstream.ok || !upstream.body) {
      console.error('tts failed', upstream.status, await upstream.text());
      return void res.status(502).json({ error: 'tts_failed' });
    }
    res.type('audio/mpeg');
    Readable.fromWeb(upstream.body as never).pipe(res);
  } catch (err) {
    console.error('tts failed', err);
    if (!res.headersSent) res.status(502).json({ error: 'tts_failed' });
  }
}
app.get('/tts', (req, res) => tts(req.query.text, res));
app.post('/tts', (req, res) => tts(req.body?.text, res));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`Symptym server on http://localhost:${port}`));
