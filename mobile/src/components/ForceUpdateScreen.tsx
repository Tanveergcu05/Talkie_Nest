import React, { useEffect } from 'react';
import {
  View, Text, StyleSheet, Linking, BackHandler, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Download } from 'lucide-react-native';
import { spacing, radius } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import { APP_VERSION } from '../constants/links';
import GradientButton from './ui/GradientButton';

const STORE_HOSTS = new Set([
  'play.google.com',
  'apps.apple.com',
  'itunes.apple.com',
]);

export function isSafeStoreUrl(url?: string): boolean {
  const raw = url?.trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return STORE_HOSTS.has(host);
  } catch {
    return false;
  }
}

type Props = {
  message: string;
  storeUrl: string;
  currentVersion: string;
  minVersion: string;
};

export default function ForceUpdateScreen({
  message, storeUrl, currentVersion, minVersion,
}: Props) {
  const { colors } = useAppTheme();
  const versionLabel = currentVersion || APP_VERSION;
  const hasStoreUrl = isSafeStoreUrl(storeUrl);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const openStore = () => {
    const url = storeUrl?.trim();
    if (!isSafeStoreUrl(url)) return;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.welcomeBgTop }]}>
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={[styles.iconWrap, { backgroundColor: colors.rose100 }]}>
          <Download size={32} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.textDark }]}>Update required</Text>
        <Text style={[styles.body, { color: colors.textGray }]}>{message}</Text>
        <Text style={[styles.meta, { color: colors.textLight }]}>
          Your version: {versionLabel}{'\n'}
          Required: {minVersion}+
        </Text>
        <Text style={[styles.lockNote, { color: colors.primary }]}>
          You must update to continue. This screen cannot be skipped.
        </Text>
        {hasStoreUrl ? (
          <GradientButton
            label={Platform.OS === 'ios' ? 'Update on App Store' : 'Update on Play Store'}
            onPress={openStore}
            style={styles.btn}
          />
        ) : (
          <Text style={[styles.noStore, { color: colors.textGray }]}>
            Update link is unavailable. Please open your app store and search for TalkieNest, or visit talkienest.com.
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  meta: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  lockNote: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: spacing.lg,
    fontWeight: '600',
  },
  noStore: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  btn: {
    width: '100%',
  },
});
