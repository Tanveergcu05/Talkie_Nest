/**
 * Enable Firebase Phone Auth + register Android debug SHA-1 for TalkieNest.
 * Uses mobile/store/fcm-service-account.json
 *
 * Usage: node scripts/setup-firebase-phone-auth.mjs
 *
 * Note: If Authentication was never opened in Firebase Console, Identity Toolkit
 * config may be missing (CONFIGURATION_NOT_FOUND). Open Console once, then re-run.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { execSync } from 'child_process';

const require = createRequire(import.meta.url);
const { GoogleAuth } = require('google-auth-library');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const saPath = path.join(root, 'mobile', 'store', 'fcm-service-account.json');

const DEBUG_SHA1 = 'D0394FDB66683F52589E25E7DBB597A496EE24F6';
const TEST_PHONES = {
  '+15555550100': '123456',
  '+923001234567': '123456',
};

function readSha1FromKeystore() {
  try {
    const ks = path.join(process.env.USERPROFILE || process.env.HOME || '', '.android', 'debug.keystore');
    const keytool = [
      path.join(process.env.JAVA_HOME || '', 'bin', 'keytool.exe'),
      'C:\\Program Files\\Android\\Android Studio\\jbr\\bin\\keytool.exe',
      'keytool',
    ].find((p) => p === 'keytool' || fs.existsSync(p));
    if (!keytool || !fs.existsSync(ks)) return DEBUG_SHA1;
    const out = execSync(
      `"${keytool}" -list -v -keystore "${ks}" -alias androiddebugkey -storepass android -keypass android`,
      { encoding: 'utf8' },
    );
    const m = out.match(/SHA1:\s*([0-9A-Fa-f:]+)/);
    return m ? m[1].replace(/:/g, '').toUpperCase() : DEBUG_SHA1;
  } catch {
    return DEBUG_SHA1;
  }
}

async function main() {
  if (!fs.existsSync(saPath)) {
    throw new Error(`Missing service account: ${saPath}`);
  }
  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
  const projectId = sa.project_id;
  const auth = new GoogleAuth({
    credentials: sa,
    scopes: [
      'https://www.googleapis.com/auth/cloud-platform',
      'https://www.googleapis.com/auth/firebase',
      'https://www.googleapis.com/auth/identitytoolkit',
    ],
  });
  const client = await auth.getClient();
  const token = (await client.getAccessToken()).token;
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  console.log(`Project: ${projectId}`);

  // List Android apps
  const appsRes = await fetch(
    `https://firebase.googleapis.com/v1beta1/projects/${projectId}/androidApps`,
    { headers },
  );
  const appsBody = await appsRes.json();
  console.log('Android apps status:', appsRes.status);
  const apps = appsBody.apps || [];
  const androidApp = apps.find((a) => a.packageName === 'com.talkienest.app') || apps[0];
  if (androidApp) {
    console.log('Android app:', androidApp.name, androidApp.packageName);
    const sha1 = readSha1FromKeystore();
    console.log('Registering debug SHA-1:', sha1);
    const shaRes = await fetch(
      `https://firebase.googleapis.com/v1beta1/${androidApp.name}/sha`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ shaHash: sha1, certType: 'SHA_1' }),
      },
    );
    const shaText = await shaRes.text();
    console.log('SHA register:', shaRes.status, shaText.slice(0, 300));
  } else {
    console.warn('No Android app found in Firebase project — create Android app with package com.talkienest.app');
  }

  // Enable phone provider
  const patchRes = await fetch(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${projectId}/config?updateMask=signIn.phoneNumber.enabled,signIn.phoneNumber.testPhoneNumbers`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        signIn: {
          phoneNumber: {
            enabled: true,
            testPhoneNumbers: TEST_PHONES,
          },
        },
      }),
    },
  );
  const patchText = await patchRes.text();
  console.log('Phone Auth patch:', patchRes.status, patchText.slice(0, 600));

  if (patchRes.status === 404) {
    console.log(`
CONFIGURATION_NOT_FOUND — Firebase Authentication is not initialized yet.

Open this URL once (logged into the Firebase owner account), click Get started,
enable Phone provider, then re-run this script:

https://console.firebase.google.com/project/${projectId}/authentication/providers
`);
    process.exitCode = 2;
    return;
  }

  if (!patchRes.ok) {
    process.exitCode = 1;
    return;
  }

  console.log('Phone Auth enabled. Test numbers:');
  for (const [phone, code] of Object.entries(TEST_PHONES)) {
    console.log(`  ${phone} → code ${code}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
