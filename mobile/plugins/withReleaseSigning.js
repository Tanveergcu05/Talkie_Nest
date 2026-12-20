const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Local release signing with the existing Play upload key (free alternative to EAS cloud builds).
 *
 * The keystore and passwords never live in the repo. Point TALKIENEST_SIGNING_PROPERTIES
 * at a private file containing:
 *   TALKIENEST_UPLOAD_STORE_FILE=C:/path/to/upload-keystore.jks
 *   TALKIENEST_UPLOAD_STORE_PASSWORD=...
 *   TALKIENEST_UPLOAD_KEY_ALIAS=...
 *   TALKIENEST_UPLOAD_KEY_PASSWORD=...
 * If the file is missing, release builds keep the default (debug) signing, as before.
 */
const MARKER = '// talkienest-release-signing';

const SIGNING_BLOCK = `
    ${MARKER}
    def tnSigningProps = new Properties()
    def tnSigningPath = System.getenv('TALKIENEST_SIGNING_PROPERTIES')
    if (tnSigningPath != null && file(tnSigningPath).exists()) {
        file(tnSigningPath).withInputStream { tnSigningProps.load(it) }
    }
    signingConfigs {
        if (tnSigningProps['TALKIENEST_UPLOAD_STORE_FILE']) {
            release {
                storeFile file(tnSigningProps['TALKIENEST_UPLOAD_STORE_FILE'])
                storePassword tnSigningProps['TALKIENEST_UPLOAD_STORE_PASSWORD']
                keyAlias tnSigningProps['TALKIENEST_UPLOAD_KEY_ALIAS']
                keyPassword tnSigningProps['TALKIENEST_UPLOAD_KEY_PASSWORD']
            }
        }
    }
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    // Release build type: use the upload key when it was configured, else keep debug signing.
    src = src.replace(
      /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig signingConfigs.findByName(\'release\') ?: signingConfigs.debug',
    );

    // Declare the release signing config just before the android { buildTypes { ... } } block.
    src = src.replace(/(\n\s*)buildTypes\s*\{/, `\n${SIGNING_BLOCK}$1buildTypes {`);

    cfg.modResults.contents = src;
    return cfg;
  });
};
