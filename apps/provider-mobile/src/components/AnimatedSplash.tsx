import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  type ImageSourcePropType,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { fontFamily } from '@ridefix/ui-tokens';

interface Props {
  /** Same colour as the native splash screen, so the hand-over is invisible. */
  background: string;
  /** Same image as the native splash screen. */
  image: ImageSourcePropType;
  /** Colours of the RIDE and FIX halves of the wordmark. */
  rideColor: string;
  fixColor: string;
  onDone: () => void;
}

/**
 * Plays after the native splash screen hides: the mark pulses, the wordmark slides in, then the
 * mark drives off to the right and the screen fades into the app.
 */
export function AnimatedSplash({ background, image, rideColor, fixColor, onDone }: Props) {
  const { width } = useWindowDimensions();
  const pulse = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const drive = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.back(2)),
          useNativeDriver: true,
        }),
        Animated.timing(word, {
          toValue: 1,
          duration: 420,
          delay: 120,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(380),
      Animated.parallel([
        Animated.timing(drive, {
          toValue: 1,
          duration: 420,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(fade, {
          toValue: 0,
          duration: 380,
          delay: 200,
          useNativeDriver: true,
        }),
      ]),
    ]);
    animation.start(() => onDone());
    return () => animation.stop();
  }, [pulse, word, drive, fade, onDone]);

  const markStyle = {
    transform: [
      // A small wind-up backwards, then off the right edge of the screen.
      {
        translateX: drive.interpolate({
          inputRange: [0, 0.25, 1],
          outputRange: [0, -14, width],
        }),
      },
      { scale: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.1, 1] }) },
    ],
  };
  const wordStyle = {
    opacity: Animated.multiply(
      word,
      drive.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }),
    ),
    transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  };

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: background, opacity: fade }]}
    >
      <Animated.View style={markStyle}>
        <Image source={image} style={styles.mark} />
      </Animated.View>
      <View style={styles.wordSlot}>
        <Animated.Text style={[styles.word, { color: rideColor }, wordStyle]}>
          RIDE<Text style={{ color: fixColor }}>FIX</Text>
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Centred exactly like the native splash (200pt image in the middle of the screen).
  wrap: { alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  mark: { width: 200, height: 200 },
  // Sits under the mark without moving it off-centre.
  wordSlot: { position: 'absolute', top: '50%', marginTop: 96, alignSelf: 'center' },
  word: { fontFamily: fontFamily.bold, fontSize: 30, letterSpacing: -0.5 },
});
