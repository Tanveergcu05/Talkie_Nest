import React from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity, 
  SafeAreaView 
} from 'react-native';
// Note: Agar lucide install na ho to aap standard images ya apni pasand ki icon library laga sakte hain
import { ArrowLeft, MoreVertical, Shield } from 'lucide-react-native';
import { MatchedFriend } from './types';

interface ChatHeaderProps {
  matchedFriend: MatchedFriend;
  secondsLeft: number;
  formatTimer: (seconds: number) => string;
  isSafeZone: boolean;
  onExit: () => void;
  onMenuToggle: () => void;
}

export default function ChatHeader({
  matchedFriend,
  secondsLeft,
  formatTimer,
  isSafeZone,
  onExit,
  onMenuToggle
}: ChatHeaderProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.headerContainer}>
        
        {/* Left Side: Back Button & User Info */}
        <div style={styles.leftSection}>
          <TouchableOpacity 
            onPress={onExit}
            style={styles.backButton}
            activeOpacity={0.7}
          >
            <ArrowLeft color="#9ca3af" size={22} />
          </TouchableOpacity>
          
          <View>
            <View style={styles.identityRow}>
              <span style={[styles.statusDot, isSafeZone && styles.statusDotSafe]} />
              <Text style={styles.displayIdText}>
                {matchedFriend.displayId}
              </Text>
            </View>
            
            <View style={styles.tagContainer}>
              {matchedFriend.interests.slice(0, 2).map((tag, index) => (
                <View key={index} style={styles.tagBadge}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          </View>
        </div>

        {/* Middle/Right: Countdown Timer or Safe Zone Badge */}
        <View style={styles.rightSection}>
          <View style={[
            styles.timerBadge, 
            isSafeZone ? styles.timerBadgeSafe : styles.timerBadgeActive
          ]}>
            {isSafeZone ? (
              <>
                <Shield color="#34d399" size={12} style={styles.shieldIcon} />
                <Text style={styles.timerTextSafe}>SECURE</Text>
              </>
            ) : (
              <>
                <span style={styles.pulseDot} />
                <Text style={styles.timerTextActive}>
                  {formatTimer(secondsLeft)}
                </Text>
              </>
            )}
          </View>

          {/* Options Menu Trigger */}
          <TouchableOpacity 
            onPress={onMenuToggle}
            style={styles.menuButton}
            activeOpacity={0.7}
          >
            <MoreVertical color="#9ca3af" size={22} />
          </TouchableOpacity>
        </View>

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#111722',
  },
  headerContainer: {
    height: 56,
    backgroundColor: '#111722',
    borderBottomWidth: 1,
    borderBottomColor: '#1b2536',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  backButton: {
    padding: 6,
    borderRadius: 99,
    marginRight: 8,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ff4c62',
    marginRight: 6,
  },
  statusDotSafe: {
    backgroundColor: '#10b981',
  },
  displayIdText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#e5e7eb',
    letterSpacing: 0.5,
  },
  tagContainer: {
    flexDirection: 'row',
    marginTop: 2,
  },
  tagBadge: {
    backgroundColor: '#1a2333',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 4,
  },
  tagText: {
    fontSize: 9,
    color: '#9ca3af',
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  timerBadgeActive: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderColor: 'rgba(244,63,94,0.4)',
  },
  timerBadgeSafe: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderColor: 'rgba(16,185,129,0.4)',
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f43f5e',
    marginRight: 6,
  },
  shieldIcon: {
    marginRight: 4,
  },
  timerTextActive: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#f43f5e',
  },
  timerTextSafe: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#34d399',
  },
  menuButton: {
    padding: 6,
    borderRadius: 99,
  },
});