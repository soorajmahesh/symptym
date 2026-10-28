import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Entrance, OnboardingScaffold, OptionCard, PrimaryButton, ScreenIntro, StepHeader, haptic } from '../../components/ds';
import { useStore } from '../../lib/store';

const OPTIONS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];

export default function Gender() {
  const { state, updateProfile } = useStore();
  const [gender, setGender] = useState(state.profile.gender);

  const next = () => {
    if (!gender) return;
    updateProfile({ gender });
    router.push('/onboarding/labs');
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Continue" onPress={next} disabled={!gender} />}>
      <Entrance index={0}>
        <StepHeader step={3} />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title="What's your gender?" body="Some health ranges differ by sex. You can change this anytime." />
      </Entrance>
      <View style={{ gap: 12 }} accessibilityRole="radiogroup">
        {OPTIONS.map((o, i) => (
          <Entrance key={o} index={2 + i}>
            <OptionCard
              label={o}
              selected={gender === o}
              onPress={() => {
                haptic.select();
                setGender(o);
              }}
            />
          </Entrance>
        ))}
      </View>
    </OnboardingScaffold>
  );
}
