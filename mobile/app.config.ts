import type { ConfigContext } from 'expo/config';

const variant = process.env.APP_VARIANT ?? process.env.EAS_BUILD_PROFILE ?? 'development';
const isProduction = variant === 'production';
const isStoreBuild = isProduction || variant === 'preview';

export default ({ config }: ConfigContext) => ({
  ...config,
  name: 'TalkieNest',
  slug: 'talkienest',
  version: process.env.APP_VERSION ?? '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  updates: {
    url: 'https://u.expo.dev/6d894ec8-8d21-4e8d-8eca-b7b6123abc8e',
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#fffaf9',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.talkienest.app',
    buildNumber: process.env.IOS_BUILD_NUMBER ?? '1',
    ...(process.env.GOOGLE_SERVICES_PLIST
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_PLIST }
      : {}),
    infoPlist: {
      NSCameraUsageDescription: 'TalkieNest uses the camera for profile photos, chat media, and identity verification.',
      NSPhotoLibraryUsageDescription: 'TalkieNest uses your photo library to set a profile picture or upload ID photos.',
      NSMicrophoneUsageDescription: 'TalkieNest uses the microphone only to record video in chat.',
    },
    config: {
      usesNonExemptEncryption: false,
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#fffaf9',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    package: 'com.talkienest.app',
    // Always bundle Firebase config for Phone Auth + FCM (dev/preview/prod).
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON
      || './google-services.json',
    predictiveBackGestureEnabled: false,
    softwareKeyboardLayoutMode: 'pan',
    permissions: [
      'INTERNET',
      'CAMERA',
      'RECORD_AUDIO',
      'READ_MEDIA_IMAGES',
      'VIBRATE',
      'POST_NOTIFICATIONS',
    ],
    // Do not request unused dangerous permissions even if a plugin merges them.
    blockedPermissions: [
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.READ_CONTACTS',
      'android.permission.WRITE_CONTACTS',
      'android.permission.READ_SMS',
    ],
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    [
      'expo-dev-client',
      {
        // Phone rebuild embeds JS — enable embedded load + avoid launcher spam
        launchMode: 'most-recent',
        embeddedBundle: true,
        showMenuAtLaunch: false,
        skipOnboarding: true,
      },
    ],
    // react-native-iap v15 has no Expo config plugin — native module is autolinked
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: 'ca-app-pub-5878879886685002~8434408222',
        iosAppId: 'ca-app-pub-5878879886685002~8434408222',
      },
    ],
    'expo-sharing',
    'expo-video',
    'expo-secure-store',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#fffaf9',
        image: './assets/splash-icon.png',
        imageWidth: 200,
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/android-icon-monochrome.png',
        color: '#e11d48',
        defaultChannel: 'default',
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission:
          'TalkieNest uses the camera for profile photos, chat media, and identity verification.',
        photosPermission:
          'TalkieNest uses your photo library to set a profile picture or upload ID photos.',
        microphonePermission:
          'TalkieNest uses the microphone only to record video in chat.',
      },
    ],
    ...(isStoreBuild ? [] : ['./plugins/withEmbeddedDebugBundle.js']),
    [
      'expo-build-properties',
      {
        ios: {
          useFrameworks: 'static',
          forceStaticLinking: [
            'RNFBApp',
            'RNFBAuth',
          ],
        },
        android: {
          compileSdkVersion: 36,
          targetSdkVersion: 35,
          minSdkVersion: 24,
          buildToolsVersion: '36.0.0',
          // Must stay aligned with react-native; local builds use C:\Android\Sdk (no spaces).
          ndkVersion: '27.1.12297006',
          // Allow HTTP for development + local preview APKs (LAN/USB). HTTPS-only in production.
          usesCleartextTraffic: !isProduction,
        },
      },
    ],
  ],
  androidStatusBar: {
    backgroundColor: '#fffaf9',
    barStyle: 'dark-content',
  },
  extra: {
    appVariant: variant,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
    privacyPolicyUrl: process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ?? '',
    termsOfServiceUrl: process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL ?? '',
    supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'support@talkienest.com',
    billingTestMode: process.env.EXPO_PUBLIC_BILLING_TEST_MODE === 'true'
      || process.env.EXPO_PUBLIC_BILLING_TEST_MODE === '1',
    eas: {
      projectId:
        process.env.EAS_PROJECT_ID
        ?? config.extra?.eas?.projectId
        ?? '6d894ec8-8d21-4e8d-8eca-b7b6123abc8e',
    },
  },
  owner: process.env.EXPO_OWNER ?? 'adeel90',
});
