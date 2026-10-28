import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrance, Gradient, PrimaryButton, PressScale, RadialGlow } from '../../components/ds';
import { Icon, type IconName } from '../../components/Icon';
import { colors, font, type } from '../../lib/theme';

export default function Welcome() {
  const pad = useSafeAreaInsets();
  // Slow drift of the two background blobs (9s loop).
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(drift, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const wave = (amp: number, phase: number) => {
    const input = Array.from({ length: 13 }, (_, i) => i / 12);
    return drift.interpolate({ inputRange: input, outputRange: input.map(x => amp * Math.sin(x * 2 * Math.PI + phase)) });
  };

  return (
    <Gradient name="welcome" style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={[s.blob, { top: -120, left: -140, transform: [{ translateX: wave(18, Math.PI / 2) }, { translateY: wave(14, 0) }] }]}>
        <RadialGlow size={460} color="#78AAEB" stops={[[0, 0.45], [0.7, 0]]} />
      </Animated.View>
      <Animated.View style={[s.blob, { top: 200, right: -170, transform: [{ translateX: wave(-14, 0) }, { translateY: wave(16, Math.PI / 2) }] }]}>
        <RadialGlow size={380} color="#24497F" stops={[[0, 0.18], [0.7, 0]]} />
      </Animated.View>

      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: Math.max(pad.top + 9, 32), paddingBottom: Math.max(pad.bottom, 24) }}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingBottom: 72 }}>
          <Entrance baseDelay={150} scaleFrom={0.9} offset={10}>
            <Text style={type.wordmark}>Symptym</Text>
          </Entrance>
          <Entrance index={2} baseDelay={150} style={{ maxWidth: 300 }}>
            <Text style={[font(17, 400, colors.slate600, { lineHeight: 1.5 }), { textAlign: 'center' }]}>
              Tell us how you feel. We'll help you understand it and get the right care.
            </Text>
          </Entrance>
        </View>

        <Entrance index={4} baseDelay={150} style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Badge icon="lock" label="Private & secure" />
          <Badge icon="mic" label="Voice-first" />
        </Entrance>
        <Entrance index={5} baseDelay={150} style={{ marginTop: 24 }}>
          <PrimaryButton label="Get started" onPress={() => router.push('/onboarding/phone')} />
        </Entrance>
        <Entrance index={6} baseDelay={150} style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
          <Text style={font(15, 400, colors.slate600)}>Already have an account? </Text>
          <PressScale onPress={() => router.push('/onboarding/phone')}>
            <Text style={font(15, 700, colors.navy700)}>Log in</Text>
          </PressScale>
        </Entrance>
        <Entrance index={7} baseDelay={150} style={{ marginTop: 16 }}>
          <Text style={[font(12, 400, colors.slate600, { lineHeight: 1.5 }), { textAlign: 'center' }]}>
            By continuing you agree to our{' '}
            <Text style={s.link} onPress={() => Linking.openURL('https://symptym.com/terms')}>
              Terms
            </Text>{' '}
            and{' '}
            <Text style={s.link} onPress={() => Linking.openURL('https://symptym.com/privacy')}>
              Privacy Policy
            </Text>
            .
          </Text>
        </Entrance>
      </View>
    </Gradient>
  );
}

function Badge({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={s.badge}>
      <Icon name={icon} size={16} color={colors.sky500} />
      <Text style={font(13, 500, colors.slate700)}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  blob: { position: 'absolute' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: colors.border },
  link: { ...font(12, 400, colors.navy700), textDecorationLine: 'underline' },
});
