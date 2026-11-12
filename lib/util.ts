export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const todayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const money = (n: number) => `$${n.toFixed(2)}`;

export const initials = (name: string) =>
  name.replace(/^Dr\.\s*/, '').split(' ').map(p => p[0]).join('').slice(0, 2);

export const fullName = (p: { firstName: string; lastName: string }) => [p.firstName, p.lastName].filter(s => s.trim()).join(' ');

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function formatPhone(digits: string) {
  const d = digits.slice(0, 10);
  if (d.length <= 3) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];

/** The suggested plan as steps. Reports saved before it became a list hold one string. */
export const planSteps = (plan: string[] | string) =>
  Array.isArray(plan) ? plan : plan.split(/(?<=\.)\s+/).filter(Boolean);

/** "6 / 10", or "Not rated" when the patient wasn't asked. */
export const severityText = (n: number | null | undefined) => (n == null ? 'Not rated' : `${n} / 10`);
