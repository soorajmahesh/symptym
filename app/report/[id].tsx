import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Entrance, Field as Input, Gradient, OutlineButton, PressScale, PrimaryButton, Screen, ScreenHeader, SectionLabel, SymptomChip } from '../../components/ds';
import { EmptyState } from '../../components/EmptyState';
import { Icon, type IconName } from '../../components/Icon';
import { Burst, Countdown, PulseRings } from '../../components/Motion';
import * as Haptics from 'expo-haptics';
import { pickDoctor } from '../../lib/care';
import { fetchQueueInfo, joinQueue, watchConsult, type QueueInfo } from '../../lib/cloud';
import { useOnlineDoctors } from '../../lib/presence';
import { useStore } from '../../lib/store';
import { colors, font, urgencyMeta } from '../../lib/theme';
import type { Doctor, TriageReport } from '../../lib/types';
import { formatDate, formatDateTime, formatTime, initials, planSteps, severityText } from '../../lib/util';

export default function Report() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { state, upsertConsult } = useStore();
  const [editing, setEditing] = useState(false);
  const consult = state.consults.find(c => c.id === id);
  const report = consult?.report;
  if (!consult || !report) {
    return (
      <Screen>
        <ScreenHeader back title="Report" />
        <EmptyState icon="file" title="Report not found" body="It may have been cleared from this device." />
      </Screen>
    );
  }

  const u = urgencyMeta[report.urgency];
  const doctor = consult.doctor ?? pickDoctor(report.specialty);
  const rx = state.prescriptions.find(p => p.id === consult.prescriptionId);
  const ordered = rx && state.orders.find(o => o.prescriptionId === rx.id);
  let i = 0;

  return (
    <Screen>
      <Entrance index={i++}>
        <ScreenHeader back title="Report" subtitle={formatDate(consult.createdAt)} />
      </Entrance>

      <Entrance index={i++}>
        <PressScale onPress={() => router.push('/emergency')} accessibilityLabel="Emergency help" style={s.sos}>
          <Icon name="phone" size={18} color={colors.white} />
          <Text style={font(15, 700, colors.white)}>Emergency? Get help now</Text>
        </PressScale>
      </Entrance>

      <Entrance index={i++}>
        <View style={[s.banner, { backgroundColor: u.bg }]}>
          <View style={[s.bannerIcon, { backgroundColor: colors.white }]}>
            <Icon name={u.icon as IconName} size={22} color={u.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={font(17, 800, u.color)}>{u.label}</Text>
            <Text style={font(14, 500, colors.slate700, { lineHeight: 1.4 })}>{u.blurb}</Text>
          </View>
        </View>
      </Entrance>

      <Entrance index={i++} style={{ marginTop: 16 }}>
        {consult.status !== 'completed' ? (
          <DoctorQueue consultId={consult.id} doctor={doctor} specialty={report.specialty} why={consult.intake?.patientSummary?.whyThisDoctor} matchFirst={fresh === '1'} />
        ) : (
          <Card style={{ gap: 8 }}>
            <Text style={font(13, 600, colors.slate600)}>Visit with {consult.doctor?.name}</Text>
            <Text style={font(15, 500, colors.ink, { lineHeight: 1.5 })}>{consult.doctorNotes}</Text>
          </Card>
        )}
      </Entrance>

      {consult.appointment && (
        <Entrance index={i++} style={{ marginTop: 12 }}>
          <Card soft style={s.row}>
            <View style={s.tile}>
              <Icon name="calendar" size={22} color={colors.warn} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={font(15, 700, colors.navy900)}>In-person visit booked</Text>
              <Text style={font(13, 400, colors.slate600, { lineHeight: 1.4 })}>
                {consult.appointment.doctorName} ({consult.appointment.specialty}){'\n'}
                {formatDateTime(consult.appointment.at)} · {consult.appointment.location}
              </Text>
            </View>
          </Card>
        </Entrance>
      )}

      {rx && (
        <Entrance index={i++}>
          <SectionLabel>Prescription</SectionLabel>
          <Card style={{ gap: 14 }}>
            {rx.items.map(item => (
              <View key={item.id} style={s.row}>
                <View style={s.tile}>
                  <Icon name="pill" size={20} color={colors.navy700} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={font(15, 700, colors.navy900)}>
                    {item.name} {item.dose}
                  </Text>
                  <Text style={font(13, 400, colors.slate600)}>
                    {item.times.map(formatTime).join(', ')} · {item.durationDays} days
                  </Text>
                </View>
              </View>
            ))}
            <Text style={font(13, 400, colors.slate600)}>Prescribed by {rx.doctorName}. Reminders are on in Orders.</Text>
            {ordered ? (
              <OutlineButton label="Track delivery" icon="truck" onPress={() => router.push(`/order/${ordered.id}`)} />
            ) : (
              <PrimaryButton label="Order medicines" icon="orders" onPress={() => router.push(`/pharmacy/${rx.id}`)} />
            )}
          </Card>
        </Entrance>
      )}

      <Entrance index={i++}>
        <SectionLabel>What you told us</SectionLabel>
        {editing ? (
          <EditToldUs
            report={report}
            onCancel={() => setEditing(false)}
            onSave={patch => {
              upsertConsult({ ...consult, report: { ...report, ...patch, patientEdited: true } });
              setEditing(false);
            }}
          />
        ) : (
          <Card style={{ gap: 10 }}>
            <Fact icon="chat" label="Main concern" value={report.chiefComplaint} />
            <Fact icon="calendar" label="Started" value={report.onset} />
            <Fact icon="activity" label="Severity" value={severityText(report.severity)} muted={report.severity == null} />
            <Symptoms symptoms={report.symptoms} />
            {report.redFlags.length > 0 && <Fact icon="alert" label="Red flags" value={report.redFlags.join(', ')} warn />}
            {report.patientEdited && <Text style={font(13, 500, colors.slate600)}>You edited this. Your doctor will see your changes.</Text>}
            {consult.status !== 'completed' && <OutlineButton label="Edit what you told us" onPress={() => setEditing(true)} />}
          </Card>
        )}
      </Entrance>

      <Entrance index={i++}>
        <SectionLabel>Suggested plan</SectionLabel>
        <Card style={{ gap: 12 }}>
          {planSteps(report.suggestedPlan).map((step, k) => (
            <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
              <View style={s.step}>
                <Text style={font(12, 800, colors.navy700)}>{k + 1}</Text>
              </View>
              <Text style={[font(15, 500, colors.ink, { lineHeight: 1.45 }), { flex: 1 }]}>{step}</Text>
            </View>
          ))}
        </Card>
      </Entrance>

      {consult.intake?.patientSummary && consult.intake.patientSummary.whileYouWait.length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>While you wait</SectionLabel>
          <Card style={{ gap: 10 }}>
            {consult.intake.patientSummary.whileYouWait.map(x => (
              <Bullet key={x} text={x} />
            ))}
          </Card>
        </Entrance>
      )}

      {consult.intake?.patientSummary && consult.intake.patientSummary.getHelpRightAwayIf.length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Get help right away if</SectionLabel>
          <Card style={{ gap: 10, borderColor: colors.dangerSoft }}>
            {consult.intake.patientSummary.getHelpRightAwayIf.map(x => (
              <Bullet key={x} text={x} warn />
            ))}
          </Card>
        </Entrance>
      )}

      {report.likelyConditions.length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Possible causes</SectionLabel>
          <Card style={{ gap: 16 }}>
            {report.likelyConditions.map((c, k) => (
              <Likelihood key={c.name} name={c.name} level={c.likelihood} delay={k * 120} />
            ))}
            <Text style={font(13, 400, colors.slate600)}>For your doctor to confirm. This is not a diagnosis.</Text>
          </Card>
        </Entrance>
      )}

    </Screen>
  );
}

// The patient's wait for a doctor of the right specialty. Patients see only an
// estimate, never the queue (doctors see that). When a doctor starts the visit,
// this switches to "ready" right away (live update) and the patient joins the call.
function DoctorQueue({ consultId, doctor, specialty, why, matchFirst }: { consultId: string; doctor: Doctor; specialty: string; why?: string; matchFirst?: boolean }) {
  const { pullFromCloud } = useStore();
  const [info, setInfo] = useState<QueueInfo | null>(null);
  const [busy, setBusy] = useState(false);
  // Straight from the intake, the card first "searches" for a doctor, then reveals them.
  const [matching, setMatching] = useState(!!matchFirst);
  const [burst, setBurst] = useState(0);
  const pop = useRef(new Animated.Value(matchFirst ? 0 : 1)).current;
  useEffect(() => {
    if (!matchFirst) return;
    const t = setTimeout(() => {
      setMatching(false);
      setBurst(b => b + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(pop, { toValue: 1, speed: 7, bounciness: 14, useNativeDriver: true }).start();
    }, 2000);
    return () => clearTimeout(t);
  }, [matchFirst, pop]);

  // A patient waiting on this screen goes straight into the call when the doctor starts it.
  const lastStatus = useRef<QueueInfo['status'] | null>(null);
  const refresh = useCallback(async () => {
    const next = await fetchQueueInfo(consultId);
    setInfo(next);
    if (next?.status === 'done') pullFromCloud().catch(() => {});
    if (lastStatus.current === 'waiting' && next?.status === 'in_visit') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.push({ pathname: '/call/[id]', params: { id: consultId, doctor: next.doctor?.name ?? doctor.name, photo: next.doctor?.photoUrl ?? '' } });
    }
    if (next) lastStatus.current = next.status;
  }, [consultId, pullFromCloud, doctor.name]);

  useEffect(() => {
    refresh();
    const stop = watchConsult(consultId, refresh);
    // The estimate changes as others are seen; refresh it every 15 s.
    const t = setInterval(refresh, 15_000);
    return () => {
      stop();
      clearInterval(t);
    };
  }, [consultId, refresh]);

  const toggle = async (joining: boolean) => {
    setBusy(true);
    await joinQueue(consultId, joining);
    await refresh();
    setBusy(false);
    if (joining) {
      setBurst(b => b + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  };

  const status = info?.status ?? 'none';
  const waiting = status === 'waiting';
  const ready = status === 'in_visit';
  const kind = info?.specialty ?? specialty;
  // Doctors of this specialty online right now (null until known, or offline mode).
  const online = useOnlineDoctors(kind);
  const nobody = !info?.doctor && online?.length === 0;
  // A doctor signing in while the patient watches: reveal them with a burst.
  const count = online?.length ?? null;
  const lastCount = useRef(count);
  useEffect(() => {
    if (lastCount.current === 0 && count) {
      setBurst(b => b + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      pop.setValue(0);
      Animated.spring(pop, { toValue: 1, speed: 7, bounciness: 14, useNativeDriver: true }).start();
    }
    lastCount.current = count;
  }, [count, pop]);
  const live = info?.doctor ?? online?.[0];
  const name = live?.name ?? doctor.name;
  const photo = live ? live.photoUrl : doctor.photo;
  const estimate = `~${info?.estimatedMinutes ?? 8} min`; // 8 = one patient's visit, when offline
  const years = live ? live.years : doctor.years;
  const qualifications = live ? `${live.specialty ?? kind}${years ? ` · ${years} yrs experience` : ''}` : (doctor.qualifications ?? kind);
  const openProfile = () =>
    router.push({
      pathname: '/physician',
      params: live ? { consult: consultId, name, specialty: live.specialty ?? kind, years: String(live.years ?? ''), photo: live.photoUrl ?? '' } : { consult: consultId },
    });

  if (matching) return <Matching kind={kind} />;
  const reveal = { opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] };

  return (
    <Card style={{ gap: 16 }}>
      {nobody ? (
        <View style={s.row}>
          <View style={s.offline}>
            <Icon name="stethoscope" size={22} color={colors.slate600} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={font(17, 800, colors.navy900)}>{kind} doctor</Text>
            <Text style={font(13, 500, colors.slate600, { lineHeight: 1.4 })}>
              Your report goes to the first available doctor.
            </Text>
          </View>
        </View>
      ) : (
      <>
      <View style={s.row}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Burst trigger={burst} count={18} distance={90} />
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              {photo ? (
                <Image source={typeof photo === 'string' ? { uri: photo } : photo} style={s.photo} accessibilityIgnoresInvertColors />
              ) : (
                <Gradient name="primary" style={s.avatar}>
                  <Text style={font(16, 700, colors.white)}>{initials(name)}</Text>
                </Gradient>
              )}
            </Animated.View>
        </View>
        <Animated.View style={[{ flex: 1 }, reveal]}>
          <Text style={font(17, 800, colors.navy900)}>{name}</Text>
          <Text style={font(13, 500, colors.slate600, { lineHeight: 1.4 })}>{qualifications}</Text>
        </Animated.View>
        <Badge label={ready ? 'Ready' : waiting ? 'Waiting' : 'Online'} color={colors.ok} bg={colors.okSoft} />
      </View>
      {why && !ready ? <Text style={font(14, 500, colors.slate700, { lineHeight: 1.45 })}>{why}</Text> : null}
      <OutlineButton label="View profile" icon="user" onPress={openProfile} />
      </>
      )}

      {nobody ? null : waiting ? (
        <Countdown minutes={info?.estimatedMinutes ?? 8} />
      ) : (
      <View style={s.wait}>
        <Icon name="clock" size={18} color={colors.navy700} />
        <Text style={[font(14, 600, colors.navy900), { flex: 1 }]}>
          {ready ? `${name} is ready for you` : waiting ? 'A doctor will join you in about' : 'Estimated wait'}
        </Text>
        {!ready && <Text style={font(18, 800, colors.navy900, { letterSpacing: 0.5 })}>{estimate}</Text>}
      </View>
      )}

      {ready ? (
        <PrimaryButton
          label="Join video call"
          icon="video"
          onPress={() => router.push({ pathname: '/call/[id]', params: { id: consultId, doctor: name, photo: live?.photoUrl ?? '' } })}
        />
      ) : waiting ? (
        <OutlineButton label={busy ? 'Leaving…' : 'Leave queue'} icon="close" onPress={() => !busy && toggle(false)} />
      ) : (
        <PrimaryButton label={busy ? 'Joining…' : 'Join queue for the doctor'} icon="clock" disabled={busy} onPress={() => toggle(true)} />
      )}
      <Text style={[font(13, 400, colors.slate600), { textAlign: 'center' }]}>
        {nobody
          ? "Join now to hold your place. You'll be first in line when a doctor signs in."
          : waiting
            ? "Stay on this screen. We'll let you know when the doctor is ready."
            : "The doctor already has this report, so you won't repeat yourself."}
      </Text>
    </Card>
  );
}

/** "Matching you with a doctor": a scanning ring around a stethoscope, while dots cycle. */
function Matching({ kind }: { kind: string }) {
  const spin = useRef(new Animated.Value(0)).current;
  const [dots, setDots] = useState(1);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    const t = setInterval(() => setDots(d => (d % 3) + 1), 350);
    return () => {
      loop.stop();
      clearInterval(t);
    };
  }, [spin]);
  return (
    <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
      <PulseRings active size={72}>
        <View style={s.scan}>
          <Animated.View style={[s.scanArc, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
          <Icon name="stethoscope" size={30} color={colors.navy700} />
        </View>
      </PulseRings>
      <Text style={font(17, 800, colors.navy900)}>Matching you with a doctor{'.'.repeat(dots)}</Text>
      <Text style={font(14, 500, colors.slate600)}>Looking for the best {kind} doctor for you</Text>
    </Card>
  );
}

/** Symptoms as bubbles: what the patient has, then what they ruled out ("No fever"). */
function Symptoms({ symptoms }: { symptoms: string[] }) {
  const isNegative = (x: string) => /^(no|not|denies|without)\b/i.test(x.trim());
  const has = symptoms.filter(x => !isNegative(x));
  const not = symptoms.filter(isNegative).map(x => x.replace(/^(no|not|denies|without)\s+/i, ''));
  const group = (label: string, items: string[], negative: boolean) =>
    items.length > 0 && (
      <View style={{ gap: 8 }}>
        <Text style={font(13, 600, colors.slate600)}>{label}</Text>
        <View style={s.bubbles}>
          {items.map(x => (
            <View key={x} style={[s.bubble, negative && s.bubbleOff]}>
              <Icon name={negative ? 'close' : 'check'} size={13} color={negative ? colors.slate600 : colors.navy700} />
              <Text style={font(14, 600, negative ? colors.slate600 : colors.navy900)}>{x.charAt(0).toUpperCase() + x.slice(1)}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  return (
    <>
      {group('What you have', has, false)}
      {group("What you don't have", not, true)}
    </>
  );
}

function Bullet({ text, warn }: { text: string; warn?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={[s.bullet, warn && { backgroundColor: colors.danger }]} />
      <Text style={[font(15, 500, colors.ink, { lineHeight: 1.45 }), { flex: 1 }]}>{text}</Text>
    </View>
  );
}

type ToldUs = Pick<TriageReport, 'chiefComplaint' | 'onset' | 'severity' | 'symptoms'>;

/** Lets the patient correct their main concern, onset, severity and symptoms before the visit. */
function EditToldUs({ report, onSave, onCancel }: { report: TriageReport; onSave: (patch: ToldUs) => void; onCancel: () => void }) {
  const [concern, setConcern] = useState(report.chiefComplaint);
  const [onset, setOnset] = useState(report.onset);
  const [severity, setSeverity] = useState(report.severity);
  // Symptoms split into what they have and what they don't; "No fever" is stored as a "don't have".
  const [has, setHas] = useState(() => report.symptoms.filter(x => !NEGATIVE.test(x.trim())));
  const [hasNot, setHasNot] = useState(() => report.symptoms.filter(x => NEGATIVE.test(x.trim())).map(x => x.trim().replace(NEGATIVE, '').replace(/^\w/, c => c.toUpperCase())));
  return (
    <Card style={{ gap: 14 }}>
      <Input label="Main concern" value={concern} onChangeText={setConcern} multiline height={80} />
      <Input label="Started" value={onset} onChangeText={setOnset} placeholder="e.g. 2 days ago" />
      <View style={{ gap: 8 }}>
        <Text style={font(14, 600, colors.slate700)}>Severity (0–10)</Text>
        <View style={s.bubbles}>
          {Array.from({ length: 11 }, (_, n) => (
            <SymptomChip key={n} label={String(n)} selected={severity === n} onPress={() => setSeverity(severity === n ? null : n)} />
          ))}
        </View>
      </View>
      <SymptomList label="Symptoms you have" items={has} onChange={setHas} placeholder="e.g. Swelling" />
      <SymptomList label="Symptoms you don't have" items={hasNot} onChange={setHasNot} placeholder="e.g. Fever" />
      <PrimaryButton
        label="Save changes"
        icon="check"
        disabled={!concern.trim()}
        onPress={() =>
          onSave({
            chiefComplaint: concern.trim(),
            onset: onset.trim() || 'Unknown',
            severity,
            symptoms: [...has.map(x => x.trim()).filter(Boolean), ...hasNot.map(x => x.trim()).filter(Boolean).map(x => `No ${x.charAt(0).toLowerCase()}${x.slice(1)}`)],
          })
        }
      />
      <OutlineButton label="Cancel" onPress={onCancel} />
    </Card>
  );
}

const NEGATIVE = /^(no|not|denies|without)\s+/i;

/** One text box per symptom, each with a remove button, plus "Add symptom". */
function SymptomList({ label, items, onChange, placeholder }: { label: string; items: string[]; onChange: (next: string[]) => void; placeholder: string }) {
  const set = (k: number, v: string) => onChange(items.map((x, i) => (i === k ? v : x)));
  return (
    <View style={{ gap: 8 }}>
      <Text style={font(14, 600, colors.slate700)}>{label}</Text>
      {items.map((x, k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Input value={x} onChangeText={v => set(k, v)} placeholder={placeholder} style={{ flex: 1 }} />
          <PressScale onPress={() => onChange(items.filter((_, i) => i !== k))} accessibilityLabel={`Remove ${x || 'symptom'}`} style={s.remove}>
            <Icon name="close" size={18} color={colors.slate600} />
          </PressScale>
        </View>
      ))}
      <PressScale onPress={() => onChange([...items, ''])} style={s.add}>
        <Icon name="plus" size={16} color={colors.navy700} />
        <Text style={font(14, 700, colors.navy700)}>Add symptom</Text>
      </PressScale>
    </View>
  );
}

/** One fact from the intake in its own soft bubble: icon, label, then the answer. */
function Fact({ icon, label, value, muted, warn }: { icon: IconName; label: string; value: string; muted?: boolean; warn?: boolean }) {
  return (
    <View style={[s.fact, warn && { backgroundColor: colors.dangerSoft }]}>
      <View style={s.factIcon}>
        <Icon name={icon} size={16} color={warn ? colors.danger : colors.navy700} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={font(12, 700, warn ? colors.danger : colors.slate600, { letterSpacing: 0.3 })}>{label.toUpperCase()}</Text>
        <Text style={font(15, 600, muted ? colors.slate600 : colors.ink, { lineHeight: 1.45 })}>{value}</Text>
      </View>
    </View>
  );
}

/** Likelihood bar that grows in. */
function Likelihood({ name, level, delay }: { name: string; level: 'high' | 'medium' | 'low'; delay: number }) {
  const target = level === 'high' ? 0.85 : level === 'medium' ? 0.5 : 0.22;
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration: 800, delay: 400 + delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, target, delay]);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <Text style={[font(15, 600, colors.ink), { flex: 1 }]}>{name}</Text>
        <Text style={font(13, 600, colors.slate600)}>{level}</Text>
      </View>
      <View style={s.track}>
        <Animated.View style={{ width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: 6 }}>
          <Gradient name="progress" style={{ flex: 1, borderRadius: 3 }} />
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  offline: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF2F7' },
  scan: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF4FC' },
  scanArc: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: 'transparent', borderTopColor: colors.navy700, borderRightColor: colors.sky300 },
  remove: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2F6FC' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 4 },
  fact: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#F2F6FC' },
  factIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20 },
  bannerIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#E1EDFC' },
  bubbles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#E1EDFC' },
  bubbleOff: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  step: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, backgroundColor: '#EEF4FC' },
  sos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.danger, marginBottom: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.sky300, marginTop: 7 },
});
