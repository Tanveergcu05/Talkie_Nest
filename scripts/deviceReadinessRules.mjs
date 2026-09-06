/**
 * Device-readiness gate: checklist integrity + wiring.
 * Does not assert that physical-device tests passed.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export const DEVICE_CHECKLIST_PATH = 'docs/DEVICE-TEST-CHECKLIST.md';

export const REQUIRED_HEADINGS = [
  'AUTOMATED VERIFIED',
  'MANUAL DEVICE VERIFICATION REQUIRED',
  'Fresh installation',
  'First launch',
  'Permissions',
  'Login / authentication',
  'Major features',
  'Navigation',
  'Network',
  'Offline mode',
  'Camera, microphone, and media',
  'Notifications',
  'Background and foreground',
  'Screen lock and unlock',
  'App restart',
  'App force close',
  'Update from previous version',
  'Error states',
  'Slow network',
  'Low-end device',
];

export const REQUIRED_COLUMNS = [
  'Action',
  'Expected result',
  'Actual result',
  'PASS/FAIL',
  'Notes',
];

export const NOT_PERFORMED_MARKER = 'PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED';

const FORBIDDEN_CLAIMS = [
  /physical[- ]device testing has passed/i,
  /tested on a real device:\s*pass/i,
  /all manual device tests passed/i,
];

const TEST_ROW = /^\|\s*[A-Z]{2}-\d{2}\s*\|/;

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateDeviceReadiness(options = {}) {
  const root = options.root || defaultRoot;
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

  const checklist = read(DEVICE_CHECKLIST_PATH);
  if (!checklist) {
    fail(`Missing ${DEVICE_CHECKLIST_PATH}`);
    return { ok: false, errors, warnings };
  }

  if (!checklist.includes(NOT_PERFORMED_MARKER)) {
    fail(`Checklist must state ${NOT_PERFORMED_MARKER} until a real device run is filled in`);
  }

  for (const heading of REQUIRED_HEADINGS) {
    if (!checklist.includes(heading)) {
      fail(`Checklist missing required section: ${heading}`);
    }
  }

  const header = checklist.split('\n').find((line) => line.includes('| ID |') && line.includes('Action'));
  if (!header) {
    fail('Checklist must include a table header with | ID | Action | …');
  } else {
    for (const col of REQUIRED_COLUMNS) {
      if (!header.includes(col)) fail(`Checklist table header missing column: ${col}`);
    }
  }

  const testRows = checklist.split('\n').filter((line) => TEST_ROW.test(line));
  if (testRows.length < 60) {
    fail(`Checklist must define at least 60 device tests (found ${testRows.length})`);
  }

  const manualBlock = checklist.split('MANUAL DEVICE VERIFICATION REQUIRED')[1] || '';
  const manualRows = manualBlock.split('\n').filter((line) => TEST_ROW.test(line));
  const filledPass = manualRows.filter((line) => /\|\s*PASS\s*\|/.test(line));
  if (filledPass.length) {
    fail('Manual rows must not be pre-filled PASS — physical-device results can only be recorded after a real device run');
  }

  for (const claim of FORBIDDEN_CLAIMS) {
    if (claim.test(checklist)) {
      fail('Checklist must not claim physical-device testing passed');
    }
  }

  const pkg = read('package.json');
  if (!pkg) fail('Missing package.json');
  else {
    for (const script of ['validate:device', 'verify:device']) {
      if (!pkg.includes(`"${script}"`)) fail(`package.json missing script: ${script}`);
    }
  }

  const ci = read('.github/workflows/ci.yml');
  if (ci && !ci.includes('validate:device')) {
    fail('ci.yml must run validate:device');
  }

  const appConfig = read('mobile/app.config.ts');
  if (appConfig) {
    for (const perm of ['CAMERA', 'RECORD_AUDIO', 'POST_NOTIFICATIONS', 'READ_MEDIA_IMAGES']) {
      if (!appConfig.includes(perm)) warn(`mobile/app.config.ts does not mention ${perm}`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
