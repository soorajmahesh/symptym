import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BackButton, Entrance, Gradient, OnboardingScaffold, PrimaryButton, PressScale } from '../../components/ds';
import { finishSignIn, startSignIn } from '../../lib/cloud';
import { ensureDoctor } from '../../lib/doctor';
import { useStore } from '../../lib/store';
import { colors, font, radii, type } from '../../lib/theme';

const LENGTH = 6;

// Supabase checks the code. A returning user whose profile is already saved
// skips the rest of onboarding.
export default function Otp() {
  const { as } = useLocalSearchParams<{ as?: 'doctor' }>();
  const { state, pullFromCloud, setRole } = useStore();
  const [error, setError] = useState('');
  const digits = state.profile.phone.replace(/\D/g, '');
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const [verified, setVerified] = useState(false);
  const [seconds, setSeconds] = useState(28);
  const input = useRef<TextInputInstance>(null);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds(x => x - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  const fail = (message = '') => {
    setError(message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    shake.setValue(0);
    Animated.timing(shake, { toValue: 1, duration: 480, easing: Easing.linear, useNativeDriver: true }).start();
  };

  const verify = async (value = code) => {
    if (value.length < LENGTH) return fail();
    setError('');
    try {
      await finishSignIn(digits, value);
    } catch (err) {
      console.log('[auth] verify failed', err);
      setCode('');
      return fail(err instanceof Error && /expired|invalid|otp/i.test(err.message) ? "That code isn't right. Try again." : "Couldn't check the code. Try again.");
    }
    setVerified(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (as === 'doctor') {
      setRole('doctor');
      const doctor = await ensureDoctor().catch(err => {
        console.log('[doctor] load failed', err);
        return null;
      });
      await new Promise(r => setTimeout(r, 450));
      router.replace(doctor?.onboarded ? '/doctor' : '/doctor/setup');
      return;
    }
    const existing = await pullFromCloud().catch(err => {
      console.log('[cloud] load failed', err);
      return null;
    });
    await new Promise(r => setTimeout(r, 450));
    if (existing?.onboarded) router.replace('/(tabs)');
    else router.push('/onboarding/name');
  };

  const translateX = shake.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], outputRange: [0, -10, 10, -8, 6, -3, 0] });

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Verify" onPress={() => verify()} />}>
      <Entrance index={0}>
        <BackButton />
      </Entrance>
      <Entrance index={1} style={{ gap: 10 }}>
        <Text style={type.screenTitle}>Enter the code</Text>
        <Text style={type.body}>
          Sent to <Text style={font(16, 600, colors.ink)}>+1 {state.profile.phone}</Text>.{' '}
          <Text style={font(16, 700, colors.navy700)} onPress={() => router.back()}>
            Edit
          </Text>
        </Text>
      </Entrance>
      <Entrance index={2} style={{ gap: 16 }}>
        <Pressable onPress={() => input.current?.focus()} accessibilityLabel="Verification code">
          <Animated.View style={[s.row, { transform: [{ translateX }] }]}>
            {Array.from({ length: LENGTH }, (_, i) => (
              <Box key={i} digit={code[i]} active={focused && !verified && i === Math.min(code.length, LENGTH - 1)} verified={verified} />
            ))}
          </Animated.View>
        </Pressable>
        <TextInput
          ref={input}
          value={code}
          onChangeText={t => {
            const v = t.replace(/\D/g, '').slice(0, LENGTH);
            setCode(v);
            if (v.length === LENGTH) verify(v);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={LENGTH}
          style={s.hidden}
        />
        {error ? <Text style={font(14, 600, colors.danger)}>{error}</Text> : null}
        {seconds > 0 ? (
          <Text style={font(15, 400, colors.slate600)}>
            Didn't get it? Resend in <Text style={font(15, 700, colors.navy900)}>0:{String(seconds).padStart(2, '0')}</Text>
          </Text>
        ) : (
          <View style={{ flexDirection: 'row' }}>
            <Text style={font(15, 400, colors.slate600)}>Didn't get it? </Text>
            <PressScale
              onPress={() => {
                setSeconds(28);
                startSignIn(digits).catch(() => setError("Couldn't resend the code."));
              }}
            >
              <Text style={font(15, 700, colors.navy700)}>Resend code</Text>
            </PressScale>
          </View>
        )}
      </Entrance>
    </OnboardingScaffold>
  );
}

function Box({ digit, active, verified }: { digit?: string; active: boolean; verified: boolean }) {
  const pop = useRef(new Animated.Value(digit ? 1 : 0)).current;
  useEffect(() => {
    if (digit) {
      pop.setValue(0.6);
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 10 }).start();
    }
  }, [digit, pop]);
  return (
    <View style={[s.ring, active && { backgroundColor: colors.focusRing }]}>
      <View style={[s.box, digit && { borderColor: colors.borderBlue }, (active || verified) && { borderWidth: 2, borderColor: colors.navy700 }]}>
        {digit && <Gradient name={verified ? 'tile' : 'otpFilled'} style={[StyleSheet.absoluteFill, { borderRadius: radii.input - 1 }]} />}
        <Animated.Text style={[font(24, 700, colors.navy900), { transform: [{ scale: pop }] }]}>{digit ?? ''}</Animated.Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  ring: { padding: 4, margin: -4, borderRadius: radii.input + 4 },
  box: { width: 48, height: 60, borderRadius: radii.input, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
});
