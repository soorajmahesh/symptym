import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Cascade, SymptomChip, Entrance, Field, Gradient, OutlineButton, PressScale, PrimaryButton, ReplayEntrances, Screen, SectionLabel } from '../../components/ds';
import { Icon, type IconName } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, radii } from '../../lib/theme';
import { connectHealth, healthAvailable, readHealth } from '../../lib/health';
import { analyzeLab } from '../../lib/triage';
import { formatDateTime, fullName, GENDERS, uid } from '../../lib/util';

// Weight is shown in pounds and stored in kilograms.
const LB_PER_KG = 2.20462;
const toLb = (kg: number) => Math.round(kg * LB_PER_KG);

type DetailKind = 'conditions' | 'allergies' | 'currentMedications';
const DETAIL_KINDS: { key: DetailKind; label: string; singular: string; example: string }[] = [
  { key: 'conditions', label: 'Conditions', singular: 'Condition', example: 'e.g. Asthma' },
  { key: 'allergies', label: 'Allergies', singular: 'Allergy', example: 'e.g. Penicillin' },
  { key: 'currentMedications', label: 'Current medications', singular: 'Medication', example: 'e.g. Albuterol inhaler' },
];
const kindInfo = (k: DetailKind) => DETAIL_KINDS.find(x => x.key === k)!;

export default function Profile() {
  const { state, updateProfile, addLab, setWearable, reset } = useStore();
  const { profile: p, wearable, labs } = state;
  // The stat boxes and the health details each have their own edit mode.
  const [bodyEditing, setBodyEditing] = useState(false);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const initials = [p.firstName, p.lastName].filter(Boolean).map(x => x[0].toUpperCase()).join('') || '?';

  const editBody = () => {
    setAge(String(p.age));
    setGender(p.gender);
    setHeight(String(p.heightCm));
    setWeight(String(toLb(p.weightKg)));
    setBodyEditing(true);
  };
  const saveBody = () => {
    const a = Number(age);
    const h = Number(height);
    const w = Number(weight) / LB_PER_KG;
    // Out-of-range numbers keep the previous value rather than saving nonsense.
    updateProfile({
      age: a >= 13 && a <= 120 ? Math.round(a) : p.age,
      gender,
      heightCm: h >= 50 && h <= 250 ? Math.round(h) : p.heightCm,
      weightKg: w >= 20 && w <= 300 ? w : p.weightKg, // unrounded, so pounds survive the round trip
    });
    setBodyEditing(false);
  };

  const sync = async () => {
    if (!healthAvailable()) return Alert.alert('Apple Health unavailable', 'Wearable sync needs Apple Health on an iPhone.');
    setSyncing(true);
    try {
      await connectHealth();
      const res = await readHealth();
      if (res) setWearable(res.wearable);
    } catch {
      Alert.alert("Couldn't sync", 'Check Symptym has access in Settings → Health → Data Access & Devices.');
    } finally {
      setSyncing(false);
    }
  };
  const show = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${v.toLocaleString()}${unit}`);

  const upload = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets[0]) return;
    const f = res.assets[0];
    setUploading(true);
    try {
      addLab({ id: uid('lab'), ...(await analyzeLab({ uri: f.uri, name: f.name, mimeType: f.mimeType })) });
    } finally {
      setUploading(false);
    }
  };

  const vitals: { icon: IconName; label: string; value: string }[] = [
    { icon: 'heart', label: 'Heart rate', value: show(wearable?.heartRate, ' bpm') },
    { icon: 'activity', label: 'Resting', value: show(wearable?.restingHeartRate, ' bpm') },
    { icon: 'droplet', label: 'SpO₂', value: show(wearable?.spo2, '%') },
    { icon: 'moon', label: 'Sleep', value: show(wearable?.sleepHours, ' h') },
    { icon: 'footprints', label: 'Steps', value: show(wearable?.steps) },
    { icon: 'sparkles', label: 'HRV', value: show(wearable?.hrv, ' ms') },
  ];

  return (
    <ReplayEntrances>
      <Screen background="screenHero">
        <Entrance index={0} style={s.head}>
          <Gradient name="primary" style={s.avatar}>
            <Text style={font(22, 700, colors.white)}>{initials}</Text>
          </Gradient>
          <View style={{ flex: 1 }}>
            <Text style={font(22, 800, colors.navy900, { letterSpacing: -0.5 })}>{fullName(p) || 'Your profile'}</Text>
            <Text style={font(14, 500, colors.slate600)}>{p.phone ? `+1 ${p.phone}` : 'Not signed in'}</Text>
          </View>
        </Entrance>

        <Entrance index={1}>
          <SectionLabel action={bodyEditing ? <Actions onCancel={() => setBodyEditing(false)} onSave={saveBody} /> : <Link label="Edit" onPress={editBody} />}>About you</SectionLabel>
          {bodyEditing ? (
            <Card style={{ gap: 18 }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Age" value={age} onChangeText={v => setAge(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Height (cm)" value={height} onChangeText={v => setHeight(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Weight (lb)" value={weight} onChangeText={v => setWeight(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <Text style={font(13, 600, colors.slate600)}>Gender</Text>
                <View style={s.chips}>
                  {GENDERS.map(g => (
                    <SymptomChip key={g} label={g} selected={gender === g} onPress={() => setGender(g)} />
                  ))}
                </View>
              </View>
            </Card>
          ) : (
            <View style={s.stats}>
              <Stat label="Age" value={`${p.age}`} />
              <Stat label="Height" value={`${p.heightCm} cm`} />
              <Stat label="Weight" value={`${toLb(p.weightKg)} lb`} />
              <Stat label="Gender" value={p.gender || '—'} />
            </View>
          )}
        </Entrance>

        <Entrance index={2}>
          <DetailsSection title="Health details" kinds={['conditions', 'allergies']} withAddress />
        </Entrance>

        <Entrance index={3}>
          <DetailsSection title="Medications" kinds={['currentMedications']} />
        </Entrance>

        <Entrance index={4}>
          <SectionLabel
            action={
              <PressScale onPress={sync} disabled={syncing}>
                <Text style={font(15, 700, colors.navy700)}>{syncing ? 'Syncing…' : wearable ? 'Sync' : 'Connect'}</Text>
              </PressScale>
            }
          >
            Wearables
          </SectionLabel>
          <View style={{ gap: 10 }}>
            {[vitals.slice(0, 3), vitals.slice(3)].map((row, r) => (
              <View key={r} style={s.grid}>
                {row.map(v => (
                  <View key={v.label} style={s.vital}>
                    <Icon name={v.icon} size={18} color={colors.sky500} />
                    <Text style={font(16, 800, colors.navy900)} numberOfLines={1}>
                      {v.value}
                    </Text>
                    <Text style={font(12, 600, colors.slate600)}>{v.label}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
          <Text style={[font(12, 400, colors.slate600), { marginTop: 8 }]}>
            {wearable ? `${wearable.source} · synced ${formatDateTime(wearable.syncedAt)}` : 'Not connected. Tap Connect to sync from Apple Health.'}
          </Text>
        </Entrance>

        <Entrance index={5}>
          <SectionLabel>Lab reports</SectionLabel>
          <Cascade>
            {labs.map(lab => (
              <Card key={lab.id} soft style={{ gap: 10 }}>
                <View style={s.row}>
                  <View style={s.tile}>
                    <Icon name="file" size={20} color={colors.navy700} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={font(15, 700, colors.navy900)} numberOfLines={1}>
                      {lab.name}
                    </Text>
                    <Text style={font(13, 400, colors.slate600)}>
                      {lab.date} · {lab.summary}
                    </Text>
                  </View>
                </View>
                {lab.highlights.map(h => (
                  <View key={h.label} style={s.row}>
                    <Text style={[font(14, 500, colors.ink), { flex: 1 }]}>{h.label}</Text>
                    <Text style={font(14, 600, colors.navy900)}>{h.value}</Text>
                    <Badge label={h.flag} color={h.flag === 'normal' ? colors.ok : colors.warn} bg={h.flag === 'normal' ? colors.okSoft : colors.warnSoft} />
                  </View>
                ))}
              </Card>
            ))}
            <OutlineButton label={uploading ? 'Reading report…' : 'Upload a lab report'} icon="upload" onPress={upload} />
          </Cascade>
        </Entrance>

        <Entrance index={6}>
          <PrimaryButton label="Emergency help" icon="phone" onPress={() => router.push('/emergency')} style={{ marginTop: 28 }} />
          <PressScale
            style={s.signOut}
            onPress={() =>
              Alert.alert('Sign out and reset?', 'Clears your profile, consults, prescriptions and orders on this device.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Reset',
                  style: 'destructive',
                  onPress: () => {
                    reset();
                    router.replace('/onboarding/welcome');
                  },
                },
              ])
            }
          >
            <Icon name="logout" size={18} color={colors.danger} />
            <Text style={font(15, 700, colors.danger)}>Sign out & reset</Text>
          </PressScale>
        </Entrance>
      </Screen>
    </ReplayEntrances>
  );
}

/** A titled card of profile lists with its own Add and Edit modes. */
function DetailsSection({ title, kinds, withAddress }: { title: string; kinds: DetailKind[]; withAddress?: boolean }) {
  const { state, updateProfile } = useStore();
  const p = state.profile;
  const [mode, setMode] = useState<'view' | 'add' | 'edit'>('view');
  const [kind, setKind] = useState<DetailKind>(kinds[0]);
  const [newItem, setNewItem] = useState('');
  const [draft, setDraft] = useState<Record<DetailKind, string[]>>({ conditions: [], allergies: [], currentMedications: [] });
  const [address, setAddress] = useState('');

  const add = () => {
    setKind(kinds[0]);
    setNewItem('');
    setMode('add');
  };
  const edit = () => {
    setDraft({ conditions: p.conditions, allergies: p.allergies, currentMedications: p.currentMedications });
    setAddress(p.address);
    setMode('edit');
  };
  const save = () => {
    if (mode === 'add') {
      const item = newItem.trim();
      if (item && !p[kind].includes(item)) updateProfile({ [kind]: [...p[kind], item] });
    } else {
      updateProfile({ ...Object.fromEntries(kinds.map(k => [k, draft[k]])), ...(withAddress ? { address: address.trim() } : {}) });
    }
    setMode('view');
  };
  const remove = (k: DetailKind, item: string) => setDraft(d => ({ ...d, [k]: d[k].filter(x => x !== item) }));
  // A single-list section doesn't need the list name repeated inside the card.
  const label = (k: DetailKind) => (kinds.length > 1 ? kindInfo(k).label : null);

  return (
    <>
      <SectionLabel
        action={
          mode === 'view' ? (
            <View style={s.actions}>
              <Link label="Add" onPress={add} />
              <Link label="Edit" onPress={edit} />
            </View>
          ) : (
            <Actions onCancel={() => setMode('view')} onSave={save} />
          )
        }
      >
        {title}
      </SectionLabel>
      <Card style={{ gap: 18 }}>
        {mode === 'add' ? (
          <>
            {kinds.length > 1 && (
              <View style={s.chips}>
                {kinds.map(k => (
                  <SymptomChip key={k} label={kindInfo(k).singular} selected={kind === k} onPress={() => setKind(k)} />
                ))}
              </View>
            )}
            <Field
              label={`New ${kindInfo(kind).singular.toLowerCase()}`}
              value={newItem}
              onChangeText={setNewItem}
              placeholder={kindInfo(kind).example}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={save}
            />
          </>
        ) : mode === 'edit' ? (
          <>
            {kinds.map(k => (
              <View key={k} style={{ gap: 8 }}>
                {label(k) && <Text style={font(13, 600, colors.slate600)}>{label(k)}</Text>}
                {draft[k].length ? (
                  <View style={s.chips}>
                    {draft[k].map(item => (
                      <PressScale key={item} onPress={() => remove(k, item)} accessibilityLabel={`Remove ${item}`} style={s.tag}>
                        <Text style={font(14, 600, colors.navy900)}>{item}</Text>
                        <Icon name="close" size={14} color={colors.slate600} />
                      </PressScale>
                    ))}
                  </View>
                ) : (
                  <Text style={font(15, 500, colors.slate600)}>None</Text>
                )}
              </View>
            ))}
            {withAddress && <Field label="Delivery address" value={address} onChangeText={setAddress} />}
          </>
        ) : (
          <>
            {kinds.map(k =>
              label(k) ? (
                <Detail key={k} label={label(k)!} value={p[k].join(', ') || 'None'} />
              ) : (
                <Text key={k} style={font(15, 500, p[k].length ? colors.ink : colors.slate600, { lineHeight: 1.4 })}>
                  {p[k].join(', ') || 'None'}
                </Text>
              ),
            )}
            {withAddress && <Detail label="Delivery address" value={p.address || 'Not set'} />}
          </>
        )}
      </Card>
    </>
  );
}

function Link({ label, onPress, muted }: { label: string; onPress: () => void; muted?: boolean }) {
  return (
    <PressScale onPress={onPress}>
      <Text style={font(15, 700, muted ? colors.slate600 : colors.navy700)}>{label}</Text>
    </PressScale>
  );
}

function Actions({ onCancel, onSave }: { onCancel: () => void; onSave: () => void }) {
  return (
    <View style={s.actions}>
      <Link label="Cancel" onPress={onCancel} muted />
      <Link label="Save" onPress={onSave} />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={font(15, 800, colors.navy900)} numberOfLines={1}>
        {value}
      </Text>
      <Text style={font(12, 600, colors.slate600)}>{label}</Text>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={font(13, 600, colors.slate600)}>{label}</Text>
      <Text style={font(15, 500, colors.ink, { lineHeight: 1.4 })}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: 'center', gap: 2 },
  grid: { flexDirection: 'row', gap: 10 },
  vital: { flex: 1, backgroundColor: colors.white, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 18 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: '#E1EDFC' },
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
});
