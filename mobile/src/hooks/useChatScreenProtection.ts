import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { IS_STORE_BUILD } from '../constants/links';

const CHAT_CAPTURE_KEY = 'talkienest-chat';

/**
 * Block screenshots / screen recording while chat (or chat media) is on screen.
 * Test builds allow them, so that a problem in a chat can be shown.
 * Android: FLAG_SECURE. iOS 13+: system screenshot/recording block.
 */
export function useChatScreenProtection(enabled = true): void {
  useEffect(() => {
    if (!enabled || !IS_STORE_BUILD) return;
    let active = true;

    void (async () => {
      try {
        await ScreenCapture.preventScreenCaptureAsync(CHAT_CAPTURE_KEY);
      } catch {
        // Expo Go / missing native module — ignore
      }
    })();

    return () => {
      active = false;
      void ScreenCapture.allowScreenCaptureAsync(CHAT_CAPTURE_KEY).catch(() => {});
    };
  }, [enabled]);
}

/** Soft notice if a screenshot still slips through (rare / OS gaps). */
export function useChatScreenshotAlert(onScreenshot?: () => void): void {
  useEffect(() => {
    if (Platform.OS === 'web' || !onScreenshot) return;
    let sub: { remove: () => void } | undefined;
    try {
      sub = ScreenCapture.addScreenshotListener(() => {
        onScreenshot();
      });
    } catch {
      // unsupported
    }
    return () => sub?.remove();
  }, [onScreenshot]);
}
