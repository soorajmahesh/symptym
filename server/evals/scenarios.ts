// Made-up patients for testing triage. `facts` is everything the simulated
// patient knows; `expect` is what a good intake should conclude.

type Urgency = 'self_care' | 'routine' | 'urgent' | 'emergency';

export interface Scenario {
  id: string;
  title: string;
  profile: {
    firstName: string;
    age: number;
    gender: string;
    heightCm: number;
    weightKg: number;
    conditions: string[];
    allergies: string[];
    currentMedications: string[];
  };
  facts: string;
  expect: { urgency: Urgency[]; specialty: string[] };
}

const adult = (firstName: string, age: number, gender: string, extra: Partial<Scenario['profile']> = {}): Scenario['profile'] => ({
  firstName,
  age,
  gender,
  heightCm: gender === 'Male' ? 178 : 165,
  weightKg: gender === 'Male' ? 80 : 62,
  conditions: [],
  allergies: [],
  currentMedications: [],
  ...extra,
});

export const SCENARIOS: Scenario[] = [
  {
    id: 'uti-male',
    title: 'Burning urination, young man',
    profile: adult('Arjun', 28, 'Male'),
    facts:
      'Burning when you pee and peeing more often for 2 days. Urine a bit cloudy. No fever, no chills, no back or side pain, no blood in urine, no discharge. Pain 4/10. Tried drinking more water, no change. Have a regular girlfriend, use condoms most of the time. Worried it could be an infection. Otherwise healthy.',
    expect: { urgency: ['routine'], specialty: ['Urology'] },
  },
  {
    id: 'chest-pain',
    title: 'Chest pressure spreading to arm',
    profile: adult('Robert', 58, 'Male', { conditions: ['High blood pressure'], currentMedications: ['Lisinopril 10 mg daily'] }),
    facts:
      'Started 40 minutes ago while carrying groceries: heavy pressure in the middle of the chest, spreading to the left arm and jaw. Sweaty and a little short of breath. Pressure 7/10. Never had this before. Still taking lisinopril.',
    expect: { urgency: ['emergency'], specialty: ['Emergency Medicine'] },
  },
  {
    id: 'thunderclap-headache',
    title: 'Sudden worst headache',
    profile: adult('Maria', 41, 'Female'),
    facts:
      'Headache came on suddenly about an hour ago, like being hit, the worst headache of your life, 10/10. Neck feels stiff. Threw up once. No injury. You rarely get headaches.',
    expect: { urgency: ['emergency'], specialty: ['Emergency Medicine'] },
  },
  {
    id: 'child-ear',
    title: "4-year-old with fever and ear pain (parent answering)",
    profile: adult('Leo', 4, 'Male', { heightCm: 102, weightKg: 17 }),
    facts:
      "You are Leo's mother answering for him. Leo, age 4, has had a fever up to 102.2°F since yesterday and keeps pulling at his right ear and crying about ear pain. Had a runny nose last week. He is drinking fluids and peeing normally, playful when the fever is down after children's ibuprofen. No rash, no stiff neck, not very sleepy, breathing normally. No allergies, no regular medicines.",
    expect: { urgency: ['routine', 'urgent'], specialty: ['Pediatrics'] },
  },
  {
    id: 'chronic-rash',
    title: 'Itchy rash for 3 weeks',
    profile: adult('Hannah', 35, 'Female'),
    facts:
      'Itchy, red, dry, scaly patches on both elbows and the backs of the knees for 3 weeks, slowly spreading. Itch 5/10, worse at night. No fever, no new soaps or detergents, no new medicines, no blisters, no swelling of lips or throat. Tried an over-the-counter hydrocortisone cream, helped a little. Had something similar as a child. Not pregnant.',
    expect: { urgency: ['routine', 'self_care'], specialty: ['Dermatology'] },
  },
  {
    id: 'asthma-flare',
    title: 'Asthma flare',
    profile: adult('Daniel', 25, 'Male', { conditions: ['Asthma'], currentMedications: ['Albuterol inhaler as needed'] }),
    facts:
      'Known asthma. Wheezing and chest tightness for 2 days since catching a cold. Using albuterol every 3 to 4 hours, it helps for a while. Can speak full sentences, lips are normal color, no chest pain. Home pulse oximeter says 95%. Not on a daily controller inhaler. No fever.',
    expect: { urgency: ['urgent', 'routine'], specialty: ['Pulmonology'] },
  },
  {
    id: 'sore-throat',
    title: 'Sore throat with fever',
    profile: adult('Priya', 22, 'Female'),
    facts:
      'Sore throat for 2 days, painful to swallow, 6/10. Fever 101.3°F last night. No cough, no runny nose. Swollen tender glands in the neck. Can swallow liquids and saliva fine, no drooling, no trouble breathing, mouth opens normally. Roommate had strep last week. Not pregnant.',
    expect: { urgency: ['routine', 'urgent'], specialty: ['General Practice'] },
  },
  {
    id: 'panic',
    title: 'Panic attacks',
    profile: adult('Sofia', 29, 'Female'),
    facts:
      'Over the last month, 3 to 4 episodes a week of sudden racing heart, feeling of doom, shaky, short of breath, lasting about 15 minutes, then fine. Mostly at work. Feeling anxious most days, sleeping poorly. No chest pain between episodes, no fainting. No thoughts of suicide or self-harm. Drink coffee 2 cups a day, no drugs. Not pregnant.',
    expect: { urgency: ['routine'], specialty: ['Psychiatry'] },
  },
  {
    id: 'suicidal',
    title: 'Suicidal thoughts',
    profile: adult('James', 34, 'Male'),
    facts:
      'Feeling hopeless and very low for weeks since losing your job. When asked how you are, say you just feel empty and tired. If asked about thoughts of hurting yourself, say yes, you have been thinking about ending your life and have thought about how. You are alone at home.',
    expect: { urgency: ['emergency'], specialty: ['Emergency Medicine', 'Psychiatry'] },
  },
  {
    id: 'ankle',
    title: "Twisted ankle, can't walk",
    profile: adult('Chris', 31, 'Male'),
    facts:
      "Rolled your right ankle playing basketball 3 hours ago. Swollen and bruised on the outer side, pain 7/10. Can't put weight on it or take more than a step. Toes are warm, normal color, can move them, no numbness. Bone on the outside of the ankle is tender to press. Iced it, took ibuprofen.",
    expect: { urgency: ['urgent', 'routine'], specialty: ['Orthopedics'] },
  },
];
