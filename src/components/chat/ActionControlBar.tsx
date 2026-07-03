import React from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity 
} from 'react-native';
import { X, Heart } from 'lucide-react-native';

interface ActionControlBarProps {
  isSafeZone: boolean;
  onSkip: () => void;
  onAgreeContinue: () => void;
}

export default function ActionControlBar({
  isSafeZone,
  onSkip,
  onAgreeContinue
}: ActionControlBarProps) {
  // Agar safe zone connect ho chuki hai, to is panel ko render nahi karna
  if (isSafeZone) return null;

  return (
    <View style={styles.floatingContainer}>
      <View style={styles.buttonRow}>
        
        {/* Left Action: Skip Current Match */}
        <TouchableOpacity
          onPress={onSkip}
          style={styles.skipButton}
          activeOpacity={0.8}
        >
          <X color="#f43f5e" size={16} strokeWidth={3} style={styles.iconGap} />
          <Text style={styles.skipButtonText}>SKIP FRIEND</Text>
        </TouchableOpacity>

        {/* Right Action: Lock Identity & Safe Zone Trigger */}
        <TouchableOpacity
          onPress={onAgreeContinue}
          style={styles.agreeButton}
          activeOpacity={0.8}
        >
          <Heart color="#ffffff" size={15} fill="#ffffff" style={styles.iconGap} />
          <Text style={styles.agreeButtonText}>AGREE TO CONTINUE</Text>
        </TouchableOpacity>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    bottom: 68, // Input bar ke bilkul upar adjust karne ke liye
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'transparent',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  skipButton: {
    flex: 1,
    height: 44,
    backgroundColor: '#151d2a',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButtonText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#9ca3af',
    letterSpacing: 0.5,
  },
  agreeButton: {
    flex: 1,
    height: 44,
    backgroundColor: '#ff4260',
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ff4260',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  agreeButtonText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  iconGap: {
    marginRight: 6,
  },
});