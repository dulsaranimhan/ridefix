import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { DEMO_PLACE, type Place } from '../lib/driver-data';
import { LiveMap } from './live-map/LiveMap';
import { PrototypeMap } from './PrototypeMap';

/**
 * A real map centred on the driver. Uses `place` once the driver has set it; before that, the
 * phone's last known position if location access is already allowed (it never asks here).
 * Shows the drawn map only while no position is known.
 */
export function HereMap({ place, height = 180 }: { place: Place; height?: number }) {
  const known = place.address !== DEMO_PLACE.address;
  const [lastKnown, setLastKnown] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (known) return;
    let active = true;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) return;
        const position =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({}));
        if (active && position) {
          setLastKnown({ lat: position.coords.latitude, lng: position.coords.longitude });
        }
      } catch {
        // No position: keep the drawn map.
      }
    })();
    return () => {
      active = false;
    };
  }, [known]);

  const point = known ? { lat: place.latitude, lng: place.longitude } : lastKnown;
  if (!point) return <PrototypeMap height={height} label="Finding your location" />;
  return <LiveMap driver={point} provider={null} height={height} />;
}
