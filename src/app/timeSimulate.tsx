// src/app/timeSimulate.tsx
import TimeSim from "@/components/TimeSim";
import { Stack, useRouter } from "expo-router";
import { onValue, ref, set } from "firebase/database";
import { Clock, ShieldAlert } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SimulationToggle from "../components/SimulationToggle";
import { db } from "../db/firebase";

const HEADER_BG = "#0f1b33";
const GOLD = "#f5b942";
const STOP_RED = "#dc2626";

const TimeSimulate = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [isOnline, setIsOnline] = useState(false);

  // Track device online status (same source the tab layout uses)
  useEffect(() => {
    const unsubscribe = onValue(ref(db, "device/online"), (snapshot) => {
      setIsOnline(snapshot.val() === true);
    });
    return () => unsubscribe();
  }, []);

  // Same emergency-stop write the tab layout performs
  const triggerEmergencyStop = async () => {
    try {
      await set(ref(db, "Emergency"), {
        stop: true,
        timestamp: new Date().toISOString(),
      });
      Alert.alert("Emergency Stop", "All motors have been halted immediately.");
    } catch (error) {
      console.error("Failed to trigger emergency stop:", error);
      Alert.alert("Error", "Could not send emergency stop signal.");
    }
  };

  const confirmEmergencyStop = () =>
    Alert.alert(
      "EMERGENCY STOP",
      "Are you sure you want to immediately halt all motor operations?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "STOP NOW",
          style: "destructive",
          onPress: triggerEmergencyStop,
        },
      ],
    );

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      {/* hide the default header, we draw our own below */}
      <Stack.Screen options={{ headerShown: false }} />

      {/* Custom header (same look as the Simulate header) */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View style={styles.headerIconWrap}>
            <Clock color={GOLD} size={18} strokeWidth={2.3} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>Time Simulation</Text>

            {/* Emergency Stop button — sits below the title text */}
            <TouchableOpacity
              style={[styles.stopBtn, !isOnline && styles.stopBtnOff]}
              onPress={confirmEmergencyStop}
              disabled={!isOnline}
              activeOpacity={0.8}
            >
              <ShieldAlert size={14} color="#ffffff" strokeWidth={2.4} />
              <Text style={styles.stopText}>Emergency Stop</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <SimulationToggle
          value="time"
          onChange={(mode) => {
            if (mode === "one") router.navigate("/");
            else if (mode === "multiple") router.navigate("/simulate");
          }}
        />
        <TimeSim />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: HEADER_BG,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    borderBottomColor: "rgba(245,185,66,0.55)",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerTextWrap: {
    flex: 1,
    alignItems: "flex-start",
  },
  headerIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245,185,66,0.14)",
    borderWidth: 1,
    borderColor: "rgba(245,185,66,0.55)",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 0.3,
  },
  // Emergency Stop button (matches the tab bar STOP styling)
  stopBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: STOP_RED,
    borderWidth: 2,
    borderColor: "#f87171",
    shadowColor: STOP_RED,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 8,
    elevation: 6,
  },
  stopBtnOff: { opacity: 0.4 },
  stopText: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.4,
    color: "#ffffff",
  },
});

export default TimeSimulate;
