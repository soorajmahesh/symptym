import type { Tabs } from 'expo-router';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, shadows } from '../lib/theme';
import { haptic } from './ds';
import { Icon, type IconName } from './Icon';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, IconName> = { index: 'home', orders: 'orders', care: 'care', nutrition: 'nutrition', profile: 'user' };

/** Labelled tab bar on frosted white; the active icon fills and pops (design 10-home-ios). */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const pad = useSafeAreaInsets();
  return (
    <View style={[s.bar, shadows.tabBar, { paddingBottom: Math.max(pad.bottom - 4, 8) }]}>
      {state.routes.map((route, i) => {
        const active = state.index === i;
        const label = descriptors[route.key].options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            style={s.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !e.defaultPrevented) {
                haptic.select();
                navigateToTab(route.key);
              }
            }}
          >
            <Bounce active={active}>
              <Icon name={ICONS[route.name] ?? 'home'} size={24} color={active ? colors.navy900 : colors.inactiveTab} fill={active ? colors.focusRing : undefined} />
            </Bounce>
            <Text style={font(11, active ? 700 : 600, active ? colors.navy900 : colors.inactiveTab)}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pops the icon when its tab becomes active. */
function Bounce({ active, children }: { active: boolean; children: React.ReactNode }) {
  const t = useRef(new Animated.Value(1)).current;
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current) {
      t.setValue(0);
      Animated.timing(t, { toValue: 1, duration: 420, easing: Easing.linear, useNativeDriver: true }).start();
    }
    was.current = active;
  }, [active, t]);
  const input = Array.from({ length: 11 }, (_, i) => i / 10);
  const scale = t.interpolate({ inputRange: input, outputRange: input.map(x => 1 + 0.18 * Math.sin(x * Math.PI) * (1 - x)) });
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8, backgroundColor: 'rgba(255,255,255,0.92)', borderTopWidth: 1, borderColor: colors.tabDivider },
  item: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6 },
});
