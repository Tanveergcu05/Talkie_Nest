import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Pressable,
} from 'react-native';
import { Text } from './AppText';
import { strings } from '../../i18n/strings';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { colors, radius, spacing, fontSizes } from '../../theme';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import GradientButton from './GradientButton';
import { useAppTheme } from '../../context/ThemeContext';

export type DialogVariant = 'error' | 'success' | 'info';

export interface AppDialogConfig {
  visible: boolean;
  title: string;
  message: string;
  variant?: DialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  /** Main action is destructive (Delete / Discard) — drawn solid red. */
  confirmDestructive?: boolean;
  /** Extra full-width actions shown above Cancel / Confirm (3+ button dialogs). */
  extraActions?: { label: string; destructive?: boolean; onPress: () => void }[];
  /** Change to replay the entry animation while staying visible (queued dialogs). */
  animationKey?: number | string;
}

const VARIANTS = {
  error: { colors: BUTTON_GRADIENT, icon: AlertCircle },
  success: { colors: ['#34d399', '#059669'] as const, icon: CheckCircle2 },
  info: { colors: BUTTON_GRADIENT, icon: Info },
};

export default function AppDialog({
  visible,
  title,
  message,
  variant = 'info',
  confirmLabel = 'OK',
  cancelLabel,
  onConfirm,
  onCancel,
  confirmDestructive = false,
  extraActions,
  animationKey,
}: AppDialogConfig) {
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const cfg = VARIANTS[variant];
  const Icon = cfg.icon;
  const { colors: theme } = useAppTheme();

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.92);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 7 }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [visible, animationKey, scale, opacity]);

  const close = () => { onCancel?.(); };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.overlay} onPress={close}>
        <Animated.View style={[styles.cardWrap, { opacity, transform: [{ scale }] }]}>
          <Pressable
            style={[styles.card, { backgroundColor: theme.modalBg, borderColor: theme.modalBorder }]}
            onPress={(e) => e.stopPropagation()}
          >
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={close}
              hitSlop={13}
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.closeDialog}
            >
              <X size={18} color={theme.textGray} />
            </TouchableOpacity>
            <LinearGradient colors={[...cfg.colors]} style={styles.iconWrap}>
              <Icon size={28} color="#fff" />
            </LinearGradient>
            <Text style={[styles.title, { color: theme.modalText }]}>{title}</Text>
            <Text style={[styles.message, { color: theme.textGray }]}>{message}</Text>
            {extraActions?.map((a) => (
              <TouchableOpacity
                key={a.label}
                style={[styles.extraBtn, { backgroundColor: theme.modalBg }, a.destructive && styles.extraBtnDanger]}
                onPress={a.onPress}
                accessibilityRole="button"
              >
                <Text style={[styles.cancelText, a.destructive && styles.dangerText]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
            <View style={styles.actions}>
              {cancelLabel ? (
                <TouchableOpacity
                  style={[styles.cancelBtn, { backgroundColor: theme.modalBg }]}
                  onPress={close}
                  accessibilityRole="button"
                >
                  <Text style={styles.cancelText}>{cancelLabel}</Text>
                </TouchableOpacity>
              ) : null}
              {confirmDestructive ? (
                <TouchableOpacity
                  style={[styles.dangerBtn, cancelLabel ? styles.confirmHalf : styles.confirmFull]}
                  onPress={() => onConfirm?.()}
                  accessibilityRole="button"
                >
                  <Text style={styles.dangerBtnText}>{confirmLabel}</Text>
                </TouchableOpacity>
              ) : (
                <GradientButton
                  label={confirmLabel}
                  onPress={() => onConfirm?.()}
                  style={cancelLabel ? styles.confirmHalf : styles.confirmFull}
                />
              )}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center', justifyContent: 'center', padding: spacing.xl,
  },
  cardWrap: { width: '100%', maxWidth: 340 },
  card: {
    backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl,
    alignItems: 'center', borderWidth: 1, borderColor: colors.rose200,
  },
  closeBtn: { position: 'absolute', top: spacing.md, right: spacing.md, zIndex: 2 },
  iconWrap: {
    width: 64, height: 64, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md,
  },
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark, textAlign: 'center' },
  message: {
    fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center',
    lineHeight: 21, marginTop: spacing.sm, marginBottom: spacing.lg,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, width: '100%' },
  cancelBtn: {
    flex: 1, height: 52, borderRadius: radius.full,
    borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.primary },
  extraBtn: {
    width: '100%', height: 48, borderRadius: radius.full, marginBottom: spacing.sm,
    borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  extraBtnDanger: { borderColor: '#e11d48' },
  dangerText: { color: '#e11d48' },
  dangerBtn: {
    height: 52, borderRadius: radius.full, backgroundColor: '#e11d48',
    alignItems: 'center', justifyContent: 'center',
  },
  dangerBtnText: { fontSize: fontSizes.sm, fontWeight: '800', color: '#fff' },
  confirmHalf: { flex: 1 },
  confirmFull: { width: '100%' },
});

/** How a screen passes its dialog to the parts it is made of. */
export type ShowDialog = (title: string, message: string, variant?: AppDialogConfig['variant']) => void;
