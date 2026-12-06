import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/space-grotesk';
import * as SplashScreen from 'expo-splash-screen';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { useCallback, useEffect, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@ridefix/ui-tokens';
import { DriverTabBar } from './src/components/parts';
import { DriverDataProvider } from './src/lib/driver-data';
import { ui } from './src/theme';
import { HomeScreen } from './src/screens/HomeScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { VehiclesScreen } from './src/screens/VehiclesScreen';

void SplashScreen.preventAutoHideAsync();

const Tab = createBottomTabNavigator();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: ui.background,
    card: ui.background,
    text: colors.text,
    border: colors.border,
  },
};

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
    <SafeAreaProvider>
      <DriverDataProvider>
        <NavigationContainer theme={theme}>
          <Tab.Navigator
            tabBar={(props) => <DriverTabBar {...props} />}
            screenOptions={{ headerShown: false }}
          >
            <Tab.Screen name="Home" component={HomeScreen} />
            <Tab.Screen name="My Vehicles" component={VehiclesScreen} />
            <Tab.Screen name="Notifications" component={NotificationsScreen} />
            <Tab.Screen name="Profile" component={ProfileScreen} />
          </Tab.Navigator>
        </NavigationContainer>
      </DriverDataProvider>
      {!splashDone && (
        <AnimatedSplash
          background={colors.primary}
          image={require('./assets/splash-icon.png')}
          rideColor={colors.onPrimary}
          fixColor={'#FFFFFF'}
          onDone={finishSplash}
        />
      )}
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
