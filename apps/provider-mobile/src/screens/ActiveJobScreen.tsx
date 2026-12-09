import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Text } from 'react-native';
import { colors, fontFamily, fontSize, spacing } from '@ridefix/ui-tokens';
import { PrimaryButton } from '../components/PrimaryButton';
import { RequestPhotos } from '../components/RequestPhotos';
import { Card, Muted, Screen } from '../components/Screen';
import { getReview, stars, type Review } from '../lib/extras-api';
import { useLocationShare } from '../lib/location-share';
import { getProvider } from '../lib/provider-identity';
import { requestApi, type RideRequest, type RequestStatus } from '../lib/request-api';

/** Dialog text for the status changes that need a confirmation. Booked -> On the way needs none. */
function confirmText(status: RequestStatus): { title: string; message: string } | null {
  if (status === 'On the way') {
    return { title: 'Start work now?', message: 'The job will be marked as In progress.' };
  }
  if (status === 'In progress') {
    return { title: 'Mark this job complete?', message: 'This cannot be undone.' };
  }
  return null;
}

export function ActiveJobScreen() {
  const [job, setJob] = useState<RideRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const { setActiveJob } = useLocationShare();

  // Once the job is done, show the driver's review as soon as they leave one.
  useEffect(() => {
    setReview(null);
    if (!job || job.status !== 'Completed') return;
    let active = true;
    const load = () =>
      getReview(job.id)
        .then((result) => active && setReview(result))
        .catch(() => undefined);
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [job?.id, job?.status]);

  // While driving to or working on a job, the location goes live to that job's driver.
  useEffect(() => {
    const live = job && ['Booked', 'On the way', 'In progress'].includes(job.status);
    setActiveJob(
      live ? { requestId: job.id, lat: job.locationLatitude, lng: job.locationLongitude } : null,
    );
  }, [job, setActiveJob]);

  const loadJob = useCallback(async () => {
    try {
      const provider = await getProvider();
      const result = await requestApi<{ requests: RideRequest[] }>(
        `/requests/assigned?providerId=${encodeURIComponent(provider.id)}`,
      );
      // Newest first. An unfinished job comes before finished ones.
      setJob(
        result.requests.find((request) => request.status !== 'Completed') ??
          result.requests[0] ??
          null,
      );
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load the active job.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJob();
    const timer = setInterval(() => void loadJob(), 4000);
    return () => clearInterval(timer);
  }, [loadJob]);

  const nextStatus: Partial<Record<RequestStatus, RequestStatus>> = {
    Booked: 'On the way',
    'On the way': 'In progress',
    'In progress': 'Completed',
  };

  async function advanceJob() {
    if (!job) return;
    const status = nextStatus[job.status];
    if (!status) return;
    setUpdating(true);
    setMessage('');
    try {
      const provider = await getProvider();
      const result = await requestApi<{ request: RideRequest }>(`/requests/${job.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ providerId: provider.id, status }),
      });
      setJob(result.request);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update this job.');
    } finally {
      setUpdating(false);
    }
  }

  // Opens Google Maps with directions from the provider's position to the driver.
  function openDirections() {
    if (!job) return;
    const destination = `${job.locationLatitude},${job.locationLongitude}`;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    Linking.openURL(url).catch(() => setMessage('Could not open maps.'));
  }

  // Asks first for the changes that start or finish work. Cancel leaves the job as it is.
  function confirmAndAdvance() {
    if (!job) return;
    const text = confirmText(job.status);
    if (!text) {
      void advanceJob();
      return;
    }
    Alert.alert(text.title, text.message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', onPress: () => void advanceJob() },
    ]);
  }

  return (
    <Screen title="Active job">
      {loading && <ActivityIndicator color={colors.primary} />}
      {!loading && !job && (
        <Card>
          <Muted>Jobs appear here after a driver accepts your bid.</Muted>
        </Card>
      )}
      {job && (
        <>
          <Card dark>
            <Text style={styles.title}>{job.serviceType}</Text>
            <Text style={styles.darkBody}>
              {job.vehicleDescription || 'Vehicle details not provided'}
            </Text>
            <Text style={styles.darkBody}>{job.problemDescription}</Text>
            <Text style={styles.darkBody}>{job.locationAddress || 'Location not provided'}</Text>
          </Card>
          {['Booked', 'On the way'].includes(job.status) && (
            <PrimaryButton title="Navigate to driver" onPress={openDirections} />
          )}
          <RequestPhotos requestId={job.id} />
          <Card>
            <Text style={styles.status}>
              {job.status === 'Completed' ? 'Service completed' : job.status}
            </Text>
            {job.status === 'Completed' ? (
              <>
                <Card dark>
                  <Text style={styles.darkTitle}>Payment by cash</Text>
                  <Text style={styles.darkBody}>
                    Collect the agreed price from the driver in cash.
                  </Text>
                </Card>
                {review ? (
                  <>
                    <Text style={styles.reviewStars}>{stars(review.rating)}</Text>
                    <Muted>
                      {review.comment ? `“${review.comment}”` : 'The driver left a rating.'}
                    </Muted>
                  </>
                ) : (
                  <Muted>Waiting for the driver’s review.</Muted>
                )}
              </>
            ) : (
              <PrimaryButton
                title={
                  updating
                    ? 'Updating…'
                    : job.status === 'Booked'
                      ? 'I’m on the way'
                      : job.status === 'On the way'
                        ? 'Start work'
                        : 'Mark job complete'
                }
                onPress={confirmAndAdvance}
                disabled={updating}
              />
            )}
          </Card>
        </>
      )}
      {message ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.onPanel, fontSize: fontSize.subtitle, fontFamily: fontFamily.bold },
  darkTitle: { color: colors.onPanel, fontSize: fontSize.body, fontFamily: fontFamily.medium },
  darkBody: {
    color: colors.onPanel,
    opacity: 0.85,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
  },
  status: { color: colors.primary, fontSize: fontSize.subtitle, fontFamily: fontFamily.bold },
  reviewStars: {
    color: colors.primary,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.subtitle,
  },
  message: {
    color: colors.danger,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    marginTop: spacing.sm,
  },
});
