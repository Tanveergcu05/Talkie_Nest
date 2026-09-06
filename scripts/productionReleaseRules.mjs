/**
 * Production-release evaluation from actual release config files.
 * READY only when real production endpoints, secrets, and store credentials exist.
 * Missing placeholders must never be treated as a passing production config.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export const RELEASE_REPORT_PATH = 'docs/PRODUCTION-RELEASE-REPORT.md';
export const RECOMMENDATION_LINE = /^RELEASE RECOMMENDATION:\s*(READY|NOT READY)\s*$/m;
const PLACEHOLDER = /yourdomain\.com|example\.com|REPLACE_WITH|change-me|XXXXXXXX/i;

function read(root, rel, readOverride) {
  if (readOverride) {
    const overridden = readOverride(rel);
    if (overridden !== null) return overridden;
  }
  const path = join(root, rel);
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
}

function exists(root, rel, readOverride) {
  if (readOverride) {
    const overridden = readOverride(rel);
    if (overridden !== null) return true;
  }
  return existsSync(join(root, rel));
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** @returns {{ verdict: 'READY' | 'NOT READY', blockers: string[], warnings: string[] }} */
export function evaluateProductionRelease(options = {}) {
  const root = options.root || defaultRoot;
  const readOverride = options.readOverride;
  const blockers = [];
  const warnings = [];

  if (!exists(root, '.env.production', readOverride)) {
    blockers.push('No .env.production — production secrets and live HTTPS origins are not configured');
  } else {
    const envFile = read(root, '.env.production', readOverride) || '';
    if (PLACEHOLDER.test(envFile)) {
      blockers.push('.env.production still contains placeholder domain/secrets');
    }
    if (!/NODE_ENV=production/.test(envFile)) {
      blockers.push('.env.production must set NODE_ENV=production');
    }
    if (!/CORS_ORIGIN=https:\/\//.test(envFile)) {
      blockers.push('.env.production CORS_ORIGIN must be a real HTTPS origin');
    }
  }

  const easRaw = read(root, 'mobile/eas.json', readOverride);
  const eas = easRaw ? parseJson(easRaw) : null;
  if (!eas) {
    blockers.push('mobile/eas.json missing or invalid');
  } else {
    const prodEnv = eas.build?.production?.env || {};
    const api = String(prodEnv.EXPO_PUBLIC_API_URL || '');
    if (!api.startsWith('https://') || PLACEHOLDER.test(api)) {
      blockers.push(
        `EAS production EXPO_PUBLIC_API_URL is not a live HTTPS API (${api || 'empty'})`,
      );
    }
    if (eas.build?.production?.android?.buildType !== 'app-bundle') {
      blockers.push('EAS production Android buildType must be app-bundle');
    }
    if (prodEnv.EXPO_PUBLIC_BILLING_TEST_MODE === 'true' || prodEnv.EXPO_PUBLIC_BILLING_TEST_MODE === '1') {
      blockers.push('EAS production must not enable EXPO_PUBLIC_BILLING_TEST_MODE');
    }
    if (eas.build?.preview?.env?.EXPO_PUBLIC_API_URL?.startsWith('http://')) {
      warnings.push('EAS preview API is HTTP (LAN QA only — not a store build)');
    }
  }

  if (!exists(root, 'mobile/google-services.json', readOverride)) {
    blockers.push('mobile/google-services.json missing — production FCM / Phone Auth cannot ship');
  }

  if (!exists(root, 'mobile/store/google-play-service-account.json', readOverride)) {
    blockers.push('Play billing service account JSON missing — production IAP verify cannot run');
  }

  const appConfig = read(root, 'mobile/app.config.ts', readOverride) || '';
  if (appConfig && !appConfig.includes('usesCleartextTraffic: !isProduction')) {
    warnings.push('Confirm production Android builds disable cleartext HTTP');
  }

  const exampleEnv = read(root, '.env.production.example', readOverride) || '';
  if (exampleEnv && !/NODE_ENV=production/.test(exampleEnv)) {
    blockers.push('.env.production.example must document NODE_ENV=production');
  }

  const aabPresent = exists(root, 'mobile/dist', readOverride)
    || exists(root, 'dist/app-release.aab', readOverride);
  if (!aabPresent) {
    blockers.push('No production AAB/APK artifact in this environment (EAS production build not run)');
  }

  return {
    verdict: blockers.length === 0 ? 'READY' : 'NOT READY',
    blockers,
    warnings,
  };
}

const REQUIRED_REPORT_HEADINGS = [
  'Build result',
  'Tests result',
  'Critical user journeys',
  'Known limitations',
  'Remaining warnings',
  'Remaining risks',
  'Release recommendation',
];

/** @returns {{ ok: boolean, errors: string[], warnings: string[], evaluation: object }} */
export function validateProductionReleaseReport(options = {}) {
  const root = options.root || defaultRoot;
  const errors = [];
  const evaluation = evaluateProductionRelease(options);
  const report = read(root, RELEASE_REPORT_PATH, options.readOverride);

  if (!report) {
    errors.push(`Missing ${RELEASE_REPORT_PATH}`);
    return { ok: false, errors, warnings: evaluation.warnings, evaluation };
  }

  for (const heading of REQUIRED_REPORT_HEADINGS) {
    if (!report.includes(heading)) {
      errors.push(`Release report missing section: ${heading}`);
    }
  }

  const match = report.match(RECOMMENDATION_LINE);
  if (!match) {
    errors.push('Report must contain exactly: RELEASE RECOMMENDATION: READY|NOT READY');
  } else if (match[1] !== evaluation.verdict) {
    errors.push(
      `Report says ${match[1]} but production config evaluation is ${evaluation.verdict}`,
    );
  }

  if (evaluation.verdict === 'NOT READY' && /RELEASE RECOMMENDATION:\s*READY/.test(report)) {
    errors.push('Must not claim READY while production blockers remain');
  }

  if (evaluation.verdict === 'READY' && !/PRODUCTION BUILD:\s*PASS/.test(report)) {
    errors.push('READY requires PRODUCTION BUILD: PASS in the report');
  }

  const pkg = read(root, 'package.json', options.readOverride) || '';
  if (pkg && !pkg.includes('"validate:production-release"')) {
    errors.push('package.json must expose validate:production-release');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings: evaluation.warnings,
    evaluation,
  };
}
