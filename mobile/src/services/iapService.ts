import { Platform } from 'react-native';
import {
  initConnection,
  endConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  purchaseUpdatedListener,
  purchaseErrorListener,
  getAvailablePurchases,
  type Product,
  type ProductOrSubscription,
  type Purchase,
  type PurchaseError,
  ErrorCode,
} from 'react-native-iap';
import { COIN_PRODUCT_IDS, type CoinProductId } from '../constants/products';
import { verifyPurchase, type CoinWalletInfo, type VerifyPurchaseResult } from './coinsApi';

type PurchaseCallback = {
  resolve: (result: VerifyPurchaseResult) => void;
  reject: (error: Error) => void;
  productId: CoinProductId;
};

let connected = false;
let initPromise: Promise<boolean> | null = null;
let updateSub: ReturnType<typeof purchaseUpdatedListener> | null = null;
let errorSub: ReturnType<typeof purchaseErrorListener> | null = null;
let pendingPurchase: PurchaseCallback | null = null;
let cachedProducts: Product[] = [];

function cacheInAppProducts(items: ProductOrSubscription[] | null | undefined): Product[] {
  return (items ?? []).filter((item): item is Product => item.type === 'in-app');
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
  return error.code === ErrorCode.UserCancelled;
}

async function handlePurchaseUpdate(purchase: Purchase): Promise<void> {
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
    await finishTransaction({ purchase, isConsumable: true });
    pendingPurchase?.resolve(result);
  } catch (err) {
    pendingPurchase?.reject(err instanceof Error ? err : new Error('Purchase verification failed'));
  } finally {
    pendingPurchase = null;
  }
}

async function processPendingPurchases(): Promise<void> {
  if (!connected) return;
  try {
    const purchases = await getAvailablePurchases();
    for (const purchase of purchases) {
      await handlePurchaseUpdate(purchase);
    }
  } catch {
    // Play Store may be unavailable during local dev
  }
}

function attachListeners(): void {
  if (updateSub || errorSub) return;
  updateSub = purchaseUpdatedListener((purchase) => {
    void handlePurchaseUpdate(purchase);
  });
  errorSub = purchaseErrorListener((error) => {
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

export function getCachedStoreProducts(): Product[] {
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
  if (initPromise) return initPromise;

  initPromise = (async () => {
    attachListeners();
    try {
      await initConnection();
      connected = true;
      const products = await fetchProducts({ skus: [...COIN_PRODUCT_IDS], type: 'in-app' });
      cachedProducts = cacheInAppProducts(products);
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
  try {
    updateSub?.remove();
    errorSub?.remove();
  } catch {
    // ignore
  }
  updateSub = null;
  errorSub = null;
  if (!connected) {
    cachedProducts = [];
    return;
  }
  try {
    await endConnection();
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

  return new Promise<VerifyPurchaseResult>((resolve, reject) => {
    pendingPurchase = { resolve, reject, productId };
    void requestPurchase({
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

export async function refreshStoreProducts(): Promise<Product[]> {
  if (!connected) {
    await initIapService();
  }
  if (!connected) return cachedProducts;
  try {
    const products = await fetchProducts({ skus: [...COIN_PRODUCT_IDS], type: 'in-app' });
    cachedProducts = cacheInAppProducts(products);
  } catch {
    // keep previous cache
  }
  return cachedProducts;
}
