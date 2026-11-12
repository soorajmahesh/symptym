import { supabase } from './supabase';
import type { Consult, LabReport, Prescription, Urgency } from './types';

// The doctor side: their own record, the patient queue, and one patient's
// full consult. Row-level security decides what a doctor may read: nothing
// until their account is verified, then only patients who joined the queue.

export interface DoctorAccount {
  id: string;
  first_name: string;
  last_name: string;
  specialty: string | null;
  license_state: string | null;
  license_number: string | null;
  npi: string | null;
  years: number | null;
  onboarded: boolean;
  verified: boolean;
}

export type QueueStatus = 'waiting' | 'in_visit' | 'done';

export interface QueueItem {
  id: string;
  patientId: string;
  specialty: string | null;
  urgency: Urgency | null;
  queueStatus: QueueStatus;
  queuedAt: string | null;
  doctorId: string | null;
  consult: Consult;
}

export interface PatientChart {
  item: QueueItem;
  name: string;
  age: number | null;
  gender: string;
  heightCm: number | null;
  weightLb: number | null;
  conditions: string[];
  allergies: string[];
  medications: string[];
  labs: LabReport[];
  wearable: { source: string; synced_at: string; heart_rate: number | null; resting_heart_rate: number | null; spo2: number | null; sleep_hours: number | null; steps: number | null; hrv: number | null } | null;
}

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** Creates the signed-in user's doctor record if needed and returns it. */
export async function ensureDoctor(): Promise<DoctorAccount> {
  const { data, error } = await supabase.rpc('ensure_doctor');
  fail(error);
  return data as DoctorAccount;
}

export async function saveDoctor(patch: Partial<Omit<DoctorAccount, 'id' | 'verified'>>) {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('signed_out');
  const { error } = await supabase.from('doctors').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
  fail(error);
}

const URGENCY_ORDER: Record<string, number> = { emergency: 0, urgent: 1, routine: 2, self_care: 3 };

const toItem = (r: any): QueueItem => ({
  id: r.id,
  patientId: r.patient_id,
  specialty: r.specialty,
  urgency: r.urgency,
  queueStatus: r.queue_status,
  queuedAt: r.queued_at,
  doctorId: r.doctor_id,
  consult: r.data,
});

/** This doctor's specialty line (row-level security limits it), most urgent first, then longest waiting. */
export async function fetchQueue(): Promise<QueueItem[]> {
  const { data, error } = await supabase
    .from('consults')
    .select('id, patient_id, specialty, urgency, queue_status, queued_at, doctor_id, data')
    .in('queue_status', ['waiting', 'in_visit'])
    .order('queued_at', { ascending: true });
  fail(error);
  return (data ?? [])
    .map(toItem)
    .sort((a, b) => (URGENCY_ORDER[a.urgency ?? 'routine'] ?? 2) - (URGENCY_ORDER[b.urgency ?? 'routine'] ?? 2));
}

/** First names for the queue rows, keyed by patient id. */
export async function fetchPatientNames(patientIds: string[]): Promise<Record<string, string>> {
  if (!patientIds.length) return {};
  const { data, error } = await supabase.from('profiles').select('patient_id, first_name, last_name').in('patient_id', patientIds);
  fail(error);
  return Object.fromEntries((data ?? []).map(p => [p.patient_id, [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Patient']));
}

export async function fetchChart(consultId: string): Promise<PatientChart | null> {
  const { data: row, error } = await supabase
    .from('consults')
    .select('id, patient_id, specialty, urgency, queue_status, queued_at, doctor_id, data')
    .eq('id', consultId)
    .maybeSingle();
  fail(error);
  if (!row) return null;
  const pid = row.patient_id;
  const [profile, health, labs, wearable] = await Promise.all([
    supabase.from('profiles').select('first_name, last_name').eq('patient_id', pid).maybeSingle(),
    supabase.from('health_profiles').select('*').eq('patient_id', pid).maybeSingle(),
    supabase.from('lab_reports').select('*').eq('patient_id', pid).order('created_at', { ascending: false }),
    supabase.from('wearable_readings').select('*').eq('patient_id', pid).order('synced_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const h = health.data;
  return {
    item: toItem(row),
    name: [profile.data?.first_name, profile.data?.last_name].filter(Boolean).join(' ') || 'Patient',
    age: h?.age ?? null,
    gender: h?.gender ?? '',
    heightCm: h?.height_cm == null ? null : Number(h.height_cm),
    weightLb: h?.weight_lb == null ? null : Number(h.weight_lb),
    conditions: h?.conditions ?? [],
    allergies: h?.allergies ?? [],
    medications: h?.medications ?? [],
    labs: (labs.data ?? []).map((l: any) => ({ id: l.id, name: l.name, date: l.report_date, summary: l.summary, highlights: l.highlights })),
    wearable: wearable.data ?? null,
  };
}

export async function startVisit(consultId: string) {
  const { error } = await supabase.rpc('start_visit', { consult: consultId });
  fail(error);
}

/** Ends the visit with notes for the patient and, if the doctor signed one, a prescription. */
export async function completeVisit(consultId: string, notes: string, rx: Prescription | null) {
  const { error } = await supabase.rpc('complete_visit', { consult: consultId, notes, rx });
  fail(error);
}

/** Calls `onChange` when any consult the doctor can see changes (patients joining, leaving, being seen). */
export function watchQueue(onChange: () => void) {
  const ch = supabase
    .channel(`doctor-queue:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'consults' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
