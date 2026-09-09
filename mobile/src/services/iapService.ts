import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { Purchase, PurchaseError } from 'react-native-iap';
import { COIN_PRODUCT_IDS, type CoinProductId } from '../constants/products';
import { verifyPurchase, type VerifyPurchaseResult } from './coinsApi';

type IapModule = typeof import('react-native-iap');
type StoreProduct = { id: string; displayPrice?: string };

type PurchaseCallback = {
  resolve: (result: VerifyPurchaseResult) => void;
  reject: (error: Error) => void;
  productId: CoinProductId;
};

type IapSubscription = { remove: () => void };

let connected = false;
let initPromise: Promise<boolean> | null = null;
let updateSub: IapSubscription | null = null;
let errorSub: IapSubscription | null = null;
let pendingPurchase: PurchaseCallback | null = null;
let cachedProducts: StoreProduct[] = [];
let iapModule: IapModule | null | undefined;

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo'
    || Constants.executionEnvironment === 'storeClient';
}

/**
 * Native IAP (NitroModules) is not in Expo Go. Load it only in a dev client / store build.
 * Matches admobService: never crash the JS bundle at import time.
 */
function getIap(): IapModule | null {
  if (iapModule !== undefined) return iapModule;
  if (isExpoGo()) {
    iapModule = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iapModule = require('react-native-iap') as IapModule;
    return iapModule;
  } catch (e) {
    console.warn('[IAP] native module unavailable', e);
    iapModule = null;
    return null;
  }
}

export type IapStatus = {
  connected: boolean;
  /** At least one Play/App Store product SKU resolved for our catalog. */
  productsReady: boolean;
  productCount: number;
  /** True when a real store purchase can be started (or __DEV__ simulation). */
  canPurchase: boolean;
};

function isUserCancelled(error: PurchaseError): boolean {
  const iap = getIap();
  if (!iap) return false;
  return error.code === iap.ErrorCode.UserCancelled;
}

async function handlePurchaseUpdate(purchase: Purchase): Promise<void> {
  const iap = getIap();
  if (!iap) return;
  const token = purchase.purchaseToken?.trim();
  if (!token) {
    pendingPurchase?.reject(new Error('Purchase completed without a token'));
    pendingPurchase = null;
    return;
  }

  const productId = (purchase.productId || pendingPurchase?.productId) as CoinProductId;
  if (!productId || !COIN_PRODUCT_IDS.includes(productId)) {
    pendingPurchase?.reject(new Error('Unknown product purchased'));
    pendingPurchase = null;
    return;
  }

  try {
    const result = await verifyPurchase({
      productId,
      purchaseToken: token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      orderId: purchase.id,
    });
    await iap.finishTransaction({ purchase, isConsumable: true });
    pendingPurchase?.resolve(result);
  } catch (err) {
    pendingPurchase?.reject(err instanceof Error ? err : new Error('Purchase verification failed'));
  } finally {
    pendingPurchase = null;
  }
}

async function processPendingPurchases(): Promise<void> {
  const iap = getIap();
  if (!connected || !iap) return;
  try {
    const purchases = await iap.getAvailablePurchases();
    for (const purchase of purchases) {
      await handlePurchaseUpdate(purchase);
    }
  } catch {
    // Play Store may be unavailable during local dev
  }
}

function attachListeners(): void {
  const iap = getIap();
  if (!iap || updateSub || errorSub) return;
  updateSub = iap.purchaseUpdatedListener((purchase) => {
    void handlePurchaseUpdate(purchase);
  });
  errorSub = iap.purchaseErrorListener((error) => {
    if (isUserCancelled(error)) {
      pendingPurchase?.reject(new Error('Purchase cancelled'));
    } else {
      pendingPurchase?.reject(new Error(error.message || 'Purchase failed'));
    }
    pendingPurchase = null;
  });
}

export function isIapConnected(): boolean {
  return connected;
}

export function shouldUseDevSimulation(): boolean {
  return __DEV__ && !connected;
}

export function getCachedStoreProducts(): StoreProduct[] {
  return cachedProducts;
}

export function areStoreProductsReady(): boolean {
  return cachedProducts.some((p) => COIN_PRODUCT_IDS.includes(p.id as CoinProductId));
}

export function getIapStatus(): IapStatus {
  const productsReady = areStoreProductsReady();
  return {
    connected,
    productsReady,
    productCount: cachedProducts.length,
    canPurchase: productsReady || shouldUseDevSimulation() || (__DEV__ && !connected),
  };
}

export function getLocalizedPrice(productId: CoinProductId, fallback: string): string {
  const product = cachedProducts.find((p) => p.id === productId);
  return product?.displayPrice || fallback;
}

function productAvailableInStore(productId: CoinProductId): boolean {
  return cachedProducts.some((p) => p.id === productId);
}

export async function initIapService(): Promise<boolean> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return false;
  if (connected) return true;
  const iap = getIap();
  if (!iap) return false;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    attachListeners();
    try {
      await iap.initConnection();
      connected = true;
      const products = await iap.fetchProducts({ skus: [...COIN_PRODUCT_IDS], type: 'in-app' });
      cachedProducts = (products ?? []) as StoreProduct[];
      await processPendingPurchases();
      return true;
    } catch {
      connected = false;
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

export async function shutdownIapService(): Promise<void> {
  const iap = getIap();
  if (!connected || !iap) return;
  try {
    await iap.endConnection();
  } catch {
    // ignore
  } finally {
    connected = false;
    cachedProducts = [];
  }
}

async function simulateDevPurchase(productId: CoinProductId): Promise<VerifyPurchaseResult> {
  const token = `dev_sim_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
  return verifyPurchase({
    productId,
    purchaseToken: token,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    orderId: `dev_order_${Date.now()}`,
  });
}

export async function purchaseCoinProduct(productId: CoinProductId): Promise<VerifyPurchaseResult> {
  if (shouldUseDevSimulation()) {
    return simulateDevPurchase(productId);
  }

  const iap = getIap();
  if (!connected) {
    const ready = await initIapService();
    if (!ready) {
      if (__DEV__) return simulateDevPurchase(productId);
      throw new Error(
        'Google Play Billing is not available on this build. Install from Play Store or wait until store billing is connected.',
      );
    }
  }

  if (!productAvailableInStore(productId)) {
    await refreshStoreProducts();
  }
  if (!productAvailableInStore(productId)) {
    if (__DEV__) return simulateDevPurchase(productId);
    throw new Error(
      `Store product "${productId}" is not available yet. Create it in Google Play Console, then try again.`,
    );
  }

  if (pendingPurchase) {
    throw new Error('Another purchase is already in progress');
  }

  if (!iap) {
    if (__DEV__) return simulateDevPurchase(productId);
    throw new Error('Google Play Billing is not available on this build.');
  }

  return new Promise<VerifyPurchaseResult>((resolve, reject) => {
    pendingPurchase = { resolve, reject, productId };
    void iap.requestPurchase({
      request: {
        google: { skus: [productId] },
        apple: { sku: productId },
      },
      type: 'in-app',
    }).catch((err: unknown) => {
      pendingPurchase = null;
      reject(err instanceof Error ? err : new Error('Could not start purchase'));
    });
  });
}

export async function refreshStoreProducts(): Promise<StoreProduct[]> {
  if (!connected) {
    await initIapService();
  }
  const iap = getIap();
  if (!connected || !iap) return cachedProducts;
  try {
    const products = await iap.fetchProducts({ skus: [...COIN_PRODUCT_IDS], type: 'in-app' });
    cachedProducts = (products ?? []) as StoreProduct[];
  } catch {
    // keep previous cache
  }
  return cachedProducts;
}
