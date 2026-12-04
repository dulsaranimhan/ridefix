// Driver app colours, from the RideFix brand palette (flyers and website): amber primary,
// coral accent, dark road-grey surfaces. Shared spacing and text sizes stay in @ridefix/ui-tokens.
export const ui = {
  background: '#1A1D24',
  card: '#232733',
  ink: '#FFFFFF',
  muted: '#B8BDC7',
  line: '#2F3442',
  soft: '#262B36',
  dark: '#14161A',
  darkSoft: '#2A2F3B',
  /** Amber: the brand's primary colour, for actions and highlights. */
  orange: '#FBBA00',
  /** Coral: the brand's accent, for badges and alerts. */
  orangeDeep: '#FF6B3D',
  /** Text and icons placed on amber. */
  onAccent: '#14161A',
  tint: 'rgba(251, 186, 0, 0.12)',
  amber: '#FBBA00',
  amberTint: 'rgba(251, 186, 0, 0.14)',
  green: '#34C77B',
  greenTint: 'rgba(52, 199, 123, 0.15)',
  blueTint: 'rgba(110, 155, 240, 0.15)',
  blue: '#6E9BF0',
  purpleTint: 'rgba(169, 139, 234, 0.16)',
  purple: '#A98BEA',
  red: '#FF5A4E',
  mapBase: '#262B36',
  mapWater: '#22324A',
  mapPark: '#22352C',
} as const;

/** The brand gradient, amber to coral, for the main call to action. */
export const orangeGradient = ['#FBBA00', '#FF6B3D'] as const;

/** Space Grotesk, the brand typeface. Loaded in App.tsx. */
export { fontFamily as font } from '@ridefix/ui-tokens';
