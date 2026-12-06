import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  View,
} from 'react-native';
import { colors, fontFamily, fontSize, radius, spacing } from '@ridefix/ui-tokens';
import { useAuth } from '../lib/auth';

type Props = {
  onRegister: () => void;
};

export function LoginScreen({ onRegister }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Missing details', 'Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      await login({ email: email.trim(), password });
    } catch (error) {
      setLoading(false);
      Alert.alert('Login failed', error instanceof Error ? error.message : 'Please try again.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Image
          source={require('../../assets/logo-mark.png')}
          style={styles.logo}
          accessibilityIgnoresInvertColors
        />
        <Text style={styles.brand}>
          RIDE<Text style={styles.brandFix}>FIX</Text>
        </Text>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to your provider account</Text>

        <Text style={styles.label}>Email address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your email"
          placeholderTextColor={colors.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your password"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <Pressable style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>Sign In</Text>
          )}
        </Pressable>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <Pressable onPress={onRegister}>
            <Text style={styles.link}>Create account</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  content: { gap: spacing.md },
  logo: { width: 76, height: 76, marginBottom: spacing.xs },
  brandFix: { color: colors.primary },
  brand: {
    color: colors.text,
    fontSize: 30,
    letterSpacing: -0.5,
    fontFamily: fontFamily.bold,
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.display,
    fontFamily: fontFamily.bold,
  },
  subtitle: {
    color: colors.textMuted,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    marginBottom: spacing.lg,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.body,
    fontFamily: fontFamily.medium,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 15,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    padding: 16,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  buttonText: {
    color: colors.onPrimary,
    fontSize: fontSize.subtitle,
    fontFamily: fontFamily.bold,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  footerText: { color: colors.textMuted },
  link: { color: colors.primary, fontFamily: fontFamily.bold },
});
