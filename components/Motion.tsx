import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, font } from '../lib/theme';
import { Gradient } from './ds';
import { Icon, type IconName } from './Icon';

// Showpiece motion: the portal between screens, particle bursts, radar rings,
// a self-drawing check and the queue countdown. All built on Animated + SVG.

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const EASE_IN_OUT = Easing.bezier(0.7, 0, 0.2, 1);

// ---------------------------------------------------------------------------
// Portal: a gradient circle bursts out of the tapped element, fills the
// screen, the next screen is pushed underneath, then the circle dissolves.
// ---------------------------------------------------------------------------

type Point = { x: number; y: number };
type Launch = (from: Point, go: () => void, icon?: IconName) => void;
const PortalContext = createContext<Launch>((_, go) => go());

export function PortalProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const [at, setAt] = useState<(Point & { icon?: IconName }) | null>(null);
  const grow = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);

  const launch = useCallback<Launch>(
    (from, go, icon) => {
      if (busy.current) return;
      busy.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      grow.setValue(0);
      fade.setValue(1);
      ripple.setValue(0);
      setAt({ ...from, icon });
      Animated.parallel([
        Animated.timing(ripple, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(grow, { toValue: 1, duration: 560, easing: EASE_IN_OUT, useNativeDriver: true }),
      ]).start(() => {
        go();
        // Give the new screen a frame to mount, then dissolve the portal over it.
        setTimeout(() => {
          Animated.timing(fade, { toValue: 0, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
            setAt(null);
            busy.current = false;
          });
        }, 120);
      });
    },
    [grow, fade, ripple],
  );

  // Big enough to cover the screen from any starting point.
  const R = Math.hypot(width, height);
  return (
    <PortalContext.Provider value={launch}>
      {children}
      {at && (
        <View style={StyleSheet.absoluteFill} pointerEvents="auto">
          {[0, 1, 2].map(k => (
            <Animated.View
              key={k}
              pointerEvents="none"
              style={[
                s.ripple,
                {
                  left: at.x - 60,
                  top: at.y - 60,
                  opacity: Animated.multiply(fade, ripple.interpolate({ inputRange: [0, 0.2 + k * 0.15, 1], outputRange: [0, 0.7, 0] })),
                  transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.4, 3 + k * 1.6] }) }],
                },
              ]}
            />
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              left: at.x - R,
              top: at.y - R,
              width: R * 2,
              height: R * 2,
              borderRadius: R,
              overflow: 'hidden',
              opacity: fade,
              transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.01, 1] }) }],
            }}
          >
            <Gradient name="primary" style={{ flex: 1 }} />
          </Animated.View>
          {at.icon && (
            <Animated.View
              pointerEvents="none"
              style={[
                s.portalIcon,
                {
                  left: width / 2 - 44,
                  top: height / 2 - 44,
                  opacity: Animated.multiply(fade, grow.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] })),
                  transform: [
                    { scale: Animated.add(grow.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 0.4, 1] }), fade.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] })) },
                  ],
                },
              ]}
            >
              <Icon name={at.icon} size={38} color={colors.white} />
            </Animated.View>
          )}
        </View>
      )}
    </PortalContext.Provider>
  );
}

/** Returns a function that opens the next screen through a portal from `ref`'s center. */
export function usePortal(ref: RefObject<ViewInstance | null>) {
  const launch = useContext(PortalContext);
  return useCallback(
    (go: () => void, icon?: IconName) => {
      const node = ref.current;
      if (!node) return go();
      node.measureInWindow((x, y, w, h) => launch({ x: x + w / 2, y: y + h / 2 }, go, icon));
    },
    [launch, ref],
  );
}

// ---------------------------------------------------------------------------
// Burst: particles fly out from the center. Bump `trigger` to fire it.
// ---------------------------------------------------------------------------

const BURST_COLORS = [colors.sky500, colors.navy700, colors.pink200, colors.sky300, colors.ok];

export function Burst({ trigger, count = 16, distance = 110 }: { trigger: number; count?: number; distance?: number }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!trigger) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [trigger, v]);
  if (!trigger) return null;
  return (
    <View pointerEvents="none" style={s.center}>
      {Array.from({ length: count }, (_, k) => {
        const angle = (k / count) * Math.PI * 2 + (k % 2) * 0.2;
        const d = distance * (0.7 + ((k * 37) % 10) / 25);
        const size = 6 + (k % 3) * 3;
        return (
          <Animated.View
            key={k}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              borderRadius: k % 4 === 0 ? 2 : size / 2,
              backgroundColor: BURST_COLORS[k % BURST_COLORS.length],
              opacity: v.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * d] }) },
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * d + 18] }) },
                { scale: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.2, 0.4] }) },
                { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(k % 2 ? 1 : -1) * 220}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// PulseRings: radar rings that keep radiating out from behind a child.
// ---------------------------------------------------------------------------

export function PulseRings({ active, size, color = colors.sky500, children }: { active: boolean; size: number; color?: string; children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      v.setValue(0);
    };
  }, [active, v]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {active &&
        [0, 1, 2].map(k => {
          // Each ring is a third of a cycle behind the last.
          const p = Animated.modulo(Animated.add(v, k / 3), 1);
          return (
            <Animated.View
              key={k}
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: 2,
                borderColor: color,
                opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
              }}
            />
          );
        })}
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// DrawCheck: a ring that draws itself, then the check strokes in, with a pop.
// ---------------------------------------------------------------------------

export function DrawCheck({ size = 72, color = colors.ok }: { size?: number; color?: string }) {
  const ring = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(ring, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.parallel([
        Animated.timing(tick, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.spring(pop, { toValue: 1, speed: 10, bounciness: 14, useNativeDriver: false }),
      ]),
    ]).start();
  }, [ring, tick, pop]);
  const r = size / 2 - 4;
  const C = 2 * Math.PI * r;
  const TICK = size * 0.62; // roughly the check path's length
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={colors.okSoft} />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C}`}
          strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [C, 0] })}
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
        <AnimatedPath
          d={`M ${size * 0.3} ${size * 0.52} L ${size * 0.45} ${size * 0.66} L ${size * 0.71} ${size * 0.38}`}
          stroke={color}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${TICK}`}
          strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [TICK, 0] })}
        />
      </Svg>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Countdown: a ring that drains while the estimated wait ticks down.
// ---------------------------------------------------------------------------

export function Countdown({ minutes, size = 168 }: { minutes: number; size?: number }) {
  const total = Math.max(1, minutes) * 60;
  const [deadline, setDeadline] = useState(() => Date.now() + total * 1000);
  const [now, setNow] = useState(() => Date.now());
  const enter = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(1)).current;

  // A new estimate from the server resets the clock.
  useEffect(() => setDeadline(Date.now() + total * 1000), [total]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, speed: 8, bounciness: 12, useNativeDriver: true }).start();
  }, [enter]);

  const left = Math.max(0, Math.round((deadline - now) / 1000));
  // A small heartbeat on every tick.
  useEffect(() => {
    beat.setValue(1.04);
    Animated.timing(beat, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [left, beat]);

  const r = size / 2 - 8;
  const C = 2 * Math.PI * r;
  const frac = left / total;
  return (
    <Animated.View style={{ alignItems: 'center', opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
      <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ scale: beat }] }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E1EDFC" strokeWidth={10} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={colors.navy700}
            strokeWidth={10}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${C}`}
            strokeDashoffset={C * (1 - frac)}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>
        {left > 0 ? (
          <>
            <Text style={font(38, 800, colors.navy900, { letterSpacing: 0.5 })}>
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </Text>
            <Text style={font(13, 600, colors.slate600)}>estimated wait</Text>
          </>
        ) : (
          <Text style={[font(17, 800, colors.navy900), { textAlign: 'center' }]}>Any moment{'\n'}now</Text>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  ripple: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2, borderColor: colors.sky300 },
  portalIcon: { position: 'absolute', width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
