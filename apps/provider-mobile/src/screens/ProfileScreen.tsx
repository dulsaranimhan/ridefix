import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Muted, Screen } from '../components/Screen';
import { useAuth } from '../lib/auth';
import { formatLkr, stars, useProviderEarnings, useProviderRating } from '../lib/extras-api';
import { colors, fontFamily, fontSize, radius, spacing } from '@ridefix/ui-tokens';

export function ProfileScreen() {
  const { user, logout } = useAuth();
  const rating = useProviderRating(user?.id);
  const earnings = useProviderEarnings(user?.id);

  async function handleLogout() {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
          } catch (error) {
            Alert.alert(
              'Logout failed',
              error instanceof Error ? error.message : 'Please try again.',
            );
          }
        },
      },
    ]);
  }

  const initial = (user?.fullName || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <Screen title="Profile">
      <Card>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.identityText}>
            <Text style={styles.heading}>{user?.fullName || 'Provider'}</Text>
            <Muted>{user?.email}</Muted>
            {user?.createdAt ? (
              <Muted>Member since {new Date(user.createdAt).toLocaleDateString()}</Muted>
            ) : null}
          </View>
        </View>
      </Card>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {rating?.average != null ? rating.average.toFixed(1) : '–'}
          </Text>
          <Text style={styles.statStars}>
            {rating?.average != null ? stars(rating.average) : '☆☆☆☆☆'}
          </Text>
          <Muted>
            {rating
              ? rating.count === 0
                ? 'No reviews yet'
                : `${rating.count} review${rating.count === 1 ? '' : 's'}`
              : 'Loading…'}
          </Muted>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{rating ? rating.completedJobs : '–'}</Text>
          <Muted>Jobs completed</Muted>
        </View>
      </View>

      <Card>
        <Text style={styles.heading}>Earnings (cash)</Text>
        <View style={styles.earningsRow}>
          <Muted>Total</Muted>
          <Text style={styles.earningsValue}>{earnings ? formatLkr(earnings.total) : '–'}</Text>
        </View>
        <View style={styles.earningsRow}>
          <Muted>This month</Muted>
          <Text style={styles.earningsValue}>
            {earnings ? formatLkr(earnings.thisMonth) : '–'}
          </Text>
        </View>
        <View style={styles.earningsRow}>
          <Muted>Jobs</Muted>
          <Text style={styles.earningsValue}>{earnings ? earnings.count : '–'}</Text>
        </View>
      </Card>

      <Card>
        <Muted>
          Drivers see your rating on every bid you send. Ratings come from drivers after a job is
          completed.
        </Muted>
      </Card>

      <Card>
        <Pressable style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityText: { flex: 1, gap: 2 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.onPrimary, fontSize: fontSize.title, fontFamily: fontFamily.bold },
  heading: { color: colors.text, fontSize: fontSize.subtitle, fontFamily: fontFamily.bold },
  stats: { flexDirection: 'row', gap: spacing.lg },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 2,
    alignItems: 'center',
  },
  statValue: { color: colors.text, fontSize: fontSize.display, fontFamily: fontFamily.bold },
  statStars: { color: colors.primary, fontFamily: fontFamily.regular, fontSize: fontSize.body },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  earningsValue: { color: colors.text, fontSize: fontSize.body, fontFamily: fontFamily.bold },
  logoutButton: {
    borderWidth: 1.5,
    borderColor: colors.danger,
    padding: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  logoutText: { color: colors.danger, fontSize: fontSize.body, fontFamily: fontFamily.bold },
});
