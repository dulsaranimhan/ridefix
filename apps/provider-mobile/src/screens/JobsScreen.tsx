import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { colors, fontFamily, fontSize } from '@ridefix/ui-tokens';
import { RequestPhotos } from '../components/RequestPhotos';
import { Card, Muted, Screen } from '../components/Screen';
import { PrimaryButton } from '../components/PrimaryButton';
import { useLocationShare } from '../lib/location-share';
import {
  AVERAGE_SPEED_KMH,
  estimateTrip,
  straightLineKm,
  type TripEstimate,
} from '../lib/eta';
import { formatKm, timeAgo } from '../lib/format';
import { getProvider } from '../lib/provider-identity';
import { requestApi, type Bid, type RideRequest } from '../lib/request-api';

const REFRESH_MS = 4000;

interface Availability {
  providerId: string;
  isAvailable: boolean;
  updatedAt: string | null;
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function JobsScreen() {
  const [available, setAvailable] = useState(false);
  const [jobs, setJobs] = useState<RideRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedJob, setSelectedJob] = useState<RideRequest | null>(null);
  const [bidPrice, setBidPrice] = useState('');
  const [estimate, setEstimate] = useState<TripEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submittingBid, setSubmittingBid] = useState(false);
  const [myBids, setMyBids] = useState<Bid[]>([]);
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const share = useLocationShare();
  const { setOnline } = share;
  const here = share.lastSent;

  // The arrival time comes from the distance to the driver, not from the provider typing it.
  useEffect(() => {
    if (!selectedJob || !here) {
      setEstimate(null);
      return;
    }
    let active = true;
    setEstimating(true);
    void estimateTrip(here, {
      lat: selectedJob.locationLatitude,
      lng: selectedJob.locationLongitude,
    }).then((result) => {
      if (!active) return;
      setEstimate(result);
      setEstimating(false);
    });
    return () => {
      active = false;
    };
    // Estimate once per opened bid form, from where the provider is at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJob?.id, here === null]);

  // Online providers share their location so Matching can find them for nearby requests.
  useEffect(() => {
    setOnline(available);
  }, [available, setOnline]);

  const loadJobsAndBids = useCallback(async () => {
    const provider = await getProvider();
    const [jobResult, bidResult] = await Promise.all([
      // Only requests Matching matched to this provider (nearby when they were created).
      requestApi<{ requests: RideRequest[] }>(
        `/requests/open?providerId=${encodeURIComponent(provider.id)}`,
      ),
      requestApi<{ bids: Bid[] }>(`/bids?providerId=${encodeURIComponent(provider.id)}`),
    ]);
    setJobs(jobResult.requests);
    setMyBids(bidResult.bids);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const provider = await getProvider();
        const result = await requestApi<{ availability: Availability }>(
          `/matching/providers/${encodeURIComponent(provider.id)}/availability`,
        );
        if (active) setAvailable(result.availability.isAvailable);
      } catch (error) {
        if (active) setMessage(errorText(error, 'Could not load availability.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // New requests appear without pulling to refresh while the provider is available.
  useEffect(() => {
    if (!available) {
      setJobs([]);
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        await loadJobsAndBids();
      } catch (error) {
        if (active) setMessage(errorText(error, 'Could not load jobs.'));
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [available, loadJobsAndBids]);

  const handleRefresh = async () => {
    if (!available) return;
    setRefreshing(true);
    try {
      await loadJobsAndBids();
    } catch (error) {
      setMessage(errorText(error, 'Could not load jobs.'));
    } finally {
      setRefreshing(false);
    }
  };

  const updateAvailability = async (value: boolean) => {
    if (saving) return;
    setSaving(true);
    setMessage('');
    try {
      const provider = await getProvider();
      const result = await requestApi<{ availability: Availability }>(
        `/matching/providers/${encodeURIComponent(provider.id)}/availability`,
        { method: 'PUT', body: JSON.stringify({ isAvailable: value }) },
      );
      setAvailable(result.availability.isAvailable);
    } catch (error) {
      setMessage(errorText(error, 'Availability update failed.'));
    } finally {
      setSaving(false);
    }
  };

  const submitBid = async () => {
    if (!selectedJob) return;
    const price = Number(bidPrice);
    if (!Number.isInteger(price) || price <= 0) {
      setMessage('Enter the price in whole rupees.');
      return;
    }
    if (!estimate) {
      setMessage('Waiting for your location to work out the arrival time.');
      return;
    }
    setSubmittingBid(true);
    setMessage('');
    try {
      const provider = await getProvider();
      await requestApi<{ bid: Bid }>('/bids', {
        method: 'POST',
        body: JSON.stringify({
          requestId: selectedJob.id,
          providerId: provider.id,
          providerName: provider.name,
          priceLkr: price,
          etaMinutes: estimate.etaMinutes,
          distanceKm: Math.round(estimate.distanceKm * 100) / 100,
        }),
      });
      setSelectedJob(null);
      setBidPrice('');
      setMessage('Your bid has been sent to the driver.');
      await loadJobsAndBids();
    } catch (error) {
      setMessage(errorText(error, 'Bid submission failed.'));
    } finally {
      setSubmittingBid(false);
    }
  };

  const withdrawBid = async (bid: Bid) => {
    setMessage('');
    try {
      const provider = await getProvider();
      await requestApi<{ bid: Bid }>(`/bids/${bid.id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({ providerId: provider.id }),
      });
      await loadJobsAndBids();
    } catch (error) {
      setMessage(errorText(error, 'Could not withdraw this bid.'));
    }
  };

  return (
    <Screen title="Jobs" refreshing={refreshing} onRefresh={() => void handleRefresh()}>
      {!!message && (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      )}
      <Card dark>
        <View style={styles.row}>
          <View style={styles.availabilityInfo}>
            <Text style={styles.panelTitle}>
              {loading ? 'Loading...' : available ? 'Available for jobs' : 'Offline'}
            </Text>

            <Muted>
              {available
                ? 'You can receive service requests'
                : 'Turn on to receive service requests'}
            </Muted>
          </View>

          {loading || saving ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Switch
              value={available}
              onValueChange={(value) => void updateAvailability(value)}
              trackColor={{
                true: colors.primary,
                false: colors.textMuted,
              }}
            />
          )}
        </View>
      </Card>

      {available && (
        <Card>
          <View style={styles.row}>
            <View style={styles.availabilityInfo}>
              <Text style={styles.cardTitle}>Location sharing</Text>
              <Muted>
                {share.lastSent
                  ? `Live · updated ${share.lastSent.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Finding your location…'}
              </Muted>
              {!!share.error && <Text style={styles.shareError}>{share.error}</Text>}
            </View>
          </View>
          {__DEV__ && (
            <View style={styles.row}>
              <View style={styles.availabilityInfo}>
                <Text style={styles.cardTitle}>Demo location</Text>
                <Muted>
                  For testing: start in Borella and drive to the job instead of using GPS.
                </Muted>
              </View>
              <Switch
                value={share.demoMode}
                onValueChange={share.setDemoMode}
                trackColor={{ true: colors.primary, false: colors.textMuted }}
              />
            </View>
          )}
        </Card>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Nearby Requests</Text>
        <Text style={styles.count}>
          {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
        </Text>
      </View>

      {!available ? (
        <Card>
          <Muted>You are offline. Turn on availability to see nearby service requests.</Muted>
        </Card>
      ) : jobs.length > 0 ? (
        <View style={styles.list}>
          {jobs.map((item) => {
            const openBid = myBids.find(
              (bid) => bid.requestId === item.id && bid.status === 'Submitted',
            );
            // Straight-line distance from the provider's last shared location, when known.
            const distance = here
              ? formatKm(
                  straightLineKm(here, { lat: item.locationLatitude, lng: item.locationLongitude }),
                )
              : '';
            return (
              <Card key={item.id}>
                <View style={styles.jobHeader}>
                  <Text style={styles.jobTitle}>{item.serviceType}</Text>
                  <Text style={styles.status}>{item.status}</Text>
                </View>

                <Text style={styles.description}>{item.problemDescription}</Text>

                {!!item.vehicleDescription && <Muted>Vehicle: {item.vehicleDescription}</Muted>}
                <Muted>Location: {item.locationAddress || 'Near you'}</Muted>
                <Muted>Posted: {timeAgo(item.createdAt)}</Muted>
                {!!distance && <Muted>Distance: {distance} away</Muted>}
                <RequestPhotos requestId={item.id} size={80} />

                {openBid ? (
                  <>
                    <Text style={styles.bidStatus}>
                      Bid sent · LKR {openBid.priceLkr.toLocaleString('en-US')} ·{' '}
                      {openBid.etaMinutes} min
                    </Text>
                    <PrimaryButton title="Withdraw Bid" onPress={() => void withdrawBid(openBid)} />
                  </>
                ) : (
                  <PrimaryButton
                    title={selectedJob?.id === item.id ? 'Close bid form' : 'Place a Bid'}
                    onPress={() => {
                      setSelectedJob(selectedJob?.id === item.id ? null : item);
                      setBidPrice('');
                    }}
                  />
                )}
                {selectedJob?.id === item.id && !openBid && (
                  <View style={styles.bidForm}>
                    <Text style={styles.formTitle}>Submit Your Bid</Text>
                    <Text style={styles.inputLabel}>Your Price (LKR)</Text>
                    <TextInput
                      accessibilityLabel="Your price in LKR"
                      value={bidPrice}
                      onChangeText={setBidPrice}
                      keyboardType="number-pad"
                      placeholder="Enter your price"
                      style={styles.input}
                    />
                    <Text style={styles.inputLabel}>Estimated Arrival Time</Text>
                    {estimate ? (
                      <View style={styles.etaBox}>
                        <Text style={styles.etaValue}>{estimate.etaMinutes} min</Text>
                        <Muted>
                          {estimate.distanceKm.toFixed(1)} km
                          {estimate.basis === 'road' ? ' by road' : ' (approximate)'} at{' '}
                          {AVERAGE_SPEED_KMH} km/h average
                        </Muted>
                      </View>
                    ) : (
                      <Muted>
                        {estimating || here
                          ? 'Working out the arrival time...'
                          : 'Waiting for your location. Turn on Available for jobs.'}
                      </Muted>
                    )}
                    <PrimaryButton
                      title={submittingBid ? 'Submitting...' : 'Submit Bid'}
                      onPress={() => void submitBid()}
                      disabled={submittingBid || !estimate}
                    />
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      ) : (
        <Card>
          <Muted>
            No requests near you right now. New requests within 5 km of your location appear here.
          </Muted>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  message: { color: colors.text, fontFamily: fontFamily.regular, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  availabilityInfo: {
    flex: 1,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.body,
    fontFamily: fontFamily.medium,
  },
  shareError: { color: colors.danger, fontFamily: fontFamily.regular, fontSize: 13, marginTop: 4 },
  panelTitle: {
    color: colors.onPanel,
    fontSize: fontSize.subtitle,
    fontFamily: fontFamily.medium,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontFamily: fontFamily.medium,
  },
  count: {
    color: colors.textMuted,
    fontFamily: fontFamily.regular,
    fontSize: 12,
  },
  list: {
    paddingBottom: 20,
    gap: 10,
  },
  bidForm: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  etaBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  etaValue: { color: colors.text, fontSize: fontSize.subtitle, fontFamily: fontFamily.medium },
  formTitle: { color: colors.text, fontSize: fontSize.subtitle, fontFamily: fontFamily.medium },
  inputLabel: { color: colors.text, fontSize: 13, fontFamily: fontFamily.medium },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    backgroundColor: colors.background,
  },
  bidStatus: { color: colors.primary, fontFamily: fontFamily.medium, marginTop: 8 },
  jobHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  jobTitle: {
    color: colors.text,
    fontSize: fontSize.subtitle,
    fontFamily: fontFamily.medium,
  },
  status: {
    color: colors.primary,
    fontSize: 12,
    fontFamily: fontFamily.medium,
  },
  description: {
    color: colors.text,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    marginBottom: 10,
  },
});
