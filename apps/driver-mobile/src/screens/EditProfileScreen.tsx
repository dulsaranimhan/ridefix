import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { fontFamily, fontSize, spacing } from '@ridefix/ui-tokens';
import { PrimaryButton } from '../components/PrimaryButton';
import { Card, ErrorText, FlowScreen, Muted } from '../components/Screen';
import { TextField } from '../components/parts';
import { changePassword } from '../lib/auth-client';
import { useDriverData } from '../lib/driver-data';
import { ui } from '../theme';

const MIN_PASSWORD_LENGTH = 8;

/** Edit name and phone, and change the password (auth-service PATCH /auth/me, POST /auth/me/password). */
export function EditProfileScreen({ onBack }: { onBack: () => void }) {
  const { user, updateProfile } = useDriverData();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  async function saveProfile() {
    setSavingProfile(true);
    setProfileMessage('');
    setProfileError('');
    try {
      await updateProfile({ fullName: fullName.trim(), phone: phone.trim() });
      setProfileMessage('Your details were saved.');
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not save your details.');
    } finally {
      setSavingProfile(false);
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
      setPasswordMessage('Your password was changed.');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <FlowScreen title="Personal Details" subtitle={user?.email} onBack={onBack}>
      <Card style={styles.card}>
        <Text style={styles.heading}>Your details</Text>
        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Kasun Perera"
        />
        <TextField
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="+94 77 123 4567"
          keyboardType="phone-pad"
        />
        <PrimaryButton
          title={savingProfile ? 'Saving…' : 'Save details'}
          onPress={() => void saveProfile()}
          disabled={savingProfile || !fullName.trim()}
        />
        {!!profileMessage && <Muted>{profileMessage}</Muted>}
        {!!profileError && <ErrorText>{profileError}</ErrorText>}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.heading}>Change password</Text>
        <TextField
          label="Current password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          autoCapitalize="none"
          secureTextEntry
        />
        <TextField
          label="New password"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          autoCapitalize="none"
          secureTextEntry
        />
        <PrimaryButton
          title={savingPassword ? 'Saving…' : 'Change password'}
          onPress={() => void savePassword()}
          disabled={savingPassword || !currentPassword || newPassword.length < MIN_PASSWORD_LENGTH}
        />
        {!!passwordMessage && <Muted>{passwordMessage}</Muted>}
        {!!passwordError && <ErrorText>{passwordError}</ErrorText>}
      </Card>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  heading: { color: ui.ink, fontSize: fontSize.body, fontFamily: fontFamily.medium },
});
