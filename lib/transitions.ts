import { Animated, Easing } from 'react-native';
import type { StackCardStyleInterpolator, StackNavigationOptions } from 'expo-router/js-stack';

// Screen-to-screen motion. Every interpolator runs on the native driver (only
// transform and opacity animate), so transitions stay smooth while JS is busy.
//
// Progress runs 0 → 1 while a screen comes in, and 1 → 2 while the next screen
// covers it, so one range describes both "arriving" and "pushed back".

// Fast out, long soft settle: the screen arrives quickly and eases into place.
const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
const open = { animation: 'timing' as const, config: { duration: 560, easing: EASE_OUT } };
const close = { animation: 'timing' as const, config: { duration: 440, easing: EASE_OUT } };

// Screens get the device's own corner radius, so the rounding only shows while
// a screen is pushed back or sliding over another.
const CORNER = 44;

function stackProgress({ current, next }: Parameters<StackCardStyleInterpolator>[0]) {
  const clamp = (p: Animated.AnimatedInterpolation<number>) => p.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return next ? Animated.add(clamp(current.progress), clamp(next.progress)) : clamp(current.progress);
}

/** Depth: the new screen glides in from the right; the old one sinks back, shrinks and dims. */
const depth: StackCardStyleInterpolator = props => {
  const { inverted, layouts } = props;
  const w = layouts.screen.width;
  const p = stackProgress(props);
  return {
    cardStyle: {
      borderRadius: CORNER,
      overflow: 'hidden',
      transform: [
        { translateX: Animated.multiply(p.interpolate({ inputRange: [0, 1, 2], outputRange: [w, 0, -w * 0.18] }), inverted) },
        { scale: p.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 1, 0.9] }) },
      ],
    },
    overlayStyle: { opacity: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, 0.42] }) },
    shadowStyle: { opacity: props.current.progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35], extrapolate: 'clamp' }) },
  };
};

/** Zoom: the screen grows into place from the middle while the old one falls away. For immersive moments (triage, call). */
const zoom: StackCardStyleInterpolator = props => {
  const p = stackProgress(props);
  return {
    cardStyle: {
      borderRadius: CORNER,
      overflow: 'hidden',
      opacity: p.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0, 1, 1, 1] }),
      transform: [{ scale: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0.86, 1, 0.92] }) }],
    },
    overlayStyle: { opacity: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, 0.5] }) },
  };
};

/** Flow: onboarding steps slide part-way and crossfade, so the sequence reads as one continuous motion. */
const flow: StackCardStyleInterpolator = props => {
  const { inverted, layouts } = props;
  const w = layouts.screen.width;
  const p = stackProgress(props);
  return {
    cardStyle: {
      opacity: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 1] }),
      transform: [{ translateX: Animated.multiply(p.interpolate({ inputRange: [0, 1, 2], outputRange: [w * 0.35, 0, -w * 0.25] }), inverted) }],
    },
  };
};

/** Fade: a plain crossfade, for replacing one context with another (sign-in → home). */
const fade: StackCardStyleInterpolator = props => ({
  cardStyle: {
    opacity: props.current.progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ scale: props.current.progress.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1], extrapolate: 'clamp' }) }],
  },
});

const preset = (cardStyleInterpolator: StackCardStyleInterpolator, extra: StackNavigationOptions = {}): StackNavigationOptions => ({
  cardStyleInterpolator,
  transitionSpec: { open, close },
  gestureDirection: 'horizontal',
  cardOverlayEnabled: true,
  cardShadowEnabled: true,
  ...extra,
});

export const transitions = {
  depth: preset(depth),
  zoom: preset(zoom, { gestureEnabled: false }),
  flow: preset(flow, { cardOverlayEnabled: false, cardShadowEnabled: false }),
  fade: preset(fade, { cardOverlayEnabled: false, cardShadowEnabled: false, gestureEnabled: false }),
};

/** Tabs slide toward the tab you tapped, with a short fade and a slight settle in scale. */
export const tabTransition = {
  transitionSpec: { animation: 'timing' as const, config: { duration: 380, easing: EASE_OUT } },
  sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => ({
    sceneStyle: {
      opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
      transform: [
        { translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-56, 0, 56] }) },
        { scale: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.97, 1, 0.97] }) },
      ],
    },
  }),
};
