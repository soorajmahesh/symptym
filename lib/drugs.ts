// Drug names and products from RxNorm, the US National Library of Medicine's
// drug vocabulary (https://lhncbc.nlm.nih.gov/RxNav/APIs/). Free and keyless;
// only drug names are sent, never anything about the patient.

const RXNAV = 'https://rxnav.nlm.nih.gov/REST';

export interface DrugProduct {
  rxcui: string;
  name: string; // "amoxicillin 500 MG Oral Capsule"
  brand: string | null; // "Amoxil", for branded products
  form: string; // "Oral Capsule"
}

let names: Promise<string[]> | null = null;

/** Every drug name in RxNorm (about 28,000), plain names first. Loaded once per app run. */
export function loadDrugNames(): Promise<string[]> {
  names ??= fetch(`${RXNAV}/displaynames.json`)
    .then(r => r.json())
    .then((d: { displayTermsList?: { term?: string[] } }) => {
      const all = d.displayTermsList?.term ?? [];
      // Chemical names that start with a digit or bracket go last.
      const plain = all.filter(x => /^[a-z]/i.test(x));
      const other = all.filter(x => !/^[a-z]/i.test(x));
      return [...plain.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })), ...other];
    })
    .catch(err => {
      names = null; // try again next time
      throw err;
    });
  return names;
}

const FORM = / (Oral|Topical|Ophthalmic|Otic|Nasal|Inhalation|Injectable|Injection|Vaginal|Rectal|Transdermal|Sublingual|Buccal|Chewable|Extended|Delayed|Disintegrating|Prefilled|Auto-Injector|Metered|Dry Powder|Medicated|Cutaneous|Mucosal|Pen|Cartridge|Solution|Suspension|Tablet|Capsule|Cream|Ointment|Gel|Lotion|Patch|Spray|Powder|Syrup|Drops|Inhaler|Foam|Shampoo|Suppository|Film|Lozenge|Granules|Elixir|Implant|Kit).*$/;

/** The specific products (strength and form) for a drug name: generics first, then brands. */
export async function findProducts(drugName: string): Promise<DrugProduct[]> {
  const res = await fetch(`${RXNAV}/drugs.json?name=${encodeURIComponent(drugName)}`);
  const data = await res.json();
  const groups: { tty: string; conceptProperties?: { rxcui: string; name: string; synonym?: string }[] }[] = data.drugGroup?.conceptGroup ?? [];
  const pick = (tty: string) => groups.filter(g => g.tty === tty).flatMap(g => g.conceptProperties ?? []);
  const toProduct = (c: { rxcui: string; name: string }, branded: boolean): DrugProduct => {
    const brand = branded ? (c.name.match(/\[([^\]]+)\]\s*$/)?.[1] ?? null) : null;
    const name = c.name.replace(/\s*\[[^\]]+\]\s*$/, '');
    return { rxcui: c.rxcui, name, brand, form: name.match(FORM)?.[0].trim() ?? '' };
  };
  const byName = (a: DrugProduct, b: DrugProduct) => a.name.localeCompare(b.name, 'en', { numeric: true });
  return [...pick('SCD').map(c => toProduct(c, false)).sort(byName), ...pick('SBD').map(c => toProduct(c, true)).sort(byName)];
}

/** "1 capsule" for a capsule, "1 tablet" for a tablet; otherwise left for the doctor to fill in. */
export function defaultDose(form: string) {
  const f = form.toLowerCase();
  if (f.includes('capsule')) return '1 capsule';
  if (f.includes('tablet')) return '1 tablet';
  if (f.includes('patch')) return '1 patch';
  if (f.includes('suppository')) return '1 suppository';
  return '';
}

// Common allergy classes and drugs in them, so "penicillin" also flags amoxicillin.
const CLASSES: Record<string, string[]> = {
  penicillin: ['amoxicillin', 'ampicillin', 'penicillin', 'piperacillin', 'dicloxacillin', 'nafcillin', 'oxacillin'],
  sulfa: ['sulfamethoxazole', 'sulfasalazine', 'sulfadiazine'],
  nsaid: ['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'meloxicam', 'celecoxib', 'aspirin', 'indomethacin'],
  cephalosporin: ['cephalexin', 'cefuroxime', 'ceftriaxone', 'cefdinir', 'cefazolin', 'cefpodoxime'],
  codeine: ['codeine', 'hydrocodone', 'oxycodone', 'morphine'],
};

/** Allergies on file that this drug may trigger: the same drug, or a drug in the same allergy class. Not a full interaction check. */
export function allergyMatches(drug: string, allergies: string[]) {
  const d = drug.toLowerCase();
  return allergies.filter(a => {
    const word = a.toLowerCase().split(/[:(,]/)[0].trim();
    if (word.length < 3) return false;
    if (d.includes(word) || word.includes(d.split(' ')[0])) return true;
    const cls = Object.entries(CLASSES).find(([k]) => word.includes(k))?.[1];
    return Boolean(cls?.some(x => d.includes(x)));
  });
}
