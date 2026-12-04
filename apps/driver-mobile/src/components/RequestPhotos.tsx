import { Image, ScrollView, StyleSheet } from 'react-native';
import { radius, spacing } from '@ridefix/ui-tokens';
import { photoSource, type RequestPhoto } from '../lib/extras-api';

/** A row of a request's photos, as the driver took them. */
export function RequestPhotos({
  requestId,
  photos,
  size = 110,
}: {
  requestId: string;
  photos: RequestPhoto[];
  size?: number;
}) {
  if (photos.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {photos.map((photo) => (
        <Image
          key={photo.id}
          accessibilityLabel="Photo of the problem"
          source={photoSource(requestId, photo.id)}
          style={[styles.photo, { width: size, height: size }]}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  photo: { borderRadius: radius.md, backgroundColor: '#262B36' },
});
