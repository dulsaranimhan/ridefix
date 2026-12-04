import { createElement, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '@ridefix/ui-tokens';
import { liveMapHtml, type MapMessage, type MapPoint } from './map-html';

/** Web build: the same Leaflet page in an iframe, since react-native-webview has no web support. */
export function LiveMap({
  driver,
  provider,
  height = 300,
}: {
  driver: MapPoint;
  provider: MapPoint | null;
  height?: number;
}) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(() => liveMapHtml(driver), [driver.lat, driver.lng]);

  const post = () => {
    if (!provider) return;
    const message: MapMessage = { type: 'provider', lat: provider.lat, lng: provider.lng };
    ref.current?.contentWindow?.postMessage(JSON.stringify(message), '*');
  };

  useEffect(post, [provider?.lat, provider?.lng]);

  return (
    <View style={[styles.frame, { height }]}>
      {createElement('iframe', {
        ref,
        srcDoc: html,
        title: 'Live map',
        onLoad: post,
        style: { border: 0, width: '100%', height: '100%' },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg + 2, overflow: 'hidden', width: '100%' },
});
