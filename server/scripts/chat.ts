// Text-only intake test: chat with the triage server from the terminal.
// No app, no voice, no database. Run the server first (npm run dev), then: npm run chat
import { createInterface } from 'node:readline/promises';

const API = process.env.API_URL ?? 'http://localhost:8787';
const profile = { firstName: 'Test', age: 34, sex: 'male', heightCm: 178, weightKg: 75, conditions: [], allergies: [], medications: [] };

const rl = createInterface({ input: process.stdin, output: process.stdout });
const messages: { role: 'user' | 'assistant'; text: string }[] = [];
const started = Date.now();
const clock = () => {
  const s = Math.round((Date.now() - started) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const greeting = "Hi Test, I'm Symptym. What's going on?";
messages.push({ role: 'assistant', text: greeting });
console.log(`\n[${clock()}] Symptym: ${greeting}`);

for (;;) {
  const text = (await rl.question('You: ')).trim();
  if (!text) continue;
  messages.push({ role: 'user', text });
  const res = await fetch(`${API}/triage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, profile, labs: [], wearable: null, elapsedSeconds: (Date.now() - started) / 1000 }),
  });
  if (!res.ok) {
    console.log(`Server error ${res.status}`);
    messages.pop();
    continue;
  }
  const r = await res.json();
  messages.push({ role: 'assistant', text: r.reply });
  console.log(`[${clock()}] Symptym: ${r.reply}`);
  if (r.done) {
    const questions = messages.filter(m => m.role === 'assistant').length - 1;
    console.log(`\n--- Done in ${clock()} · ${questions} replies · urgency ${r.urgency} · ${r.report?.specialty ?? 'no specialty'} ---`);
    break;
  }
}
rl.close();
