import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Empty, FadeIn, Notice, Pill, SectionTitle, styles as ui } from '../../components/ui';
import { orderStageLabels, orderStatus } from '../../lib/care';
import { activePrescriptions, useStore } from '../../lib/store';
import { colors, urgencyMeta } from '../../lib/theme';
import { formatDate, formatTime, todayKey } from '../../lib/util';

export default function Home() {
  const { state } = useStore();
  const { profile, consults, orders, wearable } = state;

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const nextDose = activePrescriptions(state.prescriptions)
    .flatMap(rx => rx.items.flatMap(item => item.times.map(time => ({ item, time, key: `${todayKey()}|${item.id}|${time}` }))))
    .filter(d => !state.doseLog[d.key] && d.time >= hhmm)
    .sort((a, b) => a.time.localeCompare(b.time))[0];
  const activeOrder = orders.find(o => orderStatus(o) !== 'delivered');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }} edges={['top']}>
      <View style={s.appBar}>
        <Text style={s.appBarTitle}>Symptym</Text>
        <Pressable onPress={() => router.push('/emergency')} style={s.sos} accessibilityLabel="Emergency">
          <MaterialIcons name="emergency" size={20} color={colors.danger} />
          <Text style={s.sosText}>911</Text>
        </Pressable>
      </View>

      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={s.hero}>
          <FadeIn>
            <LogoMic />
          </FadeIn>
          <FadeIn delay={90}>
            <Text style={s.title}>Hands-Free Voice Intake</Text>
          </FadeIn>
          <FadeIn delay={160}>
            <Text style={s.subtitle}>
              Hi {profile.name}. Speak your symptoms naturally. Symptym prepares a clinical summary and connects you to a doctor in minutes.
            </Text>
          </FadeIn>
          <FadeIn delay={230} style={{ alignSelf: 'stretch' }}>
            <Button title="Start Voice Intake" icon="mic" large onPress={() => router.push('/triage')} style={{ marginTop: 24 }} />
          </FadeIn>
          <FadeIn delay={300} style={{ alignSelf: 'stretch', marginTop: 16 }}>
            <Notice>
              HIPAA Privacy Protection: Audio is transcribed in memory. No raw recordings are stored. Clinical outputs require review by a licensed
              healthcare professional. Not for emergencies.
            </Notice>
          </FadeIn>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <FadeIn delay={360}>
            <View style={s.row}>
              <Card style={s.half}>
                <MaterialIcons name="medication" size={20} color={colors.primary} />
                <Text style={ui.label}>{nextDose ? 'Next dose' : 'Medicines'}</Text>
                <Text style={s.big}>{nextDose ? formatTime(nextDose.time) : 'All set'}</Text>
                <Text style={ui.muted} numberOfLines={1}>{nextDose ? `${nextDose.item.name} ${nextDose.item.dose}` : 'No doses due'}</Text>
              </Card>
              <Card style={s.half}>
                <MaterialIcons name="favorite" size={20} color={colors.danger} />
                <Text style={ui.label}>Heart rate</Text>
                <Text style={s.big}>{wearable.heartRate} <Text style={ui.muted}>bpm</Text></Text>
                <Text style={ui.muted} numberOfLines={1}>{wearable.sleepHours}h sleep · {wearable.steps.toLocaleString()} steps</Text>
              </Card>
            </View>
          </FadeIn>

          {activeOrder && (
            <Pressable onPress={() => router.push(`/order/${activeOrder.id}`)}>
              <Card style={s.orderCard}>
                <MaterialIcons name="delivery-dining" size={28} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[ui.body, { fontWeight: '700' }]}>{orderStageLabels[orderStatus(activeOrder)]}</Text>
                  <Text style={ui.muted}>{activeOrder.items.length} item(s) on the way</Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={colors.subtle} />
              </Card>
            </Pressable>
          )}

          <SectionTitle>Recent consults</SectionTitle>
          {consults.length === 0 ? (
            <Card>
              <Empty icon="forum" text="Your consults and doctor reports will show up here." />
            </Card>
          ) : (
            consults.slice(0, 5).map((c, i) => {
              const u = urgencyMeta[c.report?.urgency ?? 'routine'];
              return (
                <FadeIn key={c.id} delay={60 * i}>
                  <Pressable onPress={() => router.push(c.status === 'emergency' ? '/emergency' : `/report/${c.id}`)}>
                    <Card style={{ marginBottom: 10 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[ui.body, { fontWeight: '700', flex: 1 }]} numberOfLines={1}>
                          {c.report?.chiefComplaint ?? 'Unfinished consult'}
                        </Text>
                        <Text style={ui.muted}>{formatDate(c.createdAt)}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <Pill label={u.label} color={u.color} bg={u.bg} />
                        {c.doctor && <Pill label={c.doctor.name} color={colors.muted} bg={colors.bg} icon="person" />}
                      </View>
                    </Card>
                  </Pressable>
                </FadeIn>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** The MVP's circular mic logo, with a slow breathing ring. */
function LogoMic() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Pressable onPress={() => router.push('/triage')} accessibilityLabel="Start voice intake" style={s.logoWrap}>
      <Animated.View
        style={[s.logoRing, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]}
      />
      <View style={s.logo}>
        <MaterialIcons name="mic" size={54} color={colors.primary} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  appBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, backgroundColor: '#fff' },
  appBarTitle: { fontSize: 22, fontWeight: '700', color: colors.text },
  sos: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  sosText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  hero: { backgroundColor: '#fff', alignItems: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 16 },
  logoWrap: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  logoRing: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: colors.primary },
  logo: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.primarySoft, borderWidth: 3, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, marginTop: 8, textAlign: 'center' },
  subtitle: { fontSize: 15, color: colors.muted, lineHeight: 21, textAlign: 'center', marginTop: 10 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, gap: 4 },
  big: { fontSize: 22, fontWeight: '800', color: colors.text },
  orderCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
});
