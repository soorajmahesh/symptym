import type { Doctor, Profile } from './types';

export const defaultProfile: Profile = {
  onboarded: false,
  firstName: '',
  lastName: '',
  phone: '',
  age: 28,
  gender: '',
  heightCm: 170,
  weightKg: 64,
  conditions: [],
  allergies: [],
  currentMedications: [],
  address: '',
  insurance: null,
};

// One placeholder doctor for testing; the specialty is filled in from triage.
// Replace with real clinicians once they're on the platform.
export const testDoctor: Doctor = {
  id: 'd1',
  name: 'Dr. Priya Raman',
  specialty: 'General Practice',
  rating: 4.9,
  years: 12,
  photo: require('../assets/doctors/priya-raman.jpg'),
  qualifications: 'MD · Board-certified in Family Medicine',
  bio: 'Dr. Raman has cared for patients of all ages for 12 years, from everyday illnesses and injuries to long-term conditions. She focuses on clear answers and a plan you can follow at home.',
  education: ['MD, University of Michigan Medical School', 'Residency in Family Medicine, UCSF'],
  languages: ['English', 'Hindi', 'Tamil'],
  licensedIn: ['CA', 'NY', 'TX'],
};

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
