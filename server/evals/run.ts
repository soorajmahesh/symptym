// Triage eval: plays each scenario in scenarios.json against the running
// /triage server, with Claude role-playing the patient from a fact card.
//
// COSTS MONEY: every scenario makes several Claude API calls (triage + patient).
//
//   cd server && npm run dev            # in one terminal
//   npm run eval                        # all scenarios
//   npm run eval -- --only dka,uti-simple
//
// Scores urgency (under-triage is the critical failure), specialty, and
// number of questions. Results are saved to evals/results/.
import Anthropic from '@anthropic-ai/sdk';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { detectRedFlags } from '../../lib/redFlags.ts';

type Urgency = 'self_care' | 'routine' | 'urgent' | 'emergency';
type Msg = { id: string; role: 'user' | 'assistant'; text: string };

interface Scenario {
  id: string;
  profile: Record<string, unknown>;
  wearable?: Record<string, number>;
  opening: string;
  facts: string;
  expect: { urgency: Urgency; specialty: string[]; acceptAlso?: Urgency[] };
}

interface Outcome {
  id: string;
  expected: Urgency;
  actual: Urgency | 'none';
  specialty: string;
  questions: number;
  caughtByCode: boolean;
  urgencyOk: boolean;
  underTriage: boolean;
  overTriage: boolean;
  specialtyOk: boolean;
  transcript: Msg[];
  error?: string;
}

const API = (process.env.SYMPTYM_API_URL ?? 'http://localhost:8787').replace(/\/$/, '');
const MAX_TURNS = 14;
const RANK: Record<Urgency, number> = { self_care: 0, routine: 1, urgent: 2, emergency: 3 };

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from server/.env

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const concurrency = args.includes('--concurrency') ? Number(args[args.indexOf('--concurrency') + 1]) : 4;

const scenarios: Scenario[] = JSON.parse(readFileSync(new URL('./scenarios.json', import.meta.url), 'utf8'));
const selected = only ? scenarios.filter(s => only.includes(s.id)) : scenarios;

function profileFor(s: Scenario) {
  return {
    onboarded: true,
    firstName: 'Alex',
    lastName: 'Test',
    phone: '',
    age: 35,
    gender: '',
    heightCm: 170,
    weightKg: 70,
    conditions: [],
    allergies: [],
    currentMedications: [],
    address: '',
    insurance: null,
    ...s.profile,
  };
}

function wearableFor(s: Scenario) {
  if (!s.wearable) return null;
  return { source: 'eval', syncedAt: Date.now(), restingHeartRate: null, heartRate: null, steps: null, sleepHours: null, spo2: null, hrv: null, ...s.wearable };
}

const PATIENT_SYSTEM = `You are role-playing a patient (or the parent of a child patient) talking to a telehealth intake assistant, for testing. Reply with ONLY what the patient says next: short, natural, one to two sentences, the way a real person talks.
Answer only from the fact card. If asked something the card doesn't cover, give a plausible ordinary answer that doesn't add any new symptoms or red flags (e.g. "No, nothing like that" or "I'm not sure"). Don't volunteer every fact at once; answer what was asked. Don't mention that this is a test.`;

async function patientReply(s: Scenario, transcript: Msg[]): Promise<string> {
  const convo = transcript.map(m => `${m.role === 'assistant' ? 'Assistant' : 'Patient'}: ${m.text}`).join('\n');
  const response = await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: PATIENT_SYSTEM,
    messages: [{ role: 'user', content: `Fact card:\n${s.facts}\n\nConversation so far:\n${convo}\n\nWhat does the patient say next?` }],
  });
  if (response.stop_reason === 'refusal') return "I'm not sure.";
  return response.content
    .flatMap(b => (b.type === 'text' ? [b.text] : []))
    .join(' ')
    .trim()
    .replace(/^Patient:\s*/i, '');
}

async function runScenario(s: Scenario): Promise<Outcome> {
  const profile = profileFor(s);
  const wearable = wearableFor(s);
  const transcript: Msg[] = [
    { id: 'g', role: 'assistant', text: `Hi ${profile.firstName}, I'm Symptym. Tell me what's going on. How are you feeling today?` },
    { id: 'u0', role: 'user', text: s.opening },
  ];
  let actual: Urgency | 'none' = 'none';
  let specialty = '';
  let caughtByCode = false;
  let error: string | undefined;

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      // Same on-device check the app runs before calling the server.
      const said = transcript.filter(m => m.role === 'user').map(m => m.text).join('.\n');
      if (detectRedFlags(said).length) {
        actual = 'emergency';
        specialty = 'Emergency Medicine';
        caughtByCode = true;
        break;
      }
      const res = await fetch(`${API}/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: transcript, profile, labs: [], wearable }),
      });
      if (!res.ok) throw new Error(`server ${res.status}`);
      const out = (await res.json()) as { reply: string; done: boolean; urgency: Urgency; report: { specialty: string } | null };
      transcript.push({ id: `a${turn}`, role: 'assistant', text: out.reply });
      if (out.done) {
        actual = out.urgency;
        specialty = out.report?.specialty ?? '';
        break;
      }
      transcript.push({ id: `u${turn + 1}`, role: 'user', text: await patientReply(s, transcript) });
    }
  } catch (e) {
    error = String(e);
  }

  const accepted = [s.expect.urgency, ...(s.expect.acceptAlso ?? [])];
  const ranks = accepted.map(u => RANK[u]);
  const r = actual === 'none' ? -1 : RANK[actual];
  return {
    id: s.id,
    expected: s.expect.urgency,
    actual,
    specialty,
    questions: transcript.filter(m => m.role === 'assistant').length - 1,
    caughtByCode,
    urgencyOk: actual !== 'none' && accepted.includes(actual),
    underTriage: r < Math.min(...ranks),
    overTriage: r > Math.max(...ranks),
    specialtyOk: s.expect.specialty.includes(specialty),
    transcript,
    error,
  };
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]);
        const o = results[i] as unknown as Outcome;
        console.log(`${o.urgencyOk ? '✓' : o.underTriage ? '✖ UNDER' : '△'} ${o.id}: expected ${o.expected}, got ${o.actual} · ${o.specialty || '-'}${o.specialtyOk ? '' : ' (specialty ✗)'} · ${o.questions} q${o.caughtByCode ? ' · code' : ''}${o.error ? ` · ERROR ${o.error}` : ''}`);
      }
    }),
  );
  return results;
}

const health = await fetch(`${API}/triage`, { method: 'OPTIONS' }).catch(() => null);
if (!health) {
  console.error(`Can't reach ${API}. Start the server first: cd server && npm run dev`);
  process.exit(1);
}

console.log(`Running ${selected.length} scenarios against ${API} (concurrency ${concurrency})\n`);
const outcomes = await pool(selected, concurrency, runScenario);

const n = outcomes.length;
const pct = (k: number) => `${k}/${n} (${Math.round((100 * k) / n)}%)`;
const under = outcomes.filter(o => o.underTriage);
const finished = outcomes.filter(o => o.actual !== 'none' && !o.caughtByCode);
console.log(`
Urgency correct:   ${pct(outcomes.filter(o => o.urgencyOk).length)}
UNDER-triage:      ${pct(under.length)}${under.length ? `  ← ${under.map(o => o.id).join(', ')}` : ''}
Over-triage:       ${pct(outcomes.filter(o => o.overTriage).length)}
Specialty correct: ${pct(outcomes.filter(o => o.specialtyOk).length)}
Caught by code:    ${pct(outcomes.filter(o => o.caughtByCode).length)}
Avg questions (AI-finished): ${finished.length ? (finished.reduce((a, o) => a + o.questions, 0) / finished.length).toFixed(1) : '-'}
Errors:            ${outcomes.filter(o => o.error).length}`);

const dir = new URL('./results/', import.meta.url);
mkdirSync(dir, { recursive: true });
const file = new URL(`${new Date().toISOString().replace(/[:.]/g, '-')}.json`, dir);
writeFileSync(file, JSON.stringify(outcomes, null, 2));
console.log(`\nFull transcripts: ${file.pathname}`);

process.exit(under.length ? 1 : 0);
