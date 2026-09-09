import React, {
  createContext, useContext, useEffect, useMemo, useState,
} from 'react';
import { NativeModules } from 'react-native';
import type { NetInfoState } from '@react-native-community/netinfo';

type NetInfoDefault = typeof import('@react-native-community/netinfo').default;

type NetworkContextValue = {
  /** True when device has usable internet (Wi‑Fi/cellular). */
  isOnline: boolean;
  /** NetInfo finished first check */
  ready: boolean;
};

const NetworkContext = createContext<NetworkContextValue>({
  isOnline: true,
  ready: false,
});

/** Avoid red-screen when APK was built before netinfo was linked. */
function loadNetInfo(): NetInfoDefault | null {
  if (!NativeModules.RNCNetInfo) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-community/netinfo').default as NetInfoDefault;
  } catch {
    return null;
  }
}

const NetInfo = loadNetInfo();

function stateIsOnline(state: NetInfoState): boolean {
  // Wi‑Fi / cellular up = online. Android often sets isInternetReachable=false
  // on LAN (local API) which falsely showed “You’re offline” on signup.
  if (state.isConnected === false) return false;
  return true;
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!NetInfo) {
      setIsOnline(true);
      setReady(true);
      return;
    }

    let mounted = true;
    NetInfo.fetch().then((state) => {
      if (!mounted) return;
      setIsOnline(stateIsOnline(state));
      setReady(true);
    }).catch(() => {
      if (!mounted) return;
      setReady(true);
    });

    const unsub = NetInfo.addEventListener((state) => {
      setIsOnline(stateIsOnline(state));
      setReady(true);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const value = useMemo(() => ({ isOnline, ready }), [isOnline, ready]);
  return (
    <NetworkContext.Provider value={value}>
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork(): NetworkContextValue {
  return useContext(NetworkContext);
}

/** Subscribe outside React (e.g. services). */
export function subscribeNetwork(listener: (online: boolean) => void): () => void {
  if (!NetInfo) {
    listener(true);
    return () => {};
  }
  let last: boolean | null = null;
  const emit = (state: NetInfoState) => {
    const online = stateIsOnline(state);
    if (last === online) return;
    last = online;
    listener(online);
  };
  NetInfo.fetch().then(emit).catch(() => {});
  return NetInfo.addEventListener(emit);
}

export function fetchIsOnline(): Promise<boolean> {
  if (!NetInfo) return Promise.resolve(true);
  return NetInfo.fetch().then(stateIsOnline).catch(() => true);
}
