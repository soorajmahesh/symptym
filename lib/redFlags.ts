// Checked on every patient message, on-device, before any AI call.
// If one matches we skip triage and send the patient to emergency care.
const RED_FLAGS: { pattern: RegExp; label: string }[] = [
  { pattern: /chest (pain|pressure|tight)/i, label: 'Chest pain or pressure' },
  { pattern: /(can'?t|cannot|unable to|struggling to|hard to) breathe|difficulty breathing|gasping/i, label: 'Severe trouble breathing' },
  { pattern: /face (is )?droop|slurred speech|numb(ness)? on one side|one side of (my )?(body|face)/i, label: 'Possible stroke signs' },
  { pattern: /suicid|kill myself|end my life|want to die/i, label: 'Thoughts of self-harm' },
  { pattern: /(won'?t|can'?t) stop bleeding|bleeding (a lot|heavily)|coughing (up )?blood|vomiting blood/i, label: 'Severe bleeding' },
  { pattern: /passed out|fainted|unconscious|blacked out/i, label: 'Loss of consciousness' },
  { pattern: /seizure|convuls/i, label: 'Seizure' },
  { pattern: /(throat|tongue|lips?) (is |are )?(swelling|swollen|closing)|anaphyla/i, label: 'Possible severe allergic reaction' },
  { pattern: /worst headache (of my life|ever)|thunderclap/i, label: 'Sudden severe headache' },
  { pattern: /overdos/i, label: 'Possible overdose' },
];

export function detectRedFlags(text: string): string[] {
  return RED_FLAGS.filter(f => f.pattern.test(text)).map(f => f.label);
}
