import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Entrance, Field, Gradient, OutlineButton, PressScale, PrimaryButton, Screen, SectionLabel } from '../../components/ds';
import { Icon, type IconName } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, radii } from '../../lib/theme';
import { API_URL, analyzeLab } from '../../lib/triage';
import { formatDateTime, fullName, uid } from '../../lib/util';
import { voiceInputAvailable } from '../../lib/voice';

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export default function Profile() {
  const { state, updateProfile, addLab, setWearable, reset } = useStore();
  const { profile: p, wearable, labs } = state;
  const [editing, setEditing] = useState(false);
  const [conditions, setConditions] = useState(p.conditions.join(', '));
  const [allergies, setAllergies] = useState(p.allergies.join(', '));
  const [meds, setMeds] = useState(p.currentMedications.join(', '));
  const [address, setAddress] = useState(p.address);
  const [uploading, setUploading] = useState(false);
  const initials = [p.firstName, p.lastName].filter(Boolean).map(x => x[0].toUpperCase()).join('') || '?';
  const healthSource = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

  const save = () => {
    updateProfile({ conditions: list(conditions), allergies: list(allergies), currentMedications: list(meds), address: address.trim() });
    setEditing(false);
  };

  // Demo sync. In a development build, read the same fields with
  // react-native-health (iOS) or react-native-health-connect (Android).
  const sync = () => {
    const j = (n: number, d: number) => Math.round(n + (Math.random() - 0.5) * d);
    setWearable({ source: `${healthSource} (demo)`, syncedAt: Date.now(), restingHeartRate: j(63, 6), heartRate: j(74, 14), steps: j(7200, 4000), sleepHours: Math.round((5.5 + Math.random() * 3) * 10) / 10, spo2: j(97, 2), hrv: j(50, 20) });
  };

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
    { icon: 'heart', label: 'Heart rate', value: `${wearable.heartRate} bpm` },
    { icon: 'activity', label: 'Resting', value: `${wearable.restingHeartRate} bpm` },
    { icon: 'droplet', label: 'SpO₂', value: `${wearable.spo2}%` },
    { icon: 'moon', label: 'Sleep', value: `${wearable.sleepHours} h` },
    { icon: 'footprints', label: 'Steps', value: wearable.steps.toLocaleString() },
    { icon: 'sparkles', label: 'HRV', value: `${wearable.hrv} ms` },
  ];

  return (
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

      <Entrance index={1} style={s.stats}>
        <Stat label="Age" value={`${p.age}`} />
        <Stat label="Height" value={`${p.heightCm} cm`} />
        <Stat label="Weight" value={`${p.weightKg} kg`} />
        <Stat label="Gender" value={p.gender || '—'} />
      </Entrance>

      <Entrance index={2}>
        <SectionLabel
          action={
            <PressScale onPress={() => (editing ? save() : setEditing(true))}>
              <Text style={font(15, 700, colors.navy700)}>{editing ? 'Save' : 'Edit'}</Text>
            </PressScale>
          }
        >
          Health details
        </SectionLabel>
        <Card style={{ gap: 18 }}>
          {editing ? (
            <>
              <Field label="Conditions" value={conditions} onChangeText={setConditions} placeholder="Comma separated" />
              <Field label="Allergies" value={allergies} onChangeText={setAllergies} placeholder="Comma separated" />
              <Field label="Current medications" value={meds} onChangeText={setMeds} placeholder="Comma separated" />
              <Field label="Delivery address" value={address} onChangeText={setAddress} />
            </>
          ) : (
            <>
              <Detail label="Conditions" value={p.conditions.join(', ') || 'None'} />
              <Detail label="Allergies" value={p.allergies.join(', ') || 'None'} />
              <Detail label="Current medications" value={p.currentMedications.join(', ') || 'None'} />
              <Detail label="Delivery address" value={p.address || 'Not set'} />
            </>
          )}
        </Card>
      </Entrance>

      <Entrance index={3}>
        <SectionLabel
          action={
            <PressScale onPress={sync}>
              <Text style={font(15, 700, colors.navy700)}>Sync</Text>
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
          {wearable.source} · synced {formatDateTime(wearable.syncedAt)}
        </Text>
      </Entrance>

      <Entrance index={4}>
        <SectionLabel>Lab reports</SectionLabel>
        <View style={{ gap: 10 }}>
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
        </View>
      </Entrance>

      <Entrance index={5}>
        <SectionLabel>App</SectionLabel>
        <Card soft style={{ gap: 12 }}>
          <Detail label="AI triage" value={API_URL ? `Claude via ${API_URL}` : 'Offline demo engine'} />
          <Detail label="Voice input" value={voiceInputAvailable ? 'Available' : 'Needs a development build (typing works)'} />
        </Card>
        <PrimaryButton label="Emergency help" icon="phone" onPress={() => router.push('/emergency')} style={{ marginTop: 20 }} />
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
  stats: { flexDirection: 'row', gap: 8, marginTop: 20 },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: 'center', gap: 2 },
  grid: { flexDirection: 'row', gap: 10 },
  vital: { flex: 1, backgroundColor: colors.white, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
});
