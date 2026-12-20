const { withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Some native libraries (for example expo-updates) don't set ndkVersion, so Gradle falls back
 * to the Android plugin's default NDK and tries to download it. Point those libraries at the
 * project NDK (android.ndkVersion property, else rootProject.ext.ndkVersion set by Expo) so
 * local builds use the one NDK that is already installed.
 */
const MARKER = '// talkienest-aligned-ndk';

const BLOCK = `
${MARKER}
subprojects { sub ->
  sub.plugins.withId('com.android.library') {
    def wanted = rootProject.findProperty('android.ndkVersion') ?:
      (rootProject.ext.has('ndkVersion') ? rootProject.ext.ndkVersion : null)
    if (wanted) {
      sub.android.ndkVersion = wanted
    }
  }
}
`;

module.exports = function withAlignedNdk(config) {
  return withProjectBuildGradle(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (!src.includes(MARKER)) {
      // Must run before expo-root-project, which configures library projects early.
      const anchor = 'apply plugin: "expo-root-project"';
      cfg.modResults.contents = src.includes(anchor)
        ? src.replace(anchor, `${BLOCK}\n${anchor}`)
        : src + BLOCK;
    }
    return cfg;
  });
};
