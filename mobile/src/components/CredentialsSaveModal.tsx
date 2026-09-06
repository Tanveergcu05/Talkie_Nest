import React, { useEffect, useRef, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, TouchableOpacity, Share, BackHandler, Platform, Alert,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, Check, Share2, ShieldAlert } from 'lucide-react-native';
import { spacing, radius } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import GradientButton from './ui/GradientButton';
import { savePendingCredentials } from '../services/credentialsSaveStorage';
import { a11yIconButton } from '../utils/a11y';

type Props = {
  visible: boolean;
  talkieId: string;
  password: string;
  displayName: string;
  onContinue: () => void;
};

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    try {
      await Share.share({ message: text });
      return true;
    } catch {
      return false;
    }
  }
}

function credentialsBody(displayName: string, talkieId: string, password: string): string {
  return (
    `TalkieNest login\n`
    + `Display name: ${displayName}\n`
    + `Talkie ID: ${talkieId}\n`
    + `Password: ${password}\n\n`
    + `Log in with your display name + password (not Talkie ID).\n`
    + `Keep this private.`
  );
}

export default function CredentialsSaveModal({
  visible, talkieId, password, displayName, onContinue,
}: Props) {
  const { colors } = useAppTheme();
  const [savedChecked, setSavedChecked] = useState(false);
  const [copied, setCopied] = useState<'id' | 'password' | 'name' | 'both' | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) {
      setSavedChecked(false);
      setCopied(null);
      return;
    }
    if (talkieId && password && displayName) {
      void savePendingCredentials({ talkieId, password, displayName });
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [visible, talkieId, password, displayName]);

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  const flashCopied = (wh: 'id' | 'password' | 'name' | 'both') => {
    setCopied(wh);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopied(null), 2000);
  };

  const alertCopyFailed = () => {
    Alert.alert('Copy failed', 'Could not copy. Please write these details down, or try Share / Save.');
  };

  const handleCopyId = async () => {
    if (await copyToClipboard(talkieId)) flashCopied('id');
    else alertCopyFailed();
  };

  const handleCopyPassword = async () => {
    if (await copyToClipboard(password)) flashCopied('password');
    else alertCopyFailed();
  };

  const handleCopyName = async () => {
    if (await copyToClipboard(displayName)) flashCopied('name');
    else alertCopyFailed();
  };

  const handleCopyBoth = async () => {
    const body = credentialsBody(displayName, talkieId, password);
    if (await copyToClipboard(body)) flashCopied('both');
    else alertCopyFailed();
  };

  const handleShare = async () => {
    const body = credentialsBody(displayName, talkieId, password);
    try {
      await Share.share({
        message: body,
        title: 'TalkieNest credentials',
      });
    } catch {
      // user cancelled
    }
  };

  const canContinue = savedChecked;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.rose100 }]}>
            <ShieldAlert size={28} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.textDark }]}>Save your login</Text>
          <Text style={[styles.sub, { color: colors.textGray }]}>
            Log in with your display name + password — not your Talkie ID.
            This password is shown once. Copy or share it now.
          </Text>

          <View style={[styles.field, { backgroundColor: colors.rose50, borderColor: colors.rose100 }]}>
            <Text style={[styles.label, { color: colors.textLight }]}>Display Name (use this to log in)</Text>
            <View style={styles.valueRow}>
              <Text style={[styles.value, { color: colors.textDark }]} selectable>{displayName}</Text>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => { void handleCopyName(); }}
                {...a11yIconButton(copied === 'name' ? 'Display name copied' : 'Copy display name')}
              >
                {copied === 'name' ? <Check size={18} color={colors.emerald600} /> : <Copy size={18} color={colors.primary} />}
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.field, { backgroundColor: colors.rose50, borderColor: colors.rose100 }]}>
            <Text style={[styles.label, { color: colors.textLight }]}>Talkie ID (not used for login)</Text>
            <View style={styles.valueRow}>
              <Text style={[styles.value, { color: colors.textDark }]} selectable>{talkieId}</Text>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => { void handleCopyId(); }}
                {...a11yIconButton(copied === 'id' ? 'Talkie ID copied' : 'Copy Talkie ID')}
              >
                {copied === 'id' ? <Check size={18} color={colors.emerald600} /> : <Copy size={18} color={colors.primary} />}
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.field, { backgroundColor: colors.rose50, borderColor: colors.rose100 }]}>
            <Text style={[styles.label, { color: colors.textLight }]}>Password</Text>
            <View style={styles.valueRow}>
              <Text style={[styles.value, { color: colors.textDark }]} selectable>{password}</Text>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => { void handleCopyPassword(); }}
                {...a11yIconButton(copied === 'password' ? 'Password copied' : 'Copy password')}
              >
                {copied === 'password' ? <Check size={18} color={colors.emerald600} /> : <Copy size={18} color={colors.primary} />}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.secondaryBtn, { borderColor: colors.primary, backgroundColor: colors.card }]}
              onPress={() => { void handleCopyBoth(); }}
              activeOpacity={0.85}
            >
              <Copy size={16} color={colors.primary} />
              <Text style={[styles.secondaryText, { color: colors.primary }]}>
                {copied === 'both' ? 'Copied' : 'Copy all'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { borderColor: colors.primary, backgroundColor: colors.card }]}
              onPress={() => { void handleShare(); }}
              activeOpacity={0.85}
            >
              <Share2 size={16} color={colors.primary} />
              <Text style={[styles.secondaryText, { color: colors.primary }]}>Share / Save</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.checkRow}
            onPress={() => setSavedChecked((v) => !v)}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: savedChecked }}
            accessibilityLabel="I saved my display name and password"
          >
            <View style={[
              styles.checkbox,
              { borderColor: colors.rose200, backgroundColor: colors.card },
              savedChecked && { backgroundColor: colors.primary, borderColor: colors.primary },
            ]}>
              {savedChecked ? <Check size={14} color="#fff" /> : null}
            </View>
            <Text style={[styles.checkLabel, { color: colors.textDark }]}>
              I saved my display name and password
            </Text>
          </TouchableOpacity>

          {!canContinue ? (
            <Text style={[styles.helper, { color: colors.textLight }]}>
              Copy or write down your display name + password, then check the box to continue.
            </Text>
          ) : null}

          <GradientButton
            label="Continue to TalkieNest"
            onPress={onContinue}
            disabled={!canContinue}
            style={styles.continueBtn}
          />
        </View>
      </View>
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
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  sub: {
    marginTop: spacing.xs,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  field: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  iconBtn: {
    padding: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  continueBtn: {
    width: '100%',
  },
});
