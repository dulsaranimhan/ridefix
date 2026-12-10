import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fontFamily, fontSize, radius, spacing } from '@ridefix/ui-tokens';
import { PrimaryButton } from '../components/PrimaryButton';
import { Card, Muted } from '../components/Screen';
import { changePassword } from '../lib/auth-client';
import { useAuth } from '../lib/auth';
import {
  PROVIDER_SERVICES,
  saveBusinessProfile,
  type BusinessProfile,
  type ProviderService,
} from '../lib/business-profile';

const MIN_PASSWORD_LENGTH = 8;

function Field({
  label,
  ...props
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'phone-pad';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        autoCapitalize={props.secureTextEntry ? 'none' : 'sentences'}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
    </View>
  );
}

function Feedback({ message, error }: { message: string; error: string }) {
  if (error) return <Text style={styles.error}>{error}</Text>;
  if (message) return <Text style={styles.success}>{message}</Text>;
  return null;
}

/**
 * Business details (Matching Service), account name and phone, and password (auth-service).
 * Saving business details for the first time sends them to an admin for approval.
 */
export function EditProfileScreen({
  profile,
  onSaved,
  onBack,
}: {
  profile: BusinessProfile | null;
  onSaved: (profile: BusinessProfile) => void;
  onBack: () => void;
}) {
  const { user, updateProfile } = useAuth();

  const [businessName, setBusinessName] = useState(profile?.businessName ?? user?.fullName ?? '');
  const [businessPhone, setBusinessPhone] = useState(profile?.phone ?? user?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [services, setServices] = useState<ProviderService[]>(profile?.services ?? []);
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [businessMessage, setBusinessMessage] = useState('');
  const [businessError, setBusinessError] = useState('');

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMessage, setAccountMessage] = useState('');
  const [accountError, setAccountError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  function toggleService(service: ProviderService) {
    setServices((current) =>
      current.includes(service)
        ? current.filter((item) => item !== service)
        : [...current, service],
    );
  }

  async function saveBusiness() {
    if (!user) return;
    setSavingBusiness(true);
    setBusinessMessage('');
    setBusinessError('');
    try {
      const saved = await saveBusinessProfile(user.id, {
        businessName: businessName.trim(),
        phone: businessPhone.trim(),
        address,
        services,
      });
      onSaved(saved);
      setBusinessMessage(
        saved.approvalStatus === 'approved'
          ? 'Business details saved.'
          : 'Business details saved. An admin will check them soon.',
      );
    } catch (error) {
      setBusinessError(error instanceof Error ? error.message : 'Could not save business details.');
    } finally {
      setSavingBusiness(false);
    }
  }

  async function saveAccount() {
    setSavingAccount(true);
    setAccountMessage('');
    setAccountError('');
    try {
      await updateProfile({ fullName: fullName.trim(), phone: phone.trim() });
      setAccountMessage('Account details saved.');
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Could not save account details.');
    } finally {
      setSavingAccount(false);
    }
  }

  async function savePassword() {
    setSavingPassword(true);
    setPasswordMessage('');
    setPasswordError('');
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage('Password changed.');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Could not change the password.');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
            <Text style={styles.backText}>‹ Back to profile</Text>
          </Pressable>
          <Text style={styles.title}>Edit profile</Text>

          <Card>
            <Text style={styles.heading}>Business details</Text>
            <Muted>Drivers and the RideFix admin see these details.</Muted>
            <Field
              label="Business name"
              value={businessName}
              onChangeText={setBusinessName}
              placeholder="Saman Motors"
            />
            <Field
              label="Business phone"
              value={businessPhone}
              onChangeText={setBusinessPhone}
              placeholder="+94 77 123 4567"
              keyboardType="phone-pad"
            />
            <Field
              label="Address (optional)"
              value={address}
              onChangeText={setAddress}
              placeholder="No. 12, Galle Road, Colombo 03"
            />
            <Text style={styles.label}>Services you offer</Text>
            <View style={styles.chips}>
              {PROVIDER_SERVICES.map((service) => {
                const selected = services.includes(service);
                return (
                  <Pressable
                    key={service}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => toggleService(service)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {selected ? '✓ ' : ''}
                      {service}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <PrimaryButton
              title={savingBusiness ? 'Saving…' : 'Save business details'}
              onPress={() => void saveBusiness()}
              disabled={
                savingBusiness ||
                !businessName.trim() ||
                !businessPhone.trim() ||
                services.length === 0
              }
            />
            <Feedback message={businessMessage} error={businessError} />
          </Card>

          <Card>
            <Text style={styles.heading}>Account</Text>
            <Field label="Full name" value={fullName} onChangeText={setFullName} />
            <Field
              label="Phone (optional)"
              value={phone}
              onChangeText={setPhone}
              placeholder="+94 77 123 4567"
              keyboardType="phone-pad"
            />
            <PrimaryButton
              title={savingAccount ? 'Saving…' : 'Save account'}
              onPress={() => void saveAccount()}
              disabled={savingAccount || !fullName.trim()}
            />
            <Feedback message={accountMessage} error={accountError} />
          </Card>

          <Card>
            <Text style={styles.heading}>Change password</Text>
            <Field
              label="Current password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
            />
            <Field
              label="New password"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              secureTextEntry
            />
            <PrimaryButton
              title={savingPassword ? 'Saving…' : 'Change password'}
              onPress={() => void savePassword()}
              disabled={
                savingPassword || !currentPassword || newPassword.length < MIN_PASSWORD_LENGTH
              }
            />
            <Feedback message={passwordMessage} error={passwordError} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  back: { paddingVertical: spacing.xs },
  backText: { color: colors.primary, fontSize: fontSize.body, fontFamily: fontFamily.bold },
  title: { fontSize: fontSize.display, fontFamily: fontFamily.bold, color: colors.text },
  heading: { color: colors.text, fontSize: fontSize.subtitle, fontFamily: fontFamily.bold },
  field: { gap: spacing.xs },
  label: { color: colors.textMuted, fontSize: fontSize.caption, fontFamily: fontFamily.bold },
  input: {
    backgroundColor: colors.background,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  chipSelected: { borderColor: colors.primary, backgroundColor: 'rgba(251, 186, 0, 0.14)' },
  chipText: {
    color: colors.textMuted,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption + 1,
  },
  chipTextSelected: { color: colors.primary, fontFamily: fontFamily.bold },
  error: { color: colors.danger, fontFamily: fontFamily.regular, fontSize: fontSize.body },
  success: { color: colors.success, fontFamily: fontFamily.regular, fontSize: fontSize.body },
});
