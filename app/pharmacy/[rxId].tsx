import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Button, Card, Empty, SectionTitle, styles as ui } from '../../components/ui';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import type { Order } from '../../lib/types';
import { money, uid } from '../../lib/util';

const DELIVERY_FEE = 4.99;

export default function Pharmacy() {
  const { rxId } = useLocalSearchParams<{ rxId: string }>();
  const { state, placeOrder, setAutoRefill } = useStore();
  const rx = state.prescriptions.find(p => p.id === rxId);
  const [address, setAddress] = useState(state.profile.address);
  const [autoRefill, setAuto] = useState(state.autoRefill[rxId ?? ''] ?? false);
  if (!rx) return <Empty icon="medication" text="Prescription not found." />;

  const subtotal = rx.items.reduce((sum, i) => sum + i.price, 0);
  const total = subtotal + DELIVERY_FEE;

  const submit = () => {
    const order: Order = {
      id: uid('ord'),
      prescriptionId: rx.id,
      placedAt: Date.now(),
      address,
      items: rx.items.map(i => ({ name: i.name, dose: i.dose, price: i.price })),
      deliveryFee: DELIVERY_FEE,
      total,
    };
    placeOrder(order);
    setAutoRefill(rx.id, autoRefill);
    router.replace(`/order/${order.id}`);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
      <Card style={s.eta}>
        <MaterialIcons name="bolt" size={22} color={colors.primary} />
        <Text style={[ui.body, { flex: 1 }]}>Partner pharmacy nearby. Arrives in about <Text style={{ fontWeight: '800' }}>2–3 hours</Text>.</Text>
      </Card>

      <SectionTitle>From {rx.doctorName}</SectionTitle>
      <Card style={{ gap: 14 }}>
        {rx.items.map(i => (
          <View key={i.id} style={s.line}>
            <View style={{ flex: 1 }}>
              <Text style={[ui.body, { fontWeight: '700' }]}>{i.name} {i.dose}</Text>
              <Text style={ui.muted}>{i.times.length}× daily · {i.durationDays} days</Text>
            </View>
            <Text style={ui.body}>{money(i.price)}</Text>
          </View>
        ))}
        <View style={s.divider} />
        <View style={s.line}><Text style={ui.muted}>Subtotal</Text><Text style={ui.body}>{money(subtotal)}</Text></View>
        <View style={s.line}><Text style={ui.muted}>Delivery</Text><Text style={ui.body}>{money(DELIVERY_FEE)}</Text></View>
        <View style={s.line}><Text style={[ui.body, { fontWeight: '800' }]}>Total</Text><Text style={[ui.body, { fontWeight: '800' }]}>{money(total)}</Text></View>
      </Card>

      <SectionTitle>Deliver to</SectionTitle>
      <Card>
        <TextInput value={address} onChangeText={setAddress} style={s.input} placeholder="Delivery address" placeholderTextColor={colors.muted} />
      </Card>

      <Card style={[s.line, { marginTop: 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[ui.body, { fontWeight: '700' }]}>Auto-refill</Text>
          <Text style={ui.muted}>Reorder before you run out, without thinking about it.</Text>
        </View>
        <Switch value={autoRefill} onValueChange={setAuto} trackColor={{ true: colors.primary }} />
      </Card>

      <Text style={[ui.muted, { marginTop: 16, textAlign: 'center' }]}>Payment: demo mode. Connect Stripe or your pharmacy partner's checkout here.</Text>
      <Button title={`Place order · ${money(total)}`} icon="shopping-bag" onPress={submit} disabled={!address.trim()} style={{ marginTop: 12 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  eta: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  input: { fontSize: 16, color: colors.text, paddingVertical: 4 },
});
