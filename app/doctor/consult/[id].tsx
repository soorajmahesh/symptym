import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { ChartSections } from '../../../components/ChartSections';
import { Card, Entrance, PrimaryButton, Screen, ScreenHeader } from '../../../components/ds';
import { EmptyState } from '../../../components/EmptyState';
import { ensureDoctor, fetchChart, startVisit, watchQueue, type PatientChart } from '../../../lib/doctor';
import { colors, font } from '../../../lib/theme';

// One patient's chart for the doctor, before the visit: read the handoff, then
// start the video visit (which opens the call with the chart beside it).
export default function DoctorConsult() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [chart, setChart] = useState<PatientChart | null | undefined>(undefined);
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([ensureDoctor(), fetchChart(id)]);
      setMe(d.id);
      setChart(c);
    } catch (err) {
      console.log('[doctor] chart failed', err);
      setChart(null);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  // The patient may leave the queue, or another doctor may take them.
  useEffect(() => watchQueue(load), [load]);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      await startVisit(id);
      router.push(`/doctor/call/${id}`);
    } catch (err) {
      console.log('[doctor] start visit failed', err);
      setError("Couldn't start the visit. The patient may have left the queue.");
      load();
    } finally {
      setBusy(false);
    }
  };

  if (chart === undefined) return <Screen><ScreenHeader back title="Patient" /></Screen>;
  if (!chart) {
    return (
      <Screen>
        <ScreenHeader back title="Patient" />
        <EmptyState icon="file" title="Chart not available" body="The patient may have left the queue." />
      </Screen>
    );
  }

  const item = chart.item;
  const facts = [chart.age != null && `${chart.age} y`, chart.gender, chart.heightCm && `${chart.heightCm} cm`, chart.weightLb && `${Math.round(chart.weightLb)} lb`].filter(Boolean).join(' · ');
  const mine = item.doctorId === me;

  return (
    <Screen>
      <Entrance index={0}>
        <ScreenHeader back title={chart.name} subtitle={facts || 'Patient'} />
      </Entrance>
      <ChartSections
        chart={chart}
        controls={
          <Card style={{ gap: 12 }}>
            {item.queueStatus === 'waiting' ? (
              <PrimaryButton label={busy ? 'Starting…' : 'Start video visit'} icon="video" disabled={busy} onPress={start} />
            ) : item.queueStatus === 'in_visit' && mine ? (
              <PrimaryButton label="Rejoin video visit" icon="video" onPress={() => router.push(`/doctor/call/${id}`)} />
            ) : (
              <Text style={font(15, 600, colors.slate700)}>{item.queueStatus === 'done' ? 'Visit completed.' : 'Another doctor is seeing this patient.'}</Text>
            )}
            {error ? <Text style={font(14, 600, colors.danger)}>{error}</Text> : null}
          </Card>
        }
      />
    </Screen>
  );
}
