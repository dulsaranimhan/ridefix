import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as Location from 'expo-location';
import { io, type Socket } from 'socket.io-client';
import { config } from '../config';
import { getProvider } from './provider-identity';

/** How often the phone sends its location. Faster during a job so the driver's map moves smoothly. */
const ONLINE_INTERVAL_MS = 10_000;
const JOB_INTERVAL_MS = 5_000;

/** Demo mode starts here (Borella, Colombo) and drives towards the job. */
const DEMO_START = { lat: 6.9147, lng: 79.8775 };
/** Each demo tick covers this share of the remaining distance to the job. */
const DEMO_STEP = 0.2;

export interface Point {
  lat: number;
  lng: number;
}

/** The job the provider is driving to: its request and where the driver is waiting. */
export interface ActiveJob extends Point {
  requestId: string;
}

interface LocationShare {
  online: boolean;
  demoMode: boolean;
  lastSent: (Point & { at: Date }) | null;
  error: string | null;
  setOnline: (online: boolean) => void;
  setDemoMode: (demoMode: boolean) => void;
  setActiveJob: (job: ActiveJob | null) => void;
}

const LocationShareContext = createContext<LocationShare | null>(null);

interface Ack {
  ok: boolean;
  error?: string;
}

/** One demo step from `from` towards `to`. Stops moving once it is within about 20 m. */
export function stepTowards(from: Point, to: Point): Point {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  if (Math.abs(dLat) < 0.0002 && Math.abs(dLng) < 0.0002) return to;
  return { lat: from.lat + dLat * DEMO_STEP, lng: from.lng + dLng * DEMO_STEP };
}

/**
 * Sends the provider's location to Tracking Service over Socket.IO while they are online or on a
 * job. Tracking saves it (for nearby matching) and, during a job, passes it on to the driver.
 */
export function LocationShareProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [activeJob, setActiveJob] = useState<ActiveJob | null>(null);
  const [lastSent, setLastSent] = useState<LocationShare['lastSent']>(null);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const demoPosition = useRef<Point>(DEMO_START);
  const jobRef = useRef<ActiveJob | null>(null);
  jobRef.current = activeJob;

  const sharing = online || activeJob !== null;
  // Compare jobs by ID: the Active job screen sets a fresh object on every refresh.
  const jobId = activeJob?.requestId ?? null;

  const readPosition = useCallback(async (): Promise<Point & { heading?: number; speed?: number }> => {
    if (demoMode) {
      const job = jobRef.current;
      if (job) demoPosition.current = stepTowards(demoPosition.current, job);
      return demoPosition.current;
    }
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      throw new Error('Location permission is off. Allow it in Settings, or turn on Demo location.');
    }
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return {
      lat: coords.latitude,
      lng: coords.longitude,
      heading: coords.heading != null && coords.heading >= 0 ? coords.heading : undefined,
      speed: coords.speed != null && coords.speed >= 0 ? coords.speed : undefined,
    };
  }, [demoMode]);

  // Connect while sharing, disconnect when the provider goes offline with no job.
  useEffect(() => {
    if (!sharing) return;
    let cancelled = false;
    void (async () => {
      try {
        const provider = await getProvider();
        if (cancelled) return;
        // The Provider app has no auth-service token yet (M5), so it uses AUTH_TRANSITION mode.
        const socket = io(config.apiBaseUrl, {
          path: '/tracking/socket.io',
          transports: ['websocket'],
          auth: { userId: provider.id, role: 'provider' },
        });
        socket.on('connect_error', (e) => setError(`Tracking connection failed: ${e.message}`));
        socketRef.current = socket;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not start location sharing.');
      }
    })();
    return () => {
      cancelled = true;
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [sharing]);

  // Send now, then on a timer.
  useEffect(() => {
    if (!sharing) return;
    let active = true;
    const send = async () => {
      const socket = socketRef.current;
      if (!socket?.connected) return;
      try {
        const position = await readPosition();
        const ack = (await socket
          .timeout(5_000)
          .emitWithAck('location:update', { ...position, requestId: jobRef.current?.requestId })) as Ack;
        if (!active) return;
        if (!ack.ok) throw new Error(`Tracking refused the location (${ack.error ?? 'unknown'})`);
        setLastSent({ lat: position.lat, lng: position.lng, at: new Date() });
        setError(null);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not send location.');
      }
    };
    const first = setTimeout(() => void send(), 1_000);
    const timer = setInterval(() => void send(), jobId ? JOB_INTERVAL_MS : ONLINE_INTERVAL_MS);
    return () => {
      active = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [sharing, jobId, readPosition]);

  const value = useMemo<LocationShare>(
    () => ({ online, demoMode, lastSent, error, setOnline, setDemoMode, setActiveJob }),
    [online, demoMode, lastSent, error],
  );

  return <LocationShareContext.Provider value={value}>{children}</LocationShareContext.Provider>;
}

export function useLocationShare(): LocationShare {
  const value = useContext(LocationShareContext);
  if (!value) throw new Error('useLocationShare must be used inside LocationShareProvider');
  return value;
}
