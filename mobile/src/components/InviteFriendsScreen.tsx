import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, ScrollView, Share, StyleSheet, TouchableOpacity, View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Copy } from 'lucide-react-native';
import { getInviteUrl, resolveApiBaseUrl } from '../config';
import { useAppTheme } from '../context/ThemeContext';
import { strings } from '../i18n/strings';
import { getInviteInfo, sendInviteCode, type InviteInfo, type InviteStatus } from '../services/invitesApi';
import { offSocket, onSocket } from '../services/socketService';
import { cardShadow, fontSizes, radius, spacing, type AppColorPalette } from '../theme';
import { toUserMessage } from '../utils/userFacingError';
import { Text, TextInput } from './ui/AppText';
import FieldError from './ui/FieldError';
import { GradientAvatar } from './ui/GradientAvatar';
import GradientButton from './ui/GradientButton';

const t = strings.invite;

const STATUS_TEXT: Record<InviteStatus, string> = {
  joined: t.statusJoined,
  rewarded: t.statusRewarded,
  not_counted: t.statusNotCounted,
};

function usedCodeText(info: InviteInfo): string | null {
  if (info.usedCode === 'joined') return t.codeWaiting(info.rewards.friend);
  if (info.usedCode === 'not_counted') return t.codeNotCounted;
  return null;
}

export default function InviteFriendsScreen({ onClose }: { onClose: () => void }) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const shadow = cardShadow(isDark);
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [friendCode, setFriendCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [codeResult, setCodeResult] = useState('');
  const [busy, setBusy] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setInfo(await getInviteInfo());
    } catch (err) {
      setLoadError(toUserMessage(err, t.loadFailed));
    }
  }, []);

  useEffect(() => {
    void load();
    // A friend's reward can arrive while this screen is open.
    const refresh = () => { void load(); };
    onSocket('coins_updated', refresh);
    return () => {
      offSocket('coins_updated', refresh);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, [load]);

  const copy = async (what: 'code' | 'link') => {
    if (!info) return;
    if (what === 'link') await resolveApiBaseUrl().catch(() => {});
    await Clipboard.setStringAsync(what === 'code' ? info.code : getInviteUrl(info.code)).catch(() => {});
    setCopied(what);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(null), 2000);
  };

  const share = async () => {
    if (!info) return;
    // The friend's phone needs the address of the live server.
    await resolveApiBaseUrl().catch(() => {});
    await Share.share({
      title: t.shareTitle,
      message: t.shareMessage(info.code, info.rewards.friend, getInviteUrl(info.code)),
    }).catch(() => {});
  };

  const submitCode = async () => {
    if (busy) return;
    setCodeError('');
    setBusy(true);
    try {
      const next = await sendInviteCode(friendCode);
      setInfo(next);
      setCodeResult(
        next.usedCode === 'rewarded' ? t.codePaid(next.rewards.friend)
          : next.usedCode === 'not_counted' ? t.codeNotCounted
            : t.codeAccepted(next.rewards.friend),
      );
    } catch (err) {
      setCodeError(toUserMessage(err, t.loadFailed));
    } finally {
      setBusy(false);
    }
  };

  const joinedNote = codeResult || (info && usedCodeText(info));

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel={strings.common.goBack}
          >
            <ArrowLeft size={22} color={colors.textDark} />
          </TouchableOpacity>
        </View>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>{info ? t.headline(info.rewards.inviter) : t.title}</Text>
          {info ? <Text style={styles.heroSub}>{t.subline(info.rewards.friend)}</Text> : null}
        </View>

        {!info ? (
          <View style={styles.loading}>
            {loadError ? (
              <>
                <Text style={styles.body}>{loadError}</Text>
                <GradientButton label={t.retry} size="sm" onPress={() => { void load(); }} style={styles.retry} />
              </>
            ) : <ActivityIndicator color={colors.accent} />}
          </View>
        ) : (
          <View style={styles.content}>
            <View style={[styles.card, shadow]}>
              <Text style={styles.label}>{t.yourCode}</Text>
              <View style={styles.codeRow}>
                <Text style={styles.code} selectable>{info.code}</Text>
                <TouchableOpacity
                  onPress={() => { void copy('code'); }}
                  style={styles.copy}
                  accessibilityRole="button"
                  accessibilityLabel={copied === 'code' ? t.copied : t.copy}
                >
                  {copied === 'code' ? <Check size={16} color={colors.textDark} /> : <Copy size={16} color={colors.textDark} />}
                  <Text style={styles.copyText}>{copied === 'code' ? t.copied : t.copy}</Text>
                </TouchableOpacity>
              </View>
              <GradientButton label={t.share} onPress={() => { void share(); }} />
              <GradientButton
                label={copied === 'link' ? t.linkCopied : t.copyLink}
                variant="outline"
                onPress={() => { void copy('link'); }}
                style={styles.copyLink}
              />
            </View>

            <View style={[styles.card, styles.totals, shadow]}>
              {([
                [info.invited, t.invited], [info.rewarded, t.counted], [info.coinsEarned, t.earned],
              ] as const).map(([value, label]) => (
                <View key={label} style={styles.total}>
                  <Text style={styles.totalValue}>{value.toLocaleString()}</Text>
                  <Text style={styles.totalLabel}>{label}</Text>
                </View>
              ))}
            </View>

            <Text style={styles.section}>{t.milestonesTitle}</Text>
            <View style={[styles.card, shadow]}>
              {info.rewards.milestones.map((m, i) => {
                const left = Math.max(0, m.friends - info.rewarded);
                const done = Math.min(1, info.rewarded / m.friends);
                return (
                  <View key={m.friends} style={i > 0 && styles.nextRow}>
                    <View style={styles.row}>
                      <Text style={styles.rowTitle}>{t.milestone(m.friends)}</Text>
                      <Text style={styles.coins}>+{m.coins.toLocaleString()}</Text>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: `${done * 100}%` }]} /></View>
                    <Text style={styles.small}>{left ? t.milestoneLeft(left) : t.milestoneDone}</Text>
                  </View>
                );
              })}
            </View>

            <Text style={styles.section}>{t.stepsTitle}</Text>
            <View style={[styles.card, shadow]}>
              {t.steps.map((step, i) => (
                <View key={step} style={[styles.step, i > 0 && styles.nextRow]}>
                  <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{i + 1}</Text></View>
                  <Text style={[styles.body, styles.grow]}>{step}</Text>
                </View>
              ))}
            </View>

            {info.canUseCode || joinedNote ? (
              <>
                <Text style={styles.section}>{t.haveCodeTitle}</Text>
                <View style={[styles.card, shadow]}>
                  {joinedNote ? <Text style={styles.body}>{joinedNote}</Text> : (
                    <>
                      <Text style={styles.small}>{t.haveCodeHint}</Text>
                      <View style={styles.useRow}>
                        <TextInput
                          value={friendCode}
                          onChangeText={(v) => { setFriendCode(v); setCodeError(''); }}
                          placeholder={t.codePlaceholder}
                          placeholderTextColor={colors.textLight}
                          autoCapitalize="characters"
                          autoCorrect={false}
                          autoComplete="off"
                          maxLength={12}
                          editable={!busy}
                          onSubmitEditing={() => { void submitCode(); }}
                          style={styles.input}
                        />
                        <GradientButton
                          label={t.useCode}
                          size="sm"
                          variant="outline"
                          onPress={() => { void submitCode(); }}
                          disabled={busy || !friendCode.trim()}
                        />
                      </View>
                      <FieldError message={codeError} />
                    </>
                  )}
                </View>
              </>
            ) : null}

            <Text style={styles.section}>{t.friendsTitle}</Text>
            <View style={[styles.card, shadow]}>
              {info.friends.length === 0 ? <Text style={styles.body}>{t.noFriends}</Text> : null}
              {info.friends.map((f, i) => (
                <View key={f.id} style={[styles.step, i > 0 && styles.nextRow]}>
                  <GradientAvatar id={f.id} name={f.name} size={38} />
                  <View style={styles.grow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{f.name}</Text>
                    <Text style={styles.small}>{STATUS_TEXT[f.status]}</Text>
                  </View>
                  {f.coins > 0 ? <Text style={styles.coins}>+{f.coins.toLocaleString()}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColorPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.exploreBg },
  header: { paddingHorizontal: spacing.sm },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingBottom: spacing.sm },
  heroTitle: {
    fontSize: fontSizes.xxl, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6,
    color: colors.textDark, textAlign: 'center',
  },
  heroSub: { fontSize: fontSizes.md, lineHeight: 23, color: colors.textGray, marginTop: spacing.sm, textAlign: 'center' },
  loading: { padding: spacing.xxl, alignItems: 'center' },
  retry: { marginTop: spacing.lg, alignSelf: 'center', paddingHorizontal: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg,
  },
  label: { fontSize: fontSizes.xs, color: colors.textGray, textAlign: 'center' },
  codeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap',
    gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.lg,
  },
  code: { fontSize: fontSizes.xxl, fontWeight: '800', letterSpacing: 3, color: colors.textDark },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: spacing.sm },
  copyLink: { marginTop: spacing.sm },
  copyText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  totals: { flexDirection: 'row' },
  total: { flex: 1, alignItems: 'center' },
  totalValue: { fontSize: fontSizes.xl, fontWeight: '800', color: colors.textDark },
  totalLabel: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 2, textAlign: 'center' },
  section: { fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nextRow: { marginTop: spacing.lg },
  rowTitle: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  coins: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
  track: { height: 6, borderRadius: 3, marginVertical: 6, backgroundColor: colors.rose200, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  small: { fontSize: fontSizes.xs, color: colors.textGray },
  body: { fontSize: fontSizes.sm, color: colors.textGray, lineHeight: 20 },
  grow: { flex: 1 },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepNumber: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: colors.mutedBg,
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumberText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  useRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  input: {
    flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: colors.rose200, borderRadius: radius.md,
    paddingHorizontal: spacing.md, fontSize: fontSizes.md, color: colors.textDark,
  },
});
