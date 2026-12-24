import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra as {
  appVariant?: string;
  apiUrl?: string;
  privacyPolicyUrl?: string;
  termsOfServiceUrl?: string;
  supportEmail?: string;
} | undefined;

export const APP_VARIANT = extra?.appVariant ?? process.env.EXPO_PUBLIC_APP_VARIANT ?? 'development';

export const IS_STORE_BUILD = APP_VARIANT === 'production' || APP_VARIANT === 'preview';

function isDeadUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  const cleaned = url.replace(/\/$/, '').trim();
  if (!cleaned) return true;
  if (/yourdomain\.com/i.test(cleaned)) return true;
  if (/example\.com/i.test(cleaned)) return true;
  return false;
}

const rawApi =
  extra?.apiUrl ||
  process.env.EXPO_PUBLIC_API_URL ||
  '';
const apiBase = (isDeadUrl(rawApi) ? '' : rawApi).replace(/\/$/, '');

/**
 * @deprecated Prefer openPrivacyPolicy() from services/legalLinks — strips placeholders
 * and uses the live API host at runtime.
 */
export const PRIVACY_POLICY_URL = (() => {
  const override = extra?.privacyPolicyUrl || process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '';
  if (!isDeadUrl(override)) return override.replace(/\/$/, '');
  return apiBase ? `${apiBase}/privacy-policy` : '';
})();

/**
 * @deprecated Prefer openTermsOfService() from services/legalLinks — strips placeholders
 * and uses the live API host at runtime.
 */
export const TERMS_OF_SERVICE_URL = (() => {
  const override = extra?.termsOfServiceUrl || process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || '';
  if (!isDeadUrl(override)) return override.replace(/\/$/, '');
  return apiBase ? `${apiBase}/terms-of-service` : '';
})();

export const SUPPORT_EMAIL =
  extra?.supportEmail ||
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL ||
  'talkienest@gmail.com';

export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('TalkieNest Support')}`;

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

const buildNumber = Constants.expoConfig?.android?.versionCode;
/** With the build number, because test builds share one version. For people, not for comparing. */
export const APP_VERSION_LABEL = buildNumber ? `${APP_VERSION} (${buildNumber})` : APP_VERSION;

/** Optional override (Play Store / App Store / CDN). Else app uses API host + /download. */
export const APP_DOWNLOAD_URL_OVERRIDE =
  (extra as { appDownloadUrl?: string } | undefined)?.appDownloadUrl
  || process.env.EXPO_PUBLIC_APP_DOWNLOAD_URL
  || '';
