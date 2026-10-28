import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Card, Entrance, Field, InfoNote, PrimaryButton, Screen, ScreenHeader, SectionLabel } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';
import type { Order } from '../../lib/types';
import { money, uid } from '../../lib/util';

const DELIVERY_FEE = 4.99;

export default function Pharmacy() {
  const { rxId } = useLocalSearchParams<{ rxId: string }>();
  const { state, placeOrder, setAutoRefill } = useStore();
  const rx = state.prescriptions.find(p => p.id === rxId);
  const [address, setAddress] = useState(state.profile.address);
  const [autoRefill, setAuto] = useState(state.autoRefill[rxId ?? ''] ?? false);
  if (!rx) {
    return (
      <Screen>
        <ScreenHeader back title="Order medicines" />
        <EmptyState icon="pill" title="Prescription not found" body="It may have been cleared from this device." />
      </Screen>
    );
  }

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
    <Screen>
      <Entrance index={0}>
        <ScreenHeader back title="Order medicines" subtitle={`Prescribed by ${rx.doctorName}`} />
      </Entrance>
      <Entrance index={1}>
        <InfoNote icon="truck">Partner pharmacy nearby. Arrives in about 2–3 hours.</InfoNote>
      </Entrance>

      <Entrance index={2}>
        <SectionLabel>Your order</SectionLabel>
        <Card style={{ gap: 16 }}>
          {rx.items.map(i => (
            <View key={i.id} style={s.row}>
              <View style={s.tile}>
                <Icon name="pill" size={20} color={colors.navy700} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={font(15, 700, colors.navy900)}>
                  {i.name} {i.dose}
                </Text>
                <Text style={font(13, 400, colors.slate600)}>
                  {i.times.length}× daily · {i.durationDays} days
                </Text>
              </View>
              <Text style={font(15, 600, colors.ink)}>{money(i.price)}</Text>
            </View>
          ))}
          <View style={s.divider} />
          <Line label="Subtotal" value={money(subtotal)} />
          <Line label="Delivery" value={money(DELIVERY_FEE)} />
          <Line label="Total" value={money(total)} strong />
        </Card>
      </Entrance>

      <Entrance index={3}>
        <SectionLabel>Deliver to</SectionLabel>
        <Field value={address} onChangeText={setAddress} placeholder="Delivery address" />
      </Entrance>

      <Entrance index={4}>
        <Card soft style={[s.row, { marginTop: 16 }]}>
          <View style={{ flex: 1 }}>
            <Text style={font(15, 700, colors.navy900)}>Auto-refill</Text>
            <Text style={font(13, 400, colors.slate600)}>Reorder before you run out, automatically.</Text>
          </View>
          <Switch value={autoRefill} onValueChange={setAuto} trackColor={{ true: colors.navy700 }} />
        </Card>
      </Entrance>

      <Entrance index={5} style={{ marginTop: 24, gap: 12 }}>
        <PrimaryButton label={`Place order · ${money(total)}`} onPress={submit} disabled={!address.trim()} />
        <Text style={[font(12, 400, colors.slate600), { textAlign: 'center' }]}>Payment is in demo mode. Connect your pharmacy partner's checkout here.</Text>
      </Entrance>
    </Screen>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={[s.row, { justifyContent: 'space-between' }]}>
      <Text style={font(15, strong ? 800 : 500, strong ? colors.navy900 : colors.slate600)}>{label}</Text>
      <Text style={font(15, strong ? 800 : 600, colors.navy900)}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.segmentTrack },
});
