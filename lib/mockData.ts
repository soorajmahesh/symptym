import type { Doctor, LabReport, Profile, Wearable } from './types';

export const defaultProfile: Profile = {
  onboarded: false,
  firstName: '',
  lastName: '',
  phone: '',
  age: 28,
  gender: '',
  heightCm: 170,
  weightKg: 64,
  conditions: ['Mild asthma'],
  allergies: ['Penicillin'],
  currentMedications: ['Albuterol inhaler (as needed)'],
  address: '221 Market St, Apt 4B',
};

export const doctors: Doctor[] = [
  { id: 'd1', name: 'Dr. Priya Raman', specialty: 'General Practice', rating: 4.9, years: 12 },
  { id: 'd2', name: 'Dr. Elena Ruiz', specialty: 'Internal Medicine', rating: 4.8, years: 15 },
  { id: 'd3', name: 'Dr. James Okafor', specialty: 'Dermatology', rating: 4.9, years: 9 },
  { id: 'd4', name: 'Dr. Sam Lee', specialty: 'Gastroenterology', rating: 4.7, years: 11 },
  { id: 'd5', name: 'Dr. Aisha Khan', specialty: 'Neurology', rating: 4.9, years: 14 },
  { id: 'd6', name: 'Dr. Marcus Bell', specialty: 'Pulmonology', rating: 4.8, years: 10 },
];

export const defaultWearable: Wearable = {
  source: 'Demo data',
  syncedAt: Date.now(),
  restingHeartRate: 64,
  heartRate: 72,
  steps: 6240,
  sleepHours: 6.8,
  spo2: 98,
  hrv: 48,
};

export const defaultLabs: LabReport[] = [
  {
    id: 'lab_demo',
    name: 'Complete Blood Count + Vitamin D',
    date: '2026-08-14',
    summary: 'Mostly normal. Vitamin D is low.',
    highlights: [
      { label: 'Hemoglobin', value: '14.1 g/dL', flag: 'normal' },
      { label: 'WBC', value: '6.8 K/µL', flag: 'normal' },
      { label: 'Vitamin D', value: '18 ng/mL', flag: 'low' },
    ],
  },
];

// Pharmacy price list (demo). Unknown items fall back to a flat price.
const prices: Record<string, number> = {
  acetaminophen: 6.49,
  ibuprofen: 5.99,
  cetirizine: 8.99,
  ondansetron: 14.5,
  nitrofurantoin: 18.0,
  'oral rehydration salts': 4.99,
  azithromycin: 16.75,
  'benzonatate': 12.4,
};

export function priceFor(name: string) {
  const key = Object.keys(prices).find(k => name.toLowerCase().includes(k));
  return key ? prices[key] : 9.99;
}
