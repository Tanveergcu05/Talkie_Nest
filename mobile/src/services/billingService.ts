import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { CoinWalletInfo } from './coinsApi';
import {
  initIapService,
  purchaseCoinProduct,
  shouldUseDevSimulation,
} from './iapService';
import { COIN_PACKAGES, type CoinProductId } from '../constants/products';

export interface CoinPackage {
  id: CoinProductId;
  amount: number;
  priceLabel: string;
  androidProductId: string;
  iosProductId: string;
  popular?: boolean;
}

/** Matches mobile/src/constants/products.ts and Google Play product IDs. */
export const COIN_PACKAGES_LEGACY: CoinPackage[] = COIN_PACKAGES.map((p) => ({
  id: p.productId,
  amount: p.amount,
  priceLabel: p.price,
  androidProductId: p.productId,
  iosProductId: p.productId,
  popular: p.popular,
}));

export type PurchaseResult =
  | { success: true; wallet: CoinWalletInfo }
  | { success: false; error: string; cancelled?: boolean };

function devPurchasesEnabled(): boolean {
  const extra = Constants.expoConfig?.extra as { billingTestMode?: boolean } | undefined;
  return extra?.billingTestMode === true
    || process.env.EXPO_PUBLIC_BILLING_TEST_MODE === '1'
    || process.env.EXPO_PUBLIC_BILLING_TEST_MODE === 'true'
    || __DEV__;
}

export function getPackageById(packageId: string): CoinPackage | undefined {
  return COIN_PACKAGES_LEGACY.find((p) => p.id === packageId);
}

/** Orchestrates native store purchase + server verification via iapService. */
export async function purchasePackage(packageId: string): Promise<PurchaseResult> {
  const pkg = getPackageById(packageId);
  if (!pkg) return { success: false, error: 'Unknown coin package' };

  try {
    await initIapService();
    const result = await purchaseCoinProduct(pkg.id);
    return {
      success: true,
      wallet: {
        balance: result.balance,
        hasPurchased: result.hasPurchased ?? true,
        welcomeBonusClaimed: result.welcomeBonusClaimed ?? false,
        welcomeBonusUnlocked: result.welcomeBonusUnlocked ?? false,
      },
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Purchase could not be completed';
    if (msg.toLowerCase().includes('cancel')) {
      return { success: false, error: msg, cancelled: true };
    }
    if (!devPurchasesEnabled() && shouldUseDevSimulation()) {
      return {
        success: false,
        error: Platform.OS === 'ios'
          ? 'App Store purchases require a store build with products configured.'
          : 'Google Play billing is not available on this device.',
      };
    }
    return { success: false, error: msg };
  }
}

export async function restorePurchases(): Promise<PurchaseResult> {
  return { success: false, error: 'Restore is handled automatically when the store reconnects.' };
}
