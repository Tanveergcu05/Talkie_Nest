import React, { useEffect, useRef } from 'react';
import {
  Modal, View, Text, TouchableOpacity, StyleSheet, Animated, Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { colors, radius, spacing } from '../../theme';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import GradientButton from './GradientButton';
import { a11yIconButton } from '../../utils/a11y';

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
}: AppDialogConfig) {
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const cfg = VARIANTS[variant];
  const Icon = cfg.icon;

  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.92);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 7 }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [visible, scale, opacity]);

  const close = () => { onCancel?.(); };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} accessibilityViewIsModal>
      <Pressable style={styles.overlay} onPress={close} accessibilityLabel="Dismiss dialog">
        <Animated.View style={[styles.cardWrap, { opacity, transform: [{ scale }] }]}>
          <Pressable style={styles.card} onPress={(e) => e.stopPropagation()} accessibilityRole="none">
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={close}
              {...a11yIconButton('Close dialog')}
            >
              <X size={18} color={colors.textGray} />
            </TouchableOpacity>
            <LinearGradient colors={[...cfg.colors]} style={styles.iconWrap}>
              <Icon size={28} color="#fff" />
            </LinearGradient>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            <Text style={styles.message}>{message}</Text>
            <View style={styles.actions}>
              {cancelLabel ? (
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={close}
                  accessibilityRole="button"
                  accessibilityLabel={cancelLabel}
                >
                  <Text style={styles.cancelText}>{cancelLabel}</Text>
                </TouchableOpacity>
              ) : null}
              <GradientButton
                label={confirmLabel}
                onPress={() => onConfirm?.()}
                style={cancelLabel ? styles.confirmHalf : styles.confirmFull}
              />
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
  title: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center' },
  message: {
    fontSize: 14, color: colors.textGray, textAlign: 'center',
    lineHeight: 21, marginTop: spacing.sm, marginBottom: spacing.lg,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, width: '100%' },
  cancelBtn: {
    flex: 1, height: 52, borderRadius: radius.full,
    borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  confirmHalf: { flex: 1 },
  confirmFull: { width: '100%' },
});
