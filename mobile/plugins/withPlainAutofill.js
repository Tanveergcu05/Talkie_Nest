const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * Android paints a square yellow box over a field that a password manager filled in.
 * The box sticks out of our rounded fields, so make it transparent.
 */
module.exports = function withPlainAutofill(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:autofilledHighlight',
      value: '@android:color/transparent',
    });
    return cfg;
  });
};
