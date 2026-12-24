import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, ScrollView, Switch, TouchableOpacity, View } from 'react-native';
import { Bell, ChevronRight, FileText, KeyRound, Mail, Settings, Shield, Trash2 } from 'lucide-react-native';
import { Text } from '../ui/AppText';
import type { ShowDialog } from '../ui/AppDialog';
import ChangePasswordModal from '../ChangePasswordModal';
import DeleteAccountModal from './DeleteAccountModal';
import { useAppTheme } from '../../context/ThemeContext';
import { APP_VERSION_LABEL, SUPPORT_EMAIL, SUPPORT_MAILTO } from '../../constants/links';
import { showAppDialog } from '../../services/dialogService';
import { openPrivacyPolicy, openTermsOfService } from '../../services/legalLinks';
import { getNotificationsEnabled, setNotificationsEnabled } from '../../services/notificationService';
import { createStyles } from './styles';

interface Props {
  visible: boolean;
  userId?: string;
  onClose: () => void;
  onAccountDeleted: () => void;
  showDialog: ShowDialog;
}

export default function SettingsModal({
  visible, userId, onClose, onAccountDeleted, showDialog,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);

  useEffect(() => {
    getNotificationsEnabled().then(setNotificationsOn).catch(() => {});
  }, []);

  const handleNotificationsToggle = async (value: boolean) => {
    setNotificationsOn(value); // optimistic
    const active = await setNotificationsEnabled(value);
    if (value && !active) {
      setNotificationsOn(false);
      showDialog(
        'Notifications blocked',
        'Allow notifications for TalkieNest in your phone Settings → Apps → TalkieNest → Notifications.',
        'info',
      );
    }
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.settingsModalCard]}>
            <Settings size={28} color={colors.accent} />
            <Text style={styles.modalTitle}>Settings</Text>
            <ScrollView
              style={styles.settingsScroll}
              contentContainerStyle={styles.settingsScrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.settingsSectionLabel}>Preferences</Text>
              <View style={styles.settingRow}>
                <View style={styles.settingLeft}>
                  <Bell size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Notifications</Text>
                </View>
                <Switch
                  value={notificationsOn}
                  onValueChange={(v) => { void handleNotificationsToggle(v); }}
                  trackColor={{ false: '#e5e7eb', true: colors.rose200 }}
                  thumbColor={notificationsOn ? colors.primary : '#f4f4f5'}
                />
              </View>
              <Text style={styles.settingsSectionLabel}>Legal & Support</Text>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => { void openTermsOfService(); }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <FileText size={18} color={colors.textGray} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.settingLabel}>Terms of Service</Text>
                    <Text style={styles.settingsHint}>The rules for using the app</Text>
                  </View>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => { void openPrivacyPolicy(); }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <Shield size={18} color={colors.textGray} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.settingLabel}>Privacy Policy</Text>
                    <Text style={styles.settingsHint}>What data we keep, and how you delete it</Text>
                  </View>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => {
                  void Linking.openURL(SUPPORT_MAILTO).catch(() => {
                    showAppDialog('Contact Support', `Email us at ${SUPPORT_EMAIL}`);
                  });
                }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <Mail size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Contact Support</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <Text style={styles.settingsHint}>{SUPPORT_EMAIL}</Text>
              <Text style={styles.settingsSectionLabel}>Account</Text>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => setShowChangePassword(true)}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <KeyRound size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Change Password</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteAccountBtn}
                onPress={() => setShowDeleteAccount(true)}
                activeOpacity={0.7}
              >
                <Trash2 size={18} color={colors.red500} />
                <Text style={styles.deleteAccountText}>Delete Account</Text>
              </TouchableOpacity>
              <Text style={styles.settingVersion}>TalkieNest v{APP_VERSION_LABEL}</Text>
            </ScrollView>
            <TouchableOpacity onPress={onClose} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ChangePasswordModal visible={showChangePassword} onClose={() => setShowChangePassword(false)} />
      <DeleteAccountModal
        visible={showDeleteAccount}
        userId={userId}
        onClose={() => setShowDeleteAccount(false)}
        onDeleted={() => {
          setShowDeleteAccount(false);
          onAccountDeleted();
        }}
        showDialog={showDialog}
      />
    </>
  );
}
