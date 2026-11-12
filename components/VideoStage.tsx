import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { useVideoCall, CallState } from '../lib/videoCall';
import { colors, font } from '../lib/theme';
import { initials } from '../lib/util';
import { PressScale } from './ds';
import { Icon, type IconName } from './Icon';

type Call = ReturnType<typeof useVideoCall>;

const STATUS: Record<CallState, string> = {
  starting: 'Starting camera…',
  waiting: 'Waiting to connect…',
  connecting: 'Connecting…',
  connected: '',
  reconnecting: 'Reconnecting…',
  ended: 'Call ended',
  failed: "Couldn't connect. Check your connection.",
};

/**
 * The video area of a call: the other person full size, your own camera in a
 * corner, and mute / camera / hang-up controls. Used full screen by the
 * patient and in the top half of the doctor's screen.
 */
export function VideoStage({
  call,
  peerName,
  peerPhoto,
  waitingText,
  elapsed,
  onHangUp,
  compact,
  style,
}: {
  call: Call;
  peerName: string;
  peerPhoto?: string | null;
  waitingText: string; // shown until the other person joins
  elapsed: string;
  onHangUp: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const showRemote = call.state === 'connected' && call.remote && call.remote.getVideoTracks().length > 0 && call.peerCameraOn;
  const status = call.state === 'waiting' ? waitingText : STATUS[call.state];
  const avatar = compact ? 88 : 132;
  const pad = useSafeAreaInsets();

  return (
    <LinearGradient colors={['#1C3A6B', '#102142']} style={[{ overflow: 'hidden' }, style]}>
      {showRemote ? (
        <RTCView streamURL={call.remote!.toURL()} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : (
        <View style={s.center}>
          {peerPhoto ? (
            <Image source={{ uri: peerPhoto }} style={{ width: avatar, height: avatar, borderRadius: avatar / 2 }} />
          ) : (
            <LinearGradient colors={['#3E6CAB', '#1F4F96']} style={[s.avatar, { width: avatar, height: avatar, borderRadius: avatar / 2 }]}>
              <Text style={font(compact ? 32 : 46, 800, colors.white)}>{initials(peerName)}</Text>
            </LinearGradient>
          )}
          <Text style={[font(compact ? 18 : 22, 700, colors.white), { marginTop: 14 }]}>{peerName}</Text>
          <Text style={[font(14, 500, '#A9C6EC'), { textAlign: 'center', paddingHorizontal: 24 }]}>
            {status || (call.peerCameraOn ? 'Connected' : 'Camera is off')}
          </Text>
        </View>
      )}

      {call.state === 'connected' && (
        <View style={[s.timer, compact ? { top: 12, left: 12 } : { bottom: pad.bottom + 124, alignSelf: 'center' }]}>
          <View style={s.live} />
          <Text style={font(13, 700, colors.white)}>{elapsed}</Text>
        </View>
      )}

      <View style={[s.self, compact ? { top: 12, width: 84, height: 120 } : { top: pad.top + 56 }]}>
        {call.local && call.cameraOn ? (
          <RTCView streamURL={call.local.toURL()} style={{ flex: 1 }} objectFit="cover" mirror zOrder={1} />
        ) : (
          <View style={s.selfOff}>
            <Icon name="videoOff" size={20} color={colors.white} />
            {!call.hasCamera && <Text style={[font(10, 600, colors.white), { textAlign: 'center' }]}>No camera</Text>}
          </View>
        )}
      </View>

      <View style={[s.controls, compact ? { bottom: 14, gap: 16 } : { bottom: pad.bottom + 32 }]}>
        <Ctrl icon={call.muted ? 'micOff' : 'mic'} on={call.muted} label={call.muted ? 'Unmute' : 'Mute'} onPress={call.toggleMute} small={compact} />
        <Ctrl
          icon={call.cameraOn ? 'video' : 'videoOff'}
          on={!call.cameraOn}
          label={call.cameraOn ? 'Turn camera off' : 'Turn camera on'}
          onPress={call.toggleCamera}
          small={compact}
          disabled={!call.hasCamera}
        />
        <PressScale onPress={onHangUp} scale={0.9} accessibilityLabel="Leave call" style={[s.ctrl, compact && s.ctrlSmall, { backgroundColor: colors.danger }]}>
          <Icon name="phoneOff" size={compact ? 22 : 26} color={colors.white} />
        </PressScale>
      </View>
    </LinearGradient>
  );
}

function Ctrl({ icon, on, label, onPress, small, disabled }: { icon: IconName; on: boolean; label: string; onPress: () => void; small?: boolean; disabled?: boolean }) {
  return (
    <PressScale
      onPress={disabled ? () => {} : onPress}
      scale={0.9}
      accessibilityLabel={label}
      style={[s.ctrl, small && s.ctrlSmall, { backgroundColor: on ? colors.white : 'rgba(255,255,255,0.16)', opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon name={icon} size={small ? 20 : 24} color={on ? colors.navy900 : colors.white} />
    </PressScale>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingBottom: 40 },
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  timer: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.35)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A5F' },
  self: { position: 'absolute', right: 16, width: 104, height: 150, borderRadius: 18, overflow: 'hidden', backgroundColor: '#24497F', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  selfOff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  controls: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 22 },
  ctrl: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  ctrlSmall: { width: 50, height: 50, borderRadius: 25 },
});
