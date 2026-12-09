import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, fontFamily, fontSize, spacing } from '@ridefix/ui-tokens';
import { Card, Muted, Screen } from '../components/Screen';
import { getReview, stars } from '../lib/extras-api';
import { getProvider } from '../lib/provider-identity';
import { requestApi, type Bid, type RideRequest } from '../lib/request-api';

interface Notice {
  key: string;
  at: string;
  title: string;
  body: string;
  tone: 'good' | 'bad' | 'info';
}

const REFRESH_MS = 10_000;
const MAX_REVIEWS = 10;

function place(request: RideRequest | undefined): string {
  return request?.locationAddress || 'a nearby location';
}

/** Builds the provider's activity feed from the same data the Jobs and Active job tabs use. */
async function loadNotices(): Promise<Notice[]> {
  const provider = await getProvider();
  const id = encodeURIComponent(provider.id);
  const [open, assigned, bids] = await Promise.all([
    requestApi<{ requests: RideRequest[] }>(`/requests/open?providerId=${id}`).catch(() => ({
      requests: [] as RideRequest[],
    })),
    requestApi<{ requests: RideRequest[] }>(`/requests/assigned?providerId=${id}`),
    requestApi<{ bids: Bid[] }>(`/bids?providerId=${id}`),
  ]);

  const requests = new Map<string, RideRequest>();
  for (const r of [...open.requests, ...assigned.requests]) requests.set(r.id, r);
  const notices: Notice[] = [];

  for (const r of open.requests) {
    notices.push({
      key: `new-${r.id}`,
      at: r.createdAt,
      title: `New request nearby: ${r.serviceType}`,
      body: `${place(r)}. ${r.problemDescription}`,
      tone: 'info',
    });
  }

  for (const bid of bids.bids) {
    const r = requests.get(bid.requestId);
    const what = r ? `${r.serviceType} at ${place(r)}` : 'a request';
    const price = `LKR ${bid.priceLkr.toLocaleString('en-US')}`;
    if (bid.status === 'Accepted') {
      notices.push({
        key: `bid-${bid.id}`,
        at: bid.updatedAt,
        title: 'Your bid was accepted',
        body:
          r?.status === 'Booked'
            ? `${price} for ${what}. Open Active job to start.`
            : `${price} for ${what}.`,
        tone: 'good',
      });
    } else if (bid.status === 'Rejected') {
      notices.push({
        key: `bid-${bid.id}`,
        at: bid.updatedAt,
        title: 'The driver chose another provider',
        body: `Your ${price} bid for ${what} was not picked.`,
        tone: 'bad',
      });
    } else if (bid.status === 'Expired') {
      notices.push({
        key: `bid-${bid.id}`,
        at: bid.updatedAt,
        title: 'Your bid expired',
        body: `${price} for ${what}.`,
        tone: 'bad',
      });
    }
  }

  const completed = assigned.requests.filter((r) => r.status === 'Completed');
  for (const r of completed) {
    notices.push({
      key: `done-${r.id}`,
      at: r.updatedAt,
      title: 'Job completed',
      body: `${r.serviceType} at ${place(r)}. Collect payment by cash.`,
      tone: 'good',
    });
  }
  const reviews = await Promise.all(
    completed.slice(0, MAX_REVIEWS).map((r) => getReview(r.id).catch(() => null)),
  );
  reviews.forEach((review, index) => {
    const r = completed[index];
    if (!review || !r) return;
    notices.push({
      key: `review-${r.id}`,
      at: review.createdAt,
      title: `New review ${stars(review.rating)}`,
      body: review.comment ? `“${review.comment}”` : `For ${r.serviceType} at ${place(r)}.`,
      tone: 'good',
    });
  });

  return notices.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function timeAgo(at: string): string {
  const minutes = Math.round((Date.now() - Date.parse(at)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(at).toLocaleDateString();
}

export function NotificationsScreen() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setNotices(await loadNotices());
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return (
    <Screen title="Notifications" refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      {loading && <ActivityIndicator color={colors.primary} />}
      {!loading && notices.length === 0 && !message && (
        <Card>
          <Muted>
            Nothing yet. New nearby requests, bid results, completed jobs and reviews appear here.
          </Muted>
        </Card>
      )}
      {notices.map((notice) => (
        <Card key={notice.key}>
          <View style={styles.row}>
            <View style={[styles.dot, styles[notice.tone]]} />
            <Text style={styles.title}>{notice.title}</Text>
          </View>
          <Text style={styles.body}>{notice.body}</Text>
          <Muted>{timeAgo(notice.at)}</Muted>
        </Card>
      ))}
      {message ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {message}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  good: { backgroundColor: colors.success },
  bad: { backgroundColor: colors.danger },
  info: { backgroundColor: colors.accent },
  title: { flex: 1, color: colors.text, fontSize: fontSize.body, fontFamily: fontFamily.medium },
  body: { color: colors.text, fontFamily: fontFamily.regular, fontSize: fontSize.body },
  error: { color: colors.danger, fontFamily: fontFamily.regular, fontSize: fontSize.body },
});
