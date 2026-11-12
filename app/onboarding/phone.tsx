import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BackButton, Entrance, Field, InfoNote, OnboardingScaffold, PrimaryButton, ScreenIntro } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { startSignIn } from '../../lib/cloud';
import { useStore } from '../../lib/store';
import { colors, font, radii, type } from '../../lib/theme';
import { formatPhone } from '../../lib/util';

export default function Phone() {
  // Opened from "Sign in as a doctor": same phone sign-in, then the doctor app.
  const { as } = useLocalSearchParams<{ as?: 'doctor' }>();
  const { state, updateProfile } = useStore();
  const [digits, setDigits] = useState(state.profile.phone.replace(/\D/g, ''));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const valid = digits.length === 10;

  const next = async () => {
    if (!valid || sending) return;
    setSending(true);
    setError('');
    try {
      await startSignIn(digits);
      updateProfile({ phone: formatPhone(digits) });
      router.push({ pathname: '/onboarding/otp', params: as ? { as } : {} });
    } catch (err) {
      console.log('[auth] send code failed', err);
      setError(err instanceof Error && /rate|too_many/i.test(err.message) ? 'Too many codes requested. Try again in a minute.' : "Couldn't send the code. Check the number and try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label={sending ? 'Sending…' : 'Send code'} onPress={next} disabled={!valid || sending} />}>
      <Entrance index={0}>
        <BackButton />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro
          title={as === 'doctor' ? 'Doctor sign-in' : "What's your phone number?"}
          body={as === 'doctor' ? "Enter your mobile number. We'll text you a 6-digit code." : "We'll text you a 6-digit code to verify it's you."}
        />
      </Entrance>
      <Entrance index={2} style={{ gap: 8 }}>
        <Text style={type.label}>Mobile number</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={s.country} accessibilityLabel="Country code, United States +1">
            <Text style={font(16, 600, colors.ink)}>US +1</Text>
            <Icon name="chevronDown" size={18} color={colors.slate600} />
          </View>
          <Field
            style={{ flex: 1 }}
            value={formatPhone(digits)}
            onChangeText={t => setDigits(t.replace(/\D/g, '').slice(0, 10))}
            keyboardType="number-pad"
            autoFocus
            placeholder="(555) 555-0100"
            inputStyle={font(17, 600, colors.ink, { letterSpacing: 0.3 })}
            accessibilityLabel="Mobile number"
          />
        </View>
      </Entrance>
      {error ? <Text style={font(14, 600, colors.danger)}>{error}</Text> : null}
      <Entrance index={3}>
        <InfoNote>Your number is only used to sign in and is never shared.</InfoNote>
      </Entrance>
    </OnboardingScaffold>
  );
}

const s = StyleSheet.create({
  country: { height: 56, paddingHorizontal: 14, borderRadius: radii.input, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
