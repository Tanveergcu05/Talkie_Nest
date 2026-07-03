import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, ArrowLeft, Sparkles } from 'lucide-react-native';
import { AppScreen, UserProfile } from '../types';
import { colors, spacing, radius, typography } from '../theme';
import { HASHTAGS, INTEREST_OPTIONS } from '../utils/chatConstants';
import GradientButton from './ui/GradientButton';

interface NavProps {
  onNavigate: (s: AppScreen) => void;
}

export function WelcomeScreen({ onNavigate }: NavProps) {
  return (
    <LinearGradient
      colors={[colors.welcomeBgTop, colors.welcomeBgMid, colors.welcomeBgBottom]}
      style={styles.welcomeRoot}
    >
      <View style={styles.welcomeTop}>
        <View style={styles.logoRow}>
          <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.logoCircle}>
            <Heart size={28} color="#fff" fill="#fff" />
          </LinearGradient>
          <View>
            <Text style={styles.brandName}>TalkieNest</Text>
            <Text style={styles.brandTag}>Secure ephemeral chat</Text>
          </View>
        </View>

        <View style={styles.hashtagWrap}>
          {HASHTAGS.map((tag) => (
            <View key={tag} style={styles.hashtagPill}>
              <Text style={styles.hashtagText}>{tag}</Text>
            </View>
          ))}
        </View>

        <View style={styles.heroBlock}>
          <Sparkles size={20} color={colors.primary} />
          <Text style={styles.heroTitle}>Ghost connections.{'\n'}Real conversations.</Text>
          <Text style={styles.heroSub}>
            Match anonymously, chat for 90 seconds, then vanish. No traces. No digits. Just vibes.
          </Text>
        </View>
      </View>

      <View style={styles.welcomeActions}>
        <GradientButton label="Sign Up" onPress={() => onNavigate(AppScreen.SIGNUP)} />
        <GradientButton label="Login" variant="outline" onPress={() => onNavigate(AppScreen.LOGIN)} />
        <Text style={styles.termsText}>
          By continuing you agree to ephemeral protocols & safe-zone terms.
        </Text>
      </View>
    </LinearGradient>
  );
}

export function LoginScreen({ onLogin, onNavigate }: { onLogin: (name: string) => void } & NavProps) {
  const [name, setName] = useState('');

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={[colors.authBgTop, colors.authBgMid, colors.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity onPress={() => onNavigate(AppScreen.WELCOME)} style={styles.backLink}>
          <ArrowLeft size={18} color={colors.textGray} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.authHeader}>
          <Text style={styles.authTitle}>Welcome back</Text>
          <Text style={styles.authSub}>Enter your ghost identity to re-enter the nest.</Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Display Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. NightOwl"
            placeholderTextColor={colors.textLight}
            style={styles.input}
            autoCapitalize="words"
          />
        </View>

        <GradientButton label="Enter the Nest" onPress={() => onLogin(name.trim() || 'Guest')} />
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
  onSignup: (profile: UserProfile) => void;
} & NavProps) {
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('24');
  const [gender, setGender] = useState('Non-binary');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(['Travel', 'Coffee']);

  const toggleInterest = (tag: string) => {
    setSelectedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev,
    );
  };

  const handleSignup = () => {
    onSignup({
      fullName: fullName.trim() || 'Alex',
      age: parseInt(age, 10) || 24,
      gender,
      interests: selectedInterests.length ? selectedInterests : ['Travel', 'Coffee'],
    });
  };

  const genders = ['Male', 'Female', 'Non-binary'];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={[colors.authBgTop, colors.authBgMid, colors.authBgBottom]} style={styles.authRoot}>
        <TouchableOpacity onPress={() => onNavigate(AppScreen.WELCOME)} style={styles.backLink}>
          <ArrowLeft size={18} color={colors.textGray} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.signupScroll}>
          <Text style={styles.authTitle}>Create identity</Text>
          <Text style={styles.authSub}>Build your ghost profile. No phone numbers required.</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Full Name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your display name"
              placeholderTextColor={colors.textLight}
              style={styles.input}
            />
          </View>

          <View style={styles.rowFields}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>Age</Text>
              <TextInput
                value={age}
                onChangeText={setAge}
                keyboardType="number-pad"
                maxLength={2}
                style={styles.input}
              />
            </View>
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

          <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Interests (max 5)</Text>
          <View style={styles.chipRow}>
            {INTEREST_OPTIONS.map((tag) => (
              <TouchableOpacity
                key={tag}
                onPress={() => toggleInterest(tag)}
                style={[styles.chip, selectedInterests.includes(tag) && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedInterests.includes(tag) && styles.chipTextActive]}>
                  {tag}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <GradientButton label="Create Account" onPress={handleSignup} style={{ marginTop: spacing.xl }} />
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
  welcomeRoot: { flex: 1, padding: spacing.xl, justifyContent: 'space-between' },
  welcomeTop: { flex: 1, justifyContent: 'center', gap: spacing.xl },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoCircle: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center',
  },
  brandName: { ...typography.hero, color: colors.textDark },
  brandTag: { color: colors.textGray, fontSize: 13, marginTop: 2 },
  hashtagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hashtagPill: {
    backgroundColor: 'rgba(255,76,98,0.08)',
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200,
  },
  hashtagText: { fontSize: 11, fontWeight: '600', color: colors.primary },
  heroBlock: { gap: spacing.sm },
  heroTitle: { fontSize: 26, fontWeight: '800', color: colors.textDark, lineHeight: 34 },
  heroSub: { fontSize: 14, color: colors.textGray, lineHeight: 22 },
  welcomeActions: { gap: spacing.md, paddingBottom: spacing.md },
  termsText: { fontSize: 10, color: colors.textLight, textAlign: 'center', lineHeight: 16 },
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
  rowFields: { flexDirection: 'row', gap: spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.rose200,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.textGray },
  chipTextActive: { color: colors.white },
  switchLink: { marginTop: spacing.lg, alignItems: 'center' },
  switchText: { color: colors.textGray, fontSize: 14 },
  switchAccent: { color: colors.primary, fontWeight: '700' },
  signupScroll: { paddingBottom: spacing.xxl },
});
