import * as Location from 'expo-location';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const LOOKUP_TIMEOUT_MS = 8_000;

interface NominatimAddress {
  road?: string;
  neighbourhood?: string;
  hamlet?: string;
  suburb?: string;
  village?: string;
  town?: string;
  city?: string;
  municipality?: string;
}

/** Each name once, in order, skipping blanks: "Main Road, Radawana South, Yakkala". */
function joinUnique(parts: (string | null | undefined)[]): string {
  const names = parts.map((part) => part?.trim()).filter((part): part is string => !!part);
  return [...new Set(names)].join(', ');
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    // OpenStreetMap asks apps to name themselves.
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'en', 'User-Agent': 'RideFix-Driver/0.1' },
    });
    if (!response.ok) throw new Error(`Lookup failed (${response.status})`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The road, area and town or city at a point, such as "Yakkala-Radawana Road, Radawana South,
 * Yakkala". No province or country. OpenStreetMap knows Sri Lankan roads and towns better than the
 * phone's own lookup, which often answers only "Sri Lanka", so the phone is the fallback.
 */
export async function placeNameAt(latitude: number, longitude: number): Promise<string> {
  try {
    const query = new URLSearchParams({
      format: 'jsonv2',
      lat: String(latitude),
      lon: String(longitude),
      zoom: '18',
      addressdetails: '1',
    });
    const result = await fetchJson<{ address?: NominatimAddress }>(`${NOMINATIM}/reverse?${query}`);
    const a = result.address ?? {};
    const name = joinUnique([
      a.road,
      a.neighbourhood ?? a.hamlet ?? a.suburb,
      a.village ?? a.town ?? a.city ?? a.municipality,
    ]);
    if (name) return name;
  } catch {
    // Offline or rate limited: try the phone's lookup below.
  }
  try {
    const [match] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (match) {
      return joinUnique([
        match.street,
        match.district ?? match.name,
        match.city ?? match.subregion,
      ]);
    }
  } catch {
    // Not available on every platform.
  }
  return '';
}

/** Finds a typed address in Sri Lanka. Returns null when nothing matches. */
export async function findPlace(
  address: string,
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const query = new URLSearchParams({
      format: 'jsonv2',
      q: address,
      countrycodes: 'lk',
      limit: '1',
    });
    const [hit] = await fetchJson<{ lat: string; lon: string }[]>(`${NOMINATIM}/search?${query}`);
    if (hit) return { latitude: Number(hit.lat), longitude: Number(hit.lon) };
  } catch {
    // Try the phone's lookup below.
  }
  try {
    const [found] = await Location.geocodeAsync(address);
    if (found) return { latitude: found.latitude, longitude: found.longitude };
  } catch {
    // Not available on every platform.
  }
  return null;
}
