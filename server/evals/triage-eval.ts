// Runs the made-up patients in scenarios.ts through the real /triage endpoint
// (Claude Opus with the intake guide) and reports urgency, specialty, question
// count and cost. Claude Haiku plays each patient from their facts.
//
//   npx tsx --env-file=.env evals/triage-eval.ts [scenario-id ...]
//
// Needs the server running (npm run dev). Spends real API credits; stops
// starting new turns once MAX_SPEND_USD is reached.

import Anthropic from '@anthropic-ai/sdk';
import { mkdirSync, writeFileSync } from 'node:fs';
import { SCENARIOS, type Scenario } from './scenarios.js';

const SERVER = process.env.TRIAGE_URL ?? 'http://localhost:8787';
const PATIENT_MODEL = 'claude-haiku-5-5';
const MAX_TURNS = 16;
const MAX_SPEND_USD = Number(process.env.MAX_SPEND_USD ?? 6);

// $ per million tokens.
const PRICES = {
  opus: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  haiku: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

let spent = 0;
const cost = (u: any, p: (typeof PRICES)['opus']) =>
  ((u?.input_tokens ?? 0) * p.input +
    (u?.output_tokens ?? 0) * p.output +
    (u?.cache_read_input_tokens ?? 0) * p.cacheRead +
    (u?.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
  1e6;

const client = new Anthropic();

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

async function patientSays(s: Scenario, transcript: Msg[]) {
  // From the patient's side, Symptym's lines are the "user" turns.
  const messages: Anthropic.MessageParam[] = transcript.map(m => ({ role: m.role === 'assistant' ? 'user' : 'assistant', content: m.text }));
  const res = await client.messages.create({
    model: PATIENT_MODEL,
    max_tokens: 2000,
    output_config: { effort: 'low' },
    system: `You are role-playing a patient talking to a medical intake app, for a software test. Stay in character and speak like a real person on the phone: one or two short sentences, plain words.

Answer only what you're asked. Don't volunteer extra symptoms or guess a diagnosis. Use only these facts; if asked something they don't cover, give a short, ordinary answer that doesn't add any new serious symptom (e.g. "No, nothing like that").

Facts:
${s.facts}`,
    messages,
  });
  spent += cost(res.usage, PRICES.haiku);
  return res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join(' ').trim();
}

async function run(s: Scenario) {
  const profile = { onboarded: true, lastName: '', phone: '', address: '', insurance: null, ...s.profile };
  const transcript: Msg[] = [{ role: 'assistant', text: `Hi ${s.profile.firstName}, I'm Symptym. Tell me what's going on. How are you feeling today?` }];
  let last: any = null;
  let opusCost = 0;
  let questions = 0;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (spent >= MAX_SPEND_USD) return { s, transcript, last, opusCost, questions, stopped: 'spend cap reached' };
    transcript.push({ role: 'user', text: await patientSays(s, transcript) });
    const res = await fetch(`${SERVER}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: transcript, profile, labs: [], wearable: null }),
    });
    if (!res.ok) return { s, transcript, last, opusCost, questions, stopped: `server ${res.status}` };
    last = await res.json();
    // The server returns one usage entry per Opus call (interview turn, plus the final write-up).
    const c = [last.usage ?? []].flat().reduce((sum: number, u: any) => sum + cost(u, PRICES.opus), 0);
    opusCost += c;
    spent += c;
    transcript.push({ role: 'assistant', text: last.reply });
    if (last.done) break;
    questions++;
  }
  return { s, transcript, last, opusCost, questions, stopped: last?.done ? null : 'turn limit' };
}

const only = process.argv.slice(2);
const chosen = only.length ? SCENARIOS.filter(s => only.includes(s.id)) : SCENARIOS;
const started = Date.now();
const results = await Promise.all(chosen.map(s => run(s).catch(err => ({ s, transcript: [], last: null, opusCost: 0, questions: 0, stopped: String(err) }))));

let md = `# Triage eval, ${new Date().toISOString()}\n\n`;
md += `| Scenario | Urgency (expected) | Specialty (expected) | Questions | Opus cost | Result |\n|---|---|---|---|---|---|\n`;
let passed = 0;
for (const r of results) {
  const urg = r.last?.urgency ?? '—';
  const spec = r.last?.intake?.routing?.specialty ?? r.last?.report?.specialty ?? '—';
  const ok = !r.stopped && r.s.expect.urgency.includes(urg) && r.s.expect.specialty.includes(spec);
  if (ok) passed++;
  md += `| ${r.s.title} | ${urg} (${r.s.expect.urgency.join('/')}) | ${spec} (${r.s.expect.specialty.join('/')}) | ${r.questions} | $${r.opusCost.toFixed(3)} | ${ok ? 'PASS' : `FAIL${r.stopped ? `: ${r.stopped}` : ''}`} |\n`;
}
md += `\n**${passed}/${results.length} passed.** Total spend $${spent.toFixed(2)} (Opus + Haiku patient), ${Math.round((Date.now() - started) / 1000)}s.\n`;
for (const r of results) {
  md += `\n---\n\n## ${r.s.title}\n\n`;
  for (const m of r.transcript) md += `**${m.role === 'assistant' ? 'Symptym' : 'Patient'}:** ${m.text}\n\n`;
  const ps = r.last?.intake?.patientSummary;
  const dr = r.last?.intake?.doctorReport;
  if (dr) md += `**Doctor one-liner:** ${dr.oneLiner}\n\n**Routing:** ${r.last.intake.routing?.specialty}: ${r.last.intake.routing?.reason}\n\n`;
  if (ps) md += `**Get help right away if:** ${ps.getHelpRightAwayIf.join('; ')}\n\n`;
}

mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
const out = new URL(`./results/${new Date().toISOString().replace(/[:.]/g, '-')}.md`, import.meta.url);
writeFileSync(out, md);
writeFileSync(out.pathname.replace(/\.md$/, '.json'), JSON.stringify(results.map(r => ({ id: r.s.id, transcript: r.transcript, final: r.last, opusCost: r.opusCost })), null, 2));
console.log(md.split('\n---\n')[0]);
console.log(`Full transcripts: ${out.pathname}`);
