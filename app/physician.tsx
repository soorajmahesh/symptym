import { useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Card, Entrance, Gradient, Screen, ScreenHeader, SectionLabel } from '../components/ds';
import { Icon, type IconName } from '../components/Icon';
import { pickDoctor } from '../lib/care';
import { useStore } from '../lib/store';
import { colors, font } from '../lib/theme';
import type { Doctor } from '../lib/types';
import { initials } from '../lib/util';

// The patient's view of their doctor. Opened from the report's doctor card:
// either the doctor who picked up the visit (passed in as params) or the
// doctor the intake matched them with.
export default function Physician() {
  const params = useLocalSearchParams<{ consult: string; name?: string; specialty?: string; years?: string; photo?: string }>();
  const { state } = useStore();
  const consult = state.consults.find(c => c.id === params.consult);
  const doctor: Doctor = params.name
    ? { id: '', name: params.name, specialty: params.specialty ?? '', rating: 0, years: Number(params.years) || 0, qualifications: params.specialty }
    : (consult?.doctor ?? pickDoctor(consult?.report?.specialty ?? 'General Practice'));
  const photo = params.photo ? { uri: params.photo } : params.name ? undefined : doctor.photo;
  let i = 0;

  return (
    <Screen>
      <Entrance index={i++}>
        <ScreenHeader back title="Doctor profile" />
      </Entrance>

      <Entrance index={i++}>
        <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
          {photo ? (
            <Image source={photo} style={s.photo} accessibilityIgnoresInvertColors />
          ) : (
            <Gradient name="primary" style={s.photo}>
              <Text style={font(28, 800, colors.white)}>{initials(doctor.name)}</Text>
            </Gradient>
          )}
          <Text style={[font(22, 800, colors.navy900), { marginTop: 8 }]}>{doctor.name}</Text>
          {doctor.qualifications ? <Text style={[font(14, 500, colors.slate600), { textAlign: 'center' }]}>{doctor.qualifications}</Text> : null}
          <View style={s.stats}>
            {doctor.years ? <Stat label="Experience" value={`${doctor.years} yrs`} /> : null}
            {doctor.rating ? <Stat label="Rating" value={`${doctor.rating.toFixed(1)} ★`} /> : null}
            {doctor.specialty ? <Stat label="Specialty" value={doctor.specialty} /> : null}
          </View>
        </Card>
      </Entrance>

      {doctor.bio ? (
        <Entrance index={i++}>
          <SectionLabel>About</SectionLabel>
          <Card>
            <Text style={font(15, 500, colors.ink, { lineHeight: 1.5 })}>{doctor.bio}</Text>
          </Card>
        </Entrance>
      ) : null}

      {doctor.education?.length || doctor.languages?.length || doctor.licensedIn?.length ? (
        <Entrance index={i++}>
          <SectionLabel>Background</SectionLabel>
          <Card style={{ gap: 16 }}>
            {doctor.education?.length ? <Row icon="star" label="Education" value={doctor.education.join('\n')} /> : null}
            {doctor.licensedIn?.length ? <Row icon="shield" label="Licensed in" value={doctor.licensedIn.join(', ')} /> : null}
            {doctor.languages?.length ? <Row icon="chat" label="Languages" value={doctor.languages.join(', ')} /> : null}
          </Card>
        </Entrance>
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={font(15, 800, colors.navy900)} numberOfLines={1}>
        {value}
      </Text>
      <Text style={font(12, 600, colors.slate600)}>{label}</Text>
    </View>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={s.tile}>
        <Icon name={icon} size={18} color={colors.navy700} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={font(13, 600, colors.slate600)}>{label}</Text>
        <Text style={font(15, 600, colors.ink, { lineHeight: 1.45 })}>{value}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  photo: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E1EDFC' },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14, alignSelf: 'stretch' },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, borderRadius: 14, backgroundColor: '#F2F6FC' },
  tile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4FC' },
});
