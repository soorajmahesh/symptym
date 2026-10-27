import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Card, Empty, Pill, SectionTitle, styles as ui } from '../../components/ui';
import { orderStageLabels, orderStatus } from '../../lib/care';
import { activePrescriptions, useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import { formatDate, formatTime, todayKey } from '../../lib/util';

export default function Meds() {
  const { state, setDose, setAutoRefill } = useStore();
  const active = activePrescriptions(state.prescriptions);
  const today = todayKey();
  const doses = active
    .flatMap(rx => rx.items.flatMap(item => item.times.map(time => ({ item, time, key: `${today}|${item.id}|${time}` }))))
    .sort((a, b) => a.time.localeCompare(b.time));
  const taken = doses.filter(d => state.doseLog[d.key] === 'taken').length;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 48 }}>
      <SectionTitle action={doses.length > 0 && <Text style={ui.muted}>{taken}/{doses.length} taken</Text>}>Today</SectionTitle>
      {doses.length === 0 ? (
        <Card><Empty icon="medication" text="No medicines scheduled. After a doctor visit, your prescription schedule lands here with reminders." /></Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {doses.map((d, i) => {
            const status = state.doseLog[d.key];
            return (
              <View key={d.key} style={[s.dose, i > 0 && s.border]}>
                <Text style={s.time}>{formatTime(d.time)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[ui.body, { fontWeight: '700' }, status === 'taken' && { color: colors.muted, textDecorationLine: 'line-through' }]}>
                    {d.item.name} {d.item.dose}
                  </Text>
                  <Text style={ui.muted} numberOfLines={1}>{d.item.instructions}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setDose(d.key, status === 'taken' ? null : 'taken');
                  }}
                  style={[s.check, status === 'taken' && { backgroundColor: colors.ok, borderColor: colors.ok }]}
                  accessibilityLabel={status === 'taken' ? 'Mark not taken' : 'Mark taken'}
                >
                  {status === 'taken' && <MaterialIcons name="check" size={18} color="#fff" />}
                </Pressable>
              </View>
            );
          })}
        </Card>
      )}

      <SectionTitle>Deliveries</SectionTitle>
      {state.orders.length === 0 ? (
        <Card><Empty icon="delivery-dining" text="Medicine orders show up here. Most arrive within a few hours." /></Card>
      ) : (
        state.orders.map(o => {
          const st = orderStatus(o);
          return (
            <Pressable key={o.id} onPress={() => router.push(`/order/${o.id}`)}>
              <Card style={[s.row, { marginBottom: 10 }]}>
                <MaterialIcons name={st === 'delivered' ? 'check-circle' : 'delivery-dining'} size={24} color={st === 'delivered' ? colors.ok : colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[ui.body, { fontWeight: '700' }]}>{orderStageLabels[st]}</Text>
                  <Text style={ui.muted} numberOfLines={1}>{o.items.map(i => i.name).join(', ')}</Text>
                </View>
                <Text style={ui.muted}>{formatDate(o.placedAt)}</Text>
              </Card>
            </Pressable>
          );
        })
      )}

      <SectionTitle>Prescriptions</SectionTitle>
      {state.prescriptions.length === 0 ? (
        <Card><Empty icon="description" text="No prescriptions yet." /></Card>
      ) : (
        state.prescriptions.map(rx => {
          const isActive = active.includes(rx);
          const ordered = state.orders.some(o => o.prescriptionId === rx.id);
          return (
            <Card key={rx.id} style={{ marginBottom: 10, gap: 10 }}>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[ui.body, { fontWeight: '700' }]}>{rx.items.map(i => i.name).join(', ')}</Text>
                  <Text style={ui.muted}>{rx.doctorName} · {formatDate(rx.createdAt)}</Text>
                </View>
                <Pill label={isActive ? 'Active' : 'Finished'} color={isActive ? colors.ok : colors.muted} bg={isActive ? colors.okSoft : colors.bg} />
              </View>
              <View style={s.row}>
                <Text style={[ui.muted, { flex: 1 }]}>Auto-refill</Text>
                <Switch value={!!state.autoRefill[rx.id]} onValueChange={v => setAutoRefill(rx.id, v)} trackColor={{ true: colors.primary }} />
              </View>
              {!ordered && (
                <Pressable onPress={() => router.push(`/pharmacy/${rx.id}`)} style={s.row}>
                  <MaterialIcons name="shopping-cart" size={18} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>Order now</Text>
                </Pressable>
              )}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  dose: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  time: { width: 70, fontWeight: '700', color: colors.primary },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
