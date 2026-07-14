#!/usr/bin/env node
/**
 * Ensures secret files and env templates are correctly gitignored.
 * Run: node scripts/validate-secrets-gitignore.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

function read(rel) {
  const p = join(root, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

// Patterns that MUST be ignored
const mustIgnore = [
  { file: '.gitignore', patterns: ['.env*', '!.env.example', '!.env.production.example'] },
  {
    file: 'mobile/.gitignore',
    patterns: [
      'google-services.json',
      'GoogleService-Info.plist',
      'store/google-play-service-account.json',
      '.env.production',
      '*.jks',
      '*.p8',
      '*.p12',
      '*.key',
      '*.pem',
    ],
  },
];

for (const { file, patterns } of mustIgnore) {
  const content = read(file);
  if (!content) {
    errors.push(`Missing ${file}`);
    continue;
  }
  for (const pat of patterns) {
    if (!content.includes(pat)) {
      errors.push(`${file} must include pattern: ${pat}`);
    }
  }
}

// Templates must NOT be ignored (tracked in git)
const mustTrack = [
  '.env.production.example',
  'mobile/.env.production.example',
  'mobile/google-services.json.example',
  'mobile/store/google-play-service-account.json.example',
];

for (const rel of mustTrack) {
  if (!existsSync(join(root, rel))) {
    errors.push(`Missing tracked template: ${rel}`);
  }
}

// git check-ignore: templates should not be ignored
try {
  for (const rel of mustTrack) {
    try {
      execSync(`git check-ignore -q "${rel}"`, { cwd: root, stdio: 'pipe' });
      errors.push(`${rel} is gitignored but should be tracked`);
    } catch {
      // exit 1 = not ignored (good)
    }
  }

  const secretPaths = [
    '.env.production',
    'mobile/google-services.json',
    'mobile/store/google-play-service-account.json',
  ];
  for (const rel of secretPaths) {
    // Only test if file exists OR pattern should still apply via .gitignore rules
    const gi = read('.gitignore') + read('mobile/.gitignore');
    const base = rel.split('/').pop();
    if (!gi.includes(base) && !gi.includes(rel)) {
      errors.push(`No gitignore rule found for ${rel}`);
    }
  }
} catch {
  // git not available — skip check-ignore
}

if (errors.length) {
  console.error('Secrets gitignore validation FAILED:');
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}

console.log('Secrets gitignore validation passed.');
