import { Linking } from 'react-native';
import { showAppDialog } from './dialogService';
import Constants from 'expo-constants';
import { getApiBaseUrl, resolveApiBaseUrl } from '../config';

function isDeadUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  const cleaned = url.replace(/\/$/, '').trim();
  if (!cleaned) return true;
  if (/yourdomain\.com/i.test(cleaned)) return true;
  if (/example\.com/i.test(cleaned)) return true;
  // Bare relative junk
  if (cleaned === '/privacy-policy' || cleaned === '/terms-of-service') return true;
  return false;
}

function bakedOverride(kind: 'privacy' | 'terms'): string {
  const extra = Constants.expoConfig?.extra as {
    privacyPolicyUrl?: string;
    termsOfServiceUrl?: string;
  } | undefined;
  const raw = kind === 'privacy'
    ? (extra?.privacyPolicyUrl || process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '')
    : (extra?.termsOfServiceUrl || process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || '');
  const cleaned = raw.replace(/\/$/, '').trim();
  return isDeadUrl(cleaned) ? '' : cleaned;
}

function urlFromApi(path: '/privacy-policy' | '/terms-of-service'): string {
  const base = getApiBaseUrl().replace(/\/$/, '').trim();
  if (isDeadUrl(base)) return '';
  return `${base}${path}`;
}

/** Live Privacy Policy URL — never returns placeholder domains. */
export function getPrivacyPolicyUrl(): string {
  return bakedOverride('privacy') || urlFromApi('/privacy-policy');
}

/** Live Terms of Service URL — never returns placeholder domains. */
export function getTermsOfServiceUrl(): string {
  return bakedOverride('terms') || urlFromApi('/terms-of-service');
}

async function openLegalUrl(url: string, label: string): Promise<void> {
  await resolveApiBaseUrl().catch(() => {});
  const resolved = url || (label === 'Privacy Policy'
    ? getPrivacyPolicyUrl()
    : getTermsOfServiceUrl());

  if (isDeadUrl(resolved)) {
    showAppDialog(
      'Link unavailable',
      `${label} will open once the app is connected to the TalkieNest server.`,
    );
    return;
  }

  try {
    await Linking.openURL(resolved);
  } catch {
    showAppDialog('Could not open link', `Please visit:\n${resolved}`);
  }
}

export function openPrivacyPolicy(): Promise<void> {
  return openLegalUrl(getPrivacyPolicyUrl(), 'Privacy Policy');
}

export function openTermsOfService(): Promise<void> {
  return openLegalUrl(getTermsOfServiceUrl(), 'Terms of Service');
}
