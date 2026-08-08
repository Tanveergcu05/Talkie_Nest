import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, TouchableOpacity, Pressable, ActivityIndicator, ScrollView,
} from 'react-native';
import { ShieldAlert, Check } from 'lucide-react-native';
import { colors, spacing, radius } from '../../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';
import GradientButton from '../ui/GradientButton';
import { REPORT_REASONS, ReportReasonId, labelForReportReason } from '../../constants/reportReasons';

type Props = {
  visible: boolean;
  friendName: string;
  submitting?: boolean;
  theme?: ChatTheme;
  onCancel: () => void;
  onSubmit: (reasonId: ReportReasonId, reasonLabel: string) => void;
};

export default function ReportReasonModal({
  visible, friendName, submitting = false, theme = DEFAULT_CHAT_THEME, onCancel, onSubmit,
}: Props) {
  const [selected, setSelected] = useState<ReportReasonId | null>(null);
  const isDark = theme.mode === 'dark';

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
          style={[
            styles.card,
            {
              backgroundColor: isDark ? theme.peerBubble : '#fff',
              borderColor: isDark ? theme.border : 'transparent',
              borderWidth: isDark ? 1 : 0,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.iconWrap, isDark && { backgroundColor: 'rgba(244,63,94,0.15)' }]}>
            <ShieldAlert size={26} color={colors.red500} />
          </View>
          <Text style={[styles.title, { color: theme.titleText }]}>
            Report {friendName || 'user'}
          </Text>
          <Text style={[styles.sub, { color: theme.mutedText }]}>
            Why are you reporting this person?
          </Text>

          <ScrollView style={styles.listScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            <View style={styles.list}>
              {REPORT_REASONS.map((reason) => {
                const active = selected === reason.id;
                return (
                  <TouchableOpacity
                    key={reason.id}
                    style={[
                      styles.option,
                      {
                        borderColor: active ? colors.primary : (isDark ? theme.border : colors.rose200),
                        backgroundColor: active
                          ? (isDark ? 'rgba(244,63,94,0.12)' : colors.rose50)
                          : (isDark ? theme.bg : '#fff'),
                      },
                    ]}
                    onPress={() => setSelected(reason.id)}
                    activeOpacity={0.85}
                    disabled={submitting}
                  >
                    <Text style={[
                      styles.optionText,
                      { color: active ? colors.primary : theme.titleText },
                    ]}>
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
                <Text style={[styles.cancelText, { color: theme.mutedText }]}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  sub: {
    marginTop: 4,
    marginBottom: spacing.md,
    fontSize: 13,
    textAlign: 'center',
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
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    paddingRight: 8,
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
    fontSize: 14,
    fontWeight: '600',
  },
});
