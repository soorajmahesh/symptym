import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, RadialGlow } from '../../components/ds';
import { Icon, type IconName } from '../../components/Icon';
import { pickDoctor, prescriptionFromConsult, scheduleMedReminders } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';
import { initials } from '../../lib/util';

// The doctor's video tile is a placeholder. Plug a WebRTC provider
// (LiveKit, Daily, Agora, Twilio) in here; everything around it stays the same.
export default function Call() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, upsertConsult, addPrescription } = useStore();
  const consult = state.consults.find(c => c.id === id);
  const pad = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const [connected, setConnected] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [showReport, setShowReport] = useState(false);
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) requestPerm();
  }, [perm, requestPerm]);

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    const t = setTimeout(() => setConnected(true), 2500);
    return () => {
      loop.stop();
      clearTimeout(t);
    };
  }, [ring]);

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
    // The report is the screen underneath; going back avoids stacking a second copy.
    if (router.canGoBack()) router.back();
    else router.replace(`/report/${consult.id}`);
  };

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <LinearGradient colors={['#1C3A6B', '#102142']} style={{ flex: 1 }}>
      <View style={s.doctor}>
        <View style={{ position: 'absolute' }}>
          <RadialGlow size={360} color={colors.sky300} stops={[[0, 0.3], [0.65, 0]]} />
        </View>
        {!connected && (
          <Animated.View
            style={[s.ripple, { opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }]}
          />
        )}
        <LinearGradient colors={['#3E6CAB', '#1F4F96']} style={s.avatar}>
          <Text style={font(48, 800, colors.white)}>{initials(doctor.name)}</Text>
        </LinearGradient>
        <Text style={[font(24, 700, colors.white), { marginTop: 18 }]}>{doctor.name}</Text>
        <Text style={font(15, 500, '#A9C6EC')}>{connected ? `${doctor.specialty} · ${mmss}` : 'Connecting…'}</Text>
      </View>

      <View style={[s.top, { top: pad.top + 8 }]}>
        <View style={s.pill}>
          <Icon name="lock" size={14} color={colors.white} />
          <Text style={font(12, 600, colors.white)}>Encrypted visit</Text>
        </View>
        <PressScale onPress={() => setShowReport(v => !v)} style={[s.pill, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
          <Icon name="file" size={14} color={colors.white} />
          <Text style={font(12, 600, colors.white)}>{showReport ? 'Hide report' : 'Shared report'}</Text>
        </PressScale>
      </View>

      <View style={[s.self, { top: pad.top + 56 }]}>
        {perm?.granted && camOn ? (
          <CameraView style={{ flex: 1 }} facing="front" mute />
        ) : (
          <View style={s.selfOff}>
            <Icon name="videoOff" size={22} color={colors.white} />
          </View>
        )}
      </View>

      {showReport && (
        <View style={[s.sheet, { top: pad.top + 56 }]}>
          <ScrollView contentContainerStyle={{ gap: 6 }}>
            <Text style={font(14, 800, colors.white)}>The doctor sees</Text>
            <Text style={s.sheetText}>Concern: {report.chiefComplaint}</Text>
            <Text style={s.sheetText}>
              Started: {report.onset} · Severity {report.severity}/10
            </Text>
            {report.likelyConditions.map(c => (
              <Text key={c.name} style={s.sheetText}>
                • {c.name} ({c.likelihood})
              </Text>
            ))}
            {report.relevantHistory.slice(0, 5).map(h => (
              <Text key={h} style={[s.sheetText, { opacity: 0.7 }]}>
                {h}
              </Text>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={[s.controls, { bottom: pad.bottom + 24 }]}>
        <Ctrl icon={muted ? 'micOff' : 'mic'} on={muted} label={muted ? 'Unmute' : 'Mute'} onPress={() => setMuted(m => !m)} />
        <Ctrl icon={camOn ? 'video' : 'videoOff'} on={!camOn} label={camOn ? 'Camera off' : 'Camera on'} onPress={() => setCamOn(c => !c)} />
        <PressScale onPress={endCall} scale={0.9} accessibilityLabel="End call" style={[s.ctrl, { backgroundColor: colors.danger }]}>
          <Icon name="phoneOff" size={26} color={colors.white} />
        </PressScale>
      </View>
    </LinearGradient>
  );
}

function Ctrl({ icon, on, label, onPress }: { icon: IconName; on: boolean; label: string; onPress: () => void }) {
  return (
    <PressScale onPress={onPress} scale={0.9} accessibilityLabel={label} style={[s.ctrl, { backgroundColor: on ? colors.white : 'rgba(255,255,255,0.16)' }]}>
      <Icon name={icon} size={24} color={on ? colors.navy900 : colors.white} />
    </PressScale>
  );
}

const s = StyleSheet.create({
  doctor: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  ripple: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 2, borderColor: colors.sky300 },
  avatar: { width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  top: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  self: { position: 'absolute', right: 20, width: 108, height: 156, borderRadius: 20, overflow: 'hidden', backgroundColor: '#24497F', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  selfOff: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 20, right: 140, maxHeight: 300, backgroundColor: 'rgba(16,33,66,0.92)', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  sheetText: { ...font(13, 500, colors.white, { lineHeight: 1.4 }) },
  controls: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 22 },
  ctrl: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
