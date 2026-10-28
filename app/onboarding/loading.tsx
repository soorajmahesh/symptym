import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinear, Stop } from 'react-native-svg';
import { Card, Entrance, Gradient, RadialGlow } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, type } from '../../lib/theme';

const STEPS = ['Personal details', 'Body measurements', 'Reading lab reports', 'Personalising your care'];
const RUN_MS = 3200;
const SIZE = 168;
const STROKE = 6;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function Loading() {
  const { state, updateProfile } = useStore();
  const name = state.profile.firstName;
  const run = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const id = run.addListener(({ value }) => setProgress(value));
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    glow.start();
    const t = setTimeout(() => {
      Animated.timing(run, { toValue: 1, duration: RUN_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
        if (!finished) return;
        updateProfile({ onboarded: true });
        setTimeout(() => router.replace('/(tabs)'), 250);
      });
    }, 350);
    return () => {
      clearTimeout(t);
      glow.stop();
      run.removeListener(id);
    };
    // Run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Gradient name="welcome" style={s.root}>
      <View style={s.hero}>
        <Animated.View style={[StyleSheet.absoluteFill, s.center, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.08] }) }] }]}>
          <RadialGlow size={360} color={colors.sky300} stops={[[0, 0.45], [0.6, 0]]} />
        </Animated.View>
        <Entrance scaleFrom={0.85} offset={0} baseDelay={0}>
          <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
              <Defs>
                <SvgLinear id="arc" x1="0" y1="1" x2="1" y2="0">
                  <Stop offset="0" stopColor={colors.sky300} />
                  <Stop offset="1" stopColor={colors.navy900} />
                </SvgLinear>
              </Defs>
              <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.track} strokeWidth={STROKE} fill="none" />
              <AnimatedCircle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                stroke="url(#arc)"
                strokeWidth={STROKE}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${CIRC} ${CIRC}`}
                strokeDashoffset={run.interpolate({ inputRange: [0, 1], outputRange: [CIRC * 0.92, 0] })}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            </Svg>
            <Gradient name="ringInner" style={s.inner}>
              <Icon name="user" size={52} color={colors.navy900} strokeWidth={2.2} />
            </Gradient>
          </View>
        </Entrance>
      </View>

      <Entrance index={1} style={{ gap: 10, paddingHorizontal: 24 }}>
        <Text style={[font(28, 700, colors.navy900, { letterSpacing: -0.5, lineHeight: 1.2 }), { textAlign: 'center' }]}>Building your health profile</Text>
        <Text style={[type.body, { textAlign: 'center' }]}>
          This takes a few seconds. We're putting everything together for you{name ? `, ${name}` : ''}.
        </Text>
      </Entrance>

      <Entrance index={2} style={{ paddingHorizontal: 24, marginTop: 32 }}>
        <Card style={{ gap: 18, paddingVertical: 22 }}>
          {STEPS.map((label, i) => {
            const start = i / STEPS.length;
            const end = (i + 1) / STEPS.length;
            const state = progress >= end ? 'done' : progress >= start ? 'active' : 'pending';
            return <StepRow key={label} label={label} state={state} />;
          })}
        </Card>
      </Entrance>
    </Gradient>
  );
}

function StepRow({ label, state }: { label: string; state: 'done' | 'active' | 'pending' }) {
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(state === 'done' ? 1 : 0)).current;
  useEffect(() => {
    if (state !== 'active') return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [state, spin]);
  useEffect(() => {
    if (state === 'done') Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 10 }).start();
  }, [state, pop]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={s.dot}>
        {state === 'done' ? (
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Gradient name="primary" style={s.done}>
              <Icon name="check" size={16} color={colors.white} strokeWidth={2.6} />
            </Gradient>
          </Animated.View>
        ) : (
          <Animated.View
            style={[
              s.ring,
              state === 'active' && { borderTopColor: colors.navy700, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] },
            ]}
          />
        )}
      </View>
      <Text style={font(15, 600, state === 'pending' ? colors.pending : colors.ink)}>
        {state === 'active' ? `${label}...` : label}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  hero: { height: 300, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  inner: { width: SIZE - 24, height: SIZE - 24, borderRadius: SIZE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderBlueLight },
  dot: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  done: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: colors.focusRing },
});
