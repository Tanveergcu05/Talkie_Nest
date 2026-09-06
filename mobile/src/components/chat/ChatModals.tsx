import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, TextInput, Pressable, Dimensions, StatusBar, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Coins, Trash2, Gift, Palette, Eye, X, RotateCcw } from 'lucide-react-native';
import AvVideo from './AvVideo';
import ProtectedChatImage from './ProtectedChatImage';
import { colors } from '../../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';
import GradientButton from '../ui/GradientButton';

const PHOTO_COST = 50;

export function PhotoPreviewModal({
  visible,
  mediaUri,
  mediaType = 'image',
  viewOnce,
  sending = false,
  onViewOnceChange,
  onRetake,
  onSend,
  onClose,
}: {
  visible: boolean;
  mediaUri: string;
  mediaType?: 'image' | 'video';
  viewOnce: boolean;
  sending?: boolean;
  onViewOnceChange: (v: boolean) => void;
  onRetake: () => void;
  onSend: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.photoPreviewOverlay}>
        <View style={styles.photoPreviewCard}>
          <TouchableOpacity
            style={styles.previewClose}
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <X size={22} color={colors.textGray} />
          </TouchableOpacity>
          <Text style={styles.photoPreviewTitle}>Send media</Text>
          <Text style={styles.photoPreviewSub}>
            {mediaType === 'video' ? 'Video (max 30 sec)' : 'Photo'} • {PHOTO_COST} coins when sent
          </Text>

          {mediaType === 'video' ? (
            <AvVideo
              uri={mediaUri}
              style={styles.photoPreviewImage}
              resizeMode="cover"
              useNativeControls
              isLooping
            />
          ) : (
            <ProtectedChatImage
              uri={mediaUri}
              style={styles.photoPreviewImage}
              resizeMode="cover"
            />
          )}

          <TouchableOpacity
            style={[styles.viewOnceToggle, viewOnce && styles.viewOnceToggleOn]}
            onPress={() => onViewOnceChange(!viewOnce)}
            activeOpacity={0.88}
          >
            <Eye size={18} color={viewOnce ? '#fff' : colors.primary} />
            <Text style={[styles.viewOnceToggleText, viewOnce && styles.viewOnceToggleTextOn]}>
              View once
            </Text>
            <Text style={[styles.viewOnceHint, viewOnce && styles.viewOnceToggleTextOn]}>
              {viewOnce ? 'ON' : 'OFF'}
            </Text>
          </TouchableOpacity>

          <View style={styles.photoPreviewActions}>
            <TouchableOpacity style={styles.photoPreviewRetake} onPress={onRetake} disabled={sending}>
              <RotateCcw size={16} color={colors.textGray} />
              <Text style={styles.photoPreviewRetakeText}>Retake</Text>
            </TouchableOpacity>
            <GradientButton
              label={sending ? 'Sending...' : 'Send'}
              onPress={onSend}
              disabled={sending}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ViewOnceModal({
  visible,
  mediaUri,
  mediaType = 'image',
  onClose,
}: {
  visible: boolean;
  mediaUri?: string;
  mediaType?: 'image' | 'video';
  onClose: () => void;
}) {
  return (
    <MediaFullscreenModal
      visible={visible}
      mediaUri={mediaUri}
      mediaType={mediaType}
      onClose={onClose}
    />
  );
}

/** Full-screen image/video viewer (WhatsApp-style). */
export function MediaFullscreenModal({
  visible,
  mediaUri,
  mediaType = 'image',
  onClose,
}: {
  visible: boolean;
  mediaUri?: string | null;
  mediaType?: 'image' | 'video';
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = Dimensions.get('window');
  const mediaHeight = Math.max(height - insets.top - insets.bottom - 56, 280);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <View style={styles.fullscreenRoot}>
        <TouchableOpacity
          style={[styles.fullscreenClose, { top: Math.max(insets.top, 12) + 4 }]}
          onPress={onClose}
          hitSlop={12}
          accessibilityLabel="Close"
        >
          <X size={24} color="#fff" />
        </TouchableOpacity>

        {mediaUri ? (
          mediaType === 'video' ? (
            <View style={[styles.fullscreenMediaWrap, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 16 }]}>
              <AvVideo
                uri={mediaUri}
                style={{ width: width - 16, height: mediaHeight }}
                resizeMode="contain"
                useNativeControls
                shouldPlay
              />
            </View>
          ) : (
            <ScrollView
              style={styles.fullscreenScroll}
              contentContainerStyle={[
                styles.fullscreenMediaWrap,
                { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 16, minHeight: height },
              ]}
              maximumZoomScale={4}
              minimumZoomScale={1}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              centerContent
              bouncesZoom
            >
              <ProtectedChatImage
                uri={mediaUri}
                style={{ width: width - 8, height: mediaHeight }}
                resizeMode="contain"
              />
            </ScrollView>
          )
        ) : (
          <Text style={styles.fullscreenEmpty}>Media unavailable · saving & screenshots blocked</Text>
        )}
      </View>
    </Modal>
  );
}

export function CameraModal({
  visible,
  coinBalance,
  welcomeBonusClaimed,
  welcomeBonusUnlocked,
  theme = DEFAULT_CHAT_THEME,
  onClose,
  onSendPhoto,
  onClaimWelcome,
  onOpenCoins,
}: {
  visible: boolean;
  coinBalance: number;
  welcomeBonusClaimed: boolean;
  welcomeBonusUnlocked: boolean;
  theme?: ChatTheme;
  onClose: () => void;
  onSendPhoto: () => void;
  onClaimWelcome: () => void;
  onOpenCoins: () => void;
}) {
  const canAfford = coinBalance >= PHOTO_COST;
  const isDark = theme.mode === 'dark';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalCenter}>
        <View style={[
          styles.modalCard,
          {
            backgroundColor: isDark ? theme.peerBubble : colors.darkCard,
            borderColor: isDark ? theme.border : 'rgba(244,63,94,0.2)',
          },
        ]}>
          <LinearGradient colors={[colors.primary, colors.orange400]} style={styles.modalIcon}>
            <Camera size={32} color="#fff" />
          </LinearGradient>
          <Text style={styles.modalTitle}>Send photo or video</Text>
          <Text style={styles.modalSub}>
            Sending a photo or video costs {PHOTO_COST} coins. Your camera will open to capture media.
          </Text>
          <View style={styles.coinRow}>
            <Coins size={18} color={colors.yellow400} />
            <Text style={styles.coinRowText}>{coinBalance} coins available</Text>
          </View>

          {canAfford ? (
            <GradientButton label={`Open camera (${PHOTO_COST} coins)`} onPress={onSendPhoto} />
          ) : (
            <>
              {!welcomeBonusClaimed && welcomeBonusUnlocked && (
                <TouchableOpacity style={styles.claimRow} onPress={onClaimWelcome}>
                  <Gift size={18} color={colors.emerald400} />
                  <Text style={styles.claimText}>Claim welcome bonus (1,000 coins)</Text>
                </TouchableOpacity>
              )}
              {!welcomeBonusClaimed && !welcomeBonusUnlocked && (
                <Text style={styles.hintText}>
                  Tap Continue in chat first to unlock your welcome bonus, or buy coins below.
                </Text>
              )}
              <GradientButton label="Get Coins" onPress={onOpenCoins} />
            </>
          )}

          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const GIFT_MIN = 50;

export function GiftModal({
  visible,
  coinBalance,
  receiverLabel,
  theme = DEFAULT_CHAT_THEME,
  onClose,
  onSend,
}: {
  visible: boolean;
  coinBalance: number;
  receiverLabel: string;
  theme?: ChatTheme;
  onClose: () => void;
  onSend: (amount: number) => void;
}) {
  const [amount, setAmount] = React.useState('50');
  const [sending, setSending] = React.useState(false);
  const num = Math.floor(Number(amount) || 0);
  const canSend = num >= GIFT_MIN && num <= coinBalance && !sending;
  const isDark = theme.mode === 'dark';

  React.useEffect(() => {
    if (visible) {
      setAmount('50');
      setSending(false);
    }
  }, [visible]);

  const handleSend = () => {
    if (!canSend) return;
    setSending(true);
    onSend(num);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalCenter}>
        <View style={[
          styles.modalCard,
          {
            backgroundColor: isDark ? theme.peerBubble : colors.darkCard,
            borderColor: isDark ? theme.border : 'rgba(244,63,94,0.2)',
          },
        ]}>
          <LinearGradient colors={[colors.primary, colors.orange400]} style={styles.modalIcon}>
            <Gift size={32} color="#fff" />
          </LinearGradient>
          <Text style={styles.modalTitle}>Send Gift</Text>
          <Text style={styles.modalSub}>
            Coins go to {receiverLabel}&apos;s wallet. Minimum {GIFT_MIN} coins.
          </Text>
          <View style={styles.coinRow}>
            <Coins size={18} color={colors.yellow400} />
            <Text style={styles.coinRowText}>You have {coinBalance} coins</Text>
          </View>
          <View style={styles.giftPresets}>
            {[50, 100, 200, 500].map((v) => (
              <TouchableOpacity
                key={v}
                style={[styles.presetBtn, num === v && styles.presetActive]}
                onPress={() => setAmount(String(v))}
                disabled={sending}
              >
                <Text style={[styles.presetText, num === v && styles.presetTextActive]}>{v}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="number-pad"
            placeholder={`Min ${GIFT_MIN}`}
            placeholderTextColor={colors.textGray}
            style={styles.giftInput}
            editable={!sending}
          />
          <GradientButton
            label={canSend ? `Send ${num} coins` : (sending ? 'Sending…' : 'Not enough coins')}
            onPress={handleSend}
            disabled={!canSend}
          />
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} disabled={sending}>
            <Text style={styles.closeText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export function ThemePickerModal({
  visible,
  activeThemeId,
  onClose,
  onSelectTheme,
}: {
  visible: boolean;
  activeThemeId: string;
  onClose: () => void;
  onSelectTheme: (themeId: string | null) => void;
}) {
  const options = [
    { id: 'light', label: 'Light', hint: 'Bright chat background', swatch: '#fcf9f9', border: '#e5e7eb' },
    { id: 'dark', label: 'Dark', hint: 'Easy on the eyes at night', swatch: '#0b0f17', border: '#334155' },
  ] as const;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalCenter} onPress={onClose}>
        <Pressable style={styles.themePickerCard} onPress={(e) => e.stopPropagation()}>
          <View style={styles.themePickerHeader}>
            <Palette size={18} color={colors.primary} />
            <Text style={styles.themePickerTitle}>Chat theme</Text>
          </View>
          <Text style={styles.themePickerSub}>Choose Light or Dark for this chat</Text>
          <View style={styles.themeModeRow}>
            {options.map((opt) => {
              const active = activeThemeId === opt.id
                || (opt.id === 'light' && activeThemeId === 'nest')
                || (opt.id === 'dark' && activeThemeId === 'midnight');
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.themeModeCard, active && styles.themeModeCardActive]}
                  onPress={() => { onSelectTheme(opt.id); onClose(); }}
                  activeOpacity={0.85}
                >
                  <View style={[styles.themeModeSwatch, { backgroundColor: opt.swatch, borderColor: opt.border }]} />
                  <Text style={styles.themeModeLabel}>{opt.label}</Text>
                  <Text style={styles.themeModeHint}>{opt.hint}</Text>
                  {active && <Text style={styles.themeModeCheck}>Selected</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Cancel</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function DeleteModal({
  visible,
  canDeleteForEveryone = true,
  theme = DEFAULT_CHAT_THEME,
  onClose,
  onDeleteForMe,
  onDeleteForEveryone,
}: {
  visible: boolean;
  canDeleteForEveryone?: boolean;
  theme?: ChatTheme;
  onClose: () => void;
  onDeleteForMe: () => void;
  onDeleteForEveryone: () => void;
}) {
  const isDark = theme.mode === 'dark';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalCenter}>
        <View style={[
          styles.deleteCard,
          {
            backgroundColor: isDark ? theme.peerBubble : colors.darkCard,
            borderColor: isDark ? theme.border : '#374151',
          },
        ]}>
          <Trash2 size={28} color={colors.red400} />
          <Text style={styles.modalTitle}>Delete message?</Text>
          <TouchableOpacity style={styles.deleteOption} onPress={onDeleteForMe}>
            <Text style={styles.deleteOptionText}>Delete for me</Text>
          </TouchableOpacity>
          {canDeleteForEveryone ? (
            <TouchableOpacity style={styles.deleteOption} onPress={onDeleteForEveryone}>
              <Text style={[styles.deleteOptionText, { color: colors.red400 }]}>Delete for everyone</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.deleteEveryoneHint}>
              Delete for everyone is only available for your own messages.
            </Text>
          )}
          <TouchableOpacity style={styles.deleteCancel} onPress={onClose}>
            <Text style={styles.deleteCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullscreenRoot: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
  },
  fullscreenClose: {
    position: 'absolute',
    right: 16,
    zIndex: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenScroll: { flex: 1 },
  fullscreenMediaWrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenEmpty: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  viewOnceOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.95)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  viewOnceClose: {
    position: 'absolute', top: 48, right: 24, zIndex: 10,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center',
  },
  viewOnceImage: {
    width: '100%', maxWidth: 340, height: 480, borderRadius: 24,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
    backgroundColor: '#0f172a',
  },
  viewOnceQuote: { fontSize: 11, color: colors.textGray },
  modalCenter: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  modalCard: {
    backgroundColor: colors.darkCard, borderRadius: 32, padding: 24,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  modalIcon: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#f3f4f6', textAlign: 'center' },
  modalSub: { fontSize: 13, color: colors.textGray, textAlign: 'center', lineHeight: 20 },
  coinRow: {
    flexDirection: 'row', gap: 8, backgroundColor: '#1a2333',
    padding: 14, borderRadius: 16, width: '100%', justifyContent: 'center',
  },
  coinRowText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  claimRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(6,78,59,0.25)', padding: 12, borderRadius: 12, width: '100%',
  },
  claimText: { fontSize: 13, fontWeight: '700', color: colors.emerald400, flex: 1 },
  hintText: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18 },
  giftPresets: { flexDirection: 'row', gap: 8, width: '100%', flexWrap: 'wrap', justifyContent: 'center' },
  presetBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    backgroundColor: '#1a2333', borderWidth: 1, borderColor: '#374151',
  },
  presetActive: { borderColor: colors.primary, backgroundColor: 'rgba(244,63,94,0.15)' },
  presetText: { fontSize: 12, fontWeight: '700', color: colors.textGray },
  presetTextActive: { color: colors.primary },
  giftInput: {
    width: '100%', backgroundColor: '#1a2333', borderRadius: 12, padding: 14,
    color: '#f3f4f6', fontSize: 16, fontWeight: '700', textAlign: 'center',
    borderWidth: 1, borderColor: '#374151',
  },
  themePickerCard: {
    backgroundColor: colors.darkCard, borderRadius: 24, padding: 20,
    width: '100%', maxWidth: 340, alignItems: 'stretch', gap: 12,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  themePickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  themePickerTitle: { fontSize: 16, fontWeight: '800', color: '#f3f4f6' },
  themePickerSub: {
    fontSize: 12, color: colors.textGray, textAlign: 'center', marginTop: -4,
  },
  themeModeRow: { flexDirection: 'row', gap: 10 },
  themeModeCard: {
    flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 8,
    borderRadius: 16, borderWidth: 1.5, borderColor: '#374151', backgroundColor: '#1a2333',
  },
  themeModeCardActive: {
    borderColor: colors.primary, backgroundColor: 'rgba(244,63,94,0.12)',
  },
  themeModeSwatch: {
    width: 48, height: 48, borderRadius: 14, borderWidth: 2, marginBottom: 2,
  },
  themeModeLabel: { fontSize: 14, fontWeight: '800', color: '#f3f4f6' },
  themeModeHint: { fontSize: 10, fontWeight: '600', color: colors.textGray, textAlign: 'center' },
  themeModeCheck: { fontSize: 10, fontWeight: '800', color: colors.primary, marginTop: 2 },
  closeBtn: { marginTop: 4, alignItems: 'center' },
  closeText: { color: colors.textGray, fontSize: 12 },
  deleteCard: {
    backgroundColor: colors.darkCard, borderRadius: 24, padding: 24,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: 16,
    borderWidth: 1, borderColor: '#374151',
  },
  deleteActions: { flexDirection: 'row', gap: 12, width: '100%' },
  deleteOption: {
    width: '100%', paddingVertical: 14, alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: '#374151',
  },
  deleteOptionText: { color: '#e5e7eb', fontWeight: '700', fontSize: 14 },
  deleteEveryoneHint: {
    fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18, paddingHorizontal: 8,
  },
  deleteCancel: {
    width: '100%', height: 52, marginTop: 8,
    borderRadius: 999, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.primary,
  },
  deleteCancelText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  deleteConfirm: {
    height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
  },
  deleteConfirmText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  photoPreviewOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center', padding: 20,
  },
  photoPreviewCard: {
    backgroundColor: colors.darkCard, borderRadius: 24, padding: 20,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)', gap: 12,
  },
  previewClose: { position: 'absolute', top: 14, right: 14, zIndex: 2 },
  photoPreviewTitle: { fontSize: 18, fontWeight: '800', color: '#f3f4f6', textAlign: 'center' },
  photoPreviewSub: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18 },
  viewOnceToggle: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.35)', backgroundColor: '#1a2333',
  },
  viewOnceToggleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  viewOnceToggleText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#e5e7eb' },
  viewOnceToggleTextOn: { color: '#fff' },
  viewOnceHint: { fontSize: 11, fontWeight: '800', color: colors.textGray },
  photoPreviewImage: {
    width: '100%', height: 320, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  photoPreviewActions: { flexDirection: 'row', gap: 10, marginTop: 4, alignItems: 'center' },
  photoPreviewRetake: {
    flexDirection: 'row', gap: 6, justifyContent: 'center',
    height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#1a2333', borderWidth: 1.5, borderColor: '#374151', flex: 1,
  },
  photoPreviewRetakeText: { color: colors.textGray, fontWeight: '700', fontSize: 13 },
});
