import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import { Entrance, Field, OnboardingScaffold, PrimaryButton, ScreenIntro, StepHeader } from '../../components/ds';
import { useStore } from '../../lib/store';

export default function Name() {
  const { state, updateProfile } = useStore();
  const [first, setFirst] = useState(state.profile.firstName);
  const [last, setLast] = useState(state.profile.lastName);
  const lastRef = useRef<TextInputInstance>(null);
  const valid = first.trim().length > 0;

  const next = () => {
    if (!valid) return;
    updateProfile({ firstName: first.trim(), lastName: last.trim() });
    router.push('/onboarding/age');
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Continue" onPress={next} disabled={!valid} />}>
      <Entrance index={0}>
        <StepHeader step={1} />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title="What should we call you?" body="This is how you'll appear to doctors and on prescriptions." />
      </Entrance>
      <Entrance index={2}>
        <View style={{ gap: 20 }}>
          <Field
            label="First name"
            value={first}
            onChangeText={setFirst}
            autoFocus
            autoCapitalize="words"
            textContentType="givenName"
            autoComplete="given-name"
            returnKeyType="next"
            onSubmitEditing={() => lastRef.current?.focus()}
            submitBehavior="submit"
          />
          <Field
            ref={lastRef}
            label="Last name"
            value={last}
            onChangeText={setLast}
            autoCapitalize="words"
            textContentType="familyName"
            autoComplete="family-name"
            returnKeyType="done"
            onSubmitEditing={next}
          />
        </View>
      </Entrance>
    </OnboardingScaffold>
  );
}
