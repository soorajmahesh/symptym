import { supabase, supabaseOn } from './supabase';
import type { Consult, Insurance, LabReport, Order, Prescription, Profile, Wearable } from './types';

// Sign-in and the signed-in user's records, stored in Supabase. Account fields
// go to `profiles`; clinical data goes to tables keyed by patient_id, which
// never hold a name or phone number. Row-level security in the database limits
// every query to the user's own rows. Without Supabase configured, everything
// stays on the device.

export class CloudError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const e164 = (digits: string) => `+1${digits}`;
let patientId: string | null = null;
// The database stores weight in pounds; the app works in kilograms.
const LB_PER_KG = 2.20462;

/** Restores the saved session. Returns whether the user is signed in. */
export async function loadSession() {
  if (!supabaseOn) return false;
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session);
}

export async function startSignIn(digits: string) {
  if (!supabaseOn) return;
  const { error } = await supabase.auth.signInWithOtp({ phone: e164(digits) });
  if (error) throw new CloudError(error.code ?? error.message);
}

export async function finishSignIn(digits: string, code: string) {
  if (!supabaseOn) return;
  const { error } = await supabase.auth.verifyOtp({ phone: e164(digits), token: code, type: 'sms' });
  if (error) throw new CloudError(error.code ?? error.message);
}

/** `local` forgets the login on this phone only; the default also ends it on the user's other devices. */
export async function signOut(scope: 'global' | 'local' = 'global') {
  patientId = null;
  if (supabaseOn) await supabase.auth.signOut({ scope }).catch(() => {});
}

export interface CloudProfile extends Omit<Profile, 'age' | 'heightCm' | 'weightKg'> {
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  insurance: Insurance | null;
}

export interface CloudRecords {
  profile: CloudProfile;
  labs: LabReport[];
  wearable: Wearable | null;
  consults: Consult[];
  prescriptions: Prescription[];
  orders: Order[];
}

// Rows aren't typed yet (generate types with `supabase gen types` later).
const must = ({ data, error }: { data: any; error: { message: string } | null }): any => {
  if (error) throw new CloudError(error.message);
  return data;
};
const num = (v: unknown) => (v == null ? null : Number(v));

export async function fetchMe(): Promise<CloudRecords | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;

  // Recreates the account rows if they've gone missing, then loads them.
  patientId = must(await supabase.rpc('ensure_profile')) as string;
  const account = must(await supabase.from('profiles').select('*').eq('id', user.id).single());
  const [health, labs, wearable, consults, prescriptions, orders] = await Promise.all([
    supabase.from('health_profiles').select('*').eq('patient_id', patientId).single().then(must),
    supabase.from('lab_reports').select('*').order('created_at', { ascending: false }).then(must),
    supabase.from('wearable_readings').select('*').order('synced_at', { ascending: false }).limit(1).maybeSingle().then(must),
    supabase.from('consults').select('data').order('created_at', { ascending: false }).then(must),
    supabase.from('prescriptions').select('data').order('created_at', { ascending: false }).then(must),
    supabase.from('orders').select('data').order('created_at', { ascending: false }).then(must),
  ]);

  return {
    profile: {
      phone: user.phone ?? '',
      firstName: account.first_name,
      lastName: account.last_name,
      address: account.address,
      onboarded: account.onboarded,
      insurance: account.insurance,
      age: health.age,
      gender: health.gender,
      heightCm: num(health.height_cm),
      weightKg: health.weight_lb == null ? null : Math.round((Number(health.weight_lb) / LB_PER_KG) * 10) / 10,
      conditions: health.conditions,
      allergies: health.allergies,
      currentMedications: health.medications,
    },
    labs: labs.map((l: any) => ({ id: l.id, name: l.name, date: l.report_date, fileName: l.file_name ?? undefined, summary: l.summary, highlights: l.highlights })),
    wearable: wearable && {
      source: wearable.source,
      syncedAt: new Date(wearable.synced_at).getTime(),
      heartRate: num(wearable.heart_rate),
      restingHeartRate: num(wearable.resting_heart_rate),
      steps: num(wearable.steps),
      sleepHours: num(wearable.sleep_hours),
      spo2: num(wearable.spo2),
      hrv: num(wearable.hrv),
    },
    consults: consults.map((r: any) => r.data),
    prescriptions: prescriptions.map((r: any) => r.data),
    orders: orders.map((r: any) => r.data),
  };
}

// Writes run in the background; the screen has already updated locally. Each
// write makes sure the account rows exist first, so a save is never skipped
// just because the app hadn't loaded the patient id yet.
async function currentPatientId() {
  if (patientId) return patientId;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  patientId = must(await supabase.rpc('ensure_profile')) as string;
  return patientId;
}

function send(label: string, write: (pid: string) => PromiseLike<{ error: { message: string } | null }>) {
  if (!supabaseOn) return;
  currentPatientId()
    .then(pid => (pid ? write(pid) : null))
    .then(
      res => res?.error && console.log(`[cloud] ${label} failed: ${res.error.message}`),
      err => console.log(`[cloud] ${label} failed`, err),
    );
}

export function pushProfile(patch: Partial<Profile>) {
  const now = new Date().toISOString();
  const account = Object.fromEntries(
    Object.entries({ first_name: patch.firstName, last_name: patch.lastName, address: patch.address, onboarded: patch.onboarded, insurance: patch.insurance }).filter(([, v]) => v !== undefined),
  );
  const health = Object.fromEntries(
    Object.entries({ age: patch.age, gender: patch.gender, height_cm: patch.heightCm, weight_lb: patch.weightKg === undefined ? undefined : Math.round(patch.weightKg * LB_PER_KG * 10) / 10, conditions: patch.conditions, allergies: patch.allergies, medications: patch.currentMedications }).filter(
      ([, v]) => v !== undefined,
    ),
  );
  if (Object.keys(account).length) send('profile', async pid => supabase.from('profiles').update({ ...account, updated_at: now }).eq('patient_id', pid));
  if (Object.keys(health).length) send('health profile', async pid => supabase.from('health_profiles').update({ ...health, updated_at: now }).eq('patient_id', pid));
}

export const pushLab = (lab: LabReport) =>
  send('lab report', async pid =>
    supabase.from('lab_reports').upsert({ id: lab.id, patient_id: pid, name: lab.name, report_date: lab.date, file_name: lab.fileName ?? null, summary: lab.summary, highlights: lab.highlights }),
  );

export const pushWearable = (w: Wearable) =>
  send('wearable', async pid =>
    supabase.from('wearable_readings').insert({
      patient_id: pid,
      source: w.source,
      synced_at: new Date(w.syncedAt).toISOString(),
      heart_rate: w.heartRate,
      resting_heart_rate: w.restingHeartRate,
      steps: w.steps,
      sleep_hours: w.sleepHours,
      spo2: w.spo2,
      hrv: w.hrv,
    }),
  );

export const pushConsult = (c: Consult) =>
  send('consult', async pid =>
    supabase.from('consults').upsert({
      id: c.id,
      patient_id: pid,
      status: c.status,
      specialty: c.report?.specialty ?? null,
      urgency: c.report?.urgency ?? null,
      data: c,
      updated_at: new Date().toISOString(),
    }),
  );

/** Puts a consult in (or takes it out of) the doctors' queue. */
export async function joinQueue(consultId: string, joining: boolean) {
  if (!supabaseOn) return;
  try {
    const pid = await currentPatientId();
    if (!pid) return;
    const { error } = await supabase.rpc('join_queue', { consult: consultId, joining });
    if (error) console.log(`[cloud] ${joining ? 'join' : 'leave'} queue failed: ${error.message}`);
  } catch (err) {
    console.log('[cloud] queue failed', err);
  }
}

export const pushPrescription = (rx: Prescription) =>
  send('prescription', async pid => supabase.from('prescriptions').upsert({ id: rx.id, patient_id: pid, consult_id: rx.consultId, data: rx }));

export const pushOrder = (o: Order) => send('order', async pid => supabase.from('orders').upsert({ id: o.id, patient_id: pid, prescription_id: o.prescriptionId, data: o }));

export interface QueueInfo {
  status: 'none' | 'waiting' | 'in_visit' | 'done';
  specialty: string | null;
  estimatedMinutes: number; // patients never see the queue itself, only this
  doctor: { id: string; name: string; specialty: string | null; years: number | null; photoUrl: string | null } | null;
}

/** The patient's estimated wait, and the doctor once a visit starts. */
export async function fetchQueueInfo(consultId: string): Promise<QueueInfo | null> {
  if (!supabaseOn) return null;
  const { data, error } = await supabase.rpc('queue_info', { consult: consultId });
  if (error) {
    console.log('[cloud] queue info failed', error.message);
    return null;
  }
  return data as QueueInfo | null;
}

/** Calls `onChange` whenever this consult's row changes (a doctor starts or finishes the visit). */
export function watchConsult(consultId: string, onChange: () => void) {
  if (!supabaseOn) return () => {};
  const ch = supabase
    .channel(`consult:${consultId}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'consults', filter: `id=eq.${consultId}` }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
