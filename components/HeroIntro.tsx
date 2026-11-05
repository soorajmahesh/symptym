import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewInstance } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { colors, font } from '../lib/theme';
import { Gradient, RadialGlow } from './ds';

/**
 * First-launch hero intro. A heartbeat line draws across the screen, the beat
 * sends out a ripple, then the line gives way to the Symptym wordmark, which
 * sits exactly where the welcome screen's wordmark lands so the handoff reads
 * as one motion. Shown once per install (flag in AsyncStorage); tap to skip.
 */

const SEEN_KEY = 'symptym:introSeen';
const WORD = 'Symptym';
const AnimatedPath = Animated.createAnimatedComponent(Path);
const easeOut = Easing.out(Easing.cubic);

// `revealed` flips when the intro hands off, so the welcome screen mounts its
// content then. `played` says the intro ran this launch: the welcome screen then
// shows its wordmark still (no entrance) and reports where it sits, so the
// intro's wordmark can glide onto it before the overlay fades.
type IntroState = { revealed: boolean; played: boolean; reportWordmarkY: (y: number) => void };
const IntroContext = createContext<IntroState>({ revealed: true, played: false, reportWordmarkY: () => {} });
export const useIntro = () => useContext(IntroContext);

type Phase = 'checking' | 'playing' | 'revealing' | 'done';

export function IntroGate({ skip, children }: { skip: boolean; children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(skip ? 'done' : 'checking');
  const [played, setPlayed] = useState(false);
  const [targetY, setTargetY] = useState<number | null>(null);

  useEffect(() => {
    if (skip) return;
    let live = true;
    AsyncStorage.getItem(SEEN_KEY)
      .then(v => {
        if (!live) return;
        setPhase(v ? 'done' : 'playing');
        setPlayed(!v);
      })
      .catch(() => live && setPhase('done'));
    return () => {
      live = false;
    };
  }, [skip]);

  const revealed = phase === 'revealing' || phase === 'done';
  const ctx = useMemo(() => ({ revealed, played, reportWordmarkY: setTargetY }), [revealed, played]);
  return (
    <IntroContext.Provider value={ctx}>
      {children}
      {phase === 'checking' && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.white }]} />}
      {(phase === 'playing' || phase === 'revealing') && (
        <HeroIntro
          targetY={phase === 'revealing' ? targetY : null}
          onReveal={() => {
            AsyncStorage.setItem(SEEN_KEY, '1').catch(() => {});
            setPhase('revealing');
          }}
          onDone={() => setPhase('done')}
        />
      )}
    </IntroContext.Provider>
  );
}

function HeroIntro({ targetY, onReveal, onDone }: { targetY: number | null; onReveal: () => void; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const bg = useRef(new Animated.Value(0)).current; // white → welcome gradient
  const draw = useRef(new Animated.Value(0)).current; // heartbeat stroke progress
  const beat = useRef(new Animated.Value(0)).current; // ripple at the spike
  const lineOut = useRef(new Animated.Value(0)).current; // line fades + collapses
  const letters = useRef(WORD.split('').map(() => new Animated.Value(0))).current;
  const tagline = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current; // overlay opacity
  const shift = useRef(new Animated.Value(0)).current; // wordmark glide onto the welcome screen's
  const wordRef = useRef<ViewInstance>(null);
  const fadingRef = useRef(false);
  const finished = useRef(false);
  const revealedRef = useRef(false);

  // Heartbeat path across the full width, spike centred on screen.
  const H = 140;
  const mid = H / 2;
  const cx = width / 2;
  const d = [
    `M 0 ${mid}`,
    `L ${cx - 90} ${mid}`,
    `Q ${cx - 78} ${mid - 14} ${cx - 66} ${mid}`, // P wave
    `L ${cx - 30} ${mid}`,
    `L ${cx - 20} ${mid + 12}`, // Q
    `L ${cx} ${mid - 58}`, // R spike
    `L ${cx + 14} ${mid + 30}`, // S
    `L ${cx + 26} ${mid}`,
    `L ${cx + 56} ${mid}`,
    `Q ${cx + 76} ${mid - 20} ${cx + 96} ${mid}`, // T wave
    `L ${width} ${mid}`,
  ].join(' ');
  const LEN = width + 260; // generous upper bound on the path length

  const reveal = () => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onReveal(); // mounts the welcome content, which reports its wordmark position
  };

  const fadeOut = (dy: number) => {
    if (fadingRef.current) return;
    fadingRef.current = true;
    Animated.sequence([
      Animated.timing(shift, { toValue: dy, duration: dy ? 420 : 0, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(out, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start(() => onDone());
  };

  // Once the welcome wordmark reports in, glide ours onto it, then fade away.
  useEffect(() => {
    if (targetY == null) return;
    wordRef.current?.measureInWindow((_x, y) => fadeOut(Number.isFinite(y) ? targetY - y : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetY]);

  // Fallback if the screen underneath never reports (e.g. a deep link elsewhere).
  useEffect(() => {
    if (!revealedRef.current) return;
    const t = setTimeout(() => fadeOut(0), 700);
    return () => clearTimeout(t);
  });

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    const thump = (style: Haptics.ImpactFeedbackStyle) => Haptics.impactAsync(style).catch(() => {});

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => {
        if (cancelled) return;
        if (reduce) {
          // No drawing or ripples: just show the wordmark, then hand off.
          bg.setValue(1);
          letters.forEach(l => l.setValue(1));
          tagline.setValue(1);
          lineOut.setValue(1);
          setTimeout(() => !cancelled && reveal(), 900);
          return;
        }

        const seq = Animated.sequence([
          Animated.timing(bg, { toValue: 1, duration: 420, easing: easeOut, useNativeDriver: true }),
          Animated.timing(draw, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
          Animated.parallel([
            Animated.timing(beat, { toValue: 1, duration: 900, easing: easeOut, useNativeDriver: true }),
            Animated.sequence([
              Animated.delay(250),
              Animated.timing(lineOut, { toValue: 1, duration: 450, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
            ]),
            Animated.stagger(
              55,
              letters.map(l =>
                Animated.timing(l, { toValue: 1, duration: 520, delay: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
              ),
            ),
            Animated.timing(tagline, { toValue: 1, duration: 500, delay: 900, easing: easeOut, useNativeDriver: true }),
          ]),
          Animated.delay(650),
        ]);
        seq.start(({ finished: ok }) => {
          if (ok && !cancelled) reveal();
        });

        // Heartbeat haptic (lub-dub) as the stroke hits the spike.
        const spikeAt = 420 + 1100 * 0.5;
        const t1 = setTimeout(() => thump(Haptics.ImpactFeedbackStyle.Medium), spikeAt);
        const t2 = setTimeout(() => thump(Haptics.ImpactFeedbackStyle.Light), spikeAt + 140);
        cleanup = () => {
          seq.stop();
          clearTimeout(t1);
          clearTimeout(t2);
        };
      });

    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    if (finished.current) return;
    finished.current = true;
    reveal();
  };

  // Wordmark sits where the welcome screen's lands (centre, nudged up by its 72px bottom pad).
  const lineTop = height / 2 - 36 - H / 2 - 30;
  const ripple = (scaleTo: number, opacity: number) => ({
    opacity: beat.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, opacity, 0] }),
    transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.2, scaleTo] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: out, backgroundColor: colors.white }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityRole="button" accessibilityLabel="Skip intro">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: bg }]}>
          <Gradient name="welcome" style={StyleSheet.absoluteFill}>
            <View style={[s.blob, { top: -120, left: -140 }]}>
              <RadialGlow
                size={460}
                color="#78AAEB"
                stops={[
                  [0, 0.45],
                  [0.7, 0],
                ]}
              />
            </View>
            <View style={[s.blob, { top: 200, right: -170 }]}>
              <RadialGlow
                size={380}
                color="#24497F"
                stops={[
                  [0, 0.18],
                  [0.7, 0],
                ]}
              />
            </View>
            <View style={[s.blob, { bottom: 60, left: -150 }]}>
              <RadialGlow
                size={360}
                color={colors.pink400}
                stops={[
                  [0, 0.28],
                  [0.7, 0],
                ]}
              />
            </View>
          </Gradient>
        </Animated.View>

        {/* Beat ripples, centred on the spike. */}
        <View style={[s.center, { top: lineTop + 12 - 120, left: width / 2 - 120 }]} pointerEvents="none">
          <Animated.View style={[s.ring, { borderColor: colors.sky300 }, ripple(2.2, 0.9)]} />
          <Animated.View style={[StyleSheet.absoluteFill, ripple(1.6, 1)]}>
            <RadialGlow
              size={240}
              color={colors.pink400}
              stops={[
                [0, 0.5],
                [0.7, 0],
              ]}
            />
          </Animated.View>
        </View>

        {/* Heartbeat line. */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: lineTop,
            left: 0,
            opacity: lineOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ scaleY: lineOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0.1] }) }],
          }}
        >
          <Svg width={width} height={H}>
            <Defs>
              <SvgGradient id="ecg" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colors.pink200} />
                <Stop offset="0.45" stopColor={colors.sky500} />
                <Stop offset="1" stopColor={colors.navy900} />
              </SvgGradient>
            </Defs>
            <AnimatedPath
              d={d}
              stroke="url(#ecg)"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              strokeDasharray={`${LEN} ${LEN}`}
              strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [LEN, 0] })}
            />
          </Svg>
        </Animated.View>

        {/* Wordmark + tagline, matching the welcome screen's layout. */}
        <Animated.View style={[s.wordWrap, { transform: [{ translateY: shift }] }]} pointerEvents="none">
          <View ref={wordRef} style={{ flexDirection: 'row' }}>
            {WORD.split('').map((ch, i) => (
              <Animated.Text
                key={i}
                style={[
                  font(40, 800, colors.navy900, { letterSpacing: -1 }),
                  {
                    opacity: letters[i],
                    transform: [
                      { translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) },
                      { scale: letters[i].interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                    ],
                  },
                ]}
              >
                {ch}
              </Animated.Text>
            ))}
          </View>
          <Animated.View
            style={{
              opacity: tagline,
              transform: [{ translateY: tagline.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            }}
          >
            <Text style={[font(17, 400, colors.slate600, { lineHeight: 1.5 }), { textAlign: 'center' }]}>
              The Health Clinic On Your Phone
            </Text>
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  blob: { position: 'absolute' },
  center: { position: 'absolute', width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2 },
  wordWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingBottom: 72,
  },
});
