import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { VideoStage } from '../../components/VideoStage';
import { watchConsult } from '../../lib/cloud';
import { useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';
import { useCallClock, useVideoCall } from '../../lib/videoCall';
import { severityText } from '../../lib/util';

// The patient's side of the video visit. The doctor finishes the visit from
// their side; when they do, this screen closes and the report shows their notes.
export default function Call() {
  const { id, doctor = 'Your doctor', photo } = useLocalSearchParams<{ id: string; doctor?: string; photo?: string }>();
  const { state, pullFromCloud } = useStore();
  const consult = state.consults.find(c => c.id === id);
  const pad = useSafeAreaInsets();
  const call = useVideoCall(id, 'patient');
  const elapsed = useCallClock(call.state);
  const [showReport, setShowReport] = useState(false);

  const leave = () => {
    call.hangUp();
    if (router.canGoBack()) router.back();
    else router.replace(`/report/${id}`);
  };

  // The doctor completed the visit: load their notes and prescription, then close.
  useEffect(
    () =>
      watchConsult(id, () => {
        pullFromCloud()
          .then(() => {})
          .catch(() => {});
      }),
    [id, pullFromCloud],
  );
  useEffect(() => {
    if (consult?.status === 'completed') leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consult?.status]);

  const report = consult?.report;

  return (
    <View style={{ flex: 1, backgroundColor: '#102142' }}>
      <VideoStage
        call={call}
        peerName={doctor}
        peerPhoto={photo}
        waitingText={`Waiting for ${doctor} to join…`}
        elapsed={elapsed}
        onHangUp={leave}
        style={{ flex: 1, paddingTop: pad.top }}
      />

      <View style={[s.top, { top: pad.top + 8 }]}>
        <View style={s.pill}>
          <Icon name="lock" size={14} color={colors.white} />
          <Text style={font(12, 600, colors.white)}>Encrypted visit</Text>
        </View>
        {report && (
          <PressScale onPress={() => setShowReport(v => !v)} style={[s.pill, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
            <Icon name="file" size={14} color={colors.white} />
            <Text style={font(12, 600, colors.white)}>{showReport ? 'Hide report' : 'Your report'}</Text>
          </PressScale>
        )}
      </View>

      {showReport && report && (
        <View style={[s.sheet, { top: pad.top + 56 }]}>
          <ScrollView contentContainerStyle={{ gap: 6 }}>
            <Text style={font(14, 800, colors.white)}>Your doctor has this</Text>
            <Text style={s.sheetText}>Concern: {report.chiefComplaint}</Text>
            <Text style={s.sheetText}>
              Started: {report.onset} · Severity {severityText(report.severity)}
            </Text>
            {report.symptoms.slice(0, 8).map(x => (
              <Text key={x} style={s.sheetText}>
                • {x}
              </Text>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 136, flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  sheet: { position: 'absolute', left: 16, right: 136, maxHeight: 300, backgroundColor: 'rgba(16,33,66,0.92)', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  sheetText: { ...font(13, 500, colors.white, { lineHeight: 1.4 }) },
});
