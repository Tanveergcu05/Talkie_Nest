/** Google Play consumable product IDs — must match Play Console and mobile catalog. */
export const COIN_PRODUCTS = {
  coins_500: { coins: 500, fallbackPrice: '$4.99' },
  coins_1200: { coins: 1200, fallbackPrice: '$9.99', popular: true },
  coins_3000: { coins: 3000, fallbackPrice: '$19.99' },
} as const;

export type CoinProductId = keyof typeof COIN_PRODUCTS;

export const COIN_PRODUCT_IDS = Object.keys(COIN_PRODUCTS) as CoinProductId[];

export function isValidProductId(productId: string): productId is CoinProductId {
  return productId in COIN_PRODUCTS;
}

export function getCoinsForProduct(productId: string): number {
  if (!isValidProductId(productId)) {
    throw new Error(`Unknown product: ${productId}`);
  }
  return COIN_PRODUCTS[productId].coins;
}
