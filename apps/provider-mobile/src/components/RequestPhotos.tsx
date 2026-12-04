import { Image, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, fontFamily, fontSize, radius, spacing } from '@ridefix/ui-tokens';
import { photoSource, useRequestPhotos } from '../lib/extras-api';

/** The photos a driver added to a request. Shows nothing when there are none. */
export function RequestPhotos({ requestId, size = 96 }: { requestId: string; size?: number }) {
  const photos = useRequestPhotos(requestId);
  if (photos.length === 0) return null;
  return (
    <>
      <Text style={styles.label}>Driver’s photos</Text>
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
    </>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textMuted, fontFamily: fontFamily.regular, fontSize: fontSize.caption },
  row: { gap: spacing.sm },
  photo: { borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
});
