import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from '../ui/AppText';
import FieldError from '../ui/FieldError';
import GradientButton from '../ui/GradientButton';
import { useAppTheme } from '../../context/ThemeContext';
import { APP_VERSION_LABEL, SUPPORT_EMAIL } from '../../constants/links';
import { fontSizes, radius, spacing } from '../../theme';
import { FEEDBACK_KINDS, FEEDBACK_MAX_LENGTH, feedbackMailLink, type FeedbackKind } from '../../utils/feedbackMail';

interface Props {
  visible: boolean;
  talkieId: string;
  onClose: () => void;
}

function phoneName(): string {
  if (Platform.OS !== 'android') return `${Platform.OS} ${Platform.Version}`;
  const { Brand, Model, Release } = Platform.constants;
  // Some makers already put the brand in the model, such as "Infinix X6516".
  const name = Model.toLowerCase().startsWith(Brand.toLowerCase()) ? Model : `${Brand} ${Model}`;
  return `${name}, Android ${Release}`;
}

/** Feedback goes to the owner by email, from the user's own mail app. */
export default function FeedbackModal({ visible, talkieId, onClose }: Props) {
  const { colors } = useAppTheme();
  const [kind, setKind] = useState<FeedbackKind>('Problem');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const close = () => {
    setError('');
    onClose();
  };

  const send = async () => {
    if (!text.trim()) {
      setError('Write a few words first.');
      return;
    }
    try {
      await Linking.openURL(feedbackMailLink(SUPPORT_EMAIL, {
        kind, text, talkieId, version: APP_VERSION_LABEL, phone: phoneName(),
      }));
    } catch {
      // The text stays, so it can be copied into any other mail app.
      setError(`No email app found on this phone. Please write to ${SUPPORT_EMAIL}.`);
      return;
    }
    setText('');
    close();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <View style={[styles.card, { backgroundColor: colors.modalBg }]}>
          <Text style={[styles.title, { color: colors.modalText }]}>Send feedback</Text>
          <Text style={[styles.hint, { color: colors.textGray }]}>
            Tell us what went wrong or what you would like. Your email app opens with the message ready, just press Send there.
          </Text>
          <View style={styles.kinds}>
            {FEEDBACK_KINDS.map((k) => {
              const selected = k === kind;
              return (
                <TouchableOpacity
                  key={k}
                  onPress={() => setKind(k)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.kind,
                    { borderColor: selected ? colors.primary : colors.inputBorder, backgroundColor: selected ? colors.primary : colors.inputBg },
                  ]}
                >
                  <Text style={{ color: selected ? colors.white : colors.modalText, fontSize: fontSizes.sm }}>{k}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            value={text}
            onChangeText={(t) => { setText(t); setError(''); }}
            placeholder="Your feedback"
            placeholderTextColor={colors.textLight}
            multiline
            maxLength={FEEDBACK_MAX_LENGTH}
            textAlignVertical="top"
            style={[styles.input, { color: colors.modalText, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
          />
          <FieldError message={error} />
          <GradientButton label="Open email app" onPress={() => { void send(); }} />
          <TouchableOpacity onPress={close} style={styles.cancel} accessibilityRole="button">
            <Text style={{ color: colors.textGray, fontSize: fontSizes.sm }}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.5)' },
  card: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  title: { fontSize: fontSizes.lg, fontWeight: '700', textAlign: 'center' },
  hint: { fontSize: fontSizes.sm, lineHeight: 20, textAlign: 'center' },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kind: { borderWidth: 1, borderRadius: radius.lg, minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
  input: { borderWidth: 1, borderRadius: radius.lg, minHeight: 110, maxHeight: 180, padding: spacing.md, fontSize: fontSizes.md },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});
