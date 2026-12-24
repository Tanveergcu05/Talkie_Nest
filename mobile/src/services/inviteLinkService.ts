import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { Linking, Platform } from 'react-native';
import { switchTestServer } from '../config';
import { inviteCodeFrom, testServerFrom } from '../utils/inviteLink';

const CODE_KEY = 'talkienest_invite_code';
const INSTALL_ASKED_KEY = 'talkienest_install_link_read';

const keep = (code: string) => AsyncStorage.setItem(CODE_KEY, code).catch(() => {});

export const forgetInviteCode = () => AsyncStorage.removeItem(CODE_KEY).catch(() => {});

/** Google Play tells the app once which link led to the install. Other installs have no such link. */
async function codeFromInstall(): Promise<string | null> {
  if (Platform.OS !== 'android' || await AsyncStorage.getItem(INSTALL_ASKED_KEY)) return null;
  const code = inviteCodeFrom(await Application.getInstallReferrerAsync());
  await AsyncStorage.setItem(INSTALL_ASKED_KEY, '1');
  return code;
}

/** Calls back with the code of an invite link: opened now, opened earlier, or followed to install the app. */
export function watchInviteCode(onCode: (code: string) => void): () => void {
  let stopped = false;
  let opened = false;
  const onLink = (url: string | null) => {
    const code = inviteCodeFrom(url);
    if (!code || stopped) return;
    const server = testServerFrom(url);
    // Store builds refuse this.
    if (server) void switchTestServer(server).catch(() => {});
    opened = true;
    void keep(code);
    onCode(code);
  };
  const listener = Linking.addEventListener('url', ({ url }) => onLink(url));
  void (async () => {
    onLink(await Linking.getInitialURL().catch(() => null));
    const remembered = await AsyncStorage.getItem(CODE_KEY).catch(() => null)
      ?? await codeFromInstall().catch(() => null);
    // A link that was just opened is newer.
    if (!remembered || opened || stopped) return;
    void keep(remembered);
    onCode(remembered);
  })();
  return () => { stopped = true; listener.remove(); };
}
