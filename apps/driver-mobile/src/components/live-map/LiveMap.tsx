import { useEffect, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { radius } from '@ridefix/ui-tokens';
import { liveMapHtml, type MapMessage, type MapPoint } from './map-html';

// react-native-webview 14's class typings do not match React 19's JSX types; the runtime is fine.
const MapWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/** Real OpenStreetMap map (Leaflet in a WebView) with the driver's pin and the moving provider. */
export function LiveMap({
  driver,
  provider,
  height = 300,
}: {
  driver: MapPoint;
  provider: MapPoint | null;
  height?: number;
}) {
  const ref = useRef<WebView>(null);
  // Build the page once per driver location; provider moves are posted into it, not reloaded.
  const html = useMemo(() => liveMapHtml(driver), [driver.lat, driver.lng]);

  useEffect(() => {
    if (!provider) return;
    const message: MapMessage = { type: 'provider', lat: provider.lat, lng: provider.lng };
    ref.current?.postMessage(JSON.stringify(message));
  }, [provider?.lat, provider?.lng]);

  return (
    <View style={[styles.frame, { height }]}>
      <MapWebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html }}
        javaScriptEnabled
        onLoadEnd={() => {
          // The first location may arrive before the page is ready; send it again.
          if (provider) ref.current?.postMessage(JSON.stringify({ type: 'provider', ...provider }));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg + 2, overflow: 'hidden', width: '100%' },
});
