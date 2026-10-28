import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Entrance, Gradient, OnboardingScaffold, OutlineButton, PrimaryButton, PressScale, ScreenIntro, StepHeader } from '../../components/ds';
import { Icon } from '../../components/Icon';
import { useStore } from '../../lib/store';
import { colors, font, radii, shadows } from '../../lib/theme';
import { analyzeLab } from '../../lib/triage';
import { uid } from '../../lib/util';

interface Upload {
  id: string;
  name: string;
  size: string;
  done: boolean;
}

export default function Labs() {
  const { addLab } = useStore();
  const [files, setFiles] = useState<Upload[]>([]);

  const add = async (images = false) => {
    const res = await DocumentPicker.getDocumentAsync({ type: images ? ['image/*'] : ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets[0]) return;
    const f = res.assets[0];
    const id = uid('up');
    const mb = (f.size ?? 0) / 1_048_576;
    setFiles(x => [...x, { id, name: f.name, size: mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round((f.size ?? 0) / 1024))} KB`, done: false }]);
    const lab = await analyzeLab({ uri: f.uri, name: f.name, mimeType: f.mimeType });
    addLab({ id: uid('lab'), ...lab });
    setFiles(x => x.map(u => (u.id === id ? { ...u, done: true } : u)));
  };

  const next = () => router.push('/onboarding/measurements');

  return (
    <OnboardingScaffold footer={<PrimaryButton label="Continue" onPress={next} />}>
      <Entrance index={0}>
        <StepHeader
          step={4}
          suffix=" · Optional"
          trailing={
            <PressScale onPress={next} accessibilityLabel="Skip">
              <Text style={font(15, 700, colors.navy700)}>Skip</Text>
            </PressScale>
          }
        />
      </Entrance>
      <Entrance index={1}>
        <ScreenIntro title="Add recent lab reports" body="Blood work, scans or prescriptions help us give more accurate guidance." />
      </Entrance>
      <Entrance index={2}>
        <UploadArea onPress={() => add()} />
      </Entrance>
      <Entrance index={3} style={{ flexDirection: 'row', gap: 12 }}>
        <OutlineButton label="Take photo" icon="camera" onPress={() => add(true)} style={{ flex: 1 }} />
        <OutlineButton label="From files" icon="folder" onPress={() => add()} style={{ flex: 1 }} />
      </Entrance>
      {files.map(f => (
        <Entrance key={f.id} baseDelay={0}>
          <FileRow file={f} />
        </Entrance>
      ))}
    </OnboardingScaffold>
  );
}

function UploadArea({ onPress }: { onPress: () => void }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);
  return (
    <PressScale onPress={onPress} scale={0.98} accessibilityLabel="Upload a file">
      <Gradient name="upload" style={s.upload}>
        <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] }}>
          <Gradient name="primary" style={[s.uploadIcon, shadows.uploadIcon]}>
            <Icon name="upload" size={26} color={colors.white} />
          </Gradient>
        </Animated.View>
        <Text style={[font(17, 700, colors.navy900), { marginTop: 18 }]}>Upload a file</Text>
        <Text style={[font(14, 400, colors.slate600), { marginTop: 8 }]}>PDF, JPG or PNG · up to 20 MB</Text>
      </Gradient>
    </PressScale>
  );
}

function FileRow({ file }: { file: Upload }) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(p, { toValue: file.done ? 1 : 0.85, duration: file.done ? 380 : 1800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [file.done, p]);
  return (
    <View style={s.file}>
      <View style={s.fileIcon}>
        <Icon name="file" size={22} color={colors.navy700} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={font(15, 600, colors.ink)} numberOfLines={1}>
          {file.name}
        </Text>
        {file.done ? (
          <Text style={font(13, 400, colors.slate600)}>{file.size} · Uploaded</Text>
        ) : (
          <View style={s.track}>
            <Animated.View style={{ width: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: 4 }}>
              <Gradient name="progress" style={{ flex: 1, borderRadius: 2 }} />
            </Animated.View>
          </View>
        )}
      </View>
      {file.done && <Icon name="check" size={22} color={colors.navy700} strokeWidth={2.4} />}
    </View>
  );
}

const s = StyleSheet.create({
  upload: { borderRadius: radii.panel, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.dashed, alignItems: 'center', paddingVertical: 32 },
  uploadIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  fileIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E1EDFC', alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.track, overflow: 'hidden', marginTop: 4 },
});
