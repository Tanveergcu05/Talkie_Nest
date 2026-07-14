import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { AppScreen, UserProfile } from '../types';
import { colors, spacing, radius, typography } from '../theme';
import { INTEREST_OPTIONS, MAX_INTEREST_SELECTIONS } from '../utils/chatConstants';
import { sanitizePasswordInput, validatePassword, PASSWORD_POLICY_HINT } from '../utils/passwordPolicy';
import { sanitizeTalkieIdInput, validateTalkieId } from '../utils/talkieIdPolicy';
import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';
import InterestEditScrollBox from './ui/InterestEditScrollBox';
import FieldError from './ui/FieldError';
import { PRIVACY_POLICY_URL, TERMS_OF_SERVICE_URL } from '../constants/links';

interface NavProps {
  onNavigate: (s: AppScreen) => void;
}

function PasswordInput({
  value,
  onChangeText,
  placeholder,
  inputRef,
  onSubmitEditing,
  onFocus,
  returnKeyType,
  maxLength = 12,
  borderColor,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  inputRef?: React.RefObject<TextInput | null>;
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  returnKeyType?: 'next' | 'done';
  maxLength?: number;
  borderColor?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.passwordWrap}>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textLight}
        style={[styles.input, styles.passwordInput, borderColor ? { borderColor } : null]}
        secureTextEntry={!visible}
        autoCapitalize="none"
        maxLength={maxLength}
        returnKeyType={returnKeyType}
        blurOnSubmit={false}
        onSubmitEditing={onSubmitEditing}
        onFocus={onFocus}
      />
      <TouchableOpacity
        style={styles.eyeBtn}
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
      >
        {visible ? <EyeOff size={18} color={colors.textGray} /> : <Eye size={18} color={colors.textGray} />}
      </TouchableOpacity>
    </View>
  );
}

export function WelcomeScreen({ onNavigate }: NavProps) {
  return (
    <LinearGradient
      colors={[colors.welcomeBgTop, colors.welcomeBgMid, colors.welcomeBgBottom]}
      style={styles.welcomeRoot}
    >
      <View style={styles.welcomeHero}>
        <AppBrandLogo variant="full" width={220} style={styles.welcomeLogo} />
        <Text style={styles.brandTag}>Private chat - simple and safe</Text>

        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>Real connections.</Text>
          <Text style={styles.heroSub}>
            Match with someone, chat for 90 seconds, then choose to continue or skip.
          </Text>
        </View>
      </View>

      <View style={styles.welcomeActions}>
        <GradientButton label="Quick Start" onPress={() => onNavigate(AppScreen.QUICKSTART)} />
        <GradientButton label="Sign Up" variant="outline" onPress={() => onNavigate(AppScreen.SIGNUP)} />
        <TouchableOpacity onPress={() => onNavigate(AppScreen.LOGIN)} style={styles.switchLink}>
          <Text style={styles.switchText}>Already have an account? <Text style={styles.switchAccent}>Login</Text></Text>
        </TouchableOpacity>
        <Text style={styles.termsText}>
          By continuing you agree to our{' '}
          <Text style={styles.termsLink} onPress={() => { void Linking.openURL(TERMS_OF_SERVICE_URL); }}>
            Terms of Service
          </Text>
          {' '}and{' '}
          <Text style={styles.termsLink} onPress={() => { void Linking.openURL(PRIVACY_POLICY_URL); }}>
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
    </LinearGradient>
  );
}

export function QuickStartScreen({
  onQuickStart,
  onNavigate,
}: {
  onQuickStart: (name: string, gender: string) => void | Promise<void>;
} & NavProps) {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('Male');
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState(false);
  const genders = ['Male', 'Female', 'Other'];

  const handleContinue = async () => {
    if (!name.trim()) {
      setNameError('Please enter a display name.');
      return;
    }
    setNameError('');
    setBusy(true);
    try {
      await onQuickStart(name.trim(), gender);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={[colors.authBgTop, colors.authBgMid, colors.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity onPress={() => onNavigate(AppScreen.WELCOME)} style={styles.backLink}>
          <ArrowLeft size={18} color={colors.textGray} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.authHeader}>
          <Text style={styles.authTitle}>Quick Start</Text>
          <Text style={styles.authSub}>
            Just a name and gender — we create your unique Talkie ID automatically.
            No phone number. No email.
          </Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Display Name</Text>
          <TextInput
            value={name}
            onChangeText={(t) => { setName(t); if (t.trim()) setNameError(''); }}
            placeholder="e.g. NightOwl"
            placeholderTextColor={colors.textLight}
            style={[styles.input, !!nameError && { borderColor: colors.red500 }]}
            autoCapitalize="words"
            maxLength={30}
          />
          <FieldError message={nameError} />
        </View>

        <Text style={styles.fieldLabel}>Gender</Text>
        <View style={styles.chipRow}>
          {genders.map((g) => (
            <TouchableOpacity
              key={g}
              onPress={() => setGender(g)}
              style={[styles.chip, gender === g && styles.chipActive]}
            >
              <Text style={[styles.chipText, gender === g && styles.chipTextActive]}>{g}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <GradientButton
          label={busy ? 'Creating your nest...' : 'Continue'}
          onPress={handleContinue}
          disabled={busy}
        />
        <TouchableOpacity onPress={() => onNavigate(AppScreen.SIGNUP)} style={styles.switchLink}>
          <Text style={styles.switchText}>
            Want a full profile? <Text style={styles.switchAccent}>Sign up instead</Text>
          </Text>
        </TouchableOpacity>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

export function LoginScreen({ onLogin, onNavigate }: { onLogin: (name: string, password: string) => void } & NavProps) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [nameError, setNameError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handleLogin = () => {
    let ok = true;
    if (!name.trim()) {
      setNameError('Please enter your name.');
      ok = false;
    } else {
      setNameError('');
    }
    if (!password) {
      setPasswordError('Please enter your password.');
      ok = false;
    } else {
      setPasswordError('');
    }
    if (!ok) return;
    onLogin(name.trim(), password);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={[colors.authBgTop, colors.authBgMid, colors.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity onPress={() => onNavigate(AppScreen.WELCOME)} style={styles.backLink}>
          <ArrowLeft size={18} color={colors.textGray} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.authHeader}>
          <Text style={styles.authTitle}>Welcome back</Text>
          <Text style={styles.authSub}>Enter your name and password.</Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Display Name</Text>
          <TextInput
            value={name}
            onChangeText={(t) => { setName(t); if (t.trim()) setNameError(''); }}
            placeholder="e.g. NightOwl"
            placeholderTextColor={colors.textLight}
            style={[styles.input, !!nameError && { borderColor: colors.red500 }]}
            autoCapitalize="words"
          />
          <FieldError message={nameError} />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Password</Text>
          <PasswordInput
            value={password}
            onChangeText={(t) => { setPassword(t); if (t) setPasswordError(''); }}
            placeholder="Your password"
            borderColor={passwordError ? colors.red500 : colors.rose200}
          />
          <FieldError message={passwordError} />
        </View>

        <GradientButton label="Enter the Nest" onPress={handleLogin} />
        <TouchableOpacity onPress={() => onNavigate(AppScreen.SIGNUP)} style={styles.switchLink}>
          <Text style={styles.switchText}>New here? <Text style={styles.switchAccent}>Create account</Text></Text>
        </TouchableOpacity>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

export function SignupScreen({
  onSignup,
  onNavigate,
}: {
  onSignup: (profile: UserProfile, password: string, customUserId?: string) => void;
} & NavProps) {
  const [fullName, setFullName] = useState('');
  const [talkieId, setTalkieId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [age, setAge] = useState('24');
  const [gender, setGender] = useState('Male');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [fullNameError, setFullNameError] = useState('');
  const [talkieIdError, setTalkieIdError] = useState('');
  const [passwordFieldError, setPasswordFieldError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [ageError, setAgeError] = useState('');
  const [interestsError, setInterestsError] = useState('');
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);
  const ageRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const fieldOffsets = useRef<Record<string, number>>({});

  const passwordValid = password.length > 0 && !validatePassword(password);
  const confirmValid = passwordValid && confirmPassword.length > 0 && password === confirmPassword;
  const ageNum = parseInt(age, 10);
  const ageInvalid = age.length > 0 && (!Number.isFinite(ageNum) || ageNum < 18 || ageNum > 99);

  const scrollToField = (key: string) => {
    const y = fieldOffsets.current[key];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
  };

  useEffect(() => {
    if (confirmValid) confirmPasswordRef.current?.blur();
    if (confirmValid) setTimeout(() => ageRef.current?.focus(), 120);
  }, [confirmValid]);

  const handleAgeChange = (t: string) => {
    setAge(t);
    const n = parseInt(t, 10);
    if (t.length >= 2 && (!Number.isFinite(n) || n < 18 || n > 99)) {
      setAgeError('You must be 18 or older to sign up on TalkieNest.');
    } else {
      setAgeError('');
    }
  };

  const toggleInterest = (tag: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(tag)) {
        setInterestsError('');
        return prev.filter((t) => t !== tag);
      }
      if (prev.length >= MAX_INTEREST_SELECTIONS) {
        setInterestsError(`You can select up to ${MAX_INTEREST_SELECTIONS} interests.`);
        return prev;
      }
      setInterestsError('');
      return [...prev, tag];
    });
  };

  const handleSignup = () => {
    const ageNum = parseInt(age, 10);
    let ok = true;

    if (!fullName.trim()) {
      setFullNameError('Please enter your full name.');
      ok = false;
    } else setFullNameError('');

    const idErr = talkieId.trim() ? validateTalkieId(talkieId) : null;
    if (idErr) {
      setTalkieIdError(idErr);
      ok = false;
    } else setTalkieIdError('');

    const pwdErr = validatePassword(password);
    if (pwdErr) {
      setPasswordFieldError(pwdErr);
      ok = false;
    } else setPasswordFieldError('');

    if (password !== confirmPassword) {
      setConfirmError('Your passwords do not match.');
      ok = false;
    } else setConfirmError('');

    if (!age.trim() || ageNum < 18 || ageNum > 99) {
      setAgeError('You must be 18 or older to sign up.');
      ok = false;
    } else setAgeError('');

    if (selectedInterests.length === 0) {
      setInterestsError(`Please select at least 1 interest (up to ${MAX_INTEREST_SELECTIONS}).`);
      ok = false;
    } else setInterestsError('');

    if (!ok) return;
    onSignup({
      fullName: fullName.trim(),
      age: ageNum,
      gender: gender === 'Other' ? 'Other' : gender,
      interests: selectedInterests,
    }, password, talkieId.trim() || undefined);
  };

  const genders = ['Male', 'Female', 'Other'];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}>
      <LinearGradient colors={[colors.authBgTop, colors.authBgMid, colors.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity onPress={() => onNavigate(AppScreen.WELCOME)} style={styles.backLink}>
          <ArrowLeft size={18} color={colors.textGray} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.signupScroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <Text style={styles.authTitle}>Create account</Text>
          <Text style={styles.authSub}>Add your details</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Full Name</Text>
            <TextInput
              value={fullName}
              onChangeText={(t) => { setFullName(t); if (t.trim()) setFullNameError(''); }}
              placeholder="Your display name"
              placeholderTextColor={colors.textLight}
              style={[styles.input, !!fullNameError && { borderColor: colors.red500 }]}
              autoCapitalize="words"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
            <FieldError message={fullNameError} />
          </View>

          <Text style={styles.fieldLabel}>Gender</Text>
          <View style={styles.chipRow}>
            {genders.map((g) => (
              <TouchableOpacity
                key={g}
                onPress={() => setGender(g)}
                style={[styles.chip, gender === g && styles.chipActive]}
              >
                <Text style={[styles.chipText, gender === g && styles.chipTextActive]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Your Talkie ID</Text>
            <TextInput
              value={talkieId}
              onChangeText={(t) => {
                setTalkieId(sanitizeTalkieIdInput(t));
                if (t.trim()) setTalkieIdError('');
              }}
              placeholder="e.g. NightOwl42 or cool_user"
              placeholderTextColor={colors.textLight}
              style={[styles.input, !!talkieIdError && { borderColor: colors.red500 }]}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={32}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
            <Text style={styles.idHint}>
              Optional — leave blank for auto ID (TN-#####-M/F/N), or pick your own (3–32 chars).
            </Text>
            <FieldError message={talkieIdError} />
          </View>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.password = e.nativeEvent.layout.y; }}>
            <Text style={styles.fieldLabel}>Password (8–12 characters)</Text>
            <PasswordInput
              inputRef={passwordRef}
              value={password}
              onChangeText={(t) => {
                setPassword(sanitizePasswordInput(t));
                if (t) setPasswordFieldError('');
              }}
              placeholder="Letters + numbers, 8 to 12"
              returnKeyType="next"
              onFocus={() => scrollToField('password')}
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              borderColor={passwordFieldError ? colors.red500 : password.length === 0 ? colors.rose200 : passwordValid ? colors.emerald400 : colors.red500}
            />
            <Text style={styles.idHint}>{PASSWORD_POLICY_HINT}</Text>
            <FieldError message={passwordFieldError} />
          </View>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.confirm = e.nativeEvent.layout.y; }}>
            <Text style={styles.fieldLabel}>Confirm Password</Text>
            <PasswordInput
              inputRef={confirmPasswordRef}
              value={confirmPassword}
              onChangeText={(t) => {
                setConfirmPassword(sanitizePasswordInput(t));
                if (t) setConfirmError('');
              }}
              placeholder="Repeat password"
              returnKeyType="next"
              onFocus={() => scrollToField('confirm')}
              onSubmitEditing={() => { if (confirmValid) ageRef.current?.focus(); }}
              borderColor={
                confirmError
                  ? colors.red500
                  : confirmPassword.length === 0
                    ? colors.rose200
                    : confirmValid
                      ? colors.emerald400
                      : colors.red500
              }
            />
            <FieldError message={confirmError} />
          </View>

          <View style={[styles.fieldGroup, { flex: 1 }]} onLayout={(e) => { fieldOffsets.current.age = e.nativeEvent.layout.y; }}>
            <Text style={styles.fieldLabel}>Age</Text>
            <TextInput
              ref={ageRef}
              value={age}
              onChangeText={handleAgeChange}
              keyboardType="number-pad"
              maxLength={2}
              style={[styles.input, (ageInvalid || !!ageError) && { borderColor: colors.red500 }]}
              returnKeyType="done"
              onFocus={() => scrollToField('age')}
            />
            <FieldError message={ageError} />
          </View>

          <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>
            Interests ({selectedInterests.length}/{MAX_INTEREST_SELECTIONS} selected)
          </Text>
          <Text style={styles.idHint}>
            Choose up to {MAX_INTEREST_SELECTIONS} from {INTEREST_OPTIONS.length} options.
          </Text>
          <InterestEditScrollBox
            options={INTEREST_OPTIONS}
            selected={selectedInterests}
            maxSelections={MAX_INTEREST_SELECTIONS}
            onToggle={toggleInterest}
            fieldError={interestsError}
          />

          <GradientButton label="Create Account" onPress={handleSignup} style={{ marginTop: spacing.xl }} />
          <Text style={styles.termsText}>
            By creating an account you agree to our{' '}
            <Text style={styles.termsLink} onPress={() => { void Linking.openURL(TERMS_OF_SERVICE_URL); }}>
              Terms of Service
            </Text>
            {' '}and{' '}
            <Text style={styles.termsLink} onPress={() => { void Linking.openURL(PRIVACY_POLICY_URL); }}>
              Privacy Policy
            </Text>
            .
          </Text>
          <TouchableOpacity onPress={() => onNavigate(AppScreen.LOGIN)} style={styles.switchLink}>
            <Text style={styles.switchText}>Already have one? <Text style={styles.switchAccent}>Login</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  welcomeRoot: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
    justifyContent: 'space-between',
  },
  welcomeHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: spacing.lg,
  },
  welcomeLogo: { marginBottom: spacing.md, alignSelf: 'center' },
  welcomeHeader: { paddingTop: spacing.sm },
  welcomeMiddle: { flex: 1, justifyContent: 'center', paddingVertical: spacing.lg },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoCircle: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center',
  },
  brandName: { ...typography.hero, color: colors.textDark },
  brandTag: { color: colors.textGray, fontSize: 13, marginTop: spacing.xs, textAlign: 'center' },
  heroBlock: { gap: spacing.sm, alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.sm },
  heroTitle: { fontSize: 26, fontWeight: '800', color: colors.textDark, lineHeight: 34, textAlign: 'center' },
  heroSub: { fontSize: 14, color: colors.textGray, lineHeight: 22, textAlign: 'center' },
  welcomeActions: { gap: spacing.md, paddingBottom: spacing.md },
  termsText: { fontSize: 10, color: colors.textLight, textAlign: 'center', lineHeight: 16 },
  termsLink: { color: colors.primary, fontWeight: '600', textDecorationLine: 'underline' },
  authRoot: { flex: 1, padding: spacing.xl, paddingTop: spacing.xxl },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.xl },
  backText: { color: colors.textGray, fontSize: 14 },
  authHeader: { marginBottom: spacing.xl },
  authTitle: { ...typography.title, color: colors.textDark },
  authSub: { color: colors.textGray, fontSize: 14, marginTop: 6, lineHeight: 20 },
  fieldGroup: { marginBottom: spacing.lg },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textGray, marginBottom: 6 },
  input: {
    height: 50, backgroundColor: colors.white, borderRadius: radius.full,
    paddingHorizontal: spacing.lg, fontSize: 15, color: colors.textDark,
    borderWidth: 1, borderColor: colors.rose200,
  },
  passwordWrap: { position: 'relative' },
  passwordInput: { paddingRight: 48 },
  eyeBtn: { position: 'absolute', right: 16, top: 15 },
  idRow: {
    flexDirection: 'row', alignItems: 'center', height: 50,
    backgroundColor: colors.white, borderRadius: radius.full,
    paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.rose200,
  },
  idFixed: { fontSize: 16, fontWeight: '800', color: colors.primary },
  idMid: {
    flex: 1, fontSize: 16, fontWeight: '700', color: colors.textDark,
    textAlign: 'center', padding: 0, minWidth: 60,
  },
  idHint: { fontSize: 11, color: colors.textLight, marginTop: 6, lineHeight: 16 },
  rowFields: { flexDirection: 'row', gap: spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.rose200,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipDisabled: { opacity: 0.45 },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.textGray },
  chipTextActive: { color: colors.white },
  chipTextDisabled: { color: colors.textLight },
  switchLink: { marginTop: spacing.lg, alignItems: 'center' },
  switchText: { color: colors.textGray, fontSize: 14 },
  switchAccent: { color: colors.primary, fontWeight: '700' },
  authError: { color: colors.red500, fontSize: 13, fontWeight: '600', marginBottom: spacing.md, textAlign: 'center' },
  signupScroll: { paddingBottom: 120 },
});
