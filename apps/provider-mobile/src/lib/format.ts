/** How long ago an ISO time was: "just now", "5 min ago", "2 h ago" or "3 d ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/** A distance with one decimal, e.g. "1.2 km". Empty when the distance is not known. */
export function formatKm(km: number | null): string {
  return km == null ? '' : `${km.toFixed(1)} km`;
}
