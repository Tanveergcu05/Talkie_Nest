import React, { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from './ui/AppText';
import GradientButton from './ui/GradientButton';
import { useAppTheme } from '../context/ThemeContext';
import { IS_STORE_BUILD } from '../constants/links';
import { switchTestServer } from '../config';
import { radius, spacing, fontSizes } from '../theme';

/** Test builds only: lets a tester on another network enter the address of the test server. */
export default function TestServerLink() {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  if (IS_STORE_BUILD) return null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    const found = await switchTestServer(address).catch(() => false);
    setBusy(false);
    setNote(found ? 'Connected. You can close this now.' : 'No TalkieNest server answers at this address.');
  };

  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={styles.link} accessibilityRole="button">
        <Text style={[styles.linkText, { color: colors.textGray }]}>Test server address</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.card, { backgroundColor: colors.modalBg }]}>
            <Text style={[styles.title, { color: colors.modalText }]}>Test server address</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="https://...trycloudflare.com"
              placeholderTextColor={colors.textLight}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[styles.input, { color: colors.modalText, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
              onSubmitEditing={() => { void save(); }}
            />
            {!!note && <Text style={{ color: colors.textGray }}>{note}</Text>}
            {busy ? <ActivityIndicator color={colors.primary} /> : <GradientButton label="Connect" onPress={() => { void save(); }} />}
            <TouchableOpacity onPress={() => setOpen(false)} style={styles.link} accessibilityRole="button">
              <Text style={[styles.linkText, { color: colors.textGray }]}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  linkText: { fontSize: fontSizes.xs, textDecorationLine: 'underline' },
  overlay: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.5)' },
  card: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  title: { fontSize: fontSizes.lg, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: radius.lg, minHeight: 48, paddingHorizontal: spacing.md, fontSize: fontSizes.md },
});
