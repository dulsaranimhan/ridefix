// RideFix visual style, from the brand palette used on the flyers and website: dark road-grey
// surfaces, amber primary actions with dark text, coral accents, and Space Grotesk headings.
// Apps import these instead of hard-coding colours, so the look stays the same everywhere.

export const colors = {
  background: '#1A1D24',
  surface: '#232733',
  surfaceAlt: '#262B36',
  border: '#2F3442',
  text: '#FFFFFF',
  textMuted: '#B8BDC7',
  panel: '#14161A',
  onPanel: '#FFFFFF',
  primary: '#FBBA00',
  accent: '#FF6B3D',
  onPrimary: '#14161A',
  success: '#34C77B',
  danger: '#FF5A4E',
} as const;

/** Primary action gradient: amber to orange/coral. */
export const primaryGradient = [colors.primary, colors.accent] as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const fontSize = { caption: 12, body: 15, subtitle: 17, title: 22, display: 28 } as const;

export const fontWeight = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

/** Space Grotesk, the brand typeface. Mobile apps load it with @expo-google-fonts/space-grotesk. */
export const fontFamily = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  bold: 'SpaceGrotesk_700Bold',
} as const;
