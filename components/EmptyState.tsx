import { Text, View } from 'react-native';
import { colors, font, radii, type } from '../lib/theme';
import { Gradient } from './ds';
import { Icon, type IconName } from './Icon';

/** The design's placeholder pattern: soft tile icon, title, supporting copy. */
export function EmptyState({ icon, title, body, size = 'sm' }: { icon: IconName; title: string; body: string; size?: 'sm' | 'lg' }) {
  const big = size === 'lg';
  return (
    <View style={{ alignItems: 'center', gap: big ? 16 : 10, paddingVertical: big ? 0 : 20, paddingHorizontal: 12 }}>
      <Gradient name="tileSoft" style={{ width: big ? 72 : 56, height: big ? 72 : 56, borderRadius: radii.card, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={big ? 32 : 26} color={colors.navy700} />
      </Gradient>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Text style={font(big ? 24 : 17, 700, colors.navy900, { letterSpacing: big ? -0.5 : 0 })}>{title}</Text>
        <Text style={[big ? type.body : font(14, 400, colors.slate600, { lineHeight: 1.45 }), { textAlign: 'center' }]}>{body}</Text>
      </View>
    </View>
  );
}
