import { MaterialIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pickDoctor, prescriptionFromConsult, scheduleMedReminders } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import { initials } from '../../lib/util';

// The doctor's video tile is a placeholder. Plug a WebRTC provider
// (LiveKit, Daily, Agora, Twilio) in here; everything around it stays the same.
export default function Call() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, upsertConsult, addPrescription } = useStore();
  const consult = state.consults.find(c => c.id === id);
  const [perm, requestPerm] = useCameraPermissions();
  const [connected, setConnected] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) requestPerm();
  }, [perm, requestPerm]);

  useEffect(() => {
    const t = setTimeout(() => setConnected(true), 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!connected) return;
    const t = setInterval(() => setSeconds(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [connected]);

  if (!consult?.report) return null;
  const report = consult.report;
  const doctor = consult.doctor ?? pickDoctor(report.specialty);

  const endCall = () => {
    if (!connected) {
      router.back();
      return;
    }
    const rx = prescriptionFromConsult(consult, doctor);
    if (rx) {
      addPrescription(rx);
      scheduleMedReminders(rx);
    }
    upsertConsult({
      ...consult,
      status: 'completed',
      doctor,
      prescriptionId: rx?.id,
      doctorNotes: `Reviewed your Symptym report and spoke for ${Math.max(1, Math.round(seconds / 60))} min. Plan: ${report.suggestedPlan}${rx ? ' Prescription sent to the pharmacy.' : ''}`,
    });
    router.replace(`/report/${consult.id}`);
  };

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <View style={s.root}>
      <View style={s.doctorTile}>
        <View style={s.bigAvatar}><Text style={s.bigAvatarText}>{initials(doctor.name)}</Text></View>
        <Text style={s.docName}>{doctor.name}</Text>
        <Text style={s.docSub}>{connected ? `${doctor.specialty} · ${mmss}` : 'Connecting…'}</Text>
      </View>

      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={s.topBar}>
          <View style={s.secure}>
            <MaterialIcons name="lock" size={12} color="#fff" />
            <Text style={s.secureText}>Encrypted visit</Text>
          </View>
          <Pressable onPress={() => setShowReport(v => !v)} style={s.reportBtn}>
            <MaterialIcons name="description" size={16} color="#fff" />
            <Text style={s.secureText}>{showReport ? 'Hide report' : 'Shared report'}</Text>
          </Pressable>
        </View>

        <View style={s.self}>
          {perm?.granted && camOn ? (
            <CameraView style={{ flex: 1 }} facing="front" mute />
          ) : (
            <View style={s.selfOff}><MaterialIcons name="videocam-off" size={22} color="#fff" /></View>
          )}
        </View>

        {showReport && (
          <View style={s.sheet}>
            <ScrollView contentContainerStyle={{ gap: 6 }}>
              <Text style={s.sheetTitle}>The doctor sees</Text>
              <Text style={s.sheetText}>Concern: {report.chiefComplaint}</Text>
              <Text style={s.sheetText}>Started: {report.onset} · Severity {report.severity}/10</Text>
              {report.likelyConditions.map(c => (
                <Text key={c.name} style={s.sheetText}>• {c.name} ({c.likelihood})</Text>
              ))}
              {report.relevantHistory.slice(0, 5).map(h => (
                <Text key={h} style={[s.sheetText, { opacity: 0.7 }]}>{h}</Text>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={s.controls}>
          <Ctrl icon={muted ? 'mic-off' : 'mic'} onPress={() => setMuted(m => !m)} active={muted} label={muted ? 'Unmute' : 'Mute'} />
          <Ctrl icon={camOn ? 'videocam' : 'videocam-off'} onPress={() => setCamOn(c => !c)} active={!camOn} label={camOn ? 'Camera off' : 'Camera on'} />
          <Pressable onPress={endCall} style={[s.ctrl, { backgroundColor: colors.danger }]} accessibilityLabel="End call">
            <MaterialIcons name="call-end" size={28} color="#fff" />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Ctrl({ icon, onPress, active, label }: { icon: never | string; onPress: () => void; active: boolean; label: string }) {
  return (
    <Pressable onPress={onPress} style={[s.ctrl, { backgroundColor: active ? '#fff' : 'rgba(255,255,255,0.18)' }]} accessibilityLabel={label}>
      <MaterialIcons name={icon as never} size={24} color={active ? colors.text : '#fff'} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1F24' },
  doctorTile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  bigAvatar: { width: 140, height: 140, borderRadius: 70, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  bigAvatarText: { color: '#fff', fontSize: 48, fontWeight: '800' },
  docName: { color: '#fff', fontSize: 24, fontWeight: '700', marginTop: 8 },
  docSub: { color: '#9FC3C2', fontSize: 15 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  secure: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  secureText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  self: { position: 'absolute', right: 16, top: 110, width: 110, height: 160, borderRadius: 14, overflow: 'hidden', backgroundColor: '#1E3A40', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  selfOff: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 16, right: 140, top: 110, maxHeight: 300, backgroundColor: 'rgba(11,31,36,0.92)', borderRadius: 14, padding: 14 },
  sheetTitle: { color: '#fff', fontWeight: '800', marginBottom: 4 },
  sheetText: { color: '#fff', fontSize: 13, lineHeight: 18 },
  controls: { position: 'absolute', bottom: 40, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 22 },
  ctrl: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
