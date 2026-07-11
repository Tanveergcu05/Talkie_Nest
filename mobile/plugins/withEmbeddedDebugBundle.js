const { withAppBuildGradle } = require('expo/config-plugins');

/** Embed JS in debug APK so the phone app works without Metro running. */
module.exports = function withEmbeddedDebugBundle(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('debuggableVariants = []')) {
      src = src.replace(
        /\/\* Variants \*\//,
        '/* Variants */\n    debuggableVariants = []',
      );
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
