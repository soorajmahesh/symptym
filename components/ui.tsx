import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '../lib/theme';

export type IconName = ComponentProps<typeof MaterialIcons>['name'];
export const Icon = MaterialIcons;

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Fades and lifts children in on mount, like a Material page transition. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

type Variant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost' | 'outline';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  large,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  large?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = variants[variant];
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number) => Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.97)}
        onPressOut={() => press(1)}
        disabled={disabled || loading}
        style={[
          styles.button,
          large && styles.buttonLarge,
          { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.5 : 1 },
          v.raised && styles.raised,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={v.fg} />
        ) : (
          <>
            {icon && <MaterialIcons name={icon} size={large ? 28 : 20} color={v.fg} />}
            <Text style={[styles.buttonText, large && styles.buttonTextLarge, { color: v.fg }]}>{title}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const variants: Record<Variant, { bg: string; fg: string; border: string; raised?: boolean }> = {
  primary: { bg: colors.primary, fg: '#fff', border: colors.primary, raised: true },
  success: { bg: colors.secondary, fg: '#fff', border: colors.secondary, raised: true },
  secondary: { bg: colors.card, fg: colors.primary, border: colors.borderStrong },
  outline: { bg: 'transparent', fg: colors.primary, border: colors.primary },
  danger: { bg: colors.danger, fg: '#fff', border: colors.danger, raised: true },
  ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
};

export function Chip({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, { backgroundColor: color + '1A', borderColor: color + '4D', opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon && <MaterialIcons name={icon} size={13} color={color} />}
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {action}
    </View>
  );
}

export function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.empty}>
      <MaterialIcons name={icon} size={28} color={colors.subtle} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

/** The MVP's grey "HIPAA privacy" note box. */
export function Notice({ icon = 'verified-user', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <View style={styles.notice}>
      <MaterialIcons name={icon} size={20} color={colors.blueGrey} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  raised: { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
  },
  buttonLarge: { paddingVertical: 20, borderRadius: radius.md, gap: 10 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  buttonTextLarge: { fontSize: 19, fontWeight: '800' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '600' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  empty: { alignItems: 'center', padding: 20, gap: 8 },
  emptyText: { color: colors.subtle, textAlign: 'center' },
  notice: { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: '#FAFAFA', borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  noticeText: { flex: 1, fontSize: 11, color: colors.subtle, lineHeight: 15 },
  h1: { fontSize: 26, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  muted: { fontSize: 14, color: colors.subtle, lineHeight: 20 },
  label: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
});
