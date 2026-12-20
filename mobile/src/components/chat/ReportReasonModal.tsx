import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Text } from '../ui/AppText';
import { ShieldAlert, Check } from 'lucide-react-native';
import { spacing, radius, themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import GradientButton from '../ui/GradientButton';
import { REPORT_REASONS, ReportReasonId, labelForReportReason } from '../../constants/reportReasons';

type Props = {
  visible: boolean;
  friendName: string;
  submitting?: boolean;
  onCancel: () => void;
  onSubmit: (reasonId: ReportReasonId, reasonLabel: string) => void;
};

export default function ReportReasonModal({
  visible, friendName, submitting = false, onCancel, onSubmit,
}: Props) {
  const [selected, setSelected] = useState<ReportReasonId | null>(null);
  const { colors } = useAppTheme();
  const styles = createStyles(colors);

  useEffect(() => {
    if (!visible) setSelected(null);
  }, [visible]);

  const handleSubmit = () => {
    if (!selected || submitting) return;
    onSubmit(selected, labelForReportReason(selected));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.overlay} onPress={onCancel}>
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.iconWrap}>
            <ShieldAlert size={26} color={colors.red500} />
          </View>
          <Text style={styles.title}>
            Report {friendName || 'user'}
          </Text>
          <Text style={styles.sub}>
            Why are you reporting this person?
          </Text>

          <ScrollView style={styles.listScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            <View style={styles.list}>
              {REPORT_REASONS.map((reason) => {
                const active = selected === reason.id;
                return (
                  <TouchableOpacity
                    key={reason.id}
                    style={[styles.option, active && styles.optionActive]}
                    onPress={() => setSelected(reason.id)}
                    activeOpacity={0.85}
                    disabled={submitting}
                  >
                    <Text style={[styles.optionText, active && styles.optionTextActive]}>
                      {reason.label}
                    </Text>
                    {active ? <Check size={16} color={colors.primary} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {submitting ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
          ) : (
            <>
              <GradientButton
                label="Submit report"
                onPress={handleSubmit}
                disabled={!selected}
                style={styles.submit}
              />
              <TouchableOpacity onPress={onCancel} style={styles.cancelBtn} disabled={submitting}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '85%',
    backgroundColor: colors.modalBg,
    borderWidth: 1,
    borderColor: colors.modalBorder,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: fontSizes.lg,
    fontWeight: '800',
    textAlign: 'center',
    color: colors.modalText,
  },
  sub: {
    marginTop: 4,
    marginBottom: spacing.md,
    fontSize: fontSizes.sm,
    textAlign: 'center',
    color: colors.textGray,
  },
  listScroll: {
    maxHeight: 280,
  },
  list: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.inputBg,
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionText: {
    flex: 1,
    fontSize: fontSizes.sm,
    fontWeight: '600',
    paddingRight: 8,
    color: colors.modalText,
  },
  optionTextActive: {
    color: colors.primary,
  },
  submit: {
    width: '100%',
    marginTop: spacing.md,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginTop: 4,
  },
  cancelText: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
    color: colors.textGray,
  },
}));
