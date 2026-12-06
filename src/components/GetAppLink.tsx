import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../constants/theme';
import { canOfferDownload } from '../utils/desktopApp';

/**
 * "Get app" button for the sign-in screens (onboarding and login), fixed in the top-right corner of its parent, so the parent
 * must fill the screen. It opens the public Download page, so a visitor can get the Android or Windows app without an account.
 * Shown on the website only (see canOfferDownload); renders nothing elsewhere.
 * `color` overrides the theme colour for screens that have a fixed (always white) background.
 */
export function GetAppLink({ color }: { color?: string }) {
  const t = useTheme();
  const router = useRouter();
  if (!canOfferDownload) return null;
  const c = color ?? t.primary;
  return (
    <Pressable
      onPress={() => router.push('/download')}
      hitSlop={10}
      accessibilityRole="link"
      accessibilityLabel="Get the UMatch app"
      style={[styles.link, { borderColor: c }]}
    >
      <Ionicons name="download-outline" size={18} color={c} />
      <Text style={[styles.text, { color: c }]}>Get app</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    position: 'absolute',
    top: 12,
    right: 16,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  text: { fontWeight: '700', fontSize: 15 },
});
