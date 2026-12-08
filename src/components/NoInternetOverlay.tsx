// src/components/NoInternetOverlay.tsx
import NetInfo from "@react-native-community/netinfo";
import { WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { BORDER, MUTED, NAVY } from "./LocationAndTimeStyles";

export default function NoInternetOverlay() {
  const [isConnected, setIsConnected] = useState<boolean | null>(null);

  useEffect(() => {
    // Subscribe to network state updates
    const unsubscribe = NetInfo.addEventListener((state) => {
      // Check if connected AND if the internet is actually reachable
      const connected =
        state.isConnected && state.isInternetReachable !== false;
      setIsConnected(connected);
    });

    // Unsubscribe on unmount
    return () => unsubscribe();
  }, []);

  // If we are still checking the initial state, don't show anything
  if (isConnected === null || isConnected === true) {
    return null;
  }

  return (
    <Modal visible={true} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrapper}>
            <WifiOff size={48} color="#dc2626" />
          </View>

          <Text style={styles.title}>No Internet Connection</Text>
          <Text style={styles.subtitle}>
            Please connect to a stable Wi-Fi or mobile data connection.
          </Text>

          <View style={styles.instructionBox}>
            <Text style={styles.instructionText}>
              1. Check your Wi-Fi or mobile data.
            </Text>
            <Text style={styles.instructionText}>
              2. Ensure you have a stable connection.
            </Text>
            <Text style={styles.instructionText}>
              3. Restart the app once connected.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(11, 20, 40, 0.95)", // Dark Navy overlay
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 30,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  iconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#fee2e2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: NAVY,
    marginBottom: 10,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: MUTED,
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  instructionBox: {
    width: "100%",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  instructionText: {
    fontSize: 14,
    color: NAVY,
    fontWeight: "600",
    marginBottom: 8,
  },
});
