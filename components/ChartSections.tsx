import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PatientChart } from '../lib/doctor';
import { colors, font, urgencyMeta } from '../lib/theme';
import { planSteps, severityText } from '../lib/util';
import { Badge, Card, Entrance, OutlineButton, PressScale, SectionLabel } from './ds';
import { Icon, type IconName } from './Icon';

/** The medicines the intake suggested, for the doctor to choose from. */
export function suggestedMeds(chart: PatientChart) {
  return chart.item.consult.intake?.doctorReport?.suggestedMedications ?? chart.item.consult.report?.suggestedMedications ?? [];
}

/**
 * Everything the doctor reads about one patient: urgency and routing, the
 * intake handoff, symptoms, their record, and the transcript. `controls` sits
 * right under the urgency banner (visit buttons, notes).
 */
export function ChartSections({ chart, controls }: { chart: PatientChart; controls?: ReactNode }) {
  const [showTranscript, setShowTranscript] = useState(false);
  const item = chart.item;
  const consult = item.consult;
  const intake = consult.intake;
  const d = intake?.doctorReport;
  const report = consult.report;
  const form = (intake?.form ?? {}) as any;
  const u = urgencyMeta[item.urgency ?? report?.urgency ?? 'routine'];
  const positives: string[] = d?.pertinentPositives ?? report?.symptoms.filter(x => !/^no\b/i.test(x)) ?? [];
  const negatives: string[] = d?.pertinentNegatives ?? report?.symptoms.filter(x => /^no\b/i.test(x)) ?? [];
  const causes = d?.possibleCauses ?? report?.likelyConditions.map(c => ({ ...c, why: '' })) ?? [];
  const meds = suggestedMeds(chart);
  const perspective = form.patientPerspective ?? {};
  let i = 1;

  return (
    <>
      <Entrance index={i++}>
        <View style={[s.banner, { backgroundColor: u.bg }]}>
          <Icon name={u.icon as IconName} size={22} color={u.color} />
          <View style={{ flex: 1 }}>
            <Text style={font(16, 800, u.color)}>{u.label}</Text>
            <Text style={font(13, 500, colors.slate700)}>
              {item.specialty ?? report?.specialty}
              {intake?.routing ? ` · ${intake.routing.visitType === 'in_person' ? 'In person' : 'Video'}` : ''}
            </Text>
          </View>
        </View>
        {intake?.routing?.reason ? (
          <Text style={[font(14, 500, colors.slate700, { lineHeight: 1.45 }), { marginTop: 10 }]}>{intake.routing.reason}</Text>
        ) : null}
        {intake?.routing?.inPersonReason ? (
          <Text style={[font(14, 600, colors.warn, { lineHeight: 1.45 }), { marginTop: 6 }]}>In person: {intake.routing.inPersonReason}</Text>
        ) : null}
      </Entrance>

      {controls ? (
        <Entrance index={i++} style={{ marginTop: 16 }}>
          {controls}
        </Entrance>
      ) : null}

      <Entrance index={i++}>
        <SectionLabel>Handoff</SectionLabel>
        <Card style={{ gap: 10 }}>
          <Text style={font(16, 700, colors.navy900, { lineHeight: 1.4 })}>{d?.oneLiner ?? report?.chiefComplaint ?? 'Intake not finished'}</Text>
          {d?.historyNarrative ? <Text style={font(15, 500, colors.ink, { lineHeight: 1.5 })}>{d.historyNarrative}</Text> : null}
          {report ? (
            <Text style={font(13, 600, colors.slate600)}>
              Onset {report.onset} · Severity {severityText(report.severity)}
            </Text>
          ) : null}
          {report?.patientEdited ? (
            <View style={{ gap: 4, padding: 10, borderRadius: 10, backgroundColor: '#FFF6E5' }}>
              <Text style={font(13, 700, colors.warn)}>Patient edited their answers after the intake</Text>
              <Text style={font(14, 500, colors.ink, { lineHeight: 1.4 })}>
                {report.chiefComplaint}. Started {report.onset}. Severity {severityText(report.severity)}.
                {report.symptoms.length ? ` ${report.symptoms.join(', ')}.` : ''}
              </Text>
            </View>
          ) : null}
        </Card>
      </Entrance>

      {(d?.redFlags ?? report?.redFlags ?? []).length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Red flags</SectionLabel>
          <Card style={{ gap: 8, backgroundColor: colors.dangerSoft }}>
            {(d?.redFlags ?? report?.redFlags ?? []).map(x => (
              <Bullet key={x} text={x} color={colors.danger} />
            ))}
          </Card>
        </Entrance>
      )}

      <Entrance index={i++}>
        <SectionLabel>Symptoms</SectionLabel>
        <Card style={{ gap: 14 }}>
          <Tags label="Present" items={positives} />
          <Tags label="Absent" items={negatives} muted />
        </Card>
      </Entrance>

      <Entrance index={i++}>
        <SectionLabel>Patient record</SectionLabel>
        <Card style={{ gap: 12 }}>
          <Line label="Conditions" value={chart.conditions.join(', ') || 'None recorded'} />
          <Line label="Allergies" value={chart.allergies.join(', ') || 'None recorded'} />
          <Line label="Medications" value={chart.medications.join(', ') || 'None recorded'} />
          {(d?.relevantBackground ?? []).length > 0 && <Line label="Relevant background" value={d!.relevantBackground.join('; ')} />}
          {chart.wearable ? (
            <Line
              label={`Wearable (${chart.wearable.source})`}
              value={
                [
                  chart.wearable.heart_rate != null && `HR ${chart.wearable.heart_rate}`,
                  chart.wearable.resting_heart_rate != null && `resting ${chart.wearable.resting_heart_rate}`,
                  chart.wearable.spo2 != null && `SpO₂ ${chart.wearable.spo2}%`,
                  chart.wearable.sleep_hours != null && `sleep ${chart.wearable.sleep_hours} h`,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'No readings'
              }
            />
          ) : null}
          {chart.labs.map(l => (
            <Line
              key={l.id}
              label={`Lab: ${l.name} (${l.date})`}
              value={l.highlights.map(h => `${h.label} ${h.value}${h.flag !== 'normal' ? ` (${h.flag})` : ''}`).join(', ') || l.summary}
            />
          ))}
        </Card>
      </Entrance>

      {(perspective.mainWorry || perspective.hopesFor || (perspective.questionsForDoctor ?? []).length > 0) && (
        <Entrance index={i++}>
          <SectionLabel>Patient's perspective</SectionLabel>
          <Card style={{ gap: 12 }}>
            {perspective.theyThink ? <Line label="Thinks it is" value={perspective.theyThink} /> : null}
            {perspective.mainWorry ? <Line label="Main worry" value={perspective.mainWorry} /> : null}
            {perspective.hopesFor ? <Line label="Hopes for" value={perspective.hopesFor} /> : null}
            {(perspective.questionsForDoctor ?? []).map((q: string) => (
              <Bullet key={q} text={q} />
            ))}
          </Card>
        </Entrance>
      )}

      {causes.length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Possible causes</SectionLabel>
          <Card style={{ gap: 12 }}>
            {causes.map(c => (
              <View key={c.name} style={{ gap: 4 }}>
                <View style={s.between}>
                  <Text style={[font(15, 700, colors.navy900), { flex: 1 }]}>{c.name}</Text>
                  <Badge label={c.likelihood} color={c.likelihood === 'high' ? colors.navy700 : colors.slate600} bg="#EEF4FC" />
                </View>
                {c.why ? <Text style={font(14, 500, colors.slate700, { lineHeight: 1.4 })}>{c.why}</Text> : null}
              </View>
            ))}
          </Card>
        </Entrance>
      )}

      {(d?.suggestedQuestionsForDoctor ?? []).length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Ask or examine</SectionLabel>
          <Card style={{ gap: 8 }}>
            {d!.suggestedQuestionsForDoctor.map(x => (
              <Bullet key={x} text={x} />
            ))}
          </Card>
        </Entrance>
      )}

      {(d?.suggestedWorkup ?? []).length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Suggested workup</SectionLabel>
          <Card style={{ gap: 8 }}>
            {d!.suggestedWorkup.map(x => (
              <Bullet key={x} text={x} />
            ))}
          </Card>
        </Entrance>
      )}

      {report && (
        <Entrance index={i++}>
          <SectionLabel>Suggested plan</SectionLabel>
          <Card style={{ gap: 10 }}>
            {planSteps(d?.suggestedPlan ?? report.suggestedPlan).map((x, k) => (
              <Text key={k} style={font(15, 500, colors.ink, { lineHeight: 1.45 })}>
                {k + 1}. {x}
              </Text>
            ))}
            {meds.map(m => (
              <View key={m.name} style={s.med}>
                <Icon name="pill" size={18} color={colors.navy700} />
                <Text style={[font(14, 600, colors.navy900, { lineHeight: 1.4 }), { flex: 1 }]}>
                  {m.name} {m.dose}, {m.timesPerDay}×/day for {m.durationDays} days. {m.instructions}
                </Text>
              </View>
            ))}
            <Text style={font(12, 500, colors.slate600)}>Drafted by AI from the intake. Review before acting.</Text>
          </Card>
        </Entrance>
      )}

      {(d?.gaps ?? []).length > 0 && (
        <Entrance index={i++}>
          <SectionLabel>Not covered in intake</SectionLabel>
          <Card style={{ gap: 8 }}>
            {d!.gaps.map(x => (
              <Bullet key={x} text={x} color={colors.warn} />
            ))}
          </Card>
        </Entrance>
      )}

      <Entrance index={i++}>
        <SectionLabel
          action={
            <PressScale onPress={() => setShowTranscript(v => !v)}>
              <Text style={font(15, 700, colors.navy700)}>{showTranscript ? 'Hide' : 'Show'}</Text>
            </PressScale>
          }
        >
          Transcript
        </SectionLabel>
        {showTranscript ? (
          <Card style={{ gap: 10 }}>
            {consult.messages.map(m => (
              <View key={m.id} style={{ gap: 2 }}>
                <Text style={font(12, 700, m.role === 'user' ? colors.navy700 : colors.slate600)}>{m.role === 'user' ? 'Patient' : 'Symptym'}</Text>
                <Text style={font(14, 500, colors.ink, { lineHeight: 1.4 })}>{m.text}</Text>
              </View>
            ))}
          </Card>
        ) : (
          <OutlineButton label={`Show ${consult.messages.length} messages`} icon="chat" onPress={() => setShowTranscript(true)} />
        )}
      </Entrance>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={font(13, 600, colors.slate600)}>{label}</Text>
      <Text style={font(15, 500, colors.ink, { lineHeight: 1.4 })}>{value}</Text>
    </View>
  );
}

function Bullet({ text, color = colors.sky300 }: { text: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={[font(15, 500, colors.ink, { lineHeight: 1.45 }), { flex: 1 }]}>{text}</Text>
    </View>
  );
}

function Tags({ label, items, muted }: { label: string; items: string[]; muted?: boolean }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={font(13, 600, colors.slate600)}>{label}</Text>
      <View style={s.tags}>
        {items.map(x => (
          <View key={x} style={[s.tag, muted && s.tagMuted]}>
            <Text style={font(14, 600, muted ? colors.slate600 : colors.navy900)}>{x}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#E1EDFC' },
  tagMuted: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  med: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 12, backgroundColor: '#F2F6FC' },
});
