import { z } from 'zod';
import { SPECIALTIES } from './specialties.js';

// The intake form Opus fills in every turn (prompts/triage.md, section 4).
// Nullable fields mean "not asked yet"; "unknown" / "declined" are strings.

const Urgency = z.enum(['self_care', 'routine', 'urgent', 'emergency']);
const Likelihood = z.enum(['high', 'medium', 'low']);
// Form values are plain text: "" = not asked yet, "unknown", "declined", or
// the answer. (Nullable fields everywhere make the output grammar too large.)
const str = z.string();
const list = z.array(z.string());

const Form = z.object({
  informant: z.string().describe('self, parent, caregiver or other'),
  patient: z.object({ age: str, sex: str, pregnancyStatus: z.string().describe('not_applicable, not_pregnant, possible, pregnant, postpartum, unknown, or ""'), pregnancyWeeks: str }),
  chiefComplaint: z.object({ patientWords: str, summary: str, otherConcerns: list }),
  symptomStory: z.object({
    onset: str,
    suddenOrGradual: str,
    duration: str,
    course: z.string().describe('better, worse, same, comes_and_goes, or ""'),
    location: str,
    radiation: str,
    character: str,
    severity0to10: z.string().describe('A number from 0 to 10, or ""'),
    timing: str,
    aggravating: list,
    relieving: list,
    triedSoFar: list.describe('"what: result" for each thing tried'),
    previousEpisodes: str,
  }),
  associatedSymptoms: z.object({
    positives: list,
    negatives: list.describe('Symptoms the patient does NOT have, named as the symptom itself ("fever", "numbness", "trouble bearing weight"), never as an ability ("able to walk")'),
  }),
  safetyScreen: z.object({ asked: list, present: list }),
  measurements: z.object({ temperatureF: str, bloodPressure: str, heartRate: str, spo2: str, bloodGlucose: str, source: str }),
  background: z.object({
    conditions: list,
    surgeries: list,
    medications: list.describe('"name dose (taking as prescribed?)" for each'),
    recentMedicationChanges: list,
    otcAndSupplements: list,
    allergies: list.describe('"substance: reaction" for each'),
  }),
  social: z.object({ smoking: str, alcohol: str, drugs: str, occupation: str, recentTravel: str, sickContacts: str }),
  reproductive: z.object({ lastPeriod: str, contraception: str, newPartners: str }),
  familyHistory: list,
  impact: str,
  patientPerspective: z.object({ theyThink: str, mainWorry: str, hopesFor: str, questionsForDoctor: list }),
  relevantLabsAndWearable: list,
  gaps: list,
});

const Routing = z.object({
  specialty: z.enum(SPECIALTIES).describe('Chosen with the rules in section 5'),
  reason: z.string().describe('One sentence: why this specialty'),
  alternatives: z.array(z.string()),
  visitType: z.enum(['video', 'in_person', 'either']),
  inPersonReason: z.string().describe('Why the visit should be in person, or ""'),
});

const DoctorReport = z.object({
  oneLiner: z.string(),
  historyNarrative: z.string(),
  pertinentPositives: z.array(z.string()),
  pertinentNegatives: z.array(z.string()),
  redFlags: z.array(z.string()),
  relevantBackground: z.array(z.string()),
  possibleCauses: z.array(z.object({ name: z.string(), likelihood: Likelihood, why: z.string() })),
  suggestedQuestionsForDoctor: z.array(z.string()),
  suggestedWorkup: z.array(z.string()),
  suggestedPlan: z.array(z.string()).describe('Steps for the clinician to review, one short action per item'),
  suggestedMedications: z.array(
    z.object({ name: z.string(), dose: z.string(), timesPerDay: z.number(), durationDays: z.number(), instructions: z.string() }),
  ),
  gaps: z.array(z.string()),
  routingReason: z.string(),
});

const PatientSummary = z.object({
  whatYouToldUs: z.string(),
  whoYoullSee: z.string(),
  whyThisDoctor: z.string(),
  whatHappensNext: z.string(),
  whileYouWait: z.array(z.string()),
  getHelpRightAwayIf: z.array(z.string()),
});

/** What Opus returns on every interview turn: just the next thing to say. */
export const Turn = z.object({
  status: z.enum(['in_progress', 'complete', 'emergency']),
  reply: z.string().describe('Exactly what to say to the patient now, spoken aloud'),
  urgency: Urgency,
});

/** Written once, after the interview ends: the filled-in form (section 4)... */
export const FormOnly = z.object({ form: Form });
/** ...and, in parallel, the routing and both write-ups (sections 5-7). */
export const Final = z.object({ routing: Routing, doctorReport: DoctorReport, patientSummary: PatientSummary });

export type Intake = z.infer<typeof Turn> & {
  form: z.infer<typeof Form> | null;
  routing: z.infer<typeof Routing> | null; doctorReport: z.infer<typeof DoctorReport> | null; patientSummary: z.infer<typeof PatientSummary> | null };

/**
 * The app's report shape, derived from a finished intake, so screens that
 * predate the intake form (care list, call, pharmacy) keep working.
 */
export function toReport(i: Intake) {
  if (!i.routing || !i.doctorReport || !i.form) return null;
  const { form, doctorReport: d } = i;
  return {
    chiefComplaint: form.chiefComplaint.summary || form.chiefComplaint.patientWords || 'Unknown',
    symptoms: [...form.associatedSymptoms.positives, ...form.associatedSymptoms.negatives.map(n => (/^no\b/i.test(n) ? n : `No ${n}`))],
    onset: form.symptomStory.onset || 'Unknown',
    severity: /\d/.test(form.symptomStory.severity0to10) ? Math.min(10, Number(form.symptomStory.severity0to10.match(/\d+/)![0])) : null,
    relevantHistory: d.relevantBackground,
    redFlags: d.redFlags,
    likelyConditions: d.possibleCauses.map(({ name, likelihood }) => ({ name, likelihood })),
    suggestedPlan: d.suggestedPlan,
    suggestedMedications: d.suggestedMedications,
    specialty: i.routing.specialty,
    urgency: i.urgency,
  };
}
