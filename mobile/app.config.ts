import type { ConfigContext } from 'expo/config';

const variant = process.env.APP_VARIANT ?? process.env.EAS_BUILD_PROFILE ?? 'development';
const isProduction = variant === 'production';
const isStoreBuild = isProduction || variant === 'preview';

export default ({ config }: ConfigContext) => ({
  ...config,
  name: 'TalkieNest',
  slug: 'talkienest',
  // talkienest://invite/CODE opens the app from an invite page.
  scheme: 'talkienest',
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
      NSPhotoLibraryUsageDescription: 'TalkieNest uses your photo library to set a profile picture.',
      NSMicrophoneUsageDescription: 'TalkieNest uses the microphone for video in chat.',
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
    // Local release builds pass ANDROID_VERSION_CODE (must be higher than the last Play upload).
    // EAS cloud builds ignore this and use the remote counter (appVersionSource: remote).
    ...(process.env.ANDROID_VERSION_CODE
      ? { versionCode: Number(process.env.ANDROID_VERSION_CODE) }
      : {}),
    // Always bundle Firebase config for Phone Auth + FCM (dev/preview/prod).
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON
      || './google-services.json',
    predictiveBackGestureEnabled: false,
    // The screens make room for the keyboard themselves; 'pan' would move the window up as well.
    softwareKeyboardLayoutMode: 'resize',
    permissions: [
      'INTERNET',
      'CAMERA',
      'RECORD_AUDIO',
      'VIBRATE',
      'POST_NOTIFICATIONS',
    ],
    // Pictures come from the system file picker, which needs no permission. Google Play refuses
    // READ_MEDIA_IMAGES for apps like this one.
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      ...(isStoreBuild ? ['android.permission.SYSTEM_ALERT_WINDOW'] : []),
    ],
    // Private chats do not belong in the phone's cloud backup.
    allowBackup: false,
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
    'expo-font',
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
    ...(isStoreBuild ? [] : ['./plugins/withEmbeddedDebugBundle.js']),
    './plugins/withReleaseSigning.js',
    './plugins/withAlignedNdk.js',
    './plugins/withPlainAutofill.js',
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
          targetSdkVersion: 36,
          minSdkVersion: 24,
          buildToolsVersion: '36.0.0',
          // Must stay aligned with react-native; local builds use C:\Android\Sdk (no spaces).
          ndkVersion: '27.1.12297006',
          // Allow HTTP for development + local preview APKs (LAN/USB). HTTPS-only in production.
          usesCleartextTraffic: !isProduction,
          // Drops the Java code nobody calls. Phones with little memory start the app much faster.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Libraries look up some classes by name.
          extraProguardRules: '-dontobfuscate',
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
    supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'talkienest@gmail.com',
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
