import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BackButton, Entrance, Field, InfoNote, OnboardingScaffold, PrimaryButton, ScreenIntro } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, radii, type } from '../../lib/theme';
import { formatPhone } from '../../lib/util';

export default function Phone() {
  const { state, updateProfile } = useStore();
  const [digits, setDigits] = useState(state.profile.phone.replace(/\D/g, ''));
  const valid = digits.length === 10;

  const next = () => {
    if (!valid) return;
    updateProfile({ phone: formatPhone(digits) });
    router.push('/onboarding/otp');
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Send code" onPress={next} disabled={!valid} />}>
      <Entrance index={0}>
        <BackButton />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title="What's your phone number?" body="We'll text you a 6-digit code to verify it's you." />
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
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            autoFocus
            placeholder="(555) 555-0100"
            inputStyle={font(17, 600, colors.ink, { letterSpacing: 0.3 })}
            accessibilityLabel="Mobile number"
            returnKeyType="done"
            onSubmitEditing={next}
          />
        </View>
      </Entrance>
      <Entrance index={3}>
        <InfoNote>Your number is only used to sign in and is never shared.</InfoNote>
      </Entrance>
    </OnboardingScaffold>
  );
}

const s = StyleSheet.create({
  country: { height: 56, paddingHorizontal: 14, borderRadius: radii.input, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
