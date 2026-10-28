import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Card, Entrance, Gradient, Screen, ScreenHeader, SectionLabel } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { ORDER_STAGES, orderStageLabels, orderStatus } from '../../lib/care';
import { useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';
import { money } from '../../lib/util';

export default function OrderTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const order = state.orders.find(o => o.id === id);
  const [now, setNow] = useState(Date.now());
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      clearInterval(t);
      loop.stop();
    };
  }, [bob]);

  if (!order) {
    return (
      <Screen>
        <ScreenHeader back title="Delivery" />
        <EmptyState icon="truck" title="Order not found" body="It may have been cleared from this device." />
      </Screen>
    );
  }
  const status = orderStatus(order, now);
  const current = ORDER_STAGES.indexOf(status);
  const delivered = status === 'delivered';
  const eta = new Date(order.placedAt + 2.5 * 3_600_000);

  return (
    <Screen>
      <Entrance index={0}>
        <ScreenHeader back title="Delivery" />
      </Entrance>
      <Entrance index={1}>
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
          <Animated.View style={{ transform: [{ translateY: delivered ? 0 : bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }}>
            <Gradient name="primary" style={s.hero}>
              <Icon name={delivered ? 'check' : 'truck'} size={30} color={colors.white} />
            </Gradient>
          </Animated.View>
          <Text style={font(22, 800, colors.navy900, { letterSpacing: -0.5 })}>{orderStageLabels[status]}</Text>
          <Text style={font(15, 400, colors.slate600)}>
            {delivered ? 'Your medicines have arrived.' : `Estimated by ${eta.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}
          </Text>
        </Card>
      </Entrance>

      <Entrance index={2} style={{ marginTop: 16 }}>
        <Card>
          {ORDER_STAGES.map((stage, i) => (
            <View key={stage} style={{ flexDirection: 'row', gap: 14 }}>
              <View style={{ alignItems: 'center' }}>
                {i <= current ? (
                  <Gradient name="primary" style={s.dot}>
                    <Icon name="check" size={14} color={colors.white} strokeWidth={2.8} />
                  </Gradient>
                ) : (
                  <View style={[s.dot, s.dotIdle]} />
                )}
                {i < ORDER_STAGES.length - 1 && <View style={[s.bar, i < current && { backgroundColor: colors.navy700 }]} />}
              </View>
              <Text style={[font(15, i === current ? 700 : 500, i <= current ? colors.navy900 : colors.pending), { paddingTop: 3 }]}>{orderStageLabels[stage]}</Text>
            </View>
          ))}
        </Card>
      </Entrance>

      <Entrance index={3}>
        <SectionLabel>Order</SectionLabel>
        <Card soft style={{ gap: 10 }}>
          {order.items.map(i => (
            <View key={i.name} style={s.line}>
              <Text style={font(15, 500, colors.ink)}>
                {i.name} {i.dose}
              </Text>
              <Text style={font(15, 600, colors.navy900)}>{money(i.price)}</Text>
            </View>
          ))}
          <View style={s.line}>
            <Text style={font(15, 500, colors.slate600)}>Delivery</Text>
            <Text style={font(15, 600, colors.navy900)}>{money(order.deliveryFee)}</Text>
          </View>
          <View style={s.line}>
            <Text style={font(15, 800, colors.navy900)}>Total</Text>
            <Text style={font(15, 800, colors.navy900)}>{money(order.total)}</Text>
          </View>
          <Text style={font(13, 400, colors.slate600)}>To {order.address}</Text>
        </Card>
        <Text style={[font(12, 400, colors.slate600), { textAlign: 'center', marginTop: 16 }]}>The demo timeline runs in minutes so you can watch it move.</Text>
      </Entrance>
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  dotIdle: { borderWidth: 2, borderColor: colors.border, backgroundColor: colors.white },
  bar: { width: 2, height: 26, backgroundColor: colors.border },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
