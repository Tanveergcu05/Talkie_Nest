import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Text } from './ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Coins, Gift, TrendingUp, Minus, Star, Play } from 'lucide-react-native';
import { spacing, radius, cardShadow, type AppColorPalette, fontSizes } from '../theme';
import GradientButton from './ui/GradientButton';
import { AD_REWARD_COINS } from '../constants/admob';
import { useAppTheme } from '../context/ThemeContext';
import { toUserMessage } from '../utils/userFacingError';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import AppNotice from './ui/AppNotice';
import {
  getCoinWallet, getCoinHistory, claimWelcomeBonus,
  getDailyRewardStatus, claimDailyReward, claimAdReward, getAdRewardStatus, DailyRewardStatus,
  CoinTransaction, CoinWalletInfo,
} from '../services/coinsApi';
import { showRewardedAd } from '../services/admobService';
import { COIN_PACKAGES, COIN_PRODUCTS, type CoinProductId } from '../constants/products';
import {
  initIapService, purchaseCoinProduct, getLocalizedPrice, refreshStoreProducts,
  getIapStatus, type IapStatus,
} from '../services/iapService';

interface Props {
  userId: string;
  onClose: () => void;
  onWalletUpdate: (wallet: CoinWalletInfo) => void;
}

const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

function formatDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function HistoryIcon({ type, colors }: { type: CoinTransaction['type']; colors: AppColorPalette }) {
  if (type === 'welcome' || type === 'bonus') return <Gift size={16} color={colors.emerald400} />;
  if (type === 'purchase') return <TrendingUp size={16} color={colors.accent} />;
  return <Minus size={16} color={colors.orange400} />;
}

export default function CoinsScreen({ userId, onClose, onWalletUpdate }: Props) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const cardShadowStyle = cardShadow(isDark);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const cancelledRef = useRef(false);

  const [wallet, setWallet] = useState<CoinWalletInfo | null>(null);
  const [history, setHistory] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [buying, setBuying] = useState<CoinProductId | null>(null);
  const [iapStatus, setIapStatus] = useState<IapStatus>({
    connected: false, productsReady: false, productCount: 0, canPurchase: __DEV__,
  });
  const [iapChecked, setIapChecked] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [dailyStatus, setDailyStatus] = useState<DailyRewardStatus | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const claimingDailyRef = useRef(false);
  const [watchingAd, setWatchingAd] = useState(false);
  const watchingAdRef = useRef(false);
  const [dialog, setDialog] = useState<AppDialogConfig>({ visible: false, title: '', message: '' });

  const showDialog = (
    title: string,
    message: string,
    variant: AppDialogConfig['variant'] = 'info',
    onConfirm?: () => void,
  ) => {
    setDialog({
      visible: true, title, message, variant,
      onConfirm: () => { setDialog((d) => ({ ...d, visible: false })); onConfirm?.(); },
      onCancel: () => setDialog((d) => ({ ...d, visible: false })),
    });
  };

  const applyWallet = (w: CoinWalletInfo) => {
    setWallet(w);
    onWalletUpdate(w);
  };

  const refresh = async () => {
    try {
      const w = await getCoinWallet();
      if (cancelledRef.current) return;
      applyWallet(w);
      setWalletError(null);
      const h = await getCoinHistory();
      if (cancelledRef.current) return;
      setHistory(h);
      const d = await getDailyRewardStatus();
      if (cancelledRef.current) return;
      setDailyStatus(d);
    } catch (e: unknown) {
      if (cancelledRef.current) return;
      setWalletError(toUserMessage(e, 'Could not load your wallet. Pull to retry later.'));
      // Keep previous wallet/history — do not clear on failure
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    cancelledRef.current = false;
    void refresh();
    return () => { cancelledRef.current = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await initIapService();
      if (cancelled || cancelledRef.current) return;
      await refreshStoreProducts();
      if (cancelled || cancelledRef.current) return;
      setIapStatus(getIapStatus());
      setIapChecked(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const handlePurchase = async (productId: CoinProductId) => {
    if (buying) return;
    const status = getIapStatus();
    if (!status.canPurchase && !__DEV__) {
      showDialog(
        'Purchases not ready',
        'Coin packs are not available right now. Please try again later.',
        'info',
      );
      return;
    }
    setBuying(productId);
    try {
      const result = await purchaseCoinProduct(productId);
      if (cancelledRef.current) return;
      applyWallet(result);
      setIapStatus(getIapStatus());
      const h = await getCoinHistory();
      if (cancelledRef.current) return;
      setHistory(h);
      const granted = result.coinsGranted ?? COIN_PRODUCTS[productId].coins;
      if (result.duplicate) {
        showDialog('Already processed', 'This purchase was already credited to your wallet.', 'info');
      } else {
        showDialog('Purchase complete', `${granted.toLocaleString()} coins added to your wallet.`, 'success');
      }
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'Purchase could not be completed.');
      if ((e instanceof Error ? e.message : '').toLowerCase().includes('cancel')) {
        return;
      }
      showDialog('Purchase failed', msg, 'error');
    } finally {
      setBuying(null);
    }
  };

  const handleClaimWelcome = async () => {
    setClaiming(true);
    try {
      const w = await claimWelcomeBonus();
      if (cancelledRef.current) return;
      applyWallet(w);
      const h = await getCoinHistory();
      if (cancelledRef.current) return;
      setHistory(h);
      showDialog('Bonus claimed!', '1,000 coins added to your wallet.', 'success');
    } catch (e: unknown) {
      showDialog('Not yet', toUserMessage(e, 'Could not claim bonus'), 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleWatchAd = async () => {
    if (watchingAd) return;
    setWatchingAd(true);
    try {
      const status = await getAdRewardStatus();
      if (!status.available) {
        showDialog('Ad', status.error || 'No ad reward is available right now.', 'info');
        return;
      }
      const before = (await getCoinWallet()).balance;
      const ad = await showRewardedAd(userId);
      if (!ad.ok) {
        showDialog('Ad', ad.message, ad.reason === 'dismissed' ? 'info' : 'error');
        return;
      }
      if (status.confirmedBy === 'app') await claimAdReward();
      let w = await getCoinWallet();
      // Google's confirmation usually reaches the server within a few seconds.
      for (let i = 0; i < 8 && w.balance <= before && !cancelledRef.current; i += 1) {
        await new Promise((r) => setTimeout(r, 1500));
        w = await getCoinWallet();
      }
      if (cancelledRef.current) return;
      applyWallet(w);
      if (w.balance <= before) {
        showDialog('Almost there', 'Thanks for watching! Your coins will be added in a few minutes.', 'info');
        return;
      }
      const h = await getCoinHistory();
      if (!cancelledRef.current) setHistory(h);
      showDialog(
        'Coins earned',
        `You earned +${status.reward} coins from the ad.`,
        'success',
      );
    } catch (e: unknown) {
      showDialog('Ad reward', toUserMessage(e, 'Could not credit coins. Try again.'), 'error');
    } finally {
      setWatchingAd(false);
    }
  };

  const handleClaimDaily = async () => {
    if (claimingDailyRef.current) return;
    claimingDailyRef.current = true;
    setClaimingDaily(true);
    try {
      const result = await claimDailyReward();
      if (cancelledRef.current) return;
      setDailyStatus((s) => (s ? { ...s, claimedToday: true, streak: result.streak } : s));
      const w = await getCoinWallet();
      if (cancelledRef.current) return;
      applyWallet(w);
      const h = await getCoinHistory();
      if (cancelledRef.current) return;
      setHistory(h);
      showDialog(
        'Daily reward!',
        `You earned ${result.reward} coins — day ${result.streak} streak.`,
        'success',
      );
    } catch (e: unknown) {
      showDialog('Daily reward', toUserMessage(e, 'Could not claim your daily reward.'), 'info');
    } finally {
      claimingDailyRef.current = false;
      setClaimingDaily(false);
    }
  };

  const showWelcomeOffer = wallet ? !wallet.welcomeBonusClaimed : false;
  const balanceLabel = wallet
    ? wallet.balance.toLocaleString()
    : (loading ? '…' : '—');

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={colors.textDark} />
        </TouchableOpacity>
        <Text style={styles.heroTitle}>Coins</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
        <AppNotice
          message={walletError || ''}
          variant="error"
          visible={!!walletError}
          onHide={() => setWalletError(null)}
          autoHideMs={5000}
        />

        <View style={styles.balance}>
          {loading && !wallet ? (
            <ActivityIndicator color={colors.textGray} style={styles.balanceLoading} />
          ) : (
            <Text style={styles.balanceNum}>{balanceLabel}</Text>
          )}
          <Text style={styles.balanceLabel}>coins to spend on gifts and photos</Text>
        </View>

        {showWelcomeOffer && wallet && (
          <View style={[styles.welcomeBanner, cardShadowStyle]}>
            <Gift size={22} color={colors.accent} />
            <View style={{ flex: 1 }}>
              {wallet.welcomeBonusUnlocked ? (
                <>
                  <Text style={styles.welcomeTitle}>Your welcome bonus is ready</Text>
                  <Text style={styles.welcomeSub}>1,000 free coins, once for each verified phone number.</Text>
                  <GradientButton
                    label={claiming ? 'Claiming…' : 'Claim 1,000 coins'}
                    size="sm"
                    onPress={handleClaimWelcome}
                    disabled={claiming}
                    style={styles.claimBtn}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.welcomeTitle}>Welcome bonus locked</Text>
                  <Text style={styles.welcomeSub}>
                    Tap Continue in a chat and verify your phone number in Profile. Then claim 1,000 coins here.
                  </Text>
                </>
              )}
            </View>
          </View>
        )}

        {dailyStatus && (
          <View style={[styles.welcomeBanner, cardShadowStyle]}>
            <Star size={22} color={colors.orange400} />
            <View style={{ flex: 1 }}>
              {dailyStatus.claimedToday ? (
                <>
                  <Text style={styles.welcomeTitle}>Daily reward claimed</Text>
                  <Text style={styles.welcomeSub}>
                    Day {dailyStatus.streak} streak. Come back tomorrow for +{dailyStatus.nextReward} coins!
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.welcomeTitle}>Daily reward available</Text>
                  <Text style={styles.welcomeSub}>
                    Claim +{dailyStatus.nextReward} free coins. Keep your streak alive for bigger rewards!
                  </Text>
                  <GradientButton
                    label={claimingDaily ? 'Claiming…' : `Claim ${dailyStatus.nextReward} coins`}
                    size="sm"
                    variant={showWelcomeOffer && wallet?.welcomeBonusUnlocked ? 'outline' : 'primary'}
                    onPress={handleClaimDaily}
                    disabled={claimingDaily}
                    style={styles.claimBtn}
                  />
                </>
              )}
            </View>
          </View>
        )}

        <View style={[styles.welcomeBanner, cardShadowStyle]}>
          <Play size={22} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.welcomeTitle}>Watch ad for free coins</Text>
            <Text style={styles.welcomeSub}>
              Watch a short video and earn +{AD_REWARD_COINS} coins. Up to 5 times per day.
            </Text>
            <GradientButton
                    label={watchingAd ? 'Loading ad…' : `Watch ad (+${AD_REWARD_COINS})`}
                    size="sm"
                    variant="outline"
                    onPress={() => { void handleWatchAd(); }}
                    disabled={watchingAd}
                    style={styles.claimBtn}
                  />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Buy Coins</Text>
        <Text style={styles.payNote}>
          Paid securely with {STORE_NAME}.
        </Text>

        {iapChecked && !iapStatus.productsReady && !__DEV__ && (
          <View style={[styles.billingBanner, cardShadowStyle]}>
            <Text style={styles.billingTitle}>{STORE_NAME} products not connected yet</Text>
            <Text style={styles.billingSub}>
              Create consumables coins_500, coins_1200, coins_3000 in the store console
              and link the service account on the server. Packs unlock automatically after that.
            </Text>
          </View>
        )}

        {__DEV__ && iapChecked && !iapStatus.productsReady && (
          <View style={[styles.billingBanner, cardShadowStyle]}>
            <Text style={styles.billingTitle}>Dev mode</Text>
            <Text style={styles.billingSub}>
              Store products not loaded — purchases simulate credit for local testing.
            </Text>
          </View>
        )}

        <View style={styles.packagesCol}>
          {COIN_PACKAGES.map((pkg) => {
            const packsLocked = iapChecked && !iapStatus.canPurchase && !__DEV__;
            return (
              <TouchableOpacity
                key={pkg.productId}
                style={[
                  styles.packageCard,
                  pkg.popular && styles.packagePopular,
                  packsLocked && styles.packageLocked,
                  cardShadowStyle,
                ]}
                onPress={() => { void handlePurchase(pkg.productId); }}
                disabled={buying !== null || packsLocked}
                activeOpacity={0.85}
              >
                {pkg.popular && <Text style={styles.popularBadge}>Best value</Text>}
                <View style={styles.packageRow}>
                  {buying === pkg.productId ? (
                    <ActivityIndicator color={colors.accent} size="small" />
                  ) : (
                    <Coins size={22} color={packsLocked ? colors.textLight : colors.primary} />
                  )}
                  <Text style={styles.packageAmount}>{pkg.amount} coins</Text>
                  <Text style={styles.packagePrice}>
                    {getLocalizedPrice(pkg.productId, pkg.price)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Transaction History</Text>
        {loading && history.length === 0 ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
        ) : history.length === 0 ? (
          <View style={styles.emptyHistory}>
            <Text style={styles.emptyText}>No transactions yet</Text>
          </View>
        ) : (
          history.map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <View style={styles.historyIcon}>
                <HistoryIcon type={item.type} colors={colors} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyDesc}>{item.description}</Text>
                <Text style={styles.historyDate}>{formatDate(item.createdAt)}</Text>
              </View>
              <Text style={[styles.historyAmount, item.amount < 0 && styles.historySpend]}>
                {item.amount > 0 ? '+' : ''}{item.amount}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
      <AppDialog {...dialog} />
    </View>
  );
}

function createStyles(colors: AppColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.exploreBg },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: spacing.sm, paddingBottom: spacing.xs,
    },
    backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    heroTitle: { fontSize: fontSizes.md, fontWeight: '700', color: colors.textDark },
    balance: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.xl },
    balanceLoading: { height: 60 },
    balanceNum: {
      fontSize: fontSizes.xxl * 1.5, lineHeight: 60, fontWeight: '800', letterSpacing: -1.5,
      color: colors.textDark, fontVariant: ['tabular-nums'],
    },
    balanceLabel: { fontSize: fontSizes.sm, color: colors.textGray },
    body: { flex: 1 },
    bodyContent: { padding: spacing.lg, paddingBottom: 40 },
    welcomeBanner: {
      flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start',
      backgroundColor: colors.card, padding: spacing.lg, borderRadius: radius.lg,
      marginBottom: spacing.md,
    },
    welcomeTitle: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
    welcomeSub: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 4, lineHeight: 18 },
    claimBtn: { marginTop: spacing.md, alignSelf: 'flex-start' },
    sectionTitle: { fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark, marginBottom: spacing.xs, marginTop: spacing.sm },
    payNote: {
      fontSize: fontSizes.xs, color: colors.textGray, marginBottom: spacing.md, lineHeight: 17,
    },
    billingBanner: {
      backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.lg,
      marginBottom: spacing.md, borderWidth: 1, borderColor: colors.rose200,
    },
    billingTitle: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
    billingSub: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 4, lineHeight: 18 },
    packagesCol: { gap: spacing.sm, marginBottom: spacing.lg },
    packageCard: {
      backgroundColor: colors.card, borderRadius: radius.lg,
      padding: spacing.md,
      borderWidth: 1, borderColor: colors.border,
    },
    packageRow: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    },
    packageLocked: { opacity: 0.55 },
    packagePopular: { borderColor: colors.primary, borderWidth: 1.5 },
    popularBadge: {
      fontSize: fontSizes.xs, fontWeight: '700', color: colors.textDark,
      backgroundColor: colors.mutedBg, paddingHorizontal: 6, paddingVertical: 2,
      borderRadius: 4, marginBottom: 8, alignSelf: 'flex-start',
    },
    packageAmount: { flex: 1, fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark },
    packagePrice: { fontSize: fontSizes.sm, color: colors.textGray, fontWeight: '700' },
    emptyHistory: { alignItems: 'center', padding: spacing.xl },
    emptyText: { fontSize: fontSizes.sm, color: colors.textGray },
    historyRow: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.md,
      backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.md,
      marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border,
    },
    historyIcon: {
      width: 36, height: 36, borderRadius: 10, backgroundColor: colors.rose50,
      alignItems: 'center', justifyContent: 'center',
    },
    historyDesc: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.textDark },
    historyDate: { fontSize: fontSizes.xs, color: colors.textLight, marginTop: 2 },
    historyAmount: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.emerald600 },
    historySpend: { color: colors.orange400 },
  });
}
