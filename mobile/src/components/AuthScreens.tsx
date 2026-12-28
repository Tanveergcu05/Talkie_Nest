import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Text, TextInput } from './ui/AppText';
import { strings } from '../i18n/strings';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { AppScreen, UserProfile } from '../types';
import { spacing, radius, typography, type AppColorPalette, fontSizes } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import { INTEREST_OPTIONS, looksLikePhoneNumber, MAX_INTEREST_SELECTIONS } from '../utils/chatConstants';
import { sanitizePasswordInput, validatePassword, PASSWORD_POLICY_HINT } from '../utils/passwordPolicy';
import { sanitizeTalkieIdInput, validateTalkieId, suggestTalkieIds } from '../utils/talkieIdPolicy';
import { toUserMessage } from '../utils/userFacingError';
import { pickSavedLogin } from '../services/savedLogin';
import TestServerLink from './TestServerLink';
import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';
import InterestEditScrollBox from './ui/InterestEditScrollBox';
import FieldError from './ui/FieldError';
import { openPrivacyPolicy, openTermsOfService } from '../services/legalLinks';

interface NavProps {
  onNavigate: (s: AppScreen) => void;
}

function mapLoginError(err: unknown): string {
  const msg = toUserMessage(err, 'Wrong Talkie ID, phone number or password. Please try again.');
  if (/not found|invalid|unauthorized|wrong/i.test(msg)) {
    return 'Wrong Talkie ID, phone number or password. Please check and try again.';
  }
  return msg;
}

export function PasswordInput({
  value,
  onChangeText,
  placeholder,
  inputRef,
  onSubmitEditing,
  onFocus,
  returnKeyType,
  maxLength = 64,
  borderColor,
  isNew = false,
  theme,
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
  /** A password being chosen, so the phone must not fill in a saved one. */
  isNew?: boolean;
  theme: AppColorPalette;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.passwordWrap}>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textLight}
        style={[
          styles.input,
          styles.passwordInput,
          {
            backgroundColor: theme.card,
            color: theme.textDark,
            borderColor: borderColor || theme.rose200,
          },
        ]}
        secureTextEntry={!visible}
        autoComplete={isNew ? 'new-password' : 'current-password'}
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
        hitSlop={13}
        accessibilityRole="button"
        accessibilityLabel={visible ? strings.a11y.hidePassword : strings.a11y.showPassword}
      >
        {visible ? <EyeOff size={18} color={theme.textGray} /> : <Eye size={18} color={theme.textGray} />}
      </TouchableOpacity>
    </View>
  );
}

export function WelcomeScreen({ onNavigate, linkedInvite }: NavProps & { linkedInvite?: string }) {
  const { height } = useWindowDimensions();
  const { colors: theme } = useAppTheme();
  return (
    <LinearGradient
      colors={[theme.welcomeBgTop, theme.welcomeBgMid, theme.welcomeBgBottom]}
      style={styles.welcomeRoot}
    >
      <View style={styles.welcomeHero}>
        <AppBrandLogo variant="full" width={Math.round(Math.min(200, height * 0.23))} style={styles.welcomeLogo} />
        <Text style={[styles.brandTag, { color: theme.textGray }]}>Private chat - simple and safe</Text>

        <View style={styles.heroBlock}>
          <Text style={[styles.heroTitle, { color: theme.textDark }]}>Real connections.</Text>
          <Text style={[styles.heroSub, { color: theme.textGray }]}>
            Match with someone, chat for 90 seconds, then choose to continue or skip.
          </Text>
        </View>
      </View>

      <View style={styles.welcomeActions}>
        {linkedInvite ? (
          <Text style={[styles.switchText, { color: theme.textDark, textAlign: 'center' }]}>{strings.invite.ready(linkedInvite)}</Text>
        ) : null}
        <GradientButton label="Quick Start" onPress={() => onNavigate(AppScreen.QUICKSTART)} />
        <GradientButton label="Sign Up" variant="outline" onPress={() => onNavigate(AppScreen.SIGNUP)} />
        <TouchableOpacity onPress={() => onNavigate(AppScreen.LOGIN)} style={styles.switchLink}>
          <Text style={[styles.switchText, { color: theme.textGray }]}>
            Already have an account? <Text style={[styles.switchAccent, { color: theme.accent }]}>Login</Text>
          </Text>
        </TouchableOpacity>
        <Text style={[styles.termsText, { color: theme.textLight }]}>
          By continuing you agree to our{' '}
          <Text style={[styles.termsLink, { color: theme.accent }]} onPress={() => { void openTermsOfService(); }}>
            Terms of Service
          </Text>
          {' '}and{' '}
          <Text style={[styles.termsLink, { color: theme.accent }]} onPress={() => { void openPrivacyPolicy(); }}>
            Privacy Policy
          </Text>
          .
        </Text>
        <TestServerLink />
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
  const { colors: theme } = useAppTheme();
  const [name, setName] = useState('');
  const [gender, setGender] = useState('Male');
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState(false);
  const genders = ['Male', 'Female', 'Other'];

  const handleBack = () => {
    if (busy) return;
    onNavigate(AppScreen.WELCOME);
  };

  const handleContinue = async () => {
    if (busy) return;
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
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}>
      <LinearGradient colors={[theme.authBgTop, theme.authBgMid, theme.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity
          onPress={handleBack}
          style={[styles.backLink, busy && { opacity: 0.4 }]}
          disabled={busy}
        >
          <ArrowLeft size={18} color={theme.textGray} />
          <Text style={[styles.backText, { color: theme.textGray }]}>Back</Text>
        </TouchableOpacity>

        <View style={styles.authHeader}>
          <Text style={[styles.authTitle, { color: theme.textDark }]}>Quick Start</Text>
          <Text style={[styles.authSub, { color: theme.textGray }]}>
            Just a name and gender — we create your Talkie ID and password. Copy and save them before you continue.
          </Text>
          <Text style={[styles.disclose, { color: theme.textLight }]}>
            By continuing you confirm that you are 18 or older. Interests start as Music & Movies (change later in Profile).
          </Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Display Name</Text>
          <TextInput
            value={name}
            onChangeText={(t) => { setName(t); if (t.trim()) setNameError(''); }}
            placeholder="e.g. NightOwl"
            placeholderTextColor={theme.textLight}
            style={[
              styles.input,
              {
                backgroundColor: theme.card,
                color: theme.textDark,
                borderColor: nameError ? theme.red500 : theme.rose200,
              },
            ]}
            autoCapitalize="sentences"
            maxLength={30}
            editable={!busy}
          />
          <FieldError message={nameError} />
        </View>

        <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Gender</Text>
        <View style={styles.chipRow}>
          {genders.map((g) => (
            <TouchableOpacity
              key={g}
              onPress={() => { if (!busy) setGender(g); }}
              disabled={busy}
              style={[
                styles.chip,
                { backgroundColor: theme.card, borderColor: theme.rose200 },
                gender === g && { backgroundColor: theme.primary, borderColor: theme.primary },
              ]}
            >
              <Text style={[
                styles.chipText,
                { color: theme.textGray },
                gender === g && { color: theme.white },
              ]}>{g}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <GradientButton
          label={busy ? 'Creating your nest...' : 'Continue'}
          onPress={handleContinue}
          disabled={busy}
        />
        <TouchableOpacity
          onPress={() => { if (!busy) onNavigate(AppScreen.SIGNUP); }}
          style={styles.switchLink}
          disabled={busy}
        >
          <Text style={[styles.switchText, { color: theme.textGray }]}>
            Want a full profile? <Text style={[styles.switchAccent, { color: theme.accent }]}>Sign up instead</Text>
          </Text>
        </TouchableOpacity>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

export function LoginScreen({
  onLogin,
  onNavigate,
}: {
  onLogin: (name: string, password: string) => void | Promise<void>;
} & NavProps) {
  const { colors: theme } = useAppTheme();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [nameError, setNameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  // Android shows its own sheet if this phone has a saved login.
  useEffect(() => {
    let left = false;
    void pickSavedLogin().then((saved) => {
      if (!saved || left) return;
      setName(saved.id);
      setPassword(saved.password);
    });
    return () => { left = true; };
  }, []);

  const handleLogin = async () => {
    if (busy) return;
    let ok = true;
    if (!name.trim()) {
      setNameError('Please enter your Talkie ID or phone number.');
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

    setAuthError('');
    setBusy(true);
    try {
      await onLogin(name.trim(), password);
    } catch (err) {
      setAuthError(mapLoginError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}>
      <LinearGradient colors={[theme.authBgTop, theme.authBgMid, theme.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity
          onPress={() => { if (!busy) onNavigate(AppScreen.WELCOME); }}
          style={[styles.backLink, busy && { opacity: 0.4 }]}
          disabled={busy}
        >
          <ArrowLeft size={18} color={theme.textGray} />
          <Text style={[styles.backText, { color: theme.textGray }]}>Back</Text>
        </TouchableOpacity>

        <View style={styles.authHeader}>
          <Text style={[styles.authTitle, { color: theme.textDark }]}>Welcome back</Text>
          <Text style={[styles.authSub, { color: theme.textGray }]}>
            Log in with your Talkie ID, or with the phone number you verified.
          </Text>
        </View>

        {authError ? (
          <Text style={[styles.authError, { color: theme.red500 }]}>{authError}</Text>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Talkie ID or phone number</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (t.trim()) setNameError('');
              if (authError) setAuthError('');
            }}
            placeholder="@YourTalkieID or 03001234567"
            autoComplete="username"
            placeholderTextColor={theme.textLight}
            style={[
              styles.input,
              {
                backgroundColor: theme.card,
                color: theme.textDark,
                borderColor: nameError ? theme.red500 : theme.rose200,
              },
            ]}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <FieldError message={nameError} />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Password</Text>
          <PasswordInput
            inputRef={passwordRef}
            returnKeyType="done"
            onSubmitEditing={() => { Keyboard.dismiss(); void handleLogin(); }}
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              if (t) setPasswordError('');
              if (authError) setAuthError('');
            }}
            placeholder="Your password"
            borderColor={passwordError ? theme.red500 : theme.rose200}
            theme={theme}
          />
          <FieldError message={passwordError} />
          <TouchableOpacity
            onPress={() => { if (!busy) onNavigate(AppScreen.FORGOT_PASSWORD); }}
            style={styles.forgotLink}
            disabled={busy}
            hitSlop={8}
          >
            <Text style={[styles.switchAccent, { color: theme.accent, fontSize: fontSizes.sm }]}>Forgot password?</Text>
          </TouchableOpacity>
        </View>

        <GradientButton
          label={busy ? 'Signing in…' : 'Log in'}
          onPress={handleLogin}
          disabled={busy}
        />
        <TouchableOpacity
          onPress={() => { if (!busy) onNavigate(AppScreen.SIGNUP); }}
          style={styles.switchLink}
          disabled={busy}
        >
          <Text style={[styles.switchText, { color: theme.textGray }]}>
            New here? <Text style={[styles.switchAccent, { color: theme.accent }]}>Create account</Text>
          </Text>
        </TouchableOpacity>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

/** Kept while the app is open, so that Back does not lose the form. Never the password. */
const EMPTY_SIGNUP = { fullName: '', talkieId: '', age: '', gender: 'Male', interests: [] as string[], inviteCode: '' };
let signupDraft = EMPTY_SIGNUP;

export function clearSignupDraft(): void {
  signupDraft = EMPTY_SIGNUP;
}

export function SignupScreen({
  onSignup,
  onNavigate,
  linkedInvite,
}: {
  /** From an invite link. */
  linkedInvite?: string;
  onSignup: (profile: UserProfile, password: string, customUserId?: string, inviteCode?: string) => void | Promise<void>;
} & NavProps) {
  const { colors: theme } = useAppTheme();
  const [fullName, setFullName] = useState(signupDraft.fullName);
  const [talkieId, setTalkieId] = useState(signupDraft.talkieId);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [age, setAge] = useState(signupDraft.age);
  const [gender, setGender] = useState(signupDraft.gender);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(signupDraft.interests);
  const [fullNameError, setFullNameError] = useState('');
  const [talkieIdError, setTalkieIdError] = useState('');
  const [passwordFieldError, setPasswordFieldError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [ageError, setAgeError] = useState('');
  const [inviteCode, setInviteCode] = useState(linkedInvite ?? signupDraft.inviteCode);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [interestsError, setInterestsError] = useState('');
  const [busy, setBusy] = useState(false);
  const talkieIdRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);
  const ageRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const fieldOffsets = useRef<Record<string, number>>({});

  useEffect(() => { if (linkedInvite) setInviteCode(linkedInvite); }, [linkedInvite]);

  useEffect(() => {
    signupDraft = { fullName, talkieId, age, gender, interests: selectedInterests, inviteCode };
  }, [fullName, talkieId, age, gender, selectedInterests, inviteCode]);

  const idSuggestions = useMemo(() => suggestTalkieIds(fullName), [fullName]);

  const passwordValid = password.length > 0 && !validatePassword(password);
  const confirmValid = passwordValid && confirmPassword.length > 0 && password === confirmPassword;
  const ageNum = parseInt(age, 10);
  const ageInvalid = age.length > 0 && (!Number.isFinite(ageNum) || ageNum < 18 || ageNum > 99);

  const scrollToField = (key: string) => {
    const y = fieldOffsets.current[key];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
  };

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
    if (busy) return;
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

  const handleSignup = async () => {
    if (busy) return;
    const parsedAge = parseInt(age, 10);
    // In the order of the form.
    const checks: [field: string, message: string, show: (message: string) => void][] = [
      ['fullName', !fullName.trim() ? 'Please enter a display name.'
        : looksLikePhoneNumber(fullName) ? 'Your name must not contain a phone number, for your safety.' : '', setFullNameError],
      ['talkieId', !talkieId.trim() ? '' : validateTalkieId(talkieId)
        ?? (looksLikePhoneNumber(talkieId) ? 'Your Talkie ID must not contain a phone number, for your safety.' : ''), setTalkieIdError],
      ['password', validatePassword(password) ?? '', setPasswordFieldError],
      ['confirm', password !== confirmPassword ? 'Your passwords do not match.' : '', setConfirmError],
      ['age', !age.trim() || parsedAge < 18 || parsedAge > 99 ? 'You must be 18 or older to sign up.' : '', setAgeError],
      ['terms', !termsAccepted
        ? 'Please confirm that you are 18+ and accept the Terms and Privacy Policy.' : '', setTermsError],
      ['interests', selectedInterests.length === 0
        ? `Please select at least 1 interest (up to ${MAX_INTEREST_SELECTIONS}).` : '', setInterestsError],
    ];
    checks.forEach(([, message, show]) => show(message));
    const firstWrong = checks.find(([, message]) => message);
    if (firstWrong) {
      Keyboard.dismiss();
      scrollToField(firstWrong[0]);
      return;
    }

    setBusy(true);
    try {
      await onSignup({
        fullName: fullName.trim(),
        age: parsedAge,
        gender: gender === 'Other' ? 'Other' : gender,
        interests: selectedInterests,
      }, password, talkieId.trim() || undefined, inviteCode.trim() || undefined);
    } finally {
      setBusy(false);
    }
  };

  const genders = ['Male', 'Female', 'Other'];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}>
      <LinearGradient colors={[theme.authBgTop, theme.authBgMid, theme.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity
          onPress={() => { if (!busy) onNavigate(AppScreen.WELCOME); }}
          style={[styles.backLink, busy && { opacity: 0.4 }]}
          disabled={busy}
        >
          <ArrowLeft size={18} color={theme.textGray} />
          <Text style={[styles.backText, { color: theme.textGray }]}>Back</Text>
        </TouchableOpacity>

        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.signupScroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <Text style={[styles.authTitle, { color: theme.textDark }]}>Create account</Text>
          <Text style={[styles.authSub, { color: theme.textGray, marginBottom: spacing.lg }]}>Add your details</Text>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.fullName = e.nativeEvent.layout.y; }}>
            <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Display name</Text>
            <TextInput
              value={fullName}
              onChangeText={(t) => { setFullName(t); if (t.trim()) setFullNameError(''); }}
              placeholder="Others see this name"
              placeholderTextColor={theme.textLight}
              style={[
                styles.input,
                {
                  backgroundColor: theme.card,
                  color: theme.textDark,
                  borderColor: fullNameError ? theme.red500 : theme.rose200,
                },
              ]}
              autoCapitalize="sentences"
              maxLength={30}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => talkieIdRef.current?.focus()}
              editable={!busy}
            />
            <FieldError message={fullNameError} />
          </View>

          <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Gender</Text>
          <View style={styles.chipRow}>
            {genders.map((g) => (
              <TouchableOpacity
                key={g}
                onPress={() => { if (!busy) setGender(g); }}
                disabled={busy}
                style={[
                  styles.chip,
                  { backgroundColor: theme.card, borderColor: theme.rose200 },
                  gender === g && { backgroundColor: theme.primary, borderColor: theme.primary },
                ]}
              >
                <Text style={[
                  styles.chipText,
                  { color: theme.textGray },
                  gender === g && { color: theme.white },
                ]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.talkieId = e.nativeEvent.layout.y; }}>
            <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Your Talkie ID</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                ref={talkieIdRef}
                value={talkieId}
                onChangeText={(t) => {
                  setTalkieId(sanitizeTalkieIdInput(t));
                  if (t.trim()) setTalkieIdError('');
                }}
                placeholder="Type an ID or pick one"
                placeholderTextColor={theme.textLight}
                style={[
                  styles.input,
                  styles.talkieIdInput,
                  {
                    backgroundColor: theme.card,
                    color: theme.textDark,
                    borderColor: talkieIdError ? theme.red500 : theme.rose200,
                  },
                ]}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
              />
              <Text style={[styles.atSign, { color: theme.textGray }]}>@</Text>
            </View>
            {idSuggestions.length > 0 && (
              <>
                <Text style={[styles.idHint, { color: theme.textLight, marginBottom: 6 }]}>
                  Tap a suggestion or type your own:
                </Text>
                <View style={styles.chipRow}>
                  {idSuggestions.map((id) => {
                    const selected = talkieId === id;
                    return (
                      <TouchableOpacity
                        key={id}
                        onPress={() => {
                          if (busy) return;
                          setTalkieId(id);
                          setTalkieIdError('');
                        }}
                        disabled={busy}
                        style={[
                          styles.chip,
                          { backgroundColor: theme.card, borderColor: theme.rose200 },
                          selected && { backgroundColor: theme.primary, borderColor: theme.primary },
                        ]}
                      >
                        <Text style={[
                          styles.chipText,
                          { color: theme.textGray },
                          selected && { color: theme.white },
                        ]}>@{id}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
            <Text style={[styles.idHint, { color: theme.textLight }]}>
              You log in with this ID. Leave it empty and we make one for you.
            </Text>
            <FieldError message={talkieIdError} />
          </View>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.password = e.nativeEvent.layout.y; }}>
            <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Password (min 8 characters)</Text>
            <PasswordInput
              isNew
              inputRef={passwordRef}
              value={password}
              onChangeText={(t) => {
                setPassword(sanitizePasswordInput(t));
                if (t) setPasswordFieldError('');
              }}
              placeholder="Letters + numbers, at least 8"
              returnKeyType="next"
              onFocus={() => scrollToField('password')}
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              borderColor={passwordFieldError ? theme.red500 : password.length === 0 ? theme.rose200 : passwordValid ? theme.emerald400 : theme.red500}
              theme={theme}
            />
            <Text style={[styles.idHint, { color: theme.textLight }]}>{PASSWORD_POLICY_HINT}</Text>
            <FieldError message={passwordFieldError} />
          </View>

          <View style={styles.fieldGroup} onLayout={(e) => { fieldOffsets.current.confirm = e.nativeEvent.layout.y; }}>
            <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Confirm Password</Text>
            <PasswordInput
              isNew
              inputRef={confirmPasswordRef}
              value={confirmPassword}
              onChangeText={(t) => {
                setConfirmPassword(sanitizePasswordInput(t));
                if (t) setConfirmError('');
              }}
              placeholder="Repeat password"
              returnKeyType="next"
              onFocus={() => scrollToField('confirm')}
              onSubmitEditing={() => ageRef.current?.focus()}
              borderColor={
                confirmError
                  ? theme.red500
                  : confirmPassword.length === 0
                    ? theme.rose200
                    : confirmValid
                      ? theme.emerald400
                      : theme.red500
              }
              theme={theme}
            />
            <FieldError message={confirmError} />
          </View>

          <View style={[styles.fieldGroup, { flex: 1 }]} onLayout={(e) => { fieldOffsets.current.age = e.nativeEvent.layout.y; }}>
            <Text style={[styles.fieldLabel, { color: theme.textGray }]}>Age</Text>
            <TextInput
              ref={ageRef}
              value={age}
              onChangeText={handleAgeChange}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="Enter your age"
              placeholderTextColor={theme.textLight}
              style={[
                styles.input,
                {
                  backgroundColor: theme.card,
                  color: theme.textDark,
                  borderColor: (ageInvalid || !!ageError) ? theme.red500 : theme.rose200,
                },
              ]}
              returnKeyType="done"
              onFocus={() => scrollToField('age')}
              autoComplete="off"
              textContentType="none"
              importantForAutofill="no"
              editable={!busy}
            />
            <Text style={[styles.idHint, { color: theme.textLight }]}>You must be 18 or older.</Text>
            <FieldError message={ageError} />

            <Text style={[styles.fieldLabel, { color: theme.textGray, marginTop: spacing.md }]}>{strings.invite.signupLabel}</Text>
            <TextInput
              value={inviteCode}
              onChangeText={setInviteCode}
              placeholder={strings.invite.codePlaceholder}
              placeholderTextColor={theme.textLight}
              style={[styles.input, { backgroundColor: theme.card, color: theme.textDark, borderColor: theme.rose200 }]}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              importantForAutofill="no"
              maxLength={12}
              returnKeyType="done"
              editable={!busy}
            />
            <Text style={[styles.idHint, { color: theme.textLight }]}>{strings.invite.signupHint}</Text>

            <TouchableOpacity
              onPress={() => {
                if (busy) return;
                setTermsAccepted((accepted) => !accepted);
                setTermsError('');
              }}
              disabled={busy}
              onLayout={(e) => {
                fieldOffsets.current.terms = (fieldOffsets.current.age ?? 0) + e.nativeEvent.layout.y;
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: termsAccepted, disabled: busy }}
              accessibilityLabel="I am 18 or older and agree to the Terms of Service and Privacy Policy"
              style={styles.termsConsent}
            >
              <View style={[
                styles.checkbox,
                { borderColor: termsError ? theme.red500 : termsAccepted ? theme.primary : theme.rose200 },
                termsAccepted && { backgroundColor: theme.primary },
              ]}>
                {termsAccepted && <Text style={[styles.checkboxTick, { color: theme.white }]}>✓</Text>}
              </View>
              <Text style={[styles.termsConsentText, { color: theme.textGray }]}>I am 18 or older and agree to the{' '}
                <Text style={[styles.termsLink, { color: theme.accent }]} onPress={() => { void openTermsOfService(); }}>Terms of Service</Text>
                {' '}and{' '}
                <Text style={[styles.termsLink, { color: theme.accent }]} onPress={() => { void openPrivacyPolicy(); }}>Privacy Policy</Text>.
              </Text>
            </TouchableOpacity>
            <FieldError message={termsError} />
          </View>

          <Text
            style={[styles.fieldLabel, { color: theme.textGray, marginTop: spacing.md }]}
            onLayout={(e) => { fieldOffsets.current.interests = e.nativeEvent.layout.y; }}
          >
            Interests ({selectedInterests.length}/{MAX_INTEREST_SELECTIONS} selected)
          </Text>
          <Text style={[styles.idHint, { color: theme.textLight }]}>
            Choose up to {MAX_INTEREST_SELECTIONS} from {INTEREST_OPTIONS.length} options.
          </Text>
          <InterestEditScrollBox
            options={INTEREST_OPTIONS}
            selected={selectedInterests}
            maxSelections={MAX_INTEREST_SELECTIONS}
            onToggle={toggleInterest}
            fieldError={interestsError}
          />

          <GradientButton
            label={busy ? 'Creating account…' : 'Create Account'}
            onPress={handleSignup}
            disabled={busy}
            style={{ marginTop: spacing.xl }}
          />
          <TouchableOpacity
            onPress={() => { if (!busy) onNavigate(AppScreen.LOGIN); }}
            style={styles.switchLink}
            disabled={busy}
          >
            <Text style={[styles.switchText, { color: theme.textGray }]}>
              Already have one? <Text style={[styles.switchAccent, { color: theme.accent }]}>Login</Text>
            </Text>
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
  brandTag: { fontSize: fontSizes.sm, marginTop: spacing.xs, textAlign: 'center' },
  heroBlock: { gap: spacing.sm, alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.sm },
  heroTitle: { fontSize: fontSizes.xl, fontWeight: '800', lineHeight: 34, textAlign: 'center' },
  heroSub: { fontSize: fontSizes.sm, lineHeight: 22, textAlign: 'center' },
  welcomeActions: { gap: spacing.md, paddingBottom: spacing.md },
  termsText: { fontSize: fontSizes.xs, textAlign: 'center', lineHeight: 16 },
  termsLink: { fontWeight: '600', textDecorationLine: 'underline' },
  authRoot: { flex: 1, padding: spacing.xl, paddingTop: spacing.xxl },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.xl },
  backText: { fontSize: fontSizes.sm },
  authHeader: { marginBottom: spacing.xl },
  authTitle: { ...typography.title },
  authSub: { fontSize: fontSizes.sm, marginTop: 6, lineHeight: 20 },
  disclose: { fontSize: fontSizes.xs, marginTop: 10, lineHeight: 18 },
  fieldGroup: { marginBottom: spacing.lg },
  fieldLabel: { fontSize: fontSizes.xs, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 50, borderRadius: radius.full,
    paddingHorizontal: spacing.lg, fontSize: fontSizes.sm,
    borderWidth: 1,
  },
  passwordWrap: { position: 'relative' },
  passwordInput: { paddingRight: 48 },
  talkieIdInput: { paddingLeft: 36 },
  atSign: { position: 'absolute', left: 18, top: 14, fontSize: fontSizes.sm, fontWeight: '700' },
  eyeBtn: { position: 'absolute', right: 16, top: 15 },
  idHint: { fontSize: fontSizes.xs, marginTop: 6, lineHeight: 16 },
  termsConsent: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: spacing.md },
  checkbox: {
    width: 22, height: 22, borderWidth: 1.5, borderRadius: 6,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  checkboxTick: { fontSize: fontSizes.sm, fontWeight: '800', lineHeight: 18 },
  termsConsentText: { flex: 1, fontSize: fontSizes.xs, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full,
    borderWidth: 1,
  },
  chipText: { fontSize: fontSizes.xs, fontWeight: '600' },
  forgotLink: { alignSelf: 'flex-end', marginTop: spacing.sm },
  switchLink: { marginTop: spacing.lg, alignItems: 'center' },
  switchText: { fontSize: fontSizes.sm },
  switchAccent: { fontWeight: '700' },
  authError: { fontSize: fontSizes.sm, fontWeight: '600', marginBottom: spacing.md, textAlign: 'center' },
  signupScroll: { paddingBottom: 120 },
});

export const authStyles = styles;
