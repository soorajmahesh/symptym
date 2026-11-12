import type { ImageSourcePropType } from 'react-native';

export type Urgency = 'self_care' | 'routine' | 'urgent' | 'emergency';

export interface Profile {
  onboarded: boolean;
  firstName: string;
  lastName: string;
  phone: string;
  age: number;
  gender: string; // 'Male' | 'Female' | 'Other' | 'Prefer not to say'
  heightCm: number;
  weightKg: number;
  conditions: string[];
  allergies: string[];
  currentMedications: string[];
  address: string;
  insurance: Insurance | null;
}

export interface Insurance {
  carrier: string;
  plan: string;
  memberId: string;
  groupNumber: string;
  subscriberName: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface SuggestedMedication {
  name: string;
  dose: string;
  timesPerDay: number;
  durationDays: number;
  instructions: string;
}

/** What the AI hands the doctor before the call. A draft, never a diagnosis. */
export interface TriageReport {
  chiefComplaint: string;
  symptoms: string[];
  onset: string;
  severity: number | null; // 0-10, patient reported; null when not asked
  relevantHistory: string[];
  redFlags: string[];
  likelyConditions: { name: string; likelihood: 'high' | 'medium' | 'low' }[];
  suggestedPlan: string[]; // one step per item
  suggestedMedications: SuggestedMedication[];
  specialty: string;
  urgency: Urgency;
  patientEdited?: boolean; // the patient corrected "What you told us" after the intake
}

/**
 * The full intake form triage fills in (server/src/intake.ts). Only the parts
 * the app shows are typed here; the rest is kept as-is.
 */
export interface Intake {
  status: 'in_progress' | 'complete' | 'emergency';
  form: Record<string, unknown>;
  routing: { specialty: string; reason: string; alternatives: string[]; visitType: 'video' | 'in_person' | 'either'; inPersonReason: string | null } | null;
  doctorReport: {
    oneLiner: string;
    historyNarrative: string;
    pertinentPositives: string[];
    pertinentNegatives: string[];
    redFlags: string[];
    relevantBackground: string[];
    possibleCauses: { name: string; likelihood: 'high' | 'medium' | 'low'; why: string }[];
    suggestedQuestionsForDoctor: string[];
    suggestedWorkup: string[];
    suggestedPlan: string[];
    suggestedMedications: SuggestedMedication[];
    gaps: string[];
    routingReason: string;
  } | null;
  patientSummary: {
    whatYouToldUs: string;
    whoYoullSee: string;
    whyThisDoctor: string;
    whatHappensNext: string;
    whileYouWait: string[];
    getHelpRightAwayIf: string[];
  } | null;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  rating: number;
  years: number;
  photo?: ImageSourcePropType;
  qualifications?: string; // shown under the name, e.g. "MD · Board-certified in Family Medicine"
  bio?: string;
  education?: string[];
  languages?: string[];
  licensedIn?: string[];
}

export interface Consult {
  id: string;
  createdAt: number;
  messages: Message[];
  report?: TriageReport;
  intake?: Intake;
  status: 'triage' | 'ready' | 'completed' | 'emergency';
  doctor?: Doctor;
  doctorNotes?: string;
  prescriptionId?: string;
  appointment?: { specialty: string; doctorName: string; at: number; location: string };
}

export interface RxItem {
  id: string;
  name: string;
  dose: string;
  times: string[]; // "08:00"
  durationDays: number;
  instructions: string;
  price: number;
}

export interface Prescription {
  id: string;
  consultId: string;
  doctorName: string;
  createdAt: number;
  items: RxItem[];
}

export type OrderStatus = 'placed' | 'packed' | 'out_for_delivery' | 'delivered';

export interface Order {
  id: string;
  prescriptionId: string;
  placedAt: number;
  address: string;
  items: { name: string; dose: string; price: number }[];
  deliveryFee: number;
  total: number;
}

export interface LabReport {
  id: string;
  name: string;
  date: string;
  fileName?: string;
  summary: string;
  highlights: { label: string; value: string; flag: 'normal' | 'high' | 'low' }[];
}

/** Latest readings from Apple Health. A field is null when the phone has no data for it. */
export interface Wearable {
  source: string;
  syncedAt: number;
  restingHeartRate: number | null;
  heartRate: number | null;
  steps: number | null;
  sleepHours: number | null;
  spo2: number | null;
  hrv: number | null;
}
