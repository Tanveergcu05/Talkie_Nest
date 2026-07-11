import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra as {
  appVariant?: string;
  apiUrl?: string;
  privacyPolicyUrl?: string;
} | undefined;

export const APP_VARIANT = extra?.appVariant ?? process.env.EXPO_PUBLIC_APP_VARIANT ?? 'development';

export const IS_STORE_BUILD = APP_VARIANT === 'production' || APP_VARIANT === 'preview';

export const PRIVACY_POLICY_URL =
  extra?.privacyPolicyUrl ||
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ||
  'https://api.yourdomain.com/privacy-policy';

export const SUPPORT_EMAIL = 'support@talkienest.com';

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
