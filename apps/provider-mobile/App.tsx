
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@ridefix/ui-tokens';
import { LocationShareProvider } from './src/lib/location-share';
import { AuthProvider, useAuth } from './src/lib/auth';

import { ActiveJobScreen } from './src/screens/ActiveJobScreen';
import { JobsScreen } from './src/screens/JobsScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';

const Tab = createBottomTabNavigator();

const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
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
        tabBarActiveTintColor: colors.accent,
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
            <ActivityIndicator size="large" color={colors.accent} />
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

      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}
