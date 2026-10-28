import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, RadialGlow } from '../components/ds';
import { Icon } from '../components/Icon';
import { useStore } from '../lib/store';
import { colors, font, radii } from '../lib/theme';
import { speak, stopSpeaking } from '../lib/voice';

// Change for other regions (112 in the EU, 999 in the UK, 108 in India).
const EMERGENCY_NUMBER = '911';

export default function Emergency() {
  const { consultId } = useLocalSearchParams<{ consultId?: string }>();
  const { state } = useStore();
  const pad = useSafeAreaInsets();
  const consult = state.consults.find(c => c.id === consultId);
  const flags = consult?.report?.redFlags ?? [];
  const statement = consult?.messages.filter(m => m.role === 'user').at(-1)?.text;
  const mentalHealth = flags.some(f => /self-harm/i.test(f));

  // Pulsing alert glow behind the icon.
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    if (flags.length) speak('What you described can be serious. Please call emergency services now.');
    return () => {
      loop.stop();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const findER = () => {
    const q = encodeURIComponent('emergency room');
    Linking.openURL(Platform.OS === 'ios' ? `maps://?q=${q}` : `geo:0,0?q=${q}`);
  };

  return (
    <LinearGradient colors={['#C2282E', '#8E1218']} style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: Math.max(pad.top + 9, 32), paddingBottom: Math.max(pad.bottom, 24) }}>
        <PressScale onPress={() => router.back()} scale={0.92} accessibilityLabel="Close" style={s.close}>
          <Icon name="close" color={colors.white} />
        </PressScale>

        <View style={s.hero}>
          <Animated.View style={{ position: 'absolute', transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.15] }) }] }}>
            <RadialGlow size={220} color="#FFFFFF" stops={[[0, 0.28], [0.65, 0]]} />
          </Animated.View>
          <View style={s.icon}>
            <Icon name="alert" size={40} color={colors.danger} strokeWidth={2.2} />
          </View>
          <Text style={[font(30, 800, colors.white, { letterSpacing: -0.6, lineHeight: 1.2 }), { textAlign: 'center', marginTop: 20 }]}>Get emergency help now</Text>
        </View>

        <View style={s.reason}>
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <Text style={font(13, 800, '#FFE08A', { letterSpacing: 0.6 })}>{(flags[0] ?? 'Possible emergency').toUpperCase()}</Text>
            <Text style={font(17, 500, colors.white, { lineHeight: 1.45 })}>
              {flags.length
                ? 'What you described can be a sign of a serious condition. Call emergency services now. Do not drive yourself.'
                : 'If you think your life or health is in danger, call emergency services now.'}
            </Text>
            {!!statement && flags.length > 0 && <Text style={font(14, 400, 'rgba(255,255,255,0.75)', { lineHeight: 1.4 })}>You said: "{statement}"</Text>}
          </ScrollView>
        </View>

        <View style={{ gap: 12 }}>
          <PressScale onPress={() => Linking.openURL(`tel:${EMERGENCY_NUMBER}`)} scale={0.98} style={s.call}>
            <Icon name="phone" size={26} color={colors.danger} />
            <Text style={font(22, 800, colors.danger, { letterSpacing: 0.5 })}>Call {EMERGENCY_NUMBER}</Text>
          </PressScale>
          {mentalHealth && (
            <PressScale onPress={() => Linking.openURL('tel:988')} scale={0.98} style={[s.secondary, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
              <Icon name="heart" size={20} color={colors.white} />
              <Text style={font(16, 700, colors.white)}>Call or text 988 Lifeline</Text>
            </PressScale>
          )}
          <PressScale onPress={findER} scale={0.98} style={s.secondary}>
            <Icon name="navigation" size={20} color={colors.white} />
            <Text style={font(16, 700, colors.white)}>Nearest emergency room</Text>
          </PressScale>
        </View>
      </View>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  close: { alignSelf: 'flex-end', width: 44, height: 44, borderRadius: radii.input, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  hero: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  icon: { width: 84, height: 84, borderRadius: 26, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  reason: { flex: 1, marginVertical: 20, padding: 20, borderRadius: radii.card, backgroundColor: 'rgba(0,0,0,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  call: { height: 64, borderRadius: radii.button, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  secondary: { height: 56, borderRadius: radii.button, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
