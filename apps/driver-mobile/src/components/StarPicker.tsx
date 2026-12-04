import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { spacing } from '@ridefix/ui-tokens';
import { ui } from '../theme';

/** Five tappable stars. `value` is 0 when nothing is chosen yet. */
export function StarPicker({
  value,
  onChange,
  size = 36,
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: number;
}) {
  return (
    <View
      style={styles.row}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: 5, now: value }}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          accessibilityLabel={`${star} star${star > 1 ? 's' : ''}`}
          disabled={!onChange}
          onPress={() => onChange?.(star)}
          hitSlop={6}
        >
          <MaterialCommunityIcons
            name={star <= value ? 'star' : 'star-outline'}
            size={size}
            color={star <= value ? ui.amber : ui.muted}
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
});
