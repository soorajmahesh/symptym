import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Cascade, Entrance, PressScale, ReplayEntrances, Screen, ScreenHeader, SectionLabel } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, urgencyMeta } from '../../lib/theme';
import { formatDate, formatDateTime } from '../../lib/util';

export default function Care() {
  const { state } = useStore();
  const appointments = state.consults.filter(c => c.appointment && c.appointment.at > Date.now());

  return (
    <ReplayEntrances>
      <Screen background="screenHero">
        <Entrance index={0}>
          <ScreenHeader title="Care" subtitle="Upcoming visits and past consults" />
        </Entrance>

        {appointments.length > 0 && (
          <Entrance index={2}>
            <SectionLabel>Upcoming visits</SectionLabel>
            <Cascade>
              {appointments.map(c => (
                <Card key={c.id} soft style={s.row}>
                  <View style={s.tile}>
                    <Icon name="calendar" size={22} color={colors.navy700} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={font(15, 700, colors.navy900)}>
                      {c.appointment!.doctorName} · {c.appointment!.specialty}
                    </Text>
                    <Text style={font(13, 400, colors.slate600)}>{formatDateTime(c.appointment!.at)}</Text>
                    <Text style={font(13, 400, colors.slate600)}>{c.appointment!.location}</Text>
                  </View>
                </Card>
              ))}
            </Cascade>
          </Entrance>
        )}

        <Entrance index={3}>
          <SectionLabel>Consults</SectionLabel>
          {state.consults.length === 0 ? (
            <EmptyState icon="stethoscope" title="No consults yet" body="Tap Home and tell Symptym how you feel. Your reports and visits will show up here." />
          ) : (
            <Cascade>
              {state.consults.map(c => {
                const u = urgencyMeta[c.report?.urgency ?? 'routine'];
                return (
                  <PressScale key={c.id} scale={0.98} onPress={() => router.push(c.status === 'emergency' ? { pathname: '/emergency', params: { consultId: c.id } } : `/report/${c.id}`)}>
                    <Card soft style={{ gap: 10 }}>
                      <View style={s.row}>
                        <Text style={[font(15, 700, colors.navy900), { flex: 1 }]} numberOfLines={1}>
                          {c.report?.chiefComplaint ?? 'Unfinished consult'}
                        </Text>
                        <Text style={font(13, 500, colors.slate600)}>{formatDate(c.createdAt)}</Text>
                      </View>
                      <View style={s.row}>
                        <Badge label={u.label} color={u.color} bg={u.bg} />
                        {c.doctor && <Badge label={c.doctor.name} color={colors.slate700} bg={colors.segmentTrack} />}
                        <View style={{ flex: 1 }} />
                        <Icon name="chevronRight" color={colors.inactiveTab} />
                      </View>
                    </Card>
                  </PressScale>
                );
              })}
            </Cascade>
          )}
        </Entrance>
      </Screen>
    </ReplayEntrances>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
});
