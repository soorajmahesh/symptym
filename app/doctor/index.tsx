import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Cascade, Entrance, OutlineButton, PressScale, Screen, ScreenHeader, SectionLabel } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon, type IconName } from '../../components/Icon';
import { signOut } from '../../lib/cloud';
import { ensureDoctor, fetchPatientNames, fetchQueue, watchQueue, type DoctorAccount, type QueueItem } from '../../lib/doctor';
import { useAnnounceDoctor } from '../../lib/presence';
import { useStore } from '../../lib/store';
import { colors, font, urgencyMeta } from '../../lib/theme';

// Live updates come from Supabase Realtime; this is a fallback refresh.
const REFRESH_MS = 30_000;

export default function DoctorHome() {
  const { reset } = useStore();
  const [doctor, setDoctor] = useState<DoctorAccount | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  // Patients see this doctor as online while this screen is open.
  useAnnounceDoctor(
    doctor?.verified
      ? { id: doctor.id, name: `Dr. ${doctor.first_name} ${doctor.last_name}`.trim(), specialty: doctor.specialty, years: doctor.years, photoUrl: null }
      : null,
  );

  const load = useCallback(async () => {
    try {
      const d = await ensureDoctor();
      setDoctor(d);
      if (!d.onboarded) return router.replace('/doctor/setup');
      if (!d.verified) return;
      const q = await fetchQueue();
      setQueue(q);
      setNames(await fetchPatientNames([...new Set(q.map(x => x.patientId))]));
      setError('');
    } catch (err) {
      console.log('[doctor] load failed', err);
      setError("Couldn't load the queue. Pull down or wait a moment.");
    }
  }, []);

  // Refresh while the screen is open so new patients show up.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, REFRESH_MS);
      return () => clearInterval(t);
    }, [load]),
  );
  useEffect(() => watchQueue(load), [load]);

  const leave = async () => {
    await signOut();
    reset();
    router.replace('/onboarding/welcome');
  };

  // Row-level security already limits this to the doctor's specialty line.
  const waiting = queue.filter(q => q.queueStatus === 'waiting');
  const inVisit = queue.filter(q => q.queueStatus === 'in_visit' && q.doctorId === doctor?.id);

  return (
    <Screen background="screenHero">
      <Entrance index={0}>
        <ScreenHeader title={doctor ? `Dr. ${doctor.last_name || doctor.first_name}` : 'Doctor'} subtitle={doctor?.specialty ?? 'Symptym clinician'} />
      </Entrance>

      {doctor && !doctor.verified ? (
        <Entrance index={1} style={{ gap: 16 }}>
          <Card style={{ gap: 12 }}>
            <View style={s.row}>
              <View style={s.tile}>
                <Icon name="shield" size={22} color={colors.navy700} />
              </View>
              <Text style={[font(17, 800, colors.navy900), { flex: 1 }]}>Verifying your license</Text>
            </View>
            <Text style={font(15, 500, colors.slate700, { lineHeight: 1.5 })}>
              We're checking your license ({doctor.license_state} {doctor.license_number}, NPI {doctor.npi}). You'll see patients here once you're verified.
            </Text>
          </Card>
          <OutlineButton label="Edit my details" icon="file" onPress={() => router.push('/doctor/setup')} />
        </Entrance>
      ) : (
        <>
          <Entrance index={1} style={s.line}>
            <Icon name="stethoscope" size={16} color={colors.navy700} />
            <Text style={font(14, 600, colors.slate700)}>{doctor?.specialty ?? 'Your specialty'} line · most urgent first</Text>
          </Entrance>

          {error ? <Text style={[font(14, 600, colors.danger), { marginTop: 12 }]}>{error}</Text> : null}

          {inVisit.length > 0 && (
            <Entrance index={2}>
              <SectionLabel>In your visit</SectionLabel>
              <Cascade>
                {inVisit.map(q => (
                  <QueueRow key={q.id} item={q} name={names[q.patientId]} />
                ))}
              </Cascade>
            </Entrance>
          )}

          <Entrance index={3}>
            <SectionLabel>Waiting ({waiting.length})</SectionLabel>
            {waiting.length ? (
              <Cascade>
                {waiting.map(q => (
                  <QueueRow key={q.id} item={q} name={names[q.patientId]} />
                ))}
              </Cascade>
            ) : (
              <EmptyState icon="care" title="No one waiting" body={`Patients whose intake points to ${doctor?.specialty ?? 'your specialty'} appear here as soon as they join the line.`} />
            )}
          </Entrance>
        </>
      )}

      <Entrance index={4}>
        <PressScale style={s.signOut} onPress={leave}>
          <Icon name="logout" size={18} color={colors.danger} />
          <Text style={font(15, 700, colors.danger)}>Sign out</Text>
        </PressScale>
      </Entrance>
    </Screen>
  );
}

function QueueRow({ item, name }: { item: QueueItem; name?: string }) {
  const u = urgencyMeta[item.urgency ?? 'routine'];
  const summary = item.consult.intake?.doctorReport?.oneLiner ?? item.consult.report?.chiefComplaint ?? 'Intake in progress';
  const mins = item.queuedAt ? Math.max(0, Math.round((Date.now() - new Date(item.queuedAt).getTime()) / 60000)) : null;
  return (
    <PressScale onPress={() => router.push(`/doctor/consult/${item.id}`)} scale={0.98}>
      <Card style={{ gap: 10 }}>
        <View style={s.row}>
          <View style={[s.tile, { backgroundColor: u.bg }]}>
            <Icon name={u.icon as IconName} size={20} color={u.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={font(16, 700, colors.navy900)}>{name ?? 'Patient'}</Text>
            <Text style={font(13, 500, colors.slate600)}>
              {item.specialty ?? 'Unassigned'}
              {mins != null ? ` · waiting ${mins} min` : ''}
            </Text>
          </View>
          <Badge label={u.label} color={u.color} bg={u.bg} />
        </View>
        <Text style={font(14, 500, colors.slate700, { lineHeight: 1.4 })} numberOfLines={2}>
          {summary}
        </Text>
      </Card>
    </PressScale>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24 },
});
