import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Cascade, Entrance, Gradient, InfoNote, OnboardingScaffold, PrimaryButton, ScreenIntro, SoftButton, StepHeader } from '../../components/ds';
import { Icon, type IconName } from '../../components/Icon';
import { connectHealth, healthAvailable, readHealth } from '../../lib/health';
import { useStore } from '../../lib/store';
import { colors, font, radii, shadows } from '../../lib/theme';

const READS: { icon: IconName; label: string }[] = [
  { icon: 'heart', label: 'Heart rate and resting heart rate' },
  { icon: 'moon', label: 'Sleep' },
  { icon: 'footprints', label: 'Steps' },
  { icon: 'droplet', label: 'Blood oxygen' },
  { icon: 'sparkles', label: 'Heart rate variability' },
  { icon: 'activity', label: 'Height and weight' },
];

export default function Health() {
  const { state, setWearable, updateProfile } = useStore();
  const [status, setStatus] = useState<'idle' | 'syncing' | 'done' | 'error'>(state.wearable ? 'done' : 'idle');
  const available = healthAvailable();
  const next = () => router.push('/onboarding/measurements');

  const connect = async () => {
    setStatus('syncing');
    try {
      await connectHealth();
      const res = await readHealth();
      if (!res) return setStatus('error');
      setWearable(res.wearable);
      // Prefill the next step from Health when it has height and weight.
      if (res.heightCm && res.weightKg) updateProfile({ heightCm: res.heightCm, weightKg: res.weightKg });
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  const footer =
    status === 'done' ? (
      <PrimaryButton label="Continue" onPress={next} />
    ) : (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <SoftButton label="Skip" onPress={next} />
        </View>
        <View style={{ flex: 2 }}>
          <PrimaryButton label={status === 'syncing' ? 'Syncing…' : 'Connect'} onPress={connect} disabled={!available || status === 'syncing'} />
        </View>
      </View>
    );

  return (
    <OnboardingScaffold footer={footer}>
      <Entrance index={0}>
        <StepHeader step={5} suffix=" · Optional" />
      </Entrance>
      <Entrance index={1} style={{ gap: 20 }}>
        <Gradient name="primary" style={[s.badge, shadows.uploadIcon]}>
          <Icon name="heart" size={30} color={colors.white} fill={colors.pink400} />
        </Gradient>
        <ScreenIntro title="Sync your wearable data" body="Connect Apple Health so your doctor sees your heart rate, sleep and activity, including data from your Apple Watch." />
      </Entrance>
      <Entrance index={2}>
        <Card style={{ gap: 14 }}>
          <Cascade>
            {READS.map(r => (
              <View key={r.label} style={s.row}>
                <View style={s.tile}>
                  <Icon name={r.icon} size={18} color={colors.navy700} />
                </View>
                <Text style={[font(15, 500, colors.ink), { flex: 1 }]}>{r.label}</Text>
                {status === 'done' && <Icon name="check" size={18} color={colors.ok} />}
              </View>
            ))}
          </Cascade>
        </Card>
      </Entrance>
      <Entrance index={3}>
        {status === 'done' ? (
          <InfoNote icon="check">Synced. You can sync again any time from your profile.</InfoNote>
        ) : status === 'error' ? (
          <InfoNote icon="alert">Couldn't read Apple Health. You can allow access in Settings → Health → Data Access & Devices.</InfoNote>
        ) : !available ? (
          <InfoNote icon="alert">Apple Health isn't available on this device. You can skip this step.</InfoNote>
        ) : (
          <InfoNote>Symptym only reads this data. It's stored securely and only shared with your doctor.</InfoNote>
        )}
      </Entrance>
    </OnboardingScaffold>
  );
}

const s = StyleSheet.create({
  badge: { width: 64, height: 64, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
});
