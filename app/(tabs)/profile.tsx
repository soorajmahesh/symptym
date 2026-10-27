import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, SectionTitle, styles as ui } from '../../components/ui';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';
import { API_URL } from '../../lib/triage';
import { voiceInputAvailable } from '../../lib/voice';

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export default function Profile() {
  const { state, updateProfile, reset } = useStore();
  const p = state.profile;
  const [name, setName] = useState(p.name);
  const [age, setAge] = useState(String(p.age));
  const [conditions, setConditions] = useState(p.conditions.join(', '));
  const [allergies, setAllergies] = useState(p.allergies.join(', '));
  const [meds, setMeds] = useState(p.currentMedications.join(', '));
  const [address, setAddress] = useState(p.address);

  const save = () => {
    updateProfile({
      name: name.trim() || p.name,
      age: parseInt(age, 10) || p.age,
      conditions: list(conditions),
      allergies: list(allergies),
      currentMedications: list(meds),
      address: address.trim(),
    });
    Alert.alert('Saved', 'Symptym will use this in your next consult.');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <SectionTitle>About you</SectionTitle>
      <Card style={{ gap: 14 }}>
        <Field label="Name" value={name} onChange={setName} />
        <Field label="Age" value={age} onChange={setAge} keyboard="number-pad" />
        <Field label="Conditions (comma separated)" value={conditions} onChange={setConditions} />
        <Field label="Allergies" value={allergies} onChange={setAllergies} />
        <Field label="Current medications" value={meds} onChange={setMeds} />
        <Field label="Delivery address" value={address} onChange={setAddress} />
        <Button title="Save" onPress={save} />
      </Card>

      <SectionTitle>App status</SectionTitle>
      <Card style={{ gap: 8 }}>
        <Text style={ui.body}>AI triage: {API_URL ? `Claude via ${API_URL}` : 'Offline demo engine'}</Text>
        <Text style={ui.body}>Voice input: {voiceInputAvailable ? 'On' : 'Needs a development build (typing works)'}</Text>
        <Text style={ui.muted}>Set EXPO_PUBLIC_API_URL in .env to connect the Symptym server.</Text>
      </Card>

      <Button
        title="Reset demo data"
        variant="ghost"
        style={{ marginTop: 20 }}
        onPress={() =>
          Alert.alert('Reset everything?', 'Clears consults, prescriptions, and orders on this device.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reset', style: 'destructive', onPress: reset },
          ])
        }
      />
    </ScrollView>
  );
}

function Field({ label, value, onChange, keyboard }: { label: string; value: string; onChange: (v: string) => void; keyboard?: 'number-pad' }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} keyboardType={keyboard} style={s.input} placeholderTextColor={colors.muted} />
    </View>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.text, backgroundColor: colors.bg },
});
