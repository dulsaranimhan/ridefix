import { config } from '../../config';

export interface MapPoint {
  lat: number;
  lng: number;
}

/** Messages the app sends into the map page. */
export type MapMessage = { type: 'provider'; lat: number; lng: number };

/**
 * A small Leaflet + OpenStreetMap page. The driver's pin is fixed; the provider's marker moves
 * whenever the app posts `{ type: 'provider', lat, lng }` into the page (WebView on phones,
 * iframe on web).
 */
export function liveMapHtml(driver: MapPoint): string {
  const settings = JSON.stringify({
    driver,
    tileUrl: config.mapTileUrl,
    attribution: config.mapAttribution,
  });
  return `<!doctype html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map { margin: 0; height: 100%; background: #262B36; }
  .pin { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .driver { background: #FF6B3D; }
  .provider { background: #14161A; border-color: #FBBA00; width: 22px; height: 22px; }
</style>
</head><body><div id="map"></div>
<script>
  var s = ${settings};
  var map = L.map('map', { zoomControl: false, attributionControl: true })
    .setView([s.driver.lat, s.driver.lng], 15);
  L.tileLayer(s.tileUrl, { maxZoom: 19, attribution: s.attribution }).addTo(map);
  var icon = function (cls) { return L.divIcon({ className: '', html: '<div class="pin ' + cls + '"></div>', iconSize: [24, 24], iconAnchor: [12, 12] }); };
  L.marker([s.driver.lat, s.driver.lng], { icon: icon('driver') }).addTo(map).bindTooltip('You');
  var provider = null, line = null, fitted = false;

  function moveProvider(lat, lng) {
    if (!provider) {
      provider = L.marker([lat, lng], { icon: icon('provider') }).addTo(map).bindTooltip('Provider');
      line = L.polyline([[lat, lng], [s.driver.lat, s.driver.lng]], { color: '#14161A', weight: 3, dashArray: '6 8' }).addTo(map);
    } else {
      provider.setLatLng([lat, lng]);
      line.setLatLngs([[lat, lng], [s.driver.lat, s.driver.lng]]);
    }
    // Zoom to show both once; after that the driver can pan and zoom freely.
    if (!fitted) { map.fitBounds(line.getBounds(), { padding: [40, 40], maxZoom: 16 }); fitted = true; }
  }

  function onMessage(event) {
    try {
      var m = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (m && m.type === 'provider') moveProvider(m.lat, m.lng);
    } catch (e) {}
  }
  window.addEventListener('message', onMessage);
  document.addEventListener('message', onMessage); // Android WebView
</script></body></html>`;
}
