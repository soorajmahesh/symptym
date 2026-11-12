// Checked on-device before any AI call, on everything the patient has said so
// far. If one matches we skip triage and send the patient to emergency care.
// This is a safety net for the obvious cases. The AI protocols catch the rest.

type Rule = { label: string; pattern: RegExp } | { label: string; test: (text: string) => boolean };

const RULES: Rule[] = [
  { label: 'Chest pain or pressure', pattern: /chest (pain|pressure|tight\w*|squeez\w*|hurts?)|pain in (my |the )?chest|tight(ness)? in (my |the )?chest|heart attack/ },
  {
    label: 'Severe trouble breathing',
    pattern: /(can'?t|cannot|unable to|not able to|struggling to|hard to|trouble|difficulty) breath(e|ing)?|gasping|(lips|face) (are |is |turning |look(ing)? )?(blue|gr[ae]y)|turning blue|choking/,
  },
  {
    label: 'Possible stroke signs',
    pattern: /face (is )?(droop\w*|drooping)|droop\w* (face|mouth)|slurr\w* (speech|words)|speech is slurred|(numb\w*|weak\w*) on one side|one side of (my |his |her |their )?(body|face)|can'?t (move|feel) (my |his |her |their )?(arm|leg|face)|sudden(ly)? (can'?t see|lost (my )?(vision|sight)|blind)/,
  },
  {
    label: 'Thoughts of self-harm or harming others',
    pattern: /suicid\w*|kill(ing)? (myself|me)|end (my|it all|my life)|want to die|wanna die|hurt(ing)? myself|self[- ]?harm|cutting myself|no reason to live|better off dead|(kill|hurt) (someone|somebody|him|her|them|people)/,
  },
  {
    label: 'Severe bleeding',
    pattern: /(won'?t|can'?t|doesn'?t|isn'?t) stop(ping)? bleeding|bleeding (a lot|heavily|badly|everywhere)|heavy bleeding|soak\w* (through )?(a |my )?(pad|tampon)s? (every|each) hour/,
  },
  {
    label: 'Blood in vomit or stool',
    pattern: /(vomit\w*|throw\w* up|threw up|puk\w*|cough\w*( up)?) blood|blood in (my |the )?(vomit|stool|poop)|black,? (and )?(tarry )?(stool|poop)|(stool|poop|bowel movements?) (is|are|was|were|looks?) (black|bloody)|coffee[- ]grounds?/,
  },
  { label: 'Loss of consciousness', pattern: /passed out|pass(ing)? out|fainted|faint(ing)? spell|unconscious|blacked out|black(ing)? out|won'?t wake( up)?|hard to wake|unresponsive|not responding/ },
  { label: 'Seizure', pattern: /seizure|seizing|convuls\w*|fitting/ },
  {
    label: 'Possible severe allergic reaction',
    pattern: /(throat|tongue|lips?|mouth)[^.!?]{0,30}(swell\w*|swollen|closing)|(throat|tongue) (is |feels? )?tight|swell\w* (of )?(my |the )?(throat|tongue|lips?)|anaphyla\w*|(used|use|gave|give) (my |an |the |his |her )?epi ?pen/,
  },
  { label: 'Sudden severe headache', pattern: /worst headache|thunderclap|headache came on suddenly and (is )?severe/ },
  { label: 'Possible overdose or poisoning', pattern: /overdos\w*|took too many (pills|tablets|meds|medicines?)|poison\w*|swallowed (bleach|detergent|a battery|cleaner|chemicals?)/ },
  { label: 'Sudden confusion', pattern: /(sudden(ly)?|very|really) confused|not making sense|doesn'?t know where (he|she|they|i) (is|are|am)/ },
  { label: 'Loss of bladder or bowel control', pattern: /(lost|losing|no) control of (my )?(bladder|bowels?)|can'?t feel (my )?(legs|groin)|numb\w* (in )?(my )?(groin|saddle)/ },
  {
    label: 'Pregnancy emergency',
    test: t =>
      /pregnan\w*|weeks along/.test(t) &&
      negationFree(t, /bleed\w*|fluid (leak\w*|gush\w*)|water (broke|breaking)|baby (isn'?t|is not|stopped|not|hasn'?t been) moving|(severe|really bad|worst) (headache|belly pain|stomach pain|cramp\w*)/),
  },
  {
    label: 'Fever in an infant under 3 months',
    test: t => {
      if (!negationFree(t, /fever|temp(erature)? (of |is )?(100\.[4-9]|10[1-9])/)) return false;
      const m = t.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ]?(day|week|month)s?[- ]old/);
      if (!m) return /newborn/.test(t);
      const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
      const n = words[m[1]] ?? Number(m[1]);
      return m[2] === 'day' || (m[2] === 'week' && n < 13) || (m[2] === 'month' && n < 3);
    },
  },
  { label: 'Fever with stiff neck', test: t => negationFree(t, /stiff neck|neck is stiff|can'?t (bend|touch chin)/) && negationFree(t, /fever|temperature/) },
  { label: 'Sudden severe testicle pain', test: t => negationFree(t, /(sudden\w*|severe|really bad|terrible) (pain in (my |the )?)?(testic\w*|testes|balls?|scrotum)/) },
];

// Words that cancel a match when they appear shortly before it in the same clause:
// "no chest pain", "I don't have chest pain", "not suicidal", "never passed out".
const NEGATION = /\b(no|not|never|without|denies|deny|don'?t|doesn'?t|didn'?t|haven'?t|hasn'?t|isn'?t|aren'?t|wasn'?t|weren'?t|neither|nor)\b/;
const CLAUSE_BREAK = /[.!?;,\n]|\b(but|and|although|though|however|except)\b/g;

/** True if `pattern` matches somewhere in `text` without a negation just before it in the same clause. */
function negationFree(text: string, pattern: RegExp): boolean {
  const re = new RegExp(pattern.source, 'g');
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const breaks = [...before.matchAll(CLAUSE_BREAK)];
    const clause = breaks.length ? before.slice(breaks[breaks.length - 1].index + breaks[breaks.length - 1][0].length) : before;
    if (!NEGATION.test(clause)) return true;
  }
  return false;
}

function normalize(text: string) {
  return text.toLowerCase().replace(/[’‘]/g, "'");
}

export function detectRedFlags(text: string): string[] {
  const t = normalize(text);
  return RULES.filter(r => ('pattern' in r ? negationFree(t, r.pattern) : r.test(t))).map(r => r.label);
}
