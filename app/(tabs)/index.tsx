import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Entrance, Gradient, PressScale, ReplayEntrances, SoftButton } from '../../components/ds';
import { usePortal } from '../../components/Motion';
import { Icon } from '../../components/Icon';
import { MicOrb } from '../../components/MicOrb';
import { useOnlineDoctors } from '../../lib/presence';
import { useStore } from '../../lib/store';
import { colors, font, radii, type } from '../../lib/theme';
import { fullName, greeting } from '../../lib/util';


export default function Home() {
  const { state } = useStore();
  const pad = useSafeAreaInsets();

  const orbRef = useRef<ViewInstance>(null);
  const chatRef = useRef<ViewInstance>(null);
  const fromOrb = usePortal(orbRef);
  const fromChat = usePortal(chatRef);
  // Both open the intake through a portal that bursts out of what was tapped.
  const start = (params: { mode?: 'voice' | 'chat' }) =>
    (params.mode === 'chat' ? fromChat : fromOrb)(() => router.push({ pathname: '/triage', params }), params.mode === 'chat' ? 'chat' : 'mic');

  return (
    <ReplayEntrances>
      <Gradient name="screenHero" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: Math.max(pad.top + 9, 32), paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <Entrance index={0} style={s.top}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={font(14, 500, colors.slate600)}>{greeting()}</Text>
              <Text style={font(20, 700, colors.navy900)}>{fullName(state.profile) || 'Welcome'}</Text>
            </View>
            <Bell />
          </Entrance>

          <Entrance index={1} style={{ marginTop: 32 }}>
            <Text style={[type.homeTitle, { textAlign: 'center' }]}>How are you{'\n'}feeling today?</Text>
            <DoctorsOnline />
          </Entrance>

          <Entrance index={2} scaleFrom={0.9} style={{ alignItems: 'center', marginTop: 24, gap: 14 }}>
            <View ref={orbRef} collapsable={false}>
              <MicOrb listening={false} onPress={() => start({ mode: 'voice' })} />
            </View>
            <Text style={font(16, 600, colors.navy700)}>Tap to speak</Text>
          </Entrance>

          <Entrance index={3} style={{ marginTop: 32 }}>
            <View ref={chatRef} collapsable={false}>
              <SoftButton label="Chat instead" icon="chat" onPress={() => start({ mode: 'chat' })} />
            </View>
          </Entrance>
        </ScrollView>
      </Gradient>
    </ReplayEntrances>
  );
}

/** Live: which doctors are signed in right now. Pulses green; hidden when none are. */
function DoctorsOnline() {
  const doctors = useOnlineDoctors();
  const pulse = useRef(new Animated.Value(0)).current;
  const on = !!doctors?.length;
  useEffect(() => {
    if (!on) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on, pulse]);
  // Shown only when someone is online; an empty roster says nothing.
  if (!doctors?.length) return null;
  const label = doctors.length === 1 ? `${doctors[0].name} is online` : `${doctors.length} doctors online`;
  return (
    <View style={s.online}>
      <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={[s.dotLive, { position: 'absolute', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }]}
        />
        <View style={[s.dotLive, { backgroundColor: colors.ok }]} />
      </View>
      <Text style={font(13, 600, colors.ok)}>{label}</Text>
    </View>
  );
}

/** Bell with an unread dot that pops in, and a gentle ring on arrival. */
function Bell() {
  const ring = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;
  const play = () => {
    ring.setValue(0);
    Animated.timing(ring, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }).start();
  };
  useEffect(() => {
    Animated.timing(dot, { toValue: 1, duration: 520, delay: 700, easing: Easing.out(Easing.back(2)), useNativeDriver: true }).start();
    const t = setTimeout(play, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const input = Array.from({ length: 21 }, (_, i) => i / 20);
  const rotate = ring.interpolate({ inputRange: input, outputRange: input.map(t => `${Math.sin(t * Math.PI * 5) * 0.28 * (1 - t)}rad`) });
  return (
    <PressScale
      onPress={() => {
        play();
        router.push('/(tabs)/care');
      }}
      scale={0.92}
      accessibilityLabel="Notifications"
      style={s.bell}
    >
      {/* Rotate around the bell's top: shift down, rotate, shift back. */}
      <Animated.View style={{ transform: [{ translateY: -10 }, { rotate }, { translateY: 10 }] }}>
        <Icon name="bell" color={colors.navy900} />
      </Animated.View>
      <Animated.View style={[s.dot, { transform: [{ scale: dot }] }]} />
    </PressScale>
  );
}

const s = StyleSheet.create({
  online: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginTop: 14, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  dotLive: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ok },
  top: { flexDirection: 'row', alignItems: 'center' },
  bell: { width: 44, height: 44, borderRadius: radii.input, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 10, right: 11, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sky500, borderWidth: 2, borderColor: colors.white },
});
