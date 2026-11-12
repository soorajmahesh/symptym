import type { Tabs } from 'expo-router';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, shadows } from '../lib/theme';
import { Glass, Gradient, haptic } from './ds';
import { Icon, type IconName } from './Icon';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, IconName> = { index: 'home', orders: 'orders', care: 'care', insurance: 'shield', profile: 'user' };
// Home is the raised button in the middle of the bar; the other tabs split evenly either side of it.
const CENTER = 'index';

/** Labelled tab bar on liquid glass with a raised Home button; the active icon fills and pops (design 10-home-ios). */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const pad = useSafeAreaInsets();
  const centerIndex = state.routes.findIndex(r => r.name === CENTER);

  const press = (key: string, active: boolean) => {
    const e = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!active && !e.defaultPrevented) {
      haptic.select();
      navigateToTab(key);
    }
  };

  const tab = (i: number) => {
    const route = state.routes[i];
    const active = state.index === i;
    const label = descriptors[route.key].options.title ?? route.name;
    return (
      <Pressable key={route.key} style={s.item} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={label} onPress={() => press(route.key, active)}>
        <Bounce active={active}>
          <Icon name={ICONS[route.name] ?? 'home'} size={24} color={active ? colors.navy900 : colors.inactiveTab} fill={active ? colors.focusRing : undefined} />
        </Bounce>
        <Text style={font(11, active ? 700 : 600, active ? colors.navy900 : colors.inactiveTab)}>{label}</Text>
      </Pressable>
    );
  };

  const left = state.routes.map((_, i) => i).filter(i => i < centerIndex);
  const right = state.routes.map((_, i) => i).filter(i => i > centerIndex);
  const home = state.routes[centerIndex];
  const homeActive = state.index === centerIndex;

  return (
    <View>
      <Glass style={[s.bar, { paddingBottom: Math.max(pad.bottom - 4, 8) }]}>
        <View style={s.side}>{left.map(tab)}</View>
        {/* Keeps the label row aligned under the raised button. */}
        <View style={s.centerSlot}>
          <Text style={font(11, homeActive ? 700 : 600, homeActive ? colors.navy900 : colors.inactiveTab)}>{descriptors[home.key].options.title ?? 'Home'}</Text>
        </View>
        <View style={s.side}>{right.map(tab)}</View>
      </Glass>

      {/* Outside the glass so the button can rise above the bar without being clipped. */}
      <View style={s.homeWrap} pointerEvents="box-none">
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: homeActive }} accessibilityLabel="Home" onPress={() => press(home.key, homeActive)}>
          <Bounce active={homeActive}>
            <View style={[s.homeRing, homeActive && s.homeRingOn, shadows.primary]}>
              <Gradient name="primary" style={s.home}>
                <Icon name="home" size={26} color={colors.white} />
              </Gradient>
            </View>
          </Bounce>
        </Pressable>
      </View>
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

const HOME = 62;

const s = StyleSheet.create({
  bar: { flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8, borderWidth: 0, borderTopWidth: 1 },
  side: { flex: 1, flexDirection: 'row' },
  item: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6 },
  // Same height as a tab's icon + gap, so "Home" sits on the same baseline as the other labels.
  centerSlot: { width: HOME + 24, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  homeWrap: { position: 'absolute', top: -HOME / 2 + 4, left: 0, right: 0, alignItems: 'center' },
  homeRing: { width: HOME + 8, height: HOME + 8, borderRadius: (HOME + 8) / 2, padding: 4, backgroundColor: 'rgba(255,255,255,0.92)' },
  homeRingOn: { backgroundColor: colors.blush },
  home: { flex: 1, borderRadius: HOME / 2, alignItems: 'center', justifyContent: 'center' },
});
