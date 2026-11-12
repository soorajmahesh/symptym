// The specialties triage can route to. Keep in sync with SPECIALTIES in
// server/src/index.ts (a server test checks they match).
export const SPECIALTIES = [
  'General Practice',
  'Internal Medicine',
  'Pediatrics',
  'Dermatology',
  'Gastroenterology',
  'Neurology',
  'Pulmonology',
  'Cardiology',
  'Orthopedics',
  'Urology',
  'Obstetrics & Gynecology',
  'Psychiatry',
  'Emergency Medicine',
] as const;

export type Specialty = (typeof SPECIALTIES)[number];
