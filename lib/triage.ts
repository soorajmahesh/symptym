import { detectRedFlags } from './redFlags';
import type { Intake, LabReport, Message, Profile, SuggestedMedication, TriageReport, Urgency, Wearable } from './types';

/** Set EXPO_PUBLIC_API_URL (e.g. http://localhost:8787) to use the Claude-powered server. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';

export interface TriageContext {
  messages: Message[];
  profile: Profile;
  labs: LabReport[];
  wearable: Wearable | null;
  elapsedSeconds?: number; // time since the intake started; the server caps it at 3 minutes
}

export interface TurnResult {
  reply: string;
  done: boolean;
  urgency: Urgency;
  report: TriageReport | null;
  intake?: Intake; // present when the Claude server answered
}

export function greetingFor(profile: Profile) {
  return `Hi ${profile.firstName || 'there'}, I'm Symptym. What's going on?`;
}

export async function nextTurn(ctx: TriageContext): Promise<TurnResult> {
  // Check everything the patient has said, so combinations across messages
  // ("I'm 30 weeks pregnant" ... "there's some bleeding") are caught too.
  const said = ctx.messages.filter(m => m.role === 'user').map(m => m.text).join('.\n');
  const flags = detectRedFlags(said);
  if (flags.length) return emergencyResult(ctx, flags);

  if (API_URL) {
    try {
      const res = await fetch(`${API_URL}/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ctx),
      });
      if (res.ok) return (await res.json()) as TurnResult;
      console.log(`[triage] server answered ${res.status}; using the offline script`);
    } catch (err) {
      // Server unreachable: fall through to the offline engine so the patient is never stuck.
      console.log('[triage] server unreachable; using the offline script', err);
    }
  }
  return localTurn(ctx);
}

// ---------------------------------------------------------------------------
// Offline engine: a fixed interview so the app works with no backend.
// ---------------------------------------------------------------------------

type Category = 'respiratory' | 'headache' | 'gi' | 'skin' | 'urinary' | 'general';

const CATEGORY_RULES: { cat: Category; pattern: RegExp }[] = [
  { cat: 'respiratory', pattern: /cough|throat|fever|cold|flu|congest|sneez|runny nose|chills/i },
  { cat: 'headache', pattern: /head ?ache|migraine|head hurts|pressure in my head/i },
  { cat: 'gi', pattern: /stomach|nause|vomit|diarr|belly|abdom|throw(ing)? up|cramp/i },
  { cat: 'skin', pattern: /rash|itch|hives|skin|bump|spots/i },
  { cat: 'urinary', pattern: /pee|urinat|bladder|burn(s|ing)? when/i },
];

const FOLLOW_UP: Record<Category, string> = {
  respiratory: 'Do you have a fever, and are you short of breath at all?',
  headache: 'Any vision changes, a stiff neck, or sensitivity to light?',
  gi: 'Any blood in your vomit or stool, and can you keep fluids down?',
  skin: 'Is the rash spreading, and did you try any new foods, soaps or medicines recently?',
  urinary: 'Any fever, back pain, or blood in your urine?',
  general: 'Any other symptoms, like fever, nausea, dizziness, or pain somewhere else?',
};

const PLAYBOOK: Record<Category, { specialty: string; conditions: TriageReport['likelyConditions']; plan: string[]; meds: SuggestedMedication[] }> = {
  respiratory: {
    specialty: 'General Practice',
    conditions: [
      { name: 'Viral upper respiratory infection', likelihood: 'high' },
      { name: 'Influenza', likelihood: 'medium' },
      { name: 'Strep throat', likelihood: 'low' },
    ],
    plan: ['Rest, fluids, and symptom relief.', 'Doctor to check whether a flu or strep test is needed.'],
    meds: [{ name: 'Acetaminophen', dose: '500 mg', timesPerDay: 3, durationDays: 5, instructions: 'Take with water as needed for fever or pain.' }],
  },
  headache: {
    specialty: 'General Practice',
    conditions: [
      { name: 'Tension-type headache', likelihood: 'high' },
      { name: 'Migraine', likelihood: 'medium' },
      { name: 'Dehydration', likelihood: 'low' },
    ],
    plan: ['Hydrate, rest in a dark room, limit screens.', 'Doctor to review triggers.'],
    meds: [{ name: 'Ibuprofen', dose: '400 mg', timesPerDay: 3, durationDays: 3, instructions: 'Take with food.' }],
  },
  gi: {
    specialty: 'Gastroenterology',
    conditions: [
      { name: 'Viral gastroenteritis', likelihood: 'high' },
      { name: 'Food poisoning', likelihood: 'medium' },
    ],
    plan: ['Small sips of fluids, bland diet.', 'Doctor to assess hydration.'],
    meds: [
      { name: 'Oral rehydration salts', dose: '1 sachet', timesPerDay: 3, durationDays: 3, instructions: 'Dissolve in 200 ml water.' },
      { name: 'Ondansetron', dose: '4 mg', timesPerDay: 2, durationDays: 2, instructions: 'For nausea. Let it dissolve on the tongue.' },
    ],
  },
  skin: {
    specialty: 'Dermatology',
    conditions: [
      { name: 'Contact dermatitis', likelihood: 'high' },
      { name: 'Allergic reaction (mild)', likelihood: 'medium' },
    ],
    plan: ['Avoid the trigger, cool compresses.', 'Doctor to look at the rash on video.'],
    meds: [{ name: 'Cetirizine', dose: '10 mg', timesPerDay: 1, durationDays: 7, instructions: 'Take at night; may cause drowsiness.' }],
  },
  urinary: {
    specialty: 'General Practice',
    conditions: [{ name: 'Urinary tract infection', likelihood: 'high' }],
    plan: ['Fluids.', 'Doctor to decide on antibiotics (note penicillin allergy if present).'],
    meds: [{ name: 'Nitrofurantoin', dose: '100 mg', timesPerDay: 2, durationDays: 5, instructions: 'Take with food. Finish the full course.' }],
  },
  general: {
    specialty: 'Internal Medicine',
    conditions: [{ name: 'Needs clinician evaluation', likelihood: 'medium' }],
    plan: ['Doctor to evaluate on video.'],
    meds: [],
  },
};

function categorize(text: string): Category {
  return CATEGORY_RULES.find(r => r.pattern.test(text))?.cat ?? 'general';
}

function localTurn(ctx: TriageContext): TurnResult {
  const answers = ctx.messages.filter(m => m.role === 'user').map(m => m.text);
  const cat = categorize(answers.join(' '));
  const questions = [
    'Got it. When did this start?',
    'On a scale of 1 to 10, how bad is it right now?',
    FOLLOW_UP[cat],
    'Have you taken anything for it so far?',
    'Last one. Is there anything else the doctor should know?',
  ];
  const step = answers.length - 1;
  if (step < questions.length) {
    return { reply: questions[step], done: false, urgency: 'routine', report: null };
  }
  const report = buildLocalReport(ctx, answers, cat);
  return {
    reply: `Thanks. I've put together a report for the doctor. ${report.urgency === 'urgent' ? "This sounds like it needs attention soon, so I'm connecting you to a doctor now." : "Let's get you in front of a doctor."}`,
    done: true,
    urgency: report.urgency,
    report,
  };
}

function buildLocalReport(ctx: TriageContext, answers: string[], cat: Category): TriageReport {
  const [complaint, onset, severityText, followUp, tried, extra] = answers;
  const severity = Math.min(10, Math.max(1, parseInt(severityText?.match(/\d+/)?.[0] ?? '5', 10)));
  const pb = PLAYBOOK[cat];
  const urgency: Urgency = severity >= 8 ? 'urgent' : severity <= 3 && cat !== 'general' ? 'self_care' : 'routine';
  return {
    chiefComplaint: complaint,
    symptoms: [complaint, followUp, extra].filter((s): s is string => !!s && !/^(no|nope|none|nothing)\.?$/i.test(s.trim())),
    onset: onset ?? 'Unknown',
    severity,
    relevantHistory: historyNotes(ctx, tried),
    redFlags: [],
    likelyConditions: pb.conditions,
    suggestedPlan: pb.plan,
    suggestedMedications: pb.meds.filter(m => !ctx.profile.allergies.some(a => m.name.toLowerCase().includes(a.toLowerCase()))),
    specialty: pb.specialty,
    urgency,
  };
}

function historyNotes(ctx: TriageContext, tried?: string) {
  const { profile, wearable, labs } = ctx;
  const notes = [
    `${profile.age}y${profile.gender ? `, ${profile.gender}` : ''}, ${profile.heightCm} cm, ${profile.weightKg} kg`,
    ...profile.conditions.map(c => `Condition: ${c}`),
    ...profile.allergies.map(a => `Allergy: ${a}`),
    ...profile.currentMedications.map(m => `Takes: ${m}`),
  ];
  if (tried) notes.push(`Tried so far: ${tried}`);
  if (wearable?.heartRate != null && wearable.restingHeartRate != null && wearable.heartRate - wearable.restingHeartRate > 15)
    notes.push(`Wearable: heart rate ${wearable.heartRate} bpm vs resting ${wearable.restingHeartRate}`);
  if (wearable?.sleepHours != null && wearable.sleepHours < 6) notes.push(`Wearable: only ${wearable.sleepHours}h sleep`);
  for (const lab of labs.slice(0, 2)) {
    for (const h of lab.highlights.filter(h => h.flag !== 'normal')) notes.push(`Lab (${lab.date}): ${h.label} ${h.value} (${h.flag})`);
  }
  return notes;
}

function emergencyResult(ctx: TriageContext, flags: string[]): TurnResult {
  const complaint = ctx.messages.find(m => m.role === 'user')?.text ?? '';
  return {
    reply: 'What you described can be serious. Please call emergency services now. I can dial for you.',
    done: true,
    urgency: 'emergency',
    report: {
      chiefComplaint: complaint,
      symptoms: ctx.messages.filter(m => m.role === 'user').map(m => m.text),
      onset: 'Unknown',
      severity: 10,
      relevantHistory: historyNotes(ctx),
      redFlags: flags,
      likelyConditions: [],
      suggestedPlan: ['Emergency evaluation needed.'],
      suggestedMedications: [],
      specialty: 'Emergency Medicine',
      urgency: 'emergency',
    },
  };
}

// ---------------------------------------------------------------------------
// Lab report reading
// ---------------------------------------------------------------------------

export async function analyzeLab(file: { uri: string; name: string; mimeType?: string }): Promise<Omit<LabReport, 'id'>> {
  if (API_URL) {
    try {
      const base64 = await readBase64(file.uri);
      const res = await fetch(`${API_URL}/labs/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, mimeType: file.mimeType ?? 'application/pdf', base64 }),
      });
      if (res.ok) return { ...(await res.json()), fileName: file.name };
    } catch {
      // fall back below
    }
  }
  return {
    name: file.name.replace(/\.[a-z]+$/i, ''),
    date: new Date().toISOString().slice(0, 10),
    fileName: file.name,
    summary: 'Saved. Connect the Symptym server to have AI read the values from this report.',
    highlights: [],
  };
}

async function readBase64(uri: string) {
  const blob = await (await fetch(uri)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
