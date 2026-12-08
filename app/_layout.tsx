import '../src/setup/ignoreLogs';
import '../src/utils/webAlert';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { renderStackHeader } from '../src/components/AppHeader';
import { DesktopShell } from '../src/components/DesktopShell';
import { NotificationWatcher } from '../src/components/NotificationWatcher';
import { WebScrollbar } from '../src/components/WebScrollbar';
import { useThemeSettings } from '../src/constants/theme';
import { AuthProvider, isSignedIn, useAuth } from '../src/providers/AuthProvider';
import { ThemeProvider } from '../src/providers/ThemeProvider';
import { moveToPrivateAccount } from '../src/services/users';

SplashScreen.preventAutoHideAsync();

// When a stack screen is opened directly (browser refresh or a pasted link) the Tabs screen is still put underneath it,
// so there is something to go back to.
export const unstable_settings = { initialRouteName: '(tabs)' };

// Replaces SplashActivity's "is there a current user?" check and the per-screen redirects in
// OnboardingActivity / LoginActivity.
function AuthGate() {
  const { user, initializing } = useAuth();
  const { theme, darkMode, ready } = useThemeSettings();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (initializing || !ready) return;
    SplashScreen.hideAsync();
    const inAuthGroup = segments[0] === '(auth)';
    // Terms and the Download page are reachable signed in and signed out (the sign-in screens link to both).
    const isPublic = inAuthGroup || segments[0] === 'terms' || segments[0] === 'download';
    const signedIn = isSignedIn(user);
    if (!signedIn && !isPublic) router.replace('/onboarding');
    else if (signedIn && inAuthGroup) router.replace('/');
  }, [initializing, ready, user, segments, router]);

  // One-time clean-up for accounts that still keep their email, full name and birth date in the public profile.
  useEffect(() => {
    if (!user || !isSignedIn(user)) return;
    moveToPrivateAccount(user.uid, user.email).catch((e) => console.warn('Could not move private data', e));
  }, [user]);

  return (
    <>
      <WebScrollbar />
      {/* White icons on the pink title bar (and in dark mode); dark icons only on the light login screens. */}
      <StatusBar style={darkMode || segments[0] !== '(auth)' ? 'light' : 'dark'} />
      <DesktopShell>
      <Stack screenOptions={{ header: renderStackHeader, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="terms" options={{ title: 'Terms and Conditions' }} />
        <Stack.Screen name="guide" options={{ title: 'Guide' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="download" options={{ title: 'Download app' }} />
        <Stack.Screen name="profile/edit" options={{ title: 'Edit Profile' }} />
        <Stack.Screen name="profile/[uid]" options={{ title: 'Profile' }} />
        <Stack.Screen name="connections" options={{ title: 'My connections' }} />
        <Stack.Screen name="lists/[kind]" options={{ title: '' }} />
        <Stack.Screen name="chat/[matchId]" options={{ title: 'Chat' }} />
      </Stack>
      </DesktopShell>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <AuthGate />
          <NotificationWatcher />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
