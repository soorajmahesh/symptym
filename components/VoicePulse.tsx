import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';

/**
 * Glowing voice orb, ported from the MVP's VoicePulseVisualizer:
 * breathes between 0.92x and 1.15x with a growing glow while active.
 */
export function VoicePulse({ listening, speaking, onPress }: { listening: boolean; speaking: boolean; onPress?: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const active = listening || speaking;

  useEffect(() => {
    if (!active) {
      t.stopAnimation();
      t.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(t, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, t]);

  const base = speaking ? colors.primary : listening ? colors.accent : colors.idle;
  const status = speaking ? 'AI Speaking...' : listening ? 'Listening to your voice...' : 'Tap to activate voice';
  const icon = speaking ? 'volume-up' : listening ? 'mic' : 'mic-none';

  const scale = active ? t.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.15] }) : 1;
  const glow = active ? t.interpolate({ inputRange: [0, 1], outputRange: [10, 28] }) : 6;
  const halo = active ? t.interpolate({ inputRange: [0, 1], outputRange: [1.05, 1.35] }) : 1;

  return (
    <View style={s.wrap}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={status} hitSlop={16}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <Animated.View style={[s.halo, { backgroundColor: base, transform: [{ scale: halo }] }]} />
          <Animated.View style={[s.orb, { backgroundColor: base, shadowColor: base, shadowRadius: glow }]}>
            <View style={s.innerGlow} />
            <MaterialIcons name={icon} size={44} color="#fff" />
          </Animated.View>
        </Animated.View>
      </Pressable>
      <Text style={[s.status, { color: base }]} accessibilityLiveRegion="polite">{status}</Text>
      {/* Always laid out so the controls below don't jump when the state changes. */}
      <Text style={[s.hint, active && { opacity: 0 }]}>(Tap circle or speak)</Text>
    </View>
  );
}

const SIZE = 90;

const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 8 },
  orb: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.45,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
    overflow: 'visible',
  },
  innerGlow: { position: 'absolute', width: SIZE * 0.7, height: SIZE * 0.7, borderRadius: SIZE, backgroundColor: 'rgba(255,255,255,0.12)' },
  halo: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, opacity: 0.18 },
  status: { marginTop: 16, fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  hint: { marginTop: 4, fontSize: 12, color: colors.subtle },
});
