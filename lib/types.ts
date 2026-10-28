export type Urgency = 'self_care' | 'routine' | 'urgent' | 'emergency';

export interface Profile {
  onboarded: boolean;
  firstName: string;
  lastName: string;
  phone: string;
  age: number;
  gender: string; // 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say'
  heightCm: number;
  weightKg: number;
  conditions: string[];
  allergies: string[];
  currentMedications: string[];
  address: string;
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
  severity: number; // 1-10, patient reported
  relevantHistory: string[];
  redFlags: string[];
  likelyConditions: { name: string; likelihood: 'high' | 'medium' | 'low' }[];
  suggestedPlan: string;
  suggestedMedications: SuggestedMedication[];
  specialty: string;
  urgency: Urgency;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  rating: number;
  years: number;
}

export interface Consult {
  id: string;
  createdAt: number;
  messages: Message[];
  report?: TriageReport;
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

export interface Wearable {
  source: string;
  syncedAt: number;
  restingHeartRate: number;
  heartRate: number;
  steps: number;
  sleepHours: number;
  spo2: number;
  hrv: number;
}
