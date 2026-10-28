import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors, gradients, motion, shadows } from '../lib/theme';
import { RadialGlow, haptic } from './ds';
import { Icon } from './Icon';

const ORB = 120;
const BAR = 34;

/**
 * 120px navy orb inside a frosted ring inside a soft radial glow (ported from
 * the Flutter MicOrb). Idle: the glow breathes. Listening: ripples radiate and
 * voice bars dance. Speaking: the orb shows a speaker and pulses gently.
 */
export function MicOrb({
  listening,
  speaking = false,
  onPress,
  glow = 236,
  ring = 172,
}: {
  listening: boolean;
  speaking?: boolean;
  onPress: () => void;
  glow?: number;
  ring?: number;
}) {
  const breath = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const active = listening || speaking;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath]);

  useEffect(() => {
    if (!active) {
      ripple.stopAnimation();
      ripple.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.timing(ripple, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [active, ripple]);

  const glowScale = Animated.add(
    breath.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.04] }),
    active ? 0.06 : 0,
  );

  // Three rings, a third of a cycle apart, growing from the orb to the glow edge.
  const rings = [0, 1 / 3, 2 / 3].map(phase => {
    const t = Animated.modulo(Animated.add(ripple, phase), 1);
    return {
      key: phase,
      scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, glow / ORB], easing: Easing.out(Easing.quad) }),
      opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
    };
  });

  const pulse = active
    ? ripple.interpolate({ inputRange: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1], outputRange: [1, 1.04, 1, 0.96, 1, 1.04, 1] })
    : 1;

  return (
    <View style={{ width: glow, height: glow, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: glowScale }] }]}>
        <RadialGlow size={glow} color={colors.sky300} stops={[[0, 0.35], [0.55, 0.12], [0.72, 0]]} />
      </Animated.View>

      {active &&
        rings.map(r => (
          <Animated.View
            key={r.key}
            pointerEvents="none"
            style={[s.ripple, { borderColor: speaking ? colors.sky500 : colors.sky300, opacity: r.opacity, transform: [{ scale: r.scale }] }]}
          />
        ))}

      <LinearGradient
        colors={gradients.frostedRing.colors}
        start={gradients.frostedRing.start}
        end={gradients.frostedRing.end}
        style={[s.ring, { width: ring, height: ring, borderRadius: ring / 2 }]}
      />

      <Pressable
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        onPressIn={() => Animated.timing(press, { toValue: 0.92, duration: motion.fast, useNativeDriver: true }).start()}
        onPressOut={() => Animated.timing(press, { toValue: 1, duration: 90, useNativeDriver: true }).start()}
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop listening' : 'Tap to speak'}
      >
        <Animated.View style={[s.orb, shadows.orb, { transform: [{ scale: press }, { scale: pulse }] }]}>
          <Svg width={ORB} height={ORB} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="orb" cx="30%" cy="25%" r="102.6%" fx="30%" fy="25%">
                <Stop offset="0" stopColor="#3E6CAB" />
                <Stop offset="0.55" stopColor="#1C3A6B" />
                <Stop offset="1" stopColor="#102142" />
              </RadialGradient>
            </Defs>
            <Circle cx={ORB / 2} cy={ORB / 2} r={ORB / 2} fill="url(#orb)" />
          </Svg>
          {/* Approximates the CSS inset 0 2px 6px rgba(255,255,255,0.25) highlight. */}
          <LinearGradient colors={['rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']} locations={[0, 0.09]} style={[StyleSheet.absoluteFill, { borderRadius: ORB / 2 }]} />
          {listening ? <Bars t={ripple} /> : <Icon name={speaking ? 'speaker' : 'mic'} size={44} color={colors.white} strokeWidth={1.8} />}
        </Animated.View>
      </Pressable>
    </View>
  );
}

/** Live-looking voice bars shown inside the orb while listening. */
function Bars({ t }: { t: Animated.Value }) {
  const weights = [0.55, 0.8, 1, 0.8, 0.55];
  return (
    <View style={s.bars}>
      {weights.map((w, i) => {
        // Sample sin(t·8π + i·1.3) at a few points per cycle so the bars bob out of phase.
        const steps = 16;
        const input = Array.from({ length: steps + 1 }, (_, k) => k / steps);
        // Height can't run on the native driver, so bars are a fixed 34px scaled vertically.
        const output = input.map(x => (10 + 24 * Math.abs(0.5 + 0.5 * Math.sin(x * Math.PI * 8 + i * 1.3)) * w) / BAR);
        return <Animated.View key={i} style={[s.bar, { transform: [{ scaleY: t.interpolate({ inputRange: input, outputRange: output }) }] }]} />;
      })}
    </View>
  );
}

const s = StyleSheet.create({
  ripple: { position: 'absolute', width: ORB, height: ORB, borderRadius: ORB / 2, borderWidth: 2 },
  ring: { position: 'absolute', borderWidth: 1, borderColor: colors.borderBlueLight },
  orb: { width: ORB, height: ORB, borderRadius: ORB / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#1C3A6B' },
  bars: { width: 44, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  bar: { width: 4, height: BAR, borderRadius: 2, backgroundColor: colors.white },
});
