import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../lib/store';
import { speak, stopSpeaking } from '../lib/voice';

// Change for other regions (112 in the EU, 999 in the UK, 108 in India).
const EMERGENCY_NUMBER = '911';
const RED = '#B71C1C';
const YELLOW = '#FFFF00';

export default function Emergency() {
  const { consultId } = useLocalSearchParams<{ consultId?: string }>();
  const { state } = useStore();
  const consult = state.consults.find(c => c.id === consultId);
  const flags = consult?.report?.redFlags ?? [];
  const statement = consult?.messages.filter(m => m.role === 'user').at(-1)?.text;
  const mentalHealth = flags.some(f => /self-harm/i.test(f));

  // Flashing alert header, like the MVP.
  const flash = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, { toValue: 0.55, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(flash, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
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
    <SafeAreaView style={s.root}>
      <View style={s.inner}>
        <Pressable onPress={() => router.back()} style={s.close} hitSlop={12} accessibilityLabel="Close">
          <MaterialIcons name="close" size={26} color="#fff" />
        </Pressable>

        <Animated.View style={[s.alert, { opacity: flash }]}>
          <MaterialIcons name="warning-amber" size={42} color={RED} />
          <View style={{ flex: 1 }}>
            <Text style={s.alertTitle}>EMERGENCY ALERT</Text>
            <Text style={s.alertSub}>Immediate Medical Attention Required</Text>
          </View>
        </Animated.View>

        <View style={s.reason}>
          <ScrollView>
            <Text style={s.reasonTitle}>{(flags[0] ?? 'Possible emergency').toUpperCase()}</Text>
            <Text style={s.reasonText}>
              {flags.length
                ? 'What you described can be a sign of a serious condition. Please call emergency services now. Do not drive yourself.'
                : 'If you think your life or health is in danger, call emergency services now.'}
            </Text>
            {!!statement && flags.length > 0 && (
              <>
                <View style={s.divider} />
                <Text style={s.reportedLabel}>Reported Statement:</Text>
                <Text style={s.reported}>"{statement}"</Text>
              </>
            )}
          </ScrollView>
        </View>

        <Pressable style={({ pressed }) => [s.call, pressed && { opacity: 0.85 }]} onPress={() => Linking.openURL(`tel:${EMERGENCY_NUMBER}`)}>
          <MaterialIcons name="phone-in-talk" size={36} color="#fff" />
          <Text style={s.callText}>CALL {EMERGENCY_NUMBER} NOW</Text>
        </Pressable>

        {mentalHealth && (
          <Pressable style={s.lifeline} onPress={() => Linking.openURL('tel:988')}>
            <MaterialIcons name="favorite" size={28} color="#fff" />
            <Text style={s.lifelineText}>CALL OR TEXT 988 LIFELINE</Text>
          </Pressable>
        )}

        <Pressable style={s.outline} onPress={findER}>
          <MaterialIcons name="near-me" size={20} color="#fff" />
          <Text style={s.outlineText}>Find the Nearest Emergency Room</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: RED },
  inner: { flex: 1, paddingHorizontal: 24, paddingBottom: 12, gap: 16 },
  close: { alignSelf: 'flex-end', paddingTop: 4 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  alertTitle: { color: RED, fontSize: 22, fontWeight: '900', letterSpacing: 1.2 },
  alertSub: { color: 'rgba(0,0,0,0.87)', fontWeight: '700', fontSize: 15, marginTop: 4 },
  reason: { flex: 1, padding: 20, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  reasonTitle: { color: YELLOW, fontWeight: '700', fontSize: 18 },
  reasonText: { color: '#fff', fontSize: 17, lineHeight: 24, marginTop: 10 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.3)', marginVertical: 16 },
  reportedLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600' },
  reported: { color: '#fff', fontStyle: 'italic', fontSize: 15, marginTop: 4 },
  call: { backgroundColor: '#000', borderRadius: 16, borderWidth: 2, borderColor: YELLOW, paddingVertical: 20, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  callText: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: 1.5 },
  lifeline: { backgroundColor: '#1B5E20', borderRadius: 14, paddingVertical: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  lifelineText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  outline: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', borderRadius: 12, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  outlineText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
