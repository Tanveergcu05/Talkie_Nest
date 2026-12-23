import React, { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft } from 'lucide-react-native';
import { SUPPORT_EMAIL } from '../constants/links';
import { useAppTheme } from '../context/ThemeContext';
import {
  checkResetCode, finishReset, sendResetCode, type ResetAccount, type SentCode,
} from '../services/passwordApi';
import { offerToSaveLogin } from '../services/savedLogin';
import { AppScreen, UserProfile } from '../types';
import { normalizePakistanPhone, PAKISTAN_PHONE_HINT } from '../utils/pakistanPhone';
import { PASSWORD_POLICY_HINT, sanitizePasswordInput, validatePassword } from '../utils/passwordPolicy';
import { toUserMessage } from '../utils/userFacingError';
import { authStyles as styles, PasswordInput } from './AuthScreens';
import { Text, TextInput } from './ui/AppText';
import GradientButton from './ui/GradientButton';

interface Props {
  onDone: (profile: UserProfile) => Promise<void>;
  onNavigate: (screen: AppScreen) => void;
}

/** Phone number, then SMS code, then account and new password. */
export default function ForgotPasswordScreen({ onDone, onNavigate }: Props) {
  const { colors: theme } = useAppTheme();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<SentCode | null>(null);
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [accounts, setAccounts] = useState<ResetAccount[]>([]);
  const [account, setAccount] = useState<ResetAccount | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (step: () => Promise<void>) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await step();
    } catch (err) {
      setError(toUserMessage(err, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const send = () => run(async () => {
    const normalized = normalizePakistanPhone(phone);
    if (!normalized) throw new Error(PAKISTAN_PHONE_HINT);
    const result = await sendResetCode(normalized);
    setSent(result);
    setCode(result.devCode ?? '');
  });

  const check = () => run(async () => {
    if (!sent) return;
    if (!/^\d{6}$/.test(code.trim())) throw new Error('Enter the 6-digit code.');
    const result = await checkResetCode(sent, code.trim());
    setAccounts(result.accounts);
    setAccount(result.accounts.length === 1 ? result.accounts[0] : null);
    setResetToken(result.resetToken);
  });

  const save = () => run(async () => {
    if (!account) throw new Error('Choose your account first.');
    const problem = validatePassword(password);
    if (problem) throw new Error(problem);
    if (password !== repeat) throw new Error('Both passwords must be the same.');
    await onDone(await finishReset(resetToken, account.userId, password));
    void offerToSaveLogin(account.userId, password, true);
  });

  const inputStyle = [
    styles.input,
    { backgroundColor: theme.card, color: theme.textDark, borderColor: theme.rose200 },
  ];
  const label = (text: string) => <Text style={[styles.fieldLabel, { color: theme.textGray }]}>{text}</Text>;

  let step = (
    <>
      <View style={styles.fieldGroup}>
        {label('Phone number')}
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="03001234567"
          placeholderTextColor={theme.textLight}
          style={inputStyle}
          keyboardType="phone-pad"
          autoComplete="tel"
          editable={!busy}
        />
        <Text style={[styles.idHint, { color: theme.textLight }]}>
          Use the number you verified in your profile. No verified number? Write to {SUPPORT_EMAIL}.
        </Text>
      </View>
      <GradientButton label={busy ? 'Sending…' : 'Send code'} onPress={send} disabled={busy} />
    </>
  );

  if (resetToken) {
    step = (
      <>
        {accounts.length > 1 && (
          <View style={styles.fieldGroup}>
            {label('Which account?')}
            <View style={styles.chipRow}>
              {accounts.map((a) => {
                const chosen = a.userId === account?.userId;
                return (
                  <TouchableOpacity
                    key={a.userId}
                    onPress={() => setAccount(a)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: chosen }}
                    style={[
                      styles.chip,
                      { borderColor: chosen ? theme.textDark : theme.rose200, backgroundColor: chosen ? theme.textDark : theme.card },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: chosen ? theme.exploreBg : theme.textDark }]}>
                      {a.displayName} · @{a.userId}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
        {accounts.length === 1 && (
          <Text style={[styles.authSub, { color: theme.textDark, marginTop: 0, marginBottom: 16 }]}>
            Account: {accounts[0].displayName} · @{accounts[0].userId}
          </Text>
        )}
        <View style={styles.fieldGroup}>
          {label('New password')}
          <PasswordInput
            isNew
            value={password}
            onChangeText={(t) => setPassword(sanitizePasswordInput(t))}
            placeholder="New password"
            theme={theme}
          />
          <Text style={[styles.idHint, { color: theme.textLight }]}>{PASSWORD_POLICY_HINT}</Text>
        </View>
        <View style={styles.fieldGroup}>
          {label('Repeat new password')}
          <PasswordInput
            isNew
            value={repeat}
            onChangeText={(t) => setRepeat(sanitizePasswordInput(t))}
            placeholder="Repeat new password"
            theme={theme}
          />
        </View>
        <GradientButton label={busy ? 'Saving…' : 'Save password'} onPress={save} disabled={busy} />
      </>
    );
  } else if (sent) {
    step = (
      <>
        <View style={styles.fieldGroup}>
          {label(`Code sent to ${sent.phone}`)}
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="6-digit code"
            placeholderTextColor={theme.textLight}
            style={inputStyle}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            maxLength={6}
            editable={!busy}
          />
          {!!sent.devCode && (
            <Text style={[styles.idHint, { color: theme.textLight }]}>Test server: the code is filled in for you.</Text>
          )}
        </View>
        <GradientButton label={busy ? 'Checking…' : 'Continue'} onPress={check} disabled={busy} />
        <TouchableOpacity onPress={() => { setSent(null); setError(''); }} style={styles.switchLink} disabled={busy}>
          <Text style={[styles.switchAccent, { color: theme.accent }]}>Use another number or send again</Text>
        </TouchableOpacity>
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <LinearGradient colors={[theme.authBgTop, theme.authBgMid, theme.authBgBottom]} style={styles.flex}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 32 }} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            onPress={() => { if (!busy) onNavigate(AppScreen.LOGIN); }}
            style={[styles.backLink, busy && { opacity: 0.4 }]}
            disabled={busy}
          >
            <ArrowLeft size={18} color={theme.textGray} />
            <Text style={[styles.backText, { color: theme.textGray }]}>Back</Text>
          </TouchableOpacity>
          <View style={styles.authHeader}>
            <Text style={[styles.authTitle, { color: theme.textDark }]}>Reset password</Text>
            <Text style={[styles.authSub, { color: theme.textGray }]}>
              We send a code to your phone. A new password signs you out everywhere else.
            </Text>
          </View>
          {!!error && <Text style={[styles.authError, { color: theme.red500 }]}>{error}</Text>}
          {step}
        </ScrollView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}
