import { router } from 'expo-router';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Badge, Card, Cascade, Entrance, PressScale, ReplayEntrances, Screen, ScreenHeader, SectionLabel, haptic } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/EmptyState';
import { orderStageLabels, orderStatus } from '../../lib/care';
import { activePrescriptions, useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';
import { formatDate, formatTime, todayKey } from '../../lib/util';

export default function Orders() {
  const { state, setDose, setAutoRefill } = useStore();
  const active = activePrescriptions(state.prescriptions);
  const today = todayKey();
  const doses = active
    .flatMap(rx => rx.items.flatMap(item => item.times.map(time => ({ item, time, key: `${today}|${item.id}|${time}` }))))
    .sort((a, b) => a.time.localeCompare(b.time));
  const taken = doses.filter(d => state.doseLog[d.key] === 'taken').length;

  return (
    <ReplayEntrances>
      <Screen background="screenHero">
        <Entrance index={0}>
          <ScreenHeader title="Orders" subtitle="Medicines, delivered in hours" />
        </Entrance>

        <Entrance index={1}>
          <SectionLabel action={doses.length > 0 && <Text style={font(13, 600, colors.slate600)}>{taken}/{doses.length} taken</Text>}>Today</SectionLabel>
          {doses.length === 0 ? (
            <EmptyState icon="pill" title="No doses today" body="After a doctor visit, your schedule and reminders show up here." />
          ) : (
            <Card style={{ paddingVertical: 6 }}>
              {doses.map((d, i) => {
                const done = state.doseLog[d.key] === 'taken';
                return (
                  <View key={d.key} style={[s.dose, i > 0 && s.divider]}>
                    <Text style={[font(14, 700, colors.navy700), { width: 72 }]}>{formatTime(d.time)}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[font(15, 600, done ? colors.pending : colors.ink), done && { textDecorationLine: 'line-through' }]}>
                        {d.item.name} {d.item.dose}
                      </Text>
                      <Text style={font(13, 400, colors.slate600)} numberOfLines={1}>
                        {d.item.instructions}
                      </Text>
                    </View>
                    <PressScale
                      onPress={() => {
                        haptic.select();
                        setDose(d.key, done ? null : 'taken');
                      }}
                      scale={0.88}
                      accessibilityLabel={done ? 'Mark not taken' : 'Mark taken'}
                      style={[s.check, done && s.checkOn]}
                    >
                      {done && <Icon name="check" size={16} color={colors.white} strokeWidth={2.6} />}
                    </PressScale>
                  </View>
                );
              })}
            </Card>
          )}
        </Entrance>

        <Entrance index={2}>
          <SectionLabel>Deliveries</SectionLabel>
          {state.orders.length === 0 ? (
            <EmptyState icon="truck" title="No deliveries yet" body="Order a prescription and track it here. Most arrive within a few hours." />
          ) : (
            <Cascade>
              {state.orders.map(o => {
                const st = orderStatus(o);
                return (
                  <PressScale key={o.id} onPress={() => router.push(`/order/${o.id}`)} scale={0.98}>
                    <Card soft style={s.row}>
                      <View style={s.tile}>
                        <Icon name={st === 'delivered' ? 'check' : 'truck'} size={22} color={colors.navy700} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={font(15, 700, colors.navy900)}>{orderStageLabels[st]}</Text>
                        <Text style={font(13, 400, colors.slate600)} numberOfLines={1}>
                          {o.items.map(i => i.name).join(', ')} · {formatDate(o.placedAt)}
                        </Text>
                      </View>
                      <Icon name="chevronRight" color={colors.inactiveTab} />
                    </Card>
                  </PressScale>
                );
              })}
            </Cascade>
          )}
        </Entrance>

        <Entrance index={3}>
          <SectionLabel>Prescriptions</SectionLabel>
          {state.prescriptions.length === 0 ? (
            <EmptyState icon="file" title="No prescriptions" body="Prescriptions from your video visits appear here." />
          ) : (
            <Cascade>
              {state.prescriptions.map(rx => {
                const isActive = active.includes(rx);
                const ordered = state.orders.some(o => o.prescriptionId === rx.id);
                return (
                  <Card key={rx.id} soft style={{ gap: 14 }}>
                    <View style={s.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={font(15, 700, colors.navy900)}>{rx.items.map(i => i.name).join(', ')}</Text>
                        <Text style={font(13, 400, colors.slate600)}>
                          {rx.doctorName} · {formatDate(rx.createdAt)}
                        </Text>
                      </View>
                      <Badge label={isActive ? 'Active' : 'Finished'} color={isActive ? colors.ok : colors.slate600} bg={isActive ? colors.okSoft : colors.segmentTrack} />
                    </View>
                    <View style={s.row}>
                      <Text style={[font(14, 600, colors.slate700), { flex: 1 }]}>Auto-refill</Text>
                      <Switch value={!!state.autoRefill[rx.id]} onValueChange={v => setAutoRefill(rx.id, v)} trackColor={{ true: colors.navy700 }} />
                    </View>
                    {!ordered && (
                      <PressScale onPress={() => router.push(`/pharmacy/${rx.id}`)} style={s.row}>
                        <Icon name="orders" size={18} color={colors.navy700} />
                        <Text style={font(15, 700, colors.navy700)}>Order now</Text>
                      </PressScale>
                    )}
                  </Card>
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
  dose: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderColor: colors.segmentTrack },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.navy900, borderColor: colors.navy900 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
});
