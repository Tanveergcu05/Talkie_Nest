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

const apiBase = (extra?.apiUrl || process.env.EXPO_PUBLIC_API_URL || 'https://api.yourdomain.com')
  .replace(/\/$/, '');

export const PRIVACY_POLICY_URL =
  extra?.privacyPolicyUrl ||
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ||
  `${apiBase}/privacy-policy`;

export const TERMS_OF_SERVICE_URL =
  extra?.termsOfServiceUrl ||
  process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL ||
  `${apiBase}/terms-of-service`;

export const SUPPORT_EMAIL =
  extra?.supportEmail ||
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL ||
  'support@talkienest.com';

export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('TalkieNest Support')}`;

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
