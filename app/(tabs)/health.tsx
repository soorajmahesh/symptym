import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Pill, SectionTitle, styles as ui, type IconName } from '../../components/ui';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import { analyzeLab } from '../../lib/triage';
import { formatDateTime, uid } from '../../lib/util';

const flagStyle = {
  normal: { color: colors.ok, bg: colors.okSoft },
  high: { color: colors.danger, bg: colors.dangerSoft },
  low: { color: colors.warn, bg: colors.warnSoft },
};

export default function Health() {
  const { state, addLab, setWearable } = useStore();
  const { wearable, labs, profile } = state;
  const [uploading, setUploading] = useState(false);

  const healthSource = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

  // Demo sync. In a development build, swap for react-native-health (iOS)
  // or react-native-health-connect (Android) and read the same fields.
  const sync = () => {
    const jitter = (n: number, d: number) => Math.round(n + (Math.random() - 0.5) * d);
    setWearable({
      source: `${healthSource} (demo)`,
      syncedAt: Date.now(),
      restingHeartRate: jitter(63, 6),
      heartRate: jitter(74, 14),
      steps: jitter(7200, 4000),
      sleepHours: Math.round((5.5 + Math.random() * 3) * 10) / 10,
      spo2: jitter(97, 2),
      hrv: jitter(50, 20),
    });
  };

  const upload = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets[0]) return;
    const file = res.assets[0];
    setUploading(true);
    try {
      const lab = await analyzeLab({ uri: file.uri, name: file.name, mimeType: file.mimeType });
      addLab({ id: uid('lab'), ...lab });
    } finally {
      setUploading(false);
    }
  };

  const vitals: { icon: IconName; label: string; value: string; unit: string }[] = [
    { icon: 'favorite', label: 'Heart rate', value: String(wearable.heartRate), unit: 'bpm' },
    { icon: 'hotel', label: 'Resting HR', value: String(wearable.restingHeartRate), unit: 'bpm' },
    { icon: 'water-drop', label: 'SpO₂', value: String(wearable.spo2), unit: '%' },
    { icon: 'monitor-heart', label: 'HRV', value: String(wearable.hrv), unit: 'ms' },
    { icon: 'bedtime', label: 'Sleep', value: String(wearable.sleepHours), unit: 'h' },
    { icon: 'directions-walk', label: 'Steps', value: wearable.steps.toLocaleString(), unit: '' },
  ];

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 48 }}>
      <SectionTitle action={<Text style={ui.muted}>{wearable.source}</Text>}>Wearables</SectionTitle>
      <View style={s.grid}>
        {vitals.map(v => (
          <Card key={v.label} style={s.vital}>
            <MaterialIcons name={v.icon} size={18} color={colors.primary} />
            <Text style={s.vitalValue}>{v.value}<Text style={ui.muted}> {v.unit}</Text></Text>
            <Text style={ui.muted}>{v.label}</Text>
          </Card>
        ))}
      </View>
      <Text style={[ui.muted, { marginTop: 8, fontSize: 12 }]}>Last synced {formatDateTime(wearable.syncedAt)}</Text>
      <Button title={`Sync from ${healthSource}`} icon="sync" variant="secondary" onPress={sync} style={{ marginTop: 10 }} />

      <SectionTitle>Lab reports</SectionTitle>
      <Button title={uploading ? 'Reading your report…' : 'Upload lab report (PDF or photo)'} icon="cloud-upload" onPress={upload} loading={uploading} />
      {labs.map(lab => (
        <Card key={lab.id} style={{ marginTop: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[ui.body, { fontWeight: '700', flex: 1 }]}>{lab.name}</Text>
            <Text style={ui.muted}>{lab.date}</Text>
          </View>
          <Text style={ui.muted}>{lab.summary}</Text>
          {lab.highlights.map(h => (
            <View key={h.label} style={s.labRow}>
              <Text style={[ui.body, { flex: 1 }]}>{h.label}</Text>
              <Text style={ui.body}>{h.value}</Text>
              <Pill label={h.flag} color={flagStyle[h.flag].color} bg={flagStyle[h.flag].bg} />
            </View>
          ))}
        </Card>
      ))}

      <SectionTitle>What Symptym knows about you</SectionTitle>
      <Card style={{ gap: 10 }}>
        <Row label="Conditions" items={profile.conditions} />
        <Row label="Allergies" items={profile.allergies} />
        <Row label="Medications" items={profile.currentMedications} />
        <Text style={ui.muted}>Shared with your doctor in every report. Edit in Profile.</Text>
      </Card>
    </ScrollView>
  );
}

function Row({ label, items }: { label: string; items: string[] }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={ui.label}>{label}</Text>
      <Text style={ui.body}>{items.length ? items.join(', ') : 'None'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  vital: { width: '31.5%', padding: 12, gap: 4 },
  vitalValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  labRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
