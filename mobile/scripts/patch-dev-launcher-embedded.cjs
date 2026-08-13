/**
 * Phone builds embed JS (no Metro). Expo Dev Launcher otherwise shows a long
 * "connect to Metro" screen. Patch it to auto-load assets/index.android.bundle.
 */
const fs = require('fs');
const path = require('path');

const target = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-dev-launcher',
  'android',
  'src',
  'debug',
  'java',
  'expo',
  'modules',
  'devlauncher',
  'DevLauncherController.kt',
);

const MARKER = 'TalkieNest: auto-load embedded bundle';

function patch() {
  if (!fs.existsSync(target)) {
    console.warn('[patch-dev-launcher] DevLauncherController.kt not found — skip');
    return;
  }

  let src = fs.readFileSync(target, 'utf8');
  if (src.includes(MARKER)) {
    console.log('[patch-dev-launcher] already applied');
    return;
  }

  const redirectOld = `  private fun redirectFromStartActivity(intent: Intent?) {
    if (!handleIntent(intent, null)) {
      navigateToLauncher()
    }
  }`;

  const redirectNew = `  private fun redirectFromStartActivity(intent: Intent?) {
    // ${MARKER}
    if (!handleIntent(intent, null)) {
      if (hasEmbeddedBundle()) {
        coroutineScope.launch {
          try {
            loadEmbeddedBundle()
          } catch (_: Throwable) {
            navigateToLauncher()
          }
        }
      } else {
        navigateToLauncher()
      }
    }
  }`;

  if (!src.includes(redirectOld)) {
    console.warn('[patch-dev-launcher] redirectFromStartActivity pattern changed — skip redirect patch');
  } else {
    src = src.replace(redirectOld, redirectNew);
  }

  const failOld = `          } catch (_: Throwable) {
            if (useDefaultLaunchUrlFallback) {
              launchDefaultUrlOrNavigateToLauncher(coroutineScope, defaultLaunchUrl, activityToBeInvalidated)
            } else {
              navigateToLauncher()
            }
          }
        }
        return true
      }

      if (useDefaultLaunchUrlFallback) {
        launchDefaultUrlOrNavigateToLauncher(coroutineScope, defaultLaunchUrl, activityToBeInvalidated)
        return true
      }
      return handleExternalIntent(it)`;

  const failNew = `          } catch (_: Throwable) {
            // ${MARKER}
            if (hasEmbeddedBundle()) {
              try {
                loadEmbeddedBundle(activityToBeInvalidated)
              } catch (_: Throwable) {
                if (useDefaultLaunchUrlFallback) {
                  launchDefaultUrlOrNavigateToLauncher(coroutineScope, defaultLaunchUrl, activityToBeInvalidated)
                } else {
                  navigateToLauncher()
                }
              }
            } else if (useDefaultLaunchUrlFallback) {
              launchDefaultUrlOrNavigateToLauncher(coroutineScope, defaultLaunchUrl, activityToBeInvalidated)
            } else {
              navigateToLauncher()
            }
          }
        }
        return true
      }

      if (useDefaultLaunchUrlFallback) {
        launchDefaultUrlOrNavigateToLauncher(coroutineScope, defaultLaunchUrl, activityToBeInvalidated)
        return true
      }
      // ${MARKER}
      if (hasEmbeddedBundle()) {
        coroutineScope.launch {
          try {
            loadEmbeddedBundle(activityToBeInvalidated)
          } catch (_: Throwable) {
            navigateToLauncher()
          }
        }
        return true
      }
      return handleExternalIntent(it)`;

  if (!src.includes(failOld)) {
    console.warn('[patch-dev-launcher] last-opened fail path pattern changed — skip fallback patch');
  } else {
    src = src.replace(failOld, failNew);
  }

  if (!src.includes(MARKER)) {
    console.error('[patch-dev-launcher] FAILED — no patches applied');
    process.exitCode = 1;
    return;
  }

  fs.writeFileSync(target, src);
  console.log('[patch-dev-launcher] applied auto-load embedded bundle');
}

patch();
