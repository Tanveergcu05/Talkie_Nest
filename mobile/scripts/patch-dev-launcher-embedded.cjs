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
const METRO_MARKER = 'TalkieNest: skip metro deep-link';

function patch() {
  if (!fs.existsSync(target)) {
    console.warn('[patch-dev-launcher] DevLauncherController.kt not found — skip');
    return;
  }

  let src = fs.readFileSync(target, 'utf8');
  let changed = false;

  const redirectStock = `  private fun redirectFromStartActivity(intent: Intent?) {
    if (!handleIntent(intent, null)) {
      navigateToLauncher()
    }
  }`;

  const redirectEmbedded = `  private fun redirectFromStartActivity(intent: Intent?) {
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

  const redirectSkipMetro = `  private fun redirectFromStartActivity(intent: Intent?) {
    // ${MARKER}
    // ${METRO_MARKER}
    val launchUri = intent?.data?.toString() ?: ""
    val isMetroDeepLink =
      launchUri.contains(":8081") || launchUri.contains("expo-development-client")
    if (hasEmbeddedBundle() && isMetroDeepLink) {
      coroutineScope.launch {
        try {
          loadEmbeddedBundle()
        } catch (_: Throwable) {
          navigateToLauncher()
        }
      }
      return
    }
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

  const redirectOld = `  private fun redirectFromStartActivity(intent: Intent?) {
    if (!handleIntent(intent, null)) {
      navigateToLauncher()
    }
  }`;

  const redirectNew = redirectSkipMetro;

  if (src.includes(METRO_MARKER)) {
    // already skips Metro deep links
  } else if (src.includes(redirectEmbedded)) {
    src = src.replace(redirectEmbedded, redirectSkipMetro);
    changed = true;
  } else if (src.includes(redirectStock) || src.includes(redirectOld)) {
    src = src.replace(src.includes(redirectStock) ? redirectStock : redirectOld, redirectNew);
    changed = true;
  } else {
    console.warn('[patch-dev-launcher] redirectFromStartActivity pattern changed — skip redirect patch');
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

  if (src.includes(failNew)) {
    // last-opened fallback already patched
  } else if (src.includes(failOld)) {
    src = src.replace(failOld, failNew);
    changed = true;
  } else {
    console.warn('[patch-dev-launcher] last-opened fail path pattern changed — skip fallback patch');
  }

  const fatalOld = `          } catch (e: Throwable) {
            DevLauncherErrorActivity.showFatalError(context, DevLauncherAppError(e.message, e))
          }`;
  const fatalNew = `          } catch (e: Throwable) {
            // ${METRO_MARKER}
            if (hasEmbeddedBundle()) {
              try {
                loadEmbeddedBundle(activityToBeInvalidated)
              } catch (_: Throwable) {
                DevLauncherErrorActivity.showFatalError(context, DevLauncherAppError(e.message, e))
              }
            } else {
              DevLauncherErrorActivity.showFatalError(context, DevLauncherAppError(e.message, e))
            }
          }`;
  if (!src.includes(METRO_MARKER) || src.includes(fatalOld)) {
    if (src.includes(fatalOld)) {
      src = src.replace(fatalOld, fatalNew);
      changed = true;
    }
  }

  if (!src.includes(MARKER) && !src.includes(METRO_MARKER)) {
    console.error('[patch-dev-launcher] FAILED — no patches applied');
    process.exitCode = 1;
    return;
  }

  if (!changed) {
    console.log('[patch-dev-launcher] already applied');
    return;
  }

  fs.writeFileSync(target, src);
  console.log('[patch-dev-launcher] applied auto-load embedded bundle');
}

patch();
