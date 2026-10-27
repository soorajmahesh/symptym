import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Empty, SectionTitle, styles as ui } from '../../components/ui';
import { ORDER_STAGES, orderStageLabels, orderStatus } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import { money } from '../../lib/util';

export default function OrderTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const order = state.orders.find(o => o.id === id);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  if (!order) return <Empty icon="delivery-dining" text="Order not found." />;
  const status = orderStatus(order, now);
  const current = ORDER_STAGES.indexOf(status);
  const eta = new Date(order.placedAt + 2.5 * 3_600_000);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
        <MaterialIcons name={status === 'delivered' ? 'check-circle' : 'delivery-dining'} size={44} color={colors.primary} />
        <Text style={[ui.h1, { fontSize: 22 }]}>{orderStageLabels[status]}</Text>
        <Text style={ui.muted}>
          {status === 'delivered' ? 'Your medicines have arrived.' : `Estimated by ${eta.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}
        </Text>
      </Card>

      <Card style={{ marginTop: 16 }}>
        {ORDER_STAGES.map((stage, i) => (
          <View key={stage} style={s.step}>
            <View style={{ alignItems: 'center' }}>
              <View style={[s.dot, i <= current && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                {i <= current && <MaterialIcons name="check" size={12} color="#fff" />}
              </View>
              {i < ORDER_STAGES.length - 1 && <View style={[s.bar, i < current && { backgroundColor: colors.primary }]} />}
            </View>
            <Text style={[ui.body, { paddingTop: 1, color: i <= current ? colors.text : colors.muted, fontWeight: i === current ? '700' : '400' }]}>
              {orderStageLabels[stage]}
            </Text>
          </View>
        ))}
      </Card>

      <SectionTitle>Order</SectionTitle>
      <Card style={{ gap: 10 }}>
        {order.items.map(i => (
          <View key={i.name} style={s.line}>
            <Text style={ui.body}>{i.name} {i.dose}</Text>
            <Text style={ui.body}>{money(i.price)}</Text>
          </View>
        ))}
        <View style={s.line}><Text style={ui.muted}>Delivery</Text><Text style={ui.body}>{money(order.deliveryFee)}</Text></View>
        <View style={s.line}><Text style={[ui.body, { fontWeight: '800' }]}>Total</Text><Text style={[ui.body, { fontWeight: '800' }]}>{money(order.total)}</Text></View>
        <Text style={ui.muted}>To: {order.address}</Text>
      </Card>
      <Text style={[ui.muted, { textAlign: 'center', marginTop: 16, fontSize: 12 }]}>Demo timeline runs in minutes so you can watch it move.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: 'row', gap: 14 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  bar: { width: 2, height: 28, backgroundColor: colors.border },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
