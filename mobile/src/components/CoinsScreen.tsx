import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Coins, Sparkles, Gift, TrendingUp, Minus, Star } from 'lucide-react-native';
import { colors, spacing, radius, shadows } from '../theme';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import {
  getCoinWallet, getCoinHistory, claimWelcomeBonus,
  getDailyRewardStatus, claimDailyReward, DailyRewardStatus,
  CoinTransaction, CoinWalletInfo,
} from '../services/coinsApi';
import { COIN_PACKAGES, COIN_PRODUCTS, type CoinProductId } from '../constants/products';
import {
  initIapService, purchaseCoinProduct, getLocalizedPrice, refreshStoreProducts,
} from '../services/iapService';

interface Props {
  onClose: () => void;
  onWalletUpdate: (wallet: CoinWalletInfo) => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function HistoryIcon({ type }: { type: CoinTransaction['type'] }) {
  if (type === 'welcome' || type === 'bonus') return <Gift size={16} color={colors.emerald400} />;
  if (type === 'purchase') return <TrendingUp size={16} color={colors.primary} />;
  return <Minus size={16} color={colors.orange400} />;
}

export default function CoinsScreen({ onClose, onWalletUpdate }: Props) {
  const [wallet, setWallet] = useState<CoinWalletInfo>({
    balance: 0, hasPurchased: false, welcomeBonusClaimed: false, welcomeBonusUnlocked: false,
  });
  const [history, setHistory] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<CoinProductId | null>(null);
  const [storeReady, setStoreReady] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [dailyStatus, setDailyStatus] = useState<DailyRewardStatus | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);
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
      applyWallet(w);
      const h = await getCoinHistory();
      setHistory(h);
      const d = await getDailyRewardStatus();
      setDailyStatus(d);
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ready = await initIapService();
      if (!cancelled) setStoreReady(ready);
      if (ready) await refreshStoreProducts();
    })();
    return () => { cancelled = true; };
  }, []);

  const handlePurchase = async (productId: CoinProductId) => {
    if (buying) return;
    setBuying(productId);
    try {
      const result = await purchaseCoinProduct(productId);
      applyWallet(result);
      const h = await getCoinHistory();
      setHistory(h);
      const granted = result.coinsGranted ?? COIN_PRODUCTS[productId].coins;
      if (result.duplicate) {
        showDialog('Already processed', 'This purchase was already credited to your wallet.', 'info');
      } else {
        showDialog('Purchase complete', `${granted.toLocaleString()} coins added to your wallet.`, 'success');
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Purchase could not be completed.';
      if (msg.toLowerCase().includes('cancel')) {
        return;
      }
      const hint = Platform.OS === 'ios' && !storeReady
        ? ' App Store billing requires a store build with products configured.'
        : '';
      showDialog('Purchase failed', `${msg}${hint}`, 'error');
    } finally {
      setBuying(null);
    }
  };

  const handleClaimWelcome = async () => {
    setClaiming(true);
    try {
      const w = await claimWelcomeBonus();
      applyWallet(w);
      const h = await getCoinHistory();
      setHistory(h);
      showDialog('Bonus claimed!', '1,000 coins added to your wallet.', 'success');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not claim bonus';
      showDialog('Not yet', msg, 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleClaimDaily = async () => {
    setClaimingDaily(true);
    try {
      const result = await claimDailyReward();
      setDailyStatus((s) => (s ? { ...s, claimedToday: true, streak: result.streak } : s));
      const w = await getCoinWallet();
      applyWallet(w);
      const h = await getCoinHistory();
      setHistory(h);
      showDialog(
        'Daily reward!',
        `You earned ${result.reward} coins — day ${result.streak} streak.`,
        'success',
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not claim your daily reward.';
      showDialog('Daily reward', msg, 'info');
    } finally {
      setClaimingDaily(false);
    }
  };

  const showWelcomeOffer = !wallet.welcomeBonusClaimed;

  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.hero}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={22} color="#fff" />
        </TouchableOpacity>
        <View style={styles.heroIcon}>
          <Coins size={32} color="#fff" />
        </View>
        <Text style={styles.heroTitle}>Coins Wallet</Text>
        <Text style={styles.heroSub}>Gifts, photos & premium chat features</Text>
        <View style={styles.balanceCard}>
          <Sparkles size={18} color={colors.yellow400} />
          <Text style={styles.balanceNum}>{wallet.balance.toLocaleString()}</Text>
          <Text style={styles.balanceLabel}>Available Coins</Text>
        </View>
      </LinearGradient>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
        {showWelcomeOffer && (
          <View style={[styles.welcomeBanner, shadows.card]}>
            <Gift size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              {wallet.welcomeBonusUnlocked ? (
                <>
                  <Text style={styles.welcomeTitle}>Would you like to claim welcome bonus?</Text>
                  <Text style={styles.welcomeSub}>Get 1,000 free coins — one time only.</Text>
                  <TouchableOpacity
                    style={styles.claimBtn}
                    onPress={handleClaimWelcome}
                    disabled={claiming}
                  >
                    <Text style={styles.claimBtnText}>{claiming ? 'Claiming…' : 'Claim 1,000 Coins'}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.welcomeTitle}>Welcome bonus locked</Text>
                  <Text style={styles.welcomeSub}>
                    Start a chat and tap Continue with your match first. Then come back here to claim 1,000 coins.
                  </Text>
                </>
              )}
            </View>
          </View>
        )}

        {dailyStatus && (
          <View style={[styles.welcomeBanner, shadows.card]}>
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
                  <TouchableOpacity
                    style={styles.claimBtn}
                    onPress={handleClaimDaily}
                    disabled={claimingDaily}
                  >
                    <Text style={styles.claimBtnText}>
                      {claimingDaily ? 'Claiming…' : `Claim ${dailyStatus.nextReward} Coins`}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        )}

        <Text style={styles.sectionTitle}>Buy Coins</Text>
        <View style={styles.packagesRow}>
          {COIN_PACKAGES.map((pkg) => (
            <TouchableOpacity
              key={pkg.productId}
              style={[styles.packageCard, pkg.popular && styles.packagePopular, shadows.card]}
              onPress={() => { void handlePurchase(pkg.productId); }}
              disabled={buying !== null}
              activeOpacity={0.85}
            >
              {pkg.popular && <Text style={styles.popularBadge}>BEST VALUE</Text>}
              {buying === pkg.productId ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Coins size={22} color={colors.primary} />
              )}
              <Text style={styles.packageAmount}>{pkg.amount}</Text>
              <Text style={styles.packagePrice}>
                {getLocalizedPrice(pkg.productId, pkg.price)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Transaction History</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : history.length === 0 ? (
          <View style={styles.emptyHistory}>
            <Text style={styles.emptyText}>No transactions yet</Text>
          </View>
        ) : (
          history.map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <View style={styles.historyIcon}>
                <HistoryIcon type={item.type} />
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.exploreBg },
  hero: {
    paddingTop: spacing.xxl, paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg, alignItems: 'center',
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  backBtn: { position: 'absolute', top: spacing.xxl, left: spacing.lg, padding: 6 },
  heroIcon: {
    width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md,
  },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#fff' },
  heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4, textAlign: 'center' },
  balanceCard: {
    marginTop: spacing.lg, backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: radius.lg, paddingVertical: spacing.lg, paddingHorizontal: spacing.xxl,
    alignItems: 'center', gap: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  balanceNum: { fontSize: 36, fontWeight: '800', color: '#fff' },
  balanceLabel: { fontSize: 12, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  body: { flex: 1 },
  bodyContent: { padding: spacing.lg, paddingBottom: 40 },
  welcomeBanner: {
    flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start',
    backgroundColor: colors.white, padding: spacing.lg, borderRadius: radius.lg,
    marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.rose200,
  },
  welcomeTitle: { fontSize: 14, fontWeight: '700', color: colors.textDark },
  welcomeSub: { fontSize: 12, color: colors.textGray, marginTop: 4, lineHeight: 18 },
  claimBtn: {
    marginTop: 10, backgroundColor: colors.primary,
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md, alignSelf: 'flex-start',
  },
  claimBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.textDark, marginBottom: spacing.md, marginTop: spacing.sm },
  packagesRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  packageCard: {
    flex: 1, backgroundColor: colors.white, borderRadius: radius.lg,
    padding: spacing.md, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: '#f3f4f6',
  },
  packagePopular: { borderColor: colors.primary, borderWidth: 2 },
  popularBadge: {
    fontSize: 8, fontWeight: '800', color: colors.primary,
    backgroundColor: colors.rose50, paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: 4, marginBottom: 4,
  },
  packageAmount: { fontSize: 18, fontWeight: '800', color: colors.textDark },
  packagePrice: { fontSize: 11, color: colors.textGray, fontWeight: '600' },
  emptyHistory: { alignItems: 'center', padding: spacing.xl },
  emptyText: { fontSize: 13, color: colors.textGray },
  historyRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.white, padding: spacing.md, borderRadius: radius.md,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: '#f3f4f6',
  },
  historyIcon: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: colors.rose50,
    alignItems: 'center', justifyContent: 'center',
  },
  historyDesc: { fontSize: 13, fontWeight: '600', color: colors.textDark },
  historyDate: { fontSize: 11, color: colors.textLight, marginTop: 2 },
  historyAmount: { fontSize: 15, fontWeight: '800', color: colors.emerald600 },
  historySpend: { color: colors.orange400 },
});
