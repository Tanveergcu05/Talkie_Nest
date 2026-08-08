/**
 * Google Play consumable product IDs — must match Play Console and server catalog.
 * Package: com.talkienest.app
 * Create these as Managed products (consumable) in Play Console → Monetize → Products.
 * Coin buy path is Google Play Billing only for now; other payment methods come later.
 */
export const COIN_PRODUCTS = {
  coins_500: { coins: 500, fallbackPrice: '$4.99' },
  coins_1200: { coins: 1200, fallbackPrice: '$9.99', popular: true },
  coins_3000: { coins: 3000, fallbackPrice: '$19.99' },
} as const;

export type CoinProductId = keyof typeof COIN_PRODUCTS;

export const COIN_PRODUCT_IDS = Object.keys(COIN_PRODUCTS) as CoinProductId[];

export const COIN_PACKAGES = COIN_PRODUCT_IDS.map((productId) => ({
  productId,
  amount: COIN_PRODUCTS[productId].coins,
  price: COIN_PRODUCTS[productId].fallbackPrice,
  popular: 'popular' in COIN_PRODUCTS[productId] && COIN_PRODUCTS[productId].popular === true,
}));
