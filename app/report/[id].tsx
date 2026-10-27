import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty, Pill, SectionTitle, styles as ui } from '../../components/ui';
import { pickDoctor } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors, urgencyMeta } from '../../lib/theme';
import { formatDateTime, formatTime, initials } from '../../lib/util';

export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const consult = state.consults.find(c => c.id === id);
  const report = consult?.report;
  if (!consult || !report) return <Empty icon="description" text="Report not found." />;

  const u = urgencyMeta[report.urgency];
  const doctor = consult.doctor ?? pickDoctor(report.specialty);
  const rx = state.prescriptions.find(p => p.id === consult.prescriptionId);
  const ordered = rx && state.orders.find(o => o.prescriptionId === rx.id);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <View style={[s.banner, { backgroundColor: u.bg }]}>
        <MaterialIcons name={u.icon as never} size={26} color={u.color} />
        <View style={{ flex: 1 }}>
          <Text style={[s.bannerTitle, { color: u.color }]}>{u.label}</Text>
          <Text style={ui.body}>{u.blurb}</Text>
        </View>
      </View>

      {consult.status !== 'completed' ? (
        <Card style={{ marginTop: 16, gap: 12 }}>
          <View style={s.docRow}>
            <View style={s.avatar}><Text style={s.avatarText}>{initials(doctor.name)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={[ui.body, { fontWeight: '700' }]}>{doctor.name}</Text>
              <Text style={ui.muted}>{doctor.specialty} · ★ {doctor.rating} · {doctor.years} yrs</Text>
            </View>
            <Pill label="Available now" color={colors.ok} bg={colors.okSoft} />
          </View>
          <Button title="Start video visit" icon="videocam" onPress={() => router.push(`/call/${consult.id}`)} />
          <Text style={[ui.muted, { textAlign: 'center' }]}>The doctor already has this report, so you won't repeat yourself.</Text>
        </Card>
      ) : (
        <Card style={{ marginTop: 16, gap: 10 }}>
          <Text style={ui.label}>Visit with {consult.doctor?.name}</Text>
          <Text style={ui.body}>{consult.doctorNotes}</Text>
        </Card>
      )}

      {consult.appointment && (
        <Card style={{ marginTop: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <MaterialIcons name="event" size={24} color={colors.warn} />
          <View style={{ flex: 1 }}>
            <Text style={[ui.body, { fontWeight: '700' }]}>In-person visit booked</Text>
            <Text style={ui.muted}>
              {consult.appointment.doctorName} ({consult.appointment.specialty}){'\n'}
              {formatDateTime(consult.appointment.at)} · {consult.appointment.location}
            </Text>
          </View>
        </Card>
      )}

      {rx && (
        <>
          <SectionTitle>Prescription</SectionTitle>
          <Card style={{ gap: 12 }}>
            {rx.items.map(item => (
              <View key={item.id}>
                <Text style={[ui.body, { fontWeight: '700' }]}>{item.name} {item.dose}</Text>
                <Text style={ui.muted}>
                  {item.times.map(formatTime).join(', ')} · {item.durationDays} days · {item.instructions}
                </Text>
              </View>
            ))}
            <Text style={ui.muted}>Prescribed by {rx.doctorName}. Reminders are on in Medicines.</Text>
            {ordered ? (
              <Button title="Track delivery" icon="delivery-dining" variant="secondary" onPress={() => router.push(`/order/${ordered.id}`)} />
            ) : (
              <Button title="Order medicines · arrives in hours" icon="shopping-cart" onPress={() => router.push(`/pharmacy/${rx.id}`)} />
            )}
          </Card>
        </>
      )}

      <SectionTitle>What you told us</SectionTitle>
      <Card style={{ gap: 14 }}>
        <Field label="Main concern" value={report.chiefComplaint} />
        <Field label="Started" value={report.onset} />
        <Field label="Severity" value={`${report.severity} / 10`} />
        {report.symptoms.length > 0 && <Field label="Symptoms" value={report.symptoms.join(' · ')} />}
        {report.redFlags.length > 0 && <Field label="Red flags" value={report.redFlags.join(', ')} />}
      </Card>

      {report.likelyConditions.length > 0 && (
        <>
          <SectionTitle>Possible causes</SectionTitle>
          <Card style={{ gap: 12 }}>
            {report.likelyConditions.map(c => (
              <View key={c.name} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={ui.body}>{c.name}</Text>
                  <Text style={ui.muted}>{c.likelihood}</Text>
                </View>
                <View style={s.track}>
                  <View style={[s.fill, { width: c.likelihood === 'high' ? '85%' : c.likelihood === 'medium' ? '50%' : '22%' }]} />
                </View>
              </View>
            ))}
            <Text style={ui.muted}>For your doctor to confirm. This is not a diagnosis.</Text>
          </Card>
        </>
      )}

      <SectionTitle>Suggested plan</SectionTitle>
      <Card style={{ gap: 8 }}>
        <Text style={ui.body}>{report.suggestedPlan}</Text>
      </Card>

      <SectionTitle>History we shared with the doctor</SectionTitle>
      <Card style={{ gap: 6 }}>
        {report.relevantHistory.map(h => (
          <Text key={h} style={ui.muted}>• {h}</Text>
        ))}
      </Card>
    </ScrollView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={ui.label}>{label}</Text>
      <Text style={ui.body}>{value}</Text>
    </View>
  );
}


const s = StyleSheet.create({
  banner: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 16, alignItems: 'center' },
  bannerTitle: { fontSize: 18, fontWeight: '800' },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primary, fontWeight: '800', fontSize: 16 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.bg },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
