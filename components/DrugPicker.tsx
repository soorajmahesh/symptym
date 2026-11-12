import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { allergyMatches, defaultDose, findProducts, loadDrugNames, type DrugProduct } from '../lib/drugs';
import { colors, font } from '../lib/theme';
import type { TriageReport } from '../lib/types';
import { Field, OutlineButton, PressScale, PrimaryButton, SymptomChip } from './ds';
import { Icon } from './Icon';

export type RxDraft = TriageReport['suggestedMedications'][number];

/**
 * The doctor's prescribing pad: search every drug in RxNorm, pick the exact
 * product (strength and form), then say how to take it. The intake's
 * suggestions are pinned at the top as a starting point.
 */
export function DrugPicker({ suggested, allergies, onAdd, onClose }: { suggested: RxDraft[]; allergies: string[]; onAdd: (rx: RxDraft) => void; onClose: () => void }) {
  const [drug, setDrug] = useState<string | null>(null);
  const [product, setProduct] = useState<DrugProduct | null>(null);

  if (product) return <Directions product={product} allergies={allergies} onBack={() => setProduct(null)} onAdd={onAdd} />;
  if (drug) return <Products drug={drug} allergies={allergies} onBack={() => setDrug(null)} onPick={setProduct} />;
  return <DrugList suggested={suggested} allergies={allergies} onPick={setDrug} onAddSuggested={onAdd} onClose={onClose} />;
}

function DrugList({ suggested, allergies, onPick, onAddSuggested, onClose }: { suggested: RxDraft[]; allergies: string[]; onPick: (name: string) => void; onAddSuggested: (rx: RxDraft) => void; onClose: () => void }) {
  const [names, setNames] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');

  const load = () => {
    setFailed(false);
    loadDrugNames().then(setNames, () => setFailed(true));
  };
  useEffect(load, []);

  // Names that start with the search first, then names that contain it.
  const shown = useMemo(() => {
    if (!names) return [];
    const q = query.trim().toLowerCase();
    if (!q) return names;
    const starts: string[] = [];
    const contains: string[] = [];
    for (const n of names) {
      const l = n.toLowerCase();
      if (l.startsWith(q)) starts.push(n);
      else if (l.includes(q)) contains.push(n);
    }
    return [...starts, ...contains];
  }, [names, query]);

  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <Text style={[font(18, 800, colors.navy900), { flex: 1 }]}>Prescribe</Text>
        <PressScale onPress={onClose} accessibilityLabel="Back to the report" style={s.close}>
          <Text style={font(15, 700, colors.navy700)}>Done</Text>
        </PressScale>
      </View>
      <Field value={query} onChangeText={setQuery} placeholder={names ? `Search ${names.length.toLocaleString()} drugs` : 'Search drugs'} autoCorrect={false} autoCapitalize="none" clearButtonMode="while-editing" />
      {failed ? (
        <View style={{ gap: 12, paddingTop: 16 }}>
          <Text style={font(14, 600, colors.danger)}>Couldn't load the drug list. Check the connection.</Text>
          <OutlineButton label="Try again" icon="sync" onPress={load} />
        </View>
      ) : !names ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.navy700} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={x => x}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={30}
          windowSize={10}
          style={{ marginTop: 10 }}
          ListHeaderComponent={
            !query && suggested.length > 0 ? (
              <View style={{ gap: 8, marginBottom: 12 }}>
                <Text style={font(13, 700, colors.slate600)}>SUGGESTED BY THE INTAKE</Text>
                {suggested.map(m => (
                  <PressScale key={m.name} onPress={() => onAddSuggested(m)} style={s.suggested}>
                    <Icon name="sparkles" size={16} color={colors.navy700} />
                    <View style={{ flex: 1 }}>
                      <Text style={font(15, 700, colors.navy900)}>
                        {m.name} {m.dose}
                      </Text>
                      <Text style={font(13, 500, colors.slate600)}>
                        {m.timesPerDay}×/day · {m.durationDays} days
                      </Text>
                      <AllergyWarning drug={m.name} allergies={allergies} />
                    </View>
                    <Icon name="plus" size={18} color={colors.navy700} />
                  </PressScale>
                ))}
                <Text style={[font(13, 700, colors.slate600), { marginTop: 8 }]}>ALL DRUGS</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={<Text style={[font(14, 500, colors.slate600), { paddingTop: 16 }]}>No drug matches “{query}”.</Text>}
          renderItem={({ item }) => (
            <PressScale onPress={() => onPick(item)} style={s.row} scale={0.99}>
              <Text style={[font(15, 600, colors.ink), { flex: 1 }]} numberOfLines={2}>
                {item}
              </Text>
              <Icon name="chevronRight" size={16} color={colors.slate600} />
            </PressScale>
          )}
        />
      )}
    </View>
  );
}

function Products({ drug, allergies, onBack, onPick }: { drug: string; allergies: string[]; onBack: () => void; onPick: (p: DrugProduct) => void }) {
  const [products, setProducts] = useState<DrugProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    findProducts(drug).then(setProducts, () => setFailed(true));
  }, [drug]);

  return (
    <View style={{ flex: 1 }}>
      <Back label={drug} onPress={onBack} />
      <AllergyWarning drug={drug} allergies={allergies} />
      {failed ? (
        <Text style={font(14, 600, colors.danger)}>Couldn't load products. Go back and try again.</Text>
      ) : !products ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.navy700} />
      ) : (
        <FlatList
          data={products}
          keyExtractor={p => p.rxcui}
          ListHeaderComponent={<Text style={[font(13, 700, colors.slate600), { marginBottom: 6 }]}>CHOOSE STRENGTH AND FORM</Text>}
          ListEmptyComponent={<Text style={font(14, 500, colors.slate600)}>No prescribable products for this name. Try a related name, such as the generic.</Text>}
          renderItem={({ item }) => (
            <PressScale onPress={() => onPick(item)} style={s.row} scale={0.99}>
              <View style={{ flex: 1 }}>
                <Text style={font(15, 600, colors.ink)}>{item.name}</Text>
                {item.brand ? <Text style={font(13, 600, colors.navy700)}>{item.brand} (brand)</Text> : null}
              </View>
              <Icon name="chevronRight" size={16} color={colors.slate600} />
            </PressScale>
          )}
        />
      )}
    </View>
  );
}

function Directions({ product, allergies, onBack, onAdd }: { product: DrugProduct; allergies: string[]; onBack: () => void; onAdd: (rx: RxDraft) => void }) {
  const [dose, setDose] = useState(defaultDose(product.form));
  const [times, setTimes] = useState(1);
  const [days, setDays] = useState('7');
  const [instructions, setInstructions] = useState('');
  const nDays = Number(days);
  const ok = dose.trim() && nDays > 0 && nDays <= 365;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
      <Back label="Directions" onPress={onBack} />
      <View>
        <Text style={font(16, 700, colors.navy900)}>{product.brand ? `${product.brand} · ` : ''}{product.name}</Text>
        <AllergyWarning drug={product.name} allergies={allergies} />
      </View>
      <Field label="Take" value={dose} onChangeText={setDose} placeholder="e.g. 1 tablet, 5 mL, apply thin layer" />
      <View style={{ gap: 8 }}>
        <Text style={font(14, 600, colors.slate700)}>Times a day</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[1, 2, 3, 4].map(n => (
            <SymptomChip key={n} label={`${n}×`} selected={times === n} onPress={() => setTimes(n)} />
          ))}
        </View>
      </View>
      <Field label="For how many days" value={days} onChangeText={t => setDays(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Field label="Instructions (optional)" value={instructions} onChangeText={setInstructions} placeholder="e.g. with food; finish the full course" />
      <PrimaryButton
        label="Add to prescription"
        icon="plus"
        disabled={!ok}
        onPress={() =>
          onAdd({ name: product.brand ? `${product.brand} (${product.name})` : product.name, dose: dose.trim(), timesPerDay: times, durationDays: nDays, instructions: instructions.trim() })
        }
      />
    </ScrollView>
  );
}

function Back({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} style={s.head} accessibilityLabel="Back">
      <Icon name="back" size={20} color={colors.navy700} />
      <Text style={[font(18, 800, colors.navy900), { flex: 1 }]} numberOfLines={1}>
        {label}
      </Text>
    </PressScale>
  );
}

function AllergyWarning({ drug, allergies }: { drug: string; allergies: string[] }) {
  const hits = allergyMatches(drug, allergies);
  if (!hits.length) return null;
  return (
    <View style={s.warn}>
      <Icon name="alert" size={16} color={colors.danger} />
      <Text style={[font(13, 700, colors.danger), { flex: 1 }]}>Allergy on file: {hits.join(', ')}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  close: { paddingHorizontal: 8, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  suggested: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#EEF4FC' },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, padding: 8, borderRadius: 10, backgroundColor: colors.dangerSoft },
});
