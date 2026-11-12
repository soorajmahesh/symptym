import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import {
  colors,
  font,
  gradients,
  motion,
  radii,
  shadows,
  type,
} from "../lib/theme";
import { Icon, type IconName } from "./Icon";

const easeOut = Easing.out(Easing.cubic);

// Page backgrounds that get the blue/blush glows, so glass surfaces have color to refract.
const BACKDROPS = new Set<keyof typeof gradients>(["screen", "screenHero"]);

export function Gradient({
  name,
  style,
  children,
}: {
  name: keyof typeof gradients;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const g = gradients[name];
  const backdrop = BACKDROPS.has(name);
  return (
    <LinearGradient
      colors={g.colors}
      locations={"locations" in g ? g.locations : undefined}
      start={g.start}
      end={g.end}
      style={[style, backdrop && { overflow: "hidden" }]}
    >
      {backdrop && <Backdrop />}
      {children}
    </LinearGradient>
  );
}

function Backdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={{ position: "absolute", top: -160, left: -170 }}>
        <RadialGlow
          size={440}
          color={colors.sky300}
          stops={[
            [0, 0.32],
            [0.7, 0],
          ]}
        />
      </View>
      <View style={{ position: "absolute", top: 280, right: -190 }}>
        <RadialGlow
          size={420}
          color={colors.pink400}
          stops={[
            [0, 0.2],
            [0.7, 0],
          ]}
        />
      </View>
    </View>
  );
}

const glassOn =
  Platform.OS === "ios" &&
  isLiquidGlassAvailable() &&
  isGlassEffectAPIAvailable();

/** Liquid-glass surface (native on iOS 26+, frosted white elsewhere) with a bright hairline edge. */
export function Glass({
  children,
  style,
  tint = colors.glassTint,
  interactive,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  tint?: string;
  interactive?: boolean;
}) {
  if (glassOn) {
    return (
      // [debug] isInteractive off: testing whether interactive glass steals keyboard input from text fields.
      <GlassView
        glassEffectStyle="regular"
        tintColor={tint}
        isInteractive={false && interactive}
        colorScheme="light"
        style={[s.glassEdge, style]}
      >
        {children}
      </GlassView>
    );
  }
  return <View style={[s.glassEdge, s.glassFallback, style]}>{children}</View>;
}

/** Soft circular glow (CSS radial-gradient circle). */
export function RadialGlow({
  size,
  color,
  stops,
}: {
  size: number;
  color: string;
  stops: [number, number][];
}) {
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id="g" cx="50%" cy="50%" r="50%">
          {stops.map(([offset, opacity], i) => (
            <Stop
              key={i}
              offset={offset}
              stopColor={color}
              stopOpacity={opacity}
            />
          ))}
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#g)" />
    </Svg>
  );
}

// Inside <ReplayEntrances>, Entrance replays each time its screen gains focus (tab screens stay mounted).
const ReplayContext = createContext(false);

export function ReplayEntrances({ children }: { children: ReactNode }) {
  return <ReplayContext.Provider value>{children}</ReplayContext.Provider>;
}

/** Fades and lifts children in after index × stagger, so sections cascade in. */
export function Entrance({
  children,
  index = 0,
  baseDelay = 120,
  stagger = 70,
  offset = 18,
  scaleFrom = 1,
  style,
}: {
  children: ReactNode;
  index?: number;
  baseDelay?: number;
  stagger?: number;
  offset?: number;
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(0)).current;
  const replay = useContext(ReplayContext);
  const run = useCallback(() => {
    v.setValue(0);
    const a = Animated.timing(v, {
      toValue: 1,
      duration: motion.slow,
      delay: baseDelay + stagger * index,
      easing: easeOut,
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [v, baseDelay, stagger, index]);
  useEffect(() => (replay ? undefined : run()), [replay, run]);
  useFocusEffect(
    useCallback(() => (replay ? run() : undefined), [replay, run]),
  );
  const translateY = v.interpolate({
    inputRange: [0, 1],
    outputRange: [offset, 0],
  });
  const transform =
    scaleFrom === 1
      ? [{ translateY }]
      : [
          { translateY },
          {
            scale: v.interpolate({
              inputRange: [0, 1],
              outputRange: [scaleFrom, 1],
            }),
          },
        ];
  return (
    <Animated.View style={[style, { opacity: v, transform }]}>
      {children}
    </Animated.View>
  );
}

/** Stacks children with a gap, each cascading in a beat after the one above (list rows). */
export function Cascade({
  children,
  gap = 10,
  baseDelay = 260,
  style,
}: {
  children: ReactNode;
  gap?: number;
  baseDelay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap }, style]}>
      {Children.toArray(children).map((child, i) => (
        <Entrance
          key={isValidElement(child) && child.key != null ? child.key : i}
          index={i}
          baseDelay={baseDelay}
          stagger={55}
          offset={12}
        >
          {child}
        </Entrance>
      ))}
    </View>
  );
}

/** Scales down slightly while pressed: the shared tap feedback. */
export function PressScale({
  children,
  onPress,
  scale = 0.97,
  style,
  disabled,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  scale?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const s = useRef(new Animated.Value(1)).current;
  const dim = useRef(new Animated.Value(disabled ? 0.5 : 1)).current;
  useEffect(() => {
    Animated.timing(dim, {
      toValue: disabled ? 0.5 : 1,
      duration: motion.medium,
      easing: easeOut,
      useNativeDriver: true,
    }).start();
  }, [disabled, dim]);
  // Springs back with a little overshoot, so taps feel physical.
  const press = () =>
    Animated.timing(s, {
      toValue: scale,
      duration: motion.fast,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  const release = () =>
    Animated.spring(s, {
      toValue: 1,
      speed: 24,
      bounciness: 9,
      useNativeDriver: true,
    }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press}
      onPressOut={release}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View
        style={[style, { opacity: dim, transform: [{ scale: s }] }]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** Navy gradient CTA: 56 tall, radius 16, soft drop shadow. */
export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressScale
      onPress={onPress}
      scale={0.98}
      disabled={disabled}
      style={[shadows.primary, style]}
    >
      <Gradient name="primary" style={s.primary}>
        <View style={s.sheen} pointerEvents="none" />
        {icon && <Icon name={icon} size={20} color={colors.white} />}
        <Text style={type.button}>{label}</Text>
      </Gradient>
    </PressScale>
  );
}

/** Glass secondary button (the Home "Chat instead" style). */
export function SoftButton({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressScale onPress={onPress} scale={0.98} style={style}>
      <Glass style={s.soft} interactive>
        {icon && <Icon name={icon} color={colors.navy900} />}
        <Text style={font(16, 700, colors.navy900)}>{label}</Text>
      </Glass>
    </PressScale>
  );
}

/** White outlined button (e.g. "Take photo"). */
export function OutlineButton({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    // Outer View takes layout props like flex, which don't reach through the Pressable.
    <View style={style}>
      <PressScale onPress={onPress} scale={0.97} style={s.outline}>
        {icon && <Icon name={icon} color={colors.sky500} />}
        <Text style={font(15, 600, colors.navy900)}>{label}</Text>
      </PressScale>
    </View>
  );
}

export function BackButton({ onPress }: { onPress?: () => void }) {
  return (
    <PressScale
      onPress={onPress ?? (() => router.back())}
      scale={0.92}
      accessibilityLabel="Back"
    >
      <Glass style={s.square} interactive>
        <Icon name="back" color={colors.navy900} />
      </Glass>
    </PressScale>
  );
}

/** Glass 44px icon button (bell, close). */
export function IconButton({
  icon,
  onPress,
  label,
  children,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  children?: ReactNode;
}) {
  return (
    <PressScale onPress={onPress} scale={0.92} accessibilityLabel={label}>
      <Glass style={s.square} interactive>
        <Icon name={icon} color={colors.navy900} />
        {children}
      </Glass>
    </PressScale>
  );
}

/** "Step N of 5" over a 6px bar; the fill grows from the previous step. */
export function StepProgress({
  step,
  total = 6,
  suffix = "",
}: {
  step: number;
  total?: number;
  suffix?: string;
}) {
  const v = useRef(new Animated.Value((step - 1) / total)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: step / total,
      duration: 630,
      delay: 270,
      easing: easeOut,
      useNativeDriver: false,
    }).start();
  }, [v, step, total]);
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <Text style={type.caption}>
        Step {step} of {total}
        {suffix}
      </Text>
      <View style={s.track}>
        <Animated.View
          style={{
            width: v.interpolate({
              inputRange: [0, 1],
              outputRange: ["0%", "100%"],
            }),
            height: 6,
          }}
        >
          <Gradient name="progress" style={{ flex: 1, borderRadius: 3 }} />
        </Animated.View>
      </View>
    </View>
  );
}

export function StepHeader({
  step,
  suffix,
  trailing,
}: {
  step: number;
  suffix?: string;
  trailing?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
      <BackButton />
      <StepProgress step={step} suffix={suffix} />
      {trailing}
    </View>
  );
}

export function ScreenIntro({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={type.screenTitle}>{title}</Text>
      <Text style={type.body}>{body}</Text>
    </View>
  );
}

/** Input shell: 1px border idle; 2px navy-700 border + 4px focus ring when focused. */
export function Field({
  label,
  height = 56,
  soft,
  style,
  inputStyle,
  suffix,
  ref,
  ...input
}: Omit<TextInputProps, "style"> & {
  ref?: Ref<TextInputInstance>;
  label?: string;
  height?: number;
  soft?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps["style"];
  suffix?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(glow, {
      toValue: focused ? 1 : 0,
      duration: motion.fast,
      easing: easeOut,
      useNativeDriver: true,
    }).start();
  }, [focused, glow]);
  const box = (
    <View style={[s.ring, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          s.ringOn,
          {
            opacity: glow,
            transform: [
              {
                scale: glow.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.97, 1],
                }),
              },
            ],
          },
        ]}
      />
      {/* Plain frosted view, not native glass, so the TextInput isn't hosted inside a UIVisualEffectView.
          The shadow sits on a wrapper because the field clips its children. */}
      <View style={s.fieldShadow}>
        <View
          style={[
            s.glassEdge,
            s.glassFallback,
            s.field,
            { height },
            focused ? s.fieldOn : null,
          ]}
        >
          {soft && !focused && (
            <Gradient
              name="inputSoft"
              style={[
                StyleSheet.absoluteFill,
                { borderRadius: radii.input, opacity: 0.5 },
              ]}
            />
          )}
          <TextInput
            ref={ref}
            {...input}
            style={[
              type.input,
              { flex: 1, height: "100%", paddingHorizontal: 0 },
              inputStyle,
            ]}
            placeholderTextColor={colors.pending}
            selectionColor={colors.navy700}
            onFocus={(e) => {
              setFocused(true);
              input.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              input.onBlur?.(e);
            }}
          />
          {suffix}
        </View>
      </View>
    </View>
  );
  if (!label) return box;
  return (
    <View style={{ gap: 8 }}>
      <Text style={type.label}>{label}</Text>
      {box}
    </View>
  );
}

/** Selectable 64px row with an animated radio. */
export function OptionCard({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const v = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, {
      toValue: selected ? 1 : 0,
      useNativeDriver: false,
      speed: 18,
      bounciness: selected ? 8 : 0,
    }).start();
  }, [selected, v]);
  return (
    <PressScale onPress={onPress} scale={0.98}>
      <Glass style={[s.option, selected && s.optionOn]} interactive>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}>
          <Gradient
            name="tile"
            style={{ flex: 1, borderRadius: radii.button - 2, opacity: 0.85 }}
          />
        </Animated.View>
        <View
          style={[
            s.radio,
            selected && { borderColor: colors.navy900, borderWidth: 2 },
          ]}
        >
          <Animated.View style={[s.radioDot, { transform: [{ scale: v }] }]} />
        </View>
        <Text style={font(17, 600, selected ? colors.navy900 : colors.ink)}>
          {label}
        </Text>
      </Glass>
    </PressScale>
  );
}

/** Quick-pick symptom chip. */
export function SymptomChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <PressScale onPress={onPress} scale={0.94}>
      <Glass style={[s.chip, selected && s.chipOn]} interactive>
        {selected && (
          <Gradient
            name="tile"
            style={[StyleSheet.absoluteFill, { borderRadius: radii.pill }]}
          />
        )}
        <Text
          style={font(14, 600, selected ? colors.navy900 : colors.chipText)}
        >
          {label}
        </Text>
      </Glass>
    </PressScale>
  );
}

/** Glass panel. No drop shadow: a translucent surface can't cast one cleanly. */
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  soft?: boolean;
}) {
  return <Glass style={[s.card, style]}>{children}</Glass>;
}

export function SectionLabel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <View style={s.section}>
      <Text style={font(18, 700, colors.navy900, { letterSpacing: -0.3 })}>
        {children}
      </Text>
      {action}
    </View>
  );
}

export function Badge({
  label,
  color = colors.navy700,
  bg = "#E6F0FC",
  icon,
}: {
  label: string;
  color?: string;
  bg?: string;
  icon?: IconName;
}) {
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      {icon && <Icon name={icon} size={13} color={color} />}
      <Text style={font(12, 700, color)}>{label}</Text>
    </View>
  );
}

/** Info panel with the light-blue gradient (e.g. phone privacy note). */
export function InfoNote({
  icon = "lock",
  children,
}: {
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <Gradient name="info" style={s.info}>
      <Icon name={icon} color={colors.navy700} />
      <Text
        style={[
          font(14, 400, colors.chipText, { lineHeight: 1.5 }),
          { flex: 1 },
        ]}
      >
        {children}
      </Text>
    </Gradient>
  );
}

/**
 * Onboarding shell: background gradient, 24px sides, content that scrolls, and
 * a CTA (footer) pinned to the bottom that rides above the keyboard.
 */
export function OnboardingScaffold({
  children,
  footer,
  gap = 32,
  background = "screen",
}: {
  children: ReactNode;
  footer?: ReactNode;
  gap?: number;
  background?: keyof typeof gradients;
}) {
  const pad = useSafeAreaInsets();
  return (
    <Gradient name={background} style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <View style={{ flex: 1 }}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingTop: Math.max(pad.top + 9, 32),
                paddingBottom: gap,
                gap,
              }}
            >
              {children}
            </ScrollView>
            {footer && (
              <View
                style={{
                  paddingHorizontal: 24,
                  paddingTop: 12,
                  paddingBottom: Math.max(pad.bottom, 24),
                  gap: 16,
                }}
              >
                {footer}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Gradient>
  );
}

/** Plain screen with the app background and safe-area top padding. */
export function Screen({
  children,
  background = "screen",
  scroll = true,
  contentStyle,
}: {
  children: ReactNode;
  background?: keyof typeof gradients;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const pad = useSafeAreaInsets();
  const content = [
    {
      paddingHorizontal: 24,
      paddingTop: Math.max(pad.top + 9, 32),
      paddingBottom: 32,
    },
    contentStyle,
  ];
  return (
    <Gradient name={background} style={{ flex: 1 }}>
      {scroll ? (
        <ScrollView contentContainerStyle={content}>{children}</ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </Gradient>
  );
}

/** Title row used at the top of tab and detail screens. */
export function ScreenHeader({
  title,
  subtitle,
  back,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        marginBottom: 24,
      }}
    >
      {back && <BackButton />}
      <View style={{ flex: 1 }}>
        <Text
          style={font(back ? 22 : 28, 800, colors.navy900, {
            letterSpacing: -0.6,
          })}
        >
          {title}
        </Text>
        {subtitle && (
          <Text style={[type.caption, { marginTop: 2 }]}>{subtitle}</Text>
        )}
      </View>
      {right}
    </View>
  );
}

export const haptic = {
  tap: () =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
  select: () => Haptics.selectionAsync().catch(() => {}),
};

const s = StyleSheet.create({
  primary: {
    height: 56,
    borderRadius: radii.button,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
  },
  glassEdge: { borderWidth: 1, borderColor: colors.glassEdge },
  glassFallback: { backgroundColor: colors.glassFill },
  sheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    borderBottomColor: "transparent",
  },
  soft: {
    height: 56,
    borderRadius: radii.button,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
  },
  outline: {
    height: 56,
    borderRadius: radii.button,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  square: {
    width: 44,
    height: 44,
    borderRadius: radii.input,
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.track,
    overflow: "hidden",
  },
  ring: {
    borderRadius: radii.input + 4,
    padding: 4,
    margin: -4,
    borderWidth: 0,
  },
  ringOn: { borderRadius: radii.input + 4, backgroundColor: colors.focusRing },
  field: {
    borderRadius: radii.input,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  fieldShadow: {
    borderRadius: radii.input,
    backgroundColor: colors.white,
    ...shadows.cardSoft,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fieldOn: {
    borderWidth: 2,
    borderColor: colors.navy700,
    paddingHorizontal: 15,
  },
  option: {
    height: 64,
    borderRadius: radii.button,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 18,
    overflow: "hidden",
  },
  optionOn: {
    borderWidth: 2,
    borderColor: colors.navy700,
    paddingHorizontal: 17,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.radioIdle,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.navy900,
  },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    justifyContent: "center",
    overflow: "hidden",
  },
  chipOn: { borderWidth: 1.5, borderColor: colors.navy700 },
  card: { borderRadius: radii.card, padding: 20 },
  section: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 28,
    marginBottom: 12,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    alignSelf: "flex-start",
  },
  info: {
    flexDirection: "row",
    gap: 12,
    padding: 18,
    borderRadius: radii.card,
    alignItems: "flex-start",
  },
});
