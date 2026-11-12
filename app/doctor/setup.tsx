import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Entrance, Field, InfoNote, OnboardingScaffold, PrimaryButton, ScreenIntro, SymptomChip } from '../../components/ds';
import { ensureDoctor, saveDoctor } from '../../lib/doctor';
import { SPECIALTIES } from '../../lib/specialties';
import { colors, font } from '../../lib/theme';

// Doctor profile setup after phone sign-in. The license details are what
// someone checks before switching `verified` on in Supabase.
export default function DoctorSetup() {
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [specialty, setSpecialty] = useState<string>('');
  const [years, setYears] = useState('');
  const [licenseState, setLicenseState] = useState('');
  const [license, setLicense] = useState('');
  const [npi, setNpi] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Editing an existing profile starts from what's saved.
  useEffect(() => {
    ensureDoctor()
      .then(d => {
        setFirst(d.first_name);
        setLast(d.last_name);
        setSpecialty(d.specialty ?? '');
        setYears(d.years == null ? '' : String(d.years));
        setLicenseState(d.license_state ?? '');
        setLicense(d.license_number ?? '');
        setNpi(d.npi ?? '');
      })
      .catch(() => {});
  }, []);

  const valid = first.trim() && last.trim() && specialty && licenseState.trim().length === 2 && license.trim() && /^\d{10}$/.test(npi);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setError('');
    try {
      await saveDoctor({
        first_name: first.trim(),
        last_name: last.trim(),
        specialty,
        years: years ? Number(years) : null,
        license_state: licenseState.trim().toUpperCase(),
        license_number: license.trim(),
        npi,
        onboarded: true,
      });
      router.replace('/doctor');
    } catch (err) {
      console.log('[doctor] save failed', err);
      setError("Couldn't save your details. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingScaffold footer={<PrimaryButton label={saving ? 'Saving…' : 'Continue'} onPress={save} disabled={!valid || saving} />}>
      <Entrance index={0}>
        <ScreenIntro title="Your doctor profile" body="Patients see your name and specialty. Your license details are checked before you can see patients." />
      </Entrance>
      <Entrance index={1} style={{ gap: 16 }}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Field label="First name" value={first} onChangeText={setFirst} autoCapitalize="words" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Last name" value={last} onChangeText={setLast} autoCapitalize="words" />
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={font(13, 600, colors.slate600)}>Specialty</Text>
          <View style={s.chips}>
            {SPECIALTIES.map(sp => (
              <SymptomChip key={sp} label={sp} selected={specialty === sp} onPress={() => setSpecialty(sp)} />
            ))}
          </View>
        </View>
        <Field label="Years in practice" value={years} onChangeText={v => setYears(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" />
        <View style={s.row}>
          <View style={{ width: 96 }}>
            <Field label="State" value={licenseState} onChangeText={v => setLicenseState(v.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase())} placeholder="CA" autoCapitalize="characters" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="License number" value={license} onChangeText={setLicense} autoCapitalize="characters" autoCorrect={false} />
          </View>
        </View>
        <Field label="NPI" value={npi} onChangeText={v => setNpi(v.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" placeholder="10 digits" />
        {error ? <Text style={font(14, 600, colors.danger)}>{error}</Text> : null}
      </Entrance>
      <Entrance index={2}>
        <InfoNote icon="shield">We verify every clinician before they can see patient information.</InfoNote>
      </Entrance>
    </OnboardingScaffold>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
