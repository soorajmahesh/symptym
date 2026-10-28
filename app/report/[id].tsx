import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Entrance, Gradient, OutlineButton, PrimaryButton, Screen, ScreenHeader, SectionLabel } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon, type IconName } from '../../components/Icon';
import { pickDoctor } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors, font, urgencyMeta } from '../../lib/theme';
import { formatDate, formatDateTime, formatTime, initials } from '../../lib/util';

export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const consult = state.consults.find(c => c.id === id);
  const report = consult?.report;
  if (!consult || !report) {
    return (
      <Screen>
        <ScreenHeader back title="Report" />
        <EmptyState icon="file" title="Report not found" body="It may have been cleared from this device." />
      </Screen>
    );
  }

  const u = urgencyMeta[report.urgency];
  const doctor = consult.doctor ?? pickDoctor(report.specialty);
  const rx = state.prescriptions.find(p => p.id === consult.prescriptionId);
  const ordered = rx && state.orders.find(o => o.prescriptionId === rx.id);
  let i = 0;

  return (
    <Screen>
      <Entrance index={i++}>
        <ScreenHeader back title="Clinical report" subtitle={formatDate(consult.createdAt)} />
      </Entrance>

      <Entrance index={i++}>
        <View style={[s.banner, { backgroundColor: u.bg }]}>
          <View style={[s.bannerIcon, { backgroundColor: colors.white }]}>
            <Icon name={u.icon as IconName} size={22} color={u.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={font(17, 800, u.color)}>{u.label}</Text>
            <Text style={font(14, 500, colors.slate700, { lineHeight: 1.4 })}>{u.blurb}</Text>
          </View>
        </View>
      </Entrance>

      <Entrance index={i++} style={{ marginTop: 16 }}>
        {consult.status !== 'completed' ? (
          <Card style={{ gap: 16 }}>
            <View style={s.row}>
              <Gradient name="primary" style={s.avatar}>
                <Text style={font(16, 700, colors.white)}>{initials(doctor.name)}</Text>
              </Gradient>
              <View style={{ flex: 1 }}>
                <Text style={font(16, 700, colors.navy900)}>{doctor.name}</Text>
                <Text style={font(13, 500, colors.slate600)}>
                  {doctor.specialty} · ★ {doctor.rating} · {doctor.years} yrs
                </Text>
              </View>
              <Badge label="Available" color={colors.ok} bg={colors.okSoft} />
            </View>
            <PrimaryButton label="Start video visit" icon="video" onPress={() => router.push(`/call/${consult.id}`)} />
            <Text style={[font(13, 400, colors.slate600), { textAlign: 'center' }]}>The doctor already has this report, so you won't repeat yourself.</Text>
          </Card>
        ) : (
          <Card style={{ gap: 8 }}>
            <Text style={font(13, 600, colors.slate600)}>Visit with {consult.doctor?.name}</Text>
            <Text style={font(15, 500, colors.ink, { lineHeight: 1.5 })}>{consult.doctorNotes}</Text>
          </Card>
        )}
      </Entrance>

      {consult.appointment && (
        <Entrance index={i++} style={{ marginTop: 12 }}>
          <Card soft style={s.row}>
            <View style={s.tile}>
              <Icon name="calendar" size={22} color={colors.warn} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={font(15, 700, colors.navy900)}>In-person visit booked</Text>
              <Text style={font(13, 400, colors.slate600, { lineHeight: 1.4 })}>
                {consult.appointment.doctorName} ({consult.appointment.specialty}){'\n'}
                {formatDateTime(consult.appointment.at)} · {consult.appointment.location}
              </Text>
            </View>
          </Card>
        </Entrance>
      )}

      {rx && (
        <Entrance index={i++}>
          <SectionLabel>Prescription</SectionLabel>
          <Card style={{ gap: 14 }}>
            {rx.items.map(item => (
              <View key={item.id} style={s.row}>
                <View style={s.tile}>
                  <Icon name="pill" size={20} color={colors.navy700} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={font(15, 700, colors.navy900)}>
                    {item.name} {item.dose}
                  </Text>
                  <Text style={font(13, 400, colors.slate600)}>
                    {item.times.map(formatTime).join(', ')} · {item.durationDays} days
                  </Text>
                </View>
              </View>
            ))}
            <Text style={font(13, 400, colors.slate600)}>Prescribed by {rx.doctorName}. Reminders are on in Orders.</Text>
            {ordered ? (
              <OutlineButton label="Track delivery" icon="truck" onPress={() => router.push(`/order/${ordered.id}`)} />
            ) : (
              <PrimaryButton label="Order medicines" icon="orders" onPress={() => router.push(`/pharmacy/${rx.id}`)} />
            )}
          </Card>
        </Entrance>
      )}

      <Entrance index={i++}>
        <SectionLabel>What you told us</SectionLabel>
        <Card style={{ gap: 16 }}>
          <Field label="Main concern" value={report.chiefComplaint} />
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <View style={{ flex: 1 }}>
              <Field label="Started" value={report.onset} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Severity" value={`${report.severity} / 10`} />
            </View>
          </View>
          {report.symptoms.length > 0 && <Field label="Symptoms" value={report.symptoms.join(' · ')} />}
          {report.redFlags.length > 0 && <Field label="Red flags" value={report.redFlags.join(', ')} />}
        </Card>
      </Entrance>

      {report.likelyConditions.length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Possible causes</SectionLabel>
          <Card style={{ gap: 16 }}>
            {report.likelyConditions.map((c, k) => (
              <Likelihood key={c.name} name={c.name} level={c.likelihood} delay={k * 120} />
            ))}
            <Text style={font(13, 400, colors.slate600)}>For your doctor to confirm. This is not a diagnosis.</Text>
          </Card>
        </Entrance>
      )}

      <Entrance index={i++}>
        <SectionLabel>Suggested plan</SectionLabel>
        <Card>
          <Text style={font(15, 500, colors.ink, { lineHeight: 1.5 })}>{report.suggestedPlan}</Text>
        </Card>
      </Entrance>

      <Entrance index={i++}>
        <SectionLabel>Shared with your doctor</SectionLabel>
        <Card soft style={{ gap: 8 }}>
          {report.relevantHistory.map(h => (
            <View key={h} style={{ flexDirection: 'row', gap: 8 }}>
              <View style={s.bullet} />
              <Text style={[font(14, 400, colors.slate700, { lineHeight: 1.4 }), { flex: 1 }]}>{h}</Text>
            </View>
          ))}
        </Card>
      </Entrance>
    </Screen>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={font(13, 600, colors.slate600)}>{label}</Text>
      <Text style={font(16, 600, colors.ink, { lineHeight: 1.4 })}>{value}</Text>
    </View>
  );
}

/** Likelihood bar that grows in. */
function Likelihood({ name, level, delay }: { name: string; level: 'high' | 'medium' | 'low'; delay: number }) {
  const target = level === 'high' ? 0.85 : level === 'medium' ? 0.5 : 0.22;
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration: 800, delay: 400 + delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, target, delay]);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={font(15, 600, colors.ink)}>{name}</Text>
        <Text style={font(13, 600, colors.slate600)}>{level}</Text>
      </View>
      <View style={s.track}>
        <Animated.View style={{ width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: 6 }}>
          <Gradient name="progress" style={{ flex: 1, borderRadius: 3 }} />
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20 },
  bannerIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.sky300, marginTop: 7 },
});
