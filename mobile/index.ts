import { registerRootComponent } from 'expo';
import 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';

import App from './App';
import { configureNotificationHandler } from './src/services/notificationService';

// Keep native splash visible until JS bootstrap finishes (prevents white flash).
SplashScreen.preventAutoHideAsync().catch(() => {});
configureNotificationHandler();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
