import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChartSections, suggestedMeds } from '../../../components/ChartSections';
import { Card, Field, OutlineButton, PressScale, PrimaryButton, SectionLabel } from '../../../components/ds';
import { DrugPicker, type RxDraft } from '../../../components/DrugPicker';
import { Icon } from '../../../components/Icon';
import { VideoStage } from '../../../components/VideoStage';
import { buildPrescription } from '../../../lib/care';
import { completeVisit, ensureDoctor, fetchChart, type DoctorAccount, type PatientChart } from '../../../lib/doctor';
import { colors, font } from '../../../lib/theme';
import { useCallClock, useVideoCall } from '../../../lib/videoCall';

// The doctor's side of the video visit: the patient on video in the top half,
// their report in the bottom half. "Prescribe" swaps the report for the drug
// list; "Complete visit" sends the notes and prescription to the patient.
export default function DoctorCall() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { height } = useWindowDimensions();
  const pad = useSafeAreaInsets();
  const call = useVideoCall(id, 'doctor');
  const elapsed = useCallClock(call.state);
  const [chart, setChart] = useState<PatientChart | null>(null);
  const [me, setMe] = useState<DoctorAccount | null>(null);
  const [prescribing, setPrescribing] = useState(false);
  const [rx, setRx] = useState<RxDraft[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([ensureDoctor(), fetchChart(id)])
      .then(([d, c]) => {
        setMe(d);
        setChart(c);
      })
      .catch(err => console.log('[doctor] call chart failed', err));
  }, [id]);

  const leave = useCallback(() => {
    call.hangUp();
    router.back();
  }, [call]);

  const complete = async () => {
    if (!me) return;
    setBusy(true);
    setError('');
    try {
      const doctorName = `Dr. ${[me.first_name, me.last_name].filter(Boolean).join(' ')}`;
      await completeVisit(id, notes.trim(), buildPrescription(id, doctorName, rx));
      call.hangUp();
      router.dismissTo('/doctor');
    } catch (err) {
      console.log('[doctor] complete visit failed', err);
      setError("Couldn't complete the visit. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const addRx = (m: RxDraft) => {
    setRx(list => [...list.filter(x => x.name !== m.name), m]);
    setPrescribing(false);
  };

  const patientName = chart?.name ?? 'Patient';

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <VideoStage
        call={call}
        peerName={patientName}
        waitingText={`Waiting for ${patientName.split(' ')[0]} to join. They've been told you're ready.`}
        elapsed={elapsed}
        onHangUp={leave}
        compact
        style={{ height: height / 2, paddingTop: pad.top }}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {prescribing ? (
          <View style={[s.half, { paddingBottom: pad.bottom }]}>
            <DrugPicker suggested={chart ? suggestedMeds(chart) : []} allergies={chart?.allergies ?? []} onAdd={addRx} onClose={() => setPrescribing(false)} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={[s.half, { paddingBottom: pad.bottom + 24 }]} keyboardShouldPersistTaps="handled">
            <Text style={font(20, 800, colors.navy900)}>{patientName}</Text>
            {chart ? (
              <ChartSections
                chart={chart}
                controls={
                  <Card style={{ gap: 12 }}>
                    <View style={s.between}>
                      <Text style={font(16, 800, colors.navy900)}>Prescription</Text>
                      <PressScale onPress={() => setPrescribing(true)} style={s.prescribe}>
                        <Icon name="pill" size={16} color={colors.white} />
                        <Text style={font(14, 700, colors.white)}>Prescribe</Text>
                      </PressScale>
                    </View>
                    {rx.length === 0 ? (
                      <Text style={font(14, 500, colors.slate600)}>Nothing prescribed yet.</Text>
                    ) : (
                      rx.map(m => (
                        <View key={m.name} style={s.rx}>
                          <Icon name="pill" size={18} color={colors.navy700} />
                          <View style={{ flex: 1 }}>
                            <Text style={font(15, 700, colors.navy900)}>{m.name}</Text>
                            <Text style={font(13, 500, colors.slate600)}>
                              {m.dose}, {m.timesPerDay}×/day for {m.durationDays} days{m.instructions ? `. ${m.instructions}` : ''}
                            </Text>
                          </View>
                          <PressScale onPress={() => setRx(list => list.filter(x => x.name !== m.name))} accessibilityLabel={`Remove ${m.name}`}>
                            <Icon name="close" size={18} color={colors.slate600} />
                          </PressScale>
                        </View>
                      ))
                    )}
                    <SectionLabel>Visit notes for the patient</SectionLabel>
                    <Field value={notes} onChangeText={setNotes} multiline height={110} placeholder="What you found and the plan" />
                    <PrimaryButton label={busy ? 'Saving…' : 'Complete visit'} icon="check" disabled={busy || !notes.trim()} onPress={complete} />
                    <OutlineButton label="Leave call (finish later)" icon="phoneOff" onPress={leave} />
                    {error ? <Text style={font(14, 600, colors.danger)}>{error}</Text> : null}
                  </Card>
                }
              />
            ) : (
              <Text style={font(14, 500, colors.slate600)}>Loading the report…</Text>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  half: { paddingHorizontal: 20, paddingTop: 16, flexGrow: 1 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prescribe: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navy700, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  rx: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#F2F6FC' },
});
