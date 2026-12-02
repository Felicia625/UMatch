import { Ionicons } from '@expo/vector-icons';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Button, HEADER_EDGES, Screen } from '../src/components/ui';
import { DOWNLOADS, DownloadInfo } from '../src/constants/downloads';
import { useTheme } from '../src/constants/theme';
import { Redirect } from 'expo-router';
import { isDesktopApp } from '../src/utils/desktopApp';

/** Website: where to get UMatch as an Android app (APK) or a Windows app (EXE), with what each one needs. */
export default function DownloadApp() {
  const t = useTheme();

  if (isDesktopApp) return <Redirect href="/" />;

  const card = (icon: 'logo-android' | 'logo-windows', platform: string, fileType: string, info: DownloadInfo, buttonTitle: string) => (
    <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.outline }]}>
      <View style={styles.head}>
        <View style={[styles.iconWrap, { backgroundColor: t.surfaceVariant }]}>
          <Ionicons name={icon} size={30} color={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>{platform}</Text>
          <Text style={{ color: t.textSecondary, marginTop: 2 }}>
            {[fileType, info.version && `Version ${info.version}`, info.size].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <Text style={[styles.label, { color: t.text }]}>Requirements</Text>
      {info.requirements.map((r) => (
        <View key={r} style={styles.req}>
          <Ionicons name="checkmark-circle" size={18} color={t.primary} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, color: t.textSecondary, lineHeight: 20 }}>{r}</Text>
        </View>
      ))}

      <View style={{ marginTop: 12 }}>
        <Button
          title={info.url ? buttonTitle : 'Coming soon'}
          disabled={!info.url}
          onPress={() => Linking.openURL(info.url)}
          icon={(c) => <Ionicons name="download-outline" size={20} color={c} />}
        />
      </View>
    </View>
  );

  return (
    <Screen edges={HEADER_EDGES}>
      <Text style={{ color: t.text, fontSize: 22, fontWeight: '800' }}>Get the UMatch app</Text>
      <Text style={{ color: t.textSecondary, marginTop: 6, marginBottom: 18, lineHeight: 20 }}>
        Use UMatch as an app on your Android phone or your Windows computer. It works with the same account as the website.
      </Text>
      {card('logo-android', 'Android', 'APK file', DOWNLOADS.android, 'Download APK')}
      {card('logo-windows', 'Windows', 'EXE file', DOWNLOADS.windows, 'Download for Windows')}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 18, marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  iconWrap: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '700', marginBottom: 8 },
  req: { flexDirection: 'row', gap: 8, marginBottom: 6 },
});
