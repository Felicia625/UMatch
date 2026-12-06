import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDialog } from '../../src/components/AppDialog';
import { GetAppLink } from '../../src/components/GetAppLink';
import { Button, PasswordField, Screen, TextField } from '../../src/components/ui';
import { EMAIL_DOMAIN } from '../../src/constants/options';
import { useTheme } from '../../src/constants/theme';
import {
  friendlyAuthError,
  isAppError,
  login,
  requestPasswordReset,
  resendVerificationEmail,
} from '../../src/services/auth';

export default function Login() {
  const t = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const { dialog, notify } = useDialog();

  async function onLogin() {
    if (!email.trim() || !password.trim()) return notify('Missing details', 'Enter your email and password to log in.', 'alert-circle-outline');
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password.trim());
      // AuthGate in app/_layout.tsx redirects to the tabs once the user is verified and signed in.
    } catch (e) {
      const unverified = isAppError(e) && e.code === 'email-not-verified';
      setNeedsVerification(unverified);
      if (unverified) notify('Verify your email', friendlyAuthError(e), 'mail-unread-outline');
      else notify('Login failed', friendlyAuthError(e), 'lock-closed-outline');
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    try {
      await resendVerificationEmail(email.trim().toLowerCase(), password.trim());
      notify('Verification email sent', 'Check your student inbox, then log in again.', 'mail-outline');
    } catch (e) {
      notify('Could not send email', friendlyAuthError(e), 'alert-circle-outline');
    }
  }

  async function onReset() {
    // Errors here are shown inside the reset card: a second dialog on top of an open Modal does not show on iOS.
    if (!resetEmail.trim()) return setResetError('Please enter your email.');
    setResetError('');
    try {
      await requestPasswordReset(resetEmail.trim().toLowerCase());
      setForgotOpen(false);
      // Wait for the reset card to finish closing before opening the next dialog (iOS shows one Modal at a time).
      setTimeout(() => notify('Check your inbox', 'If an account exists for that email, a reset link is on its way.', 'mail-outline'), 350);
    } catch (e) {
      setResetError(friendlyAuthError(e));
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen maxWidth={440}>
        <Text style={[styles.title, { color: t.text }]}>Welcome Back</Text>
        <Text style={[styles.subtitle, { color: t.textSecondary }]}>Sign in to continue</Text>

        <Text style={[styles.label, { color: t.text }]}>UMN Student Email</Text>
        <TextField placeholder={`yourname${EMAIL_DOMAIN}`} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <PasswordField placeholder="Password" value={password} onChangeText={setPassword} />

        <Pressable onPress={() => { setResetEmail(email); setResetError(''); setForgotOpen(true); }}>
          <Text style={[styles.link, { color: t.primary }]}>Forgot Password?</Text>
        </Pressable>

        <Button title="Log In" onPress={onLogin} loading={loading} />
        {needsVerification && <Button title="Resend verification email" variant="ghost" onPress={onResend} />}

        <Text style={[styles.or, { color: t.textSecondary }]}>or</Text>
        <Button title="Sign Up" variant="outline" onPress={() => router.push('/register')} />

        <Modal visible={forgotOpen} transparent animationType="fade" onRequestClose={() => setForgotOpen(false)}>
          <View style={styles.backdrop}>
            <View style={[styles.dialog, { backgroundColor: t.surface }]}>
              <Text style={[styles.dialogTitle, { color: t.text }]}>Reset Password</Text>
              <Text style={{ color: t.textSecondary, marginBottom: 12 }}>Enter your email to receive a reset link.</Text>
              <TextField placeholder="UMN Student Email" value={resetEmail} onChangeText={setResetEmail} autoCapitalize="none" keyboardType="email-address" />
              {!!resetError && <Text style={{ color: t.danger, marginBottom: 8 }}>{resetError}</Text>}
              <Button title="Send reset link" onPress={onReset} />
              <Button title="Cancel" variant="ghost" onPress={() => setForgotOpen(false)} />
            </View>
          </View>
        </Modal>
        {dialog}
      </Screen>
    <GetAppLink />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  title: { fontSize: 28, fontWeight: '800', marginTop: 24 },
  subtitle: { fontSize: 16, marginBottom: 24 },
  link: { textAlign: 'right', marginBottom: 12, fontWeight: '600' },
  or: { textAlign: 'center', marginVertical: 12 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  dialog: { borderRadius: 16, padding: 20, width: '100%', maxWidth: 440, alignSelf: 'center' },
  dialogTitle: { fontSize: 20, fontWeight: '700', marginBottom: 4 },
});
