import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Entrance, Field, Gradient, InfoNote, OutlineButton, PrimaryButton, ReplayEntrances, Screen, ScreenHeader, SoftButton } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { useStore } from '../../lib/store';
import { colors, font, radii, shadows } from '../../lib/theme';
import type { Insurance } from '../../lib/types';
import { fullName } from '../../lib/util';

const FIELDS: { key: keyof Insurance; label: string; placeholder: string }[] = [
  { key: 'carrier', label: 'Insurance company', placeholder: 'e.g. Aetna, Blue Cross' },
  { key: 'plan', label: 'Plan', placeholder: 'e.g. PPO Gold' },
  { key: 'memberId', label: 'Member ID', placeholder: 'On the front of your card' },
  { key: 'groupNumber', label: 'Group number', placeholder: 'Optional' },
  { key: 'subscriberName', label: 'Name on card', placeholder: 'Policy holder' },
];

export default function InsuranceScreen() {
  const { state, updateProfile } = useStore();
  const saved = state.profile.insurance;
  const blank: Insurance = { carrier: '', plan: '', memberId: '', groupNumber: '', subscriberName: fullName(state.profile) };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Insurance>(saved ?? blank);
  const valid = draft.carrier.trim() !== '' && draft.memberId.trim() !== '';

  const edit = () => {
    setDraft(saved ?? blank);
    setEditing(true);
  };
  const save = () => {
    if (!valid) return;
    const trimmed = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as unknown as Insurance;
    updateProfile({ insurance: trimmed });
    setEditing(false);
  };

  return (
    <ReplayEntrances>
      <Screen background="screenHero">
        <Entrance index={0}>
          <ScreenHeader title="Insurance" subtitle="Your coverage for visits and prescriptions" />
        </Entrance>

        {editing ? (
          <Entrance index={1} style={{ gap: 16 }}>
            <Card style={{ gap: 16 }}>
              {FIELDS.map(f => (
                <Field
                  key={f.key}
                  label={f.label}
                  value={draft[f.key]}
                  onChangeText={v => setDraft(d => ({ ...d, [f.key]: v }))}
                  placeholder={f.placeholder}
                  autoCapitalize={f.key === 'memberId' || f.key === 'groupNumber' ? 'characters' : 'words'}
                  autoCorrect={false}
                />
              ))}
            </Card>
            <PrimaryButton label="Save insurance" onPress={save} disabled={!valid} />
            <SoftButton label="Cancel" onPress={() => setEditing(false)} />
          </Entrance>
        ) : saved ? (
          <>
            <Entrance index={1}>
              <InsuranceCard insurance={saved} />
            </Entrance>
            <Entrance index={2} style={{ gap: 12 }}>
              <OutlineButton label="Edit insurance" icon="file" onPress={edit} />
              <InfoNote icon="shield">Your doctor and pharmacy use this to bill your plan. It's stored securely with your account.</InfoNote>
            </Entrance>
          </>
        ) : (
          <Entrance index={1} style={{ gap: 20 }}>
            <EmptyState icon="shield" title="No insurance added" body="Add your plan so visits and prescriptions can be billed to it." />
            <PrimaryButton label="Add insurance" icon="plus" onPress={edit} />
          </Entrance>
        )}
      </Screen>
    </ReplayEntrances>
  );
}

function InsuranceCard({ insurance: i }: { insurance: Insurance }) {
  return (
    <Gradient name="primary" style={[s.card, shadows.primary]}>
      <View style={s.sheen} pointerEvents="none" />
      <View style={{ gap: 2 }}>
        <Text style={font(20, 800, colors.white, { letterSpacing: -0.3 })}>{i.carrier}</Text>
        {i.plan ? <Text style={font(14, 500, colors.pink200)}>{i.plan}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 24 }}>
        <Line label="Member ID" value={i.memberId} />
        {i.groupNumber ? <Line label="Group" value={i.groupNumber} /> : null}
      </View>
      <Line label="Name" value={i.subscriberName || '—'} />
    </Gradient>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={font(12, 600, 'rgba(255,255,255,0.65)', { letterSpacing: 0.4 })}>{label.toUpperCase()}</Text>
      <Text style={font(16, 700, colors.white, { letterSpacing: 0.5 })}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radii.panel, padding: 22, gap: 18, minHeight: 190 },
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radii.panel, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderBottomColor: 'transparent' },
});
