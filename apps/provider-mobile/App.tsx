import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/space-grotesk';
import * as SplashScreen from 'expo-splash-screen';
import { AnimatedSplash } from './src/components/AnimatedSplash';

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors, fontFamily } from '@ridefix/ui-tokens';
import { LocationShareProvider } from './src/lib/location-share';
import { AuthProvider, useAuth } from './src/lib/auth';

import { ActiveJobScreen } from './src/screens/ActiveJobScreen';
import { JobsScreen } from './src/screens/JobsScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';

void SplashScreen.preventAutoHideAsync();

const Tab = createBottomTabNavigator();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
  },
};

const TAB_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Jobs: 'construct-outline',
  'Active job': 'navigate-outline',
  Notifications: 'notifications-outline',
  Profile: 'person-circle-outline',
};

function ProviderTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarStyle: { backgroundColor: colors.panel, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fontFamily.medium },
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={TAB_ICONS[route.name] ?? 'ellipse-outline'} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Jobs" component={JobsScreen} />
      <Tab.Screen name="Active job" component={ActiveJobScreen} />
      <Tab.Screen name="Notifications" component={NotificationsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function Root() {
  const { user, loading } = useAuth();
  const [showRegister, setShowRegister] = useState(false);

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={theme}>
        {loading ? (
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: colors.background,
            }}
          >
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : user ? (
          <LocationShareProvider key={user.id}>
            <ProviderTabs />
          </LocationShareProvider>
        ) : showRegister ? (
          <RegisterScreen onLogin={() => setShowRegister(false)} />
        ) : (
          <LoginScreen onRegister={() => setShowRegister(true)} />
        )}
      </NavigationContainer>

      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

export default function App() {
  // Keep the splash screen up until the brand font is ready, so text never jumps.
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);
  if (!fontsLoaded && !fontError) return null;

  return (
    <AuthProvider>
      <Root />
      {!splashDone && (
        <AnimatedSplash
          background={colors.background}
          image={require('./assets/splash-icon.png')}
          rideColor={colors.text}
          fixColor={colors.primary}
          onDone={finishSplash}
        />
      )}
    </AuthProvider>
  );
}
