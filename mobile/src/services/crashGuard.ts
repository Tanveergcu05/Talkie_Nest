import { showAppDialog } from './dialogService';

type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler: () => Handler; setGlobalHandler: (handler: Handler) => void };

/**
 * In a store build an error in a tap or timer closes the app at once. Once the first screen shows,
 * the app can go on without that one action, so say so instead. (Errors while drawing a screen go to
 * ErrorBoundary.) An error during startup still closes the app: there is nothing to go back to.
 */
export function installCrashGuard(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!errorUtils || __DEV__) return;
  const closeApp = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    if (!isFatal) {
      closeApp(error, isFatal);
      return;
    }
    console.warn('[crashGuard]', error);
    showAppDialog('Something went wrong', 'That did not work. Please try again.', undefined, 'error');
  });
}
