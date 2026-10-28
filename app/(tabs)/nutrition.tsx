import { Text, View } from 'react-native';
import { Card, Entrance, Screen } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { useStore } from '../../lib/store';
import { colors, font } from '../../lib/theme';

function bmiBand(bmi: number) {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Healthy range';
  if (bmi < 30) return 'Overweight';
  return 'Obese range';
}

export default function Nutrition() {
  const { profile } = useStore().state;
  const bmi = profile.weightKg / (profile.heightCm / 100) ** 2;

  return (
    <Screen background="screenHero" contentStyle={{ flexGrow: 1, justifyContent: 'center', gap: 32 }}>
      <Entrance scaleFrom={0.8} offset={0} baseDelay={0}>
        <EmptyState size="lg" icon="nutrition" title="Nutrition" body="Coming soon: meal guidance built around your health profile." />
      </Entrance>
      {profile.onboarded && Number.isFinite(bmi) && (
        <Entrance index={1} baseDelay={0}>
          <Card style={{ alignItems: 'center', gap: 4 }}>
            <Text style={font(13, 600, colors.slate600)}>Your BMI</Text>
            <Text style={font(34, 800, colors.navy900, { letterSpacing: -0.8 })}>{bmi.toFixed(1)}</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Text style={font(14, 600, colors.navy700)}>{bmiBand(bmi)}</Text>
              <Text style={font(14, 400, colors.slate600)}>
                · {profile.heightCm} cm · {profile.weightKg} kg
              </Text>
            </View>
          </Card>
        </Entrance>
      )}
    </Screen>
  );
}
