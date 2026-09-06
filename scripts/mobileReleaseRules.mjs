import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAppConfigPermissions } from './permissionPolicy.mjs';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGE_NAME = 'com.talkienest.app';

function extractCoinProductIds(source) {
  return [...source.matchAll(/^\s*(coins_\d+):/gm)].map((m) => m[1]).sort();
}

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateMobileRelease(options = {}) {
  const root = options.root || defaultRoot;
  const easOnly = options.easOnly === true;
  const errors = [];
  const warnings = [];

  const fail = (msg) => errors.push(msg);
  const warn = (msg) => warnings.push(msg);

  const read = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return overridden;
    }
    const path = join(root, rel);
    if (!existsSync(path)) return null;
    return readFileSync(path, 'utf8');
  };

  const exists = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return true;
    }
    return existsSync(join(root, rel));
  };

  // ── EAS config ──────────────────────────────────────────────────────────────
  const easRaw = read('mobile/eas.json');
  if (!easRaw) {
    fail('mobile/eas.json not found');
    return { ok: false, errors, warnings };
  }

  let eas;
  try {
    eas = JSON.parse(easRaw);
  } catch (err) {
    fail(`mobile/eas.json invalid JSON: ${err.message}`);
    return { ok: false, errors, warnings };
  }

  if (!eas.cli?.version) fail('eas.json: cli.version is required');
  if (eas.cli?.appVersionSource !== 'remote') {
    warn('eas.json: appVersionSource should be "remote" for store builds');
  }

  const baseNode = eas.build?.base?.node ?? '';
  if (!String(baseNode).startsWith('22')) {
    fail(`eas.json base.node must be 22.x (got ${baseNode || 'missing'})`);
  }

  for (const profile of ['development', 'preview', 'production']) {
    if (!eas.build?.[profile]) fail(`eas.json: missing build profile "${profile}"`);
  }

  const preview = eas.build?.preview;
  if (preview) {
    if (preview.distribution !== 'internal') fail('eas.json preview: distribution must be "internal"');
    if (preview.android?.buildType !== 'apk') fail('eas.json preview: android.buildType must be "apk"');
    for (const key of ['APP_VARIANT', 'EXPO_PUBLIC_API_URL', 'GOOGLE_SERVICES_JSON']) {
      if (!preview.env?.[key]) fail(`eas.json preview.env: missing ${key}`);
    }
    if (preview.env?.APP_VARIANT !== 'preview') fail('eas.json preview.env: APP_VARIANT must be "preview"');
  }

  const production = eas.build?.production;
  if (production) {
    if (production.distribution !== 'store') fail('eas.json production: distribution must be "store"');
    if (production.android?.buildType !== 'app-bundle') {
      fail('eas.json production: android.buildType must be "app-bundle" (AAB)');
    }
    if (!production.autoIncrement) warn('eas.json production: autoIncrement recommended for store builds');

    const prodEnv = production.env ?? {};
    for (const key of [
      'APP_VARIANT',
      'EXPO_PUBLIC_API_URL',
      'EXPO_PUBLIC_PRIVACY_POLICY_URL',
      'EXPO_PUBLIC_TERMS_OF_SERVICE_URL',
      'GOOGLE_SERVICES_JSON',
    ]) {
      if (!prodEnv[key]) fail(`eas.json production.env: missing ${key}`);
    }
    if (prodEnv.APP_VARIANT !== 'production') {
      fail('eas.json production.env: APP_VARIANT must be "production"');
    }
    const apiUrl = prodEnv.EXPO_PUBLIC_API_URL ?? '';
    if (apiUrl.startsWith('http://')) {
      fail('eas.json production.env: EXPO_PUBLIC_API_URL must use HTTPS');
    }
    if (apiUrl.includes('yourdomain.com') || apiUrl.includes('localhost')) {
      warn('eas.json production: EXPO_PUBLIC_API_URL is still a placeholder — set EAS secret before store submit');
    }
  }

  const submit = eas.submit?.production;
  if (!submit?.android?.serviceAccountKeyPath) {
    fail('eas.json submit.production.android.serviceAccountKeyPath is required');
  } else if (!submit.android.serviceAccountKeyPath.includes('google-play-service-account')) {
    warn('eas.json: serviceAccountKeyPath should point to google-play-service-account.json');
  }
  if (submit?.ios?.appleId?.includes('example.com')) {
    warn('eas.json submit.production.ios: replace placeholder Apple ID before iOS submit');
  }

  // ── App config & package identity ─────────────────────────────────────────
  if (!exists('mobile/app.config.ts')) fail('mobile/app.config.ts not found');
  else {
    const appConfig = read('mobile/app.config.ts');
    if (!appConfig.includes(`package: '${PACKAGE_NAME}'`) && !appConfig.includes(`package: "${PACKAGE_NAME}"`)) {
      fail(`app.config.ts android.package must be ${PACKAGE_NAME}`);
    }
    if (!appConfig.includes(`bundleIdentifier: '${PACKAGE_NAME}'`) && !appConfig.includes(`bundleIdentifier: "${PACKAGE_NAME}"`)) {
      fail(`app.config.ts ios.bundleIdentifier must be ${PACKAGE_NAME}`);
    }
    if (!appConfig.includes('usesCleartextTraffic: !isProduction')) {
      fail('app.config.ts must disable cleartext traffic in production builds');
    }
    if (!appConfig.includes('EXPO_PUBLIC_API_URL')) {
      fail('app.config.ts must read EXPO_PUBLIC_API_URL for production API');
    }
    const permCheck = validateAppConfigPermissions(appConfig);
    for (const err of permCheck.errors) fail(err);
  }

  if (easOnly) {
    return finalize(errors, warnings);
  }

  // ── IAP catalog parity (mobile ↔ server) ───────────────────────────────────
  const mobileProducts = read('mobile/src/constants/products.ts');
  const serverProducts = read('server/constants/products.ts');
  if (!mobileProducts) fail('mobile/src/constants/products.ts not found');
  if (!serverProducts) fail('server/constants/products.ts not found');
  if (mobileProducts && serverProducts) {
    const mobileIds = extractCoinProductIds(mobileProducts);
    const serverIds = extractCoinProductIds(serverProducts);
    if (mobileIds.length === 0) fail('mobile products.ts: no coins_* product IDs found');
    if (JSON.stringify(mobileIds) !== JSON.stringify(serverIds)) {
      fail(`IAP product ID mismatch — mobile [${mobileIds}] vs server [${serverIds}]`);
    }
  }

  // ── Store assets & templates ────────────────────────────────────────────────
  for (const rel of [
    'mobile/assets/icon.png',
    'mobile/assets/splash-icon.png',
    'mobile/assets/android-icon-foreground.png',
    'mobile/.env.production.example',
    'mobile/google-services.json.example',
    'mobile/store/google-play-service-account.json.example',
    'mobile/src/serverHost.production.example.json',
    'mobile/store/submit-checklist.md',
    'mobile/store/play-store-listing.md',
  ]) {
    if (!exists(rel)) fail(`Missing mobile release file: ${rel}`);
  }

  const prodHostExample = read('mobile/src/serverHost.production.example.json');
  if (prodHostExample) {
    try {
      const hostCfg = JSON.parse(prodHostExample);
      if (hostCfg.useHttps !== true) fail('serverHost.production.example.json must set useHttps: true');
      if (!hostCfg.host || hostCfg.host.includes('yourdomain')) {
        warn('serverHost.production.example.json host is still a placeholder');
      }
    } catch {
      fail('serverHost.production.example.json is invalid JSON');
    }
  }

  // ── Mobile npm scripts ──────────────────────────────────────────────────────
  const mobilePkg = read('mobile/package.json');
  if (!mobilePkg) fail('mobile/package.json not found');
  else {
    for (const script of ['eas:production', 'eas:submit', 'eas:preview']) {
      if (!mobilePkg.includes(`"${script}"`)) fail(`mobile/package.json missing script: ${script}`);
    }
  }

  const rootPkg = read('package.json');
  if (rootPkg && !rootPkg.includes('validate:mobile')) {
    fail('package.json must expose validate:mobile script');
  }

  // ── Local secrets must not ship ─────────────────────────────────────────────
  for (const rel of [
    'mobile/google-services.json',
    'mobile/store/google-play-service-account.json',
    'mobile/.env.production',
  ]) {
    if (exists(rel)) warn(`${rel} exists locally — ensure gitignored, never committed`);
  }

  return finalize(errors, warnings);
}

function finalize(errors, warnings) {
  return { ok: errors.length === 0, errors, warnings };
}

function printResult({ ok, errors, warnings }, label) {
  if (warnings.length) {
    console.log('\nWarnings:');
    warnings.forEach((w) => console.log(`  ⚠ ${w}`));
  }
  if (!ok) {
    console.error(`\n${label} FAILED:`);
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    return 1;
  }
  console.log(`${label} passed.`);
  if (warnings.length) console.log(`  (${warnings.length} warning(s) — review before store submit)`);
  return 0;
}

export function runMobileReleaseCli(options = {}) {
  const easOnly = options.easOnly === true;
  const label = easOnly ? 'EAS config validation' : 'Mobile release validation';
  const result = validateMobileRelease({ ...options, easOnly });
  return printResult(result, label);
}
