import { onValue, ref, set } from "firebase/database"; // Added 'set'
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Home,
  ShieldAlert,
} from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../db/firebase";

// ─── Theme ──────────────────────────────────────────────────────────────────
const NAVY = "#0b1428";
const GOLD = "#f2b53a";
const GOLD_DARK = "#c48a14";
const GOLD_TINT = "#fff8e6";
const PAGE_BG = "#f3f5fa";
const BORDER = "#e3e8f1";
const MUTED = "#64748b";
const DANGER = "#dc2626";
const DANGER_BG = "#fef2f2";

// Resting position of both arc and carriage
const HOME_DEG = 90;

// Helper to clamp degree between 0 and 180
const clampDeg = (val: number) => Math.max(0, Math.min(180, val));

// ─── Reusable Control Button ────────────────────────────────────────────────
const ControlButton = ({
  icon,
  onPress,
  disabled,
  isHome = false,
}: {
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  isHome?: boolean;
}) => (
  <TouchableOpacity
    style={[
      styles.button,
      isHome && styles.homeButton,
      disabled && styles.disabledBtn,
    ]}
    onPress={onPress}
    activeOpacity={0.6}
    disabled={disabled}
  >
    {icon}
  </TouchableOpacity>
);

const Control = () => {
  // --- State ---
  const [lastAction, setLastAction] = useState("System Idle");
  const [carriageAngle, setCarriageAngle] = useState(HOME_DEG);
  const [arcAngle, setArcAngle] = useState(HOME_DEG);
  const [stepSize, setStepSize] = useState(5);

  // Device status
  const [isOnline, setIsOnline] = useState(false);
  const [deviceLoading, setDeviceLoading] = useState(true);

  // --- Firebase Listeners ---
  useEffect(() => {
    // 1. Listen to device online status
    const deviceRef = ref(db, "device/online");
    const unsubscribeDevice = onValue(deviceRef, (snapshot) => {
      setIsOnline(snapshot.val() === true);
      setDeviceLoading(false);
    });

    // 2. Listen to current motor angles (Syncs with hardware)
    const motorRef = ref(db, "motor/current");
    const unsubscribeMotor = onValue(motorRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        // "HOME" or an unreadable value means the 90° resting position
        const rawArc = data.arcAngle;
        const rawCarriage = data.carriageAngle;

        const parsedArc = rawArc === "HOME" ? HOME_DEG : parseFloat(rawArc);
        const parsedCarriage =
          rawCarriage === "HOME" ? HOME_DEG : parseFloat(rawCarriage);

        setArcAngle(isFinite(parsedArc) ? parsedArc : HOME_DEG);
        setCarriageAngle(isFinite(parsedCarriage) ? parsedCarriage : HOME_DEG);
      }
    });

    return () => {
      unsubscribeDevice();
      unsubscribeMotor();
    };
  }, []);

  // --- Firebase Update Helper ---
  // Writes the new angles to the database so the hardware moves
  const updateMotorDB = async (newArc: number, newCarriage: number) => {
    try {
      await set(ref(db, "motor/current"), {
        arcAngle: newArc.toString(),
        carriageAngle: newCarriage.toString(),
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Failed to update motor:", error);
    }
  };

  // --- Handlers ---
  const moveCarriage = (deg: number) => {
    const next = clampDeg(carriageAngle + deg);
    setCarriageAngle(next);
    setLastAction(`Carriage moved to ${next.toFixed(1)}°`);

    // Send to hardware
    updateMotorDB(arcAngle, next);
  };

  const moveArc = (deg: number) => {
    const next = clampDeg(arcAngle + deg);
    setArcAngle(next);
    setLastAction(`Arc moved to ${next.toFixed(1)}°`);

    // Send to hardware
    updateMotorDB(next, carriageAngle);
  };

  const goHome = () => {
    setCarriageAngle(HOME_DEG);
    setArcAngle(HOME_DEG);
    setLastAction(`Homed to center (${HOME_DEG}°, ${HOME_DEG}°)`);

    // Send "HOME" to hardware
    set(ref(db, "motor/current"), {
      arcAngle: "HOME",
      carriageAngle: "HOME",
      timestamp: new Date().toISOString(),
    }).catch((err) => console.error("Failed to home motor:", err));
  };

  // --- Emergency Stop Logic ---
  const handleEmergencyStop = async () => {
    try {
      // Write to Firebase Emergency node
      await set(ref(db, "Emergency"), {
        stop: true,
        timestamp: new Date().toISOString(),
      });
      setLastAction("EMERGENCY STOP TRIGGERED");
      Alert.alert("Emergency Stop", "All motors have been halted immediately.");
    } catch (error) {
      console.error("Failed to trigger emergency stop:", error);
      Alert.alert("Error", "Could not send emergency stop signal.");
    }
  };

  const confirmEmergencyStop = () => {
    Alert.alert(
      "EMERGENCY STOP",
      "Are you sure you want to immediately halt all motor operations?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "STOP NOW",
          style: "destructive",
          onPress: handleEmergencyStop,
        },
      ],
    );
  };

  const controlsDisabled = !isOnline;

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Device Status Card ─── */}
        <View style={styles.card}>
          <View style={styles.statusHeader}>
            <Text style={styles.statusTitle}>Device Status</Text>
            {deviceLoading ? (
              <ActivityIndicator size="small" color={GOLD} />
            ) : (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: isOnline
                      ? "rgba(16,185,129,0.15)"
                      : "rgba(239,68,68,0.15)",
                    borderColor: isOnline ? "#34d399" : "#f87171",
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isOnline ? "#10b981" : "#ef4444" },
                  ]}
                />
                <Text
                  style={[
                    styles.statusPillText,
                    { color: isOnline ? "#065f46" : "#991b1b" },
                  ]}
                >
                  {isOnline ? "Online" : "Offline"}
                </Text>
              </View>
            )}
          </View>
          {!deviceLoading && !isOnline && (
            <View style={styles.offlineHint}>
              <AlertTriangle size={14} color={DANGER} />
              <Text style={styles.offlineHintText}>
                Device is offline. Controls are disabled.
              </Text>
            </View>
          )}
        </View>

        {/* ─── Degree Step Selector ─── */}
        <View style={styles.card}>
          <Text style={styles.selectorLabel}>Select Step Size</Text>
          <View style={styles.selectorRow}>
            {[2, 5, 10].map((deg) => (
              <TouchableOpacity
                key={deg}
                style={[
                  styles.selectorBtn,
                  stepSize === deg && styles.selectorBtnActive,
                ]}
                onPress={() => setStepSize(deg)}
              >
                <Text
                  style={[
                    styles.selectorText,
                    stepSize === deg && styles.selectorTextActive,
                  ]}
                >
                  {deg}°
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ─── Status Readout ─── */}
        <View style={styles.card}>
          <View style={styles.readoutRow}>
            <Text style={styles.readoutLabel}>Carriage Angle</Text>
            <Text style={styles.readoutValue}>{carriageAngle.toFixed(1)}°</Text>
          </View>
          <View style={styles.readoutRow}>
            <Text style={styles.readoutLabel}>Arc Angle</Text>
            <Text style={styles.readoutValue}>{arcAngle.toFixed(1)}°</Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusActionText}>Status: {lastAction}</Text>
          </View>
        </View>

        {/* ─── Cross Control Pad ─── */}
        <View
          style={[styles.padContainer, controlsDisabled && { opacity: 0.5 }]}
        >
          {/* Top Vertical (Arc Up) */}
          <View style={styles.row}>
            <ControlButton
              icon={<ChevronUp size={32} color="#fff" />}
              onPress={() => moveArc(stepSize)}
              disabled={controlsDisabled}
            />
          </View>

          {/* Middle Horizontal & Center (Carriage + Home) */}
          <View style={styles.row}>
            <ControlButton
              icon={<ChevronLeft size={32} color="#fff" />}
              onPress={() => moveCarriage(-stepSize)}
              disabled={controlsDisabled}
            />
            <ControlButton
              icon={<Home size={28} color={NAVY} />}
              onPress={goHome}
              disabled={controlsDisabled}
              isHome
            />
            <ControlButton
              icon={<ChevronRight size={32} color="#fff" />}
              onPress={() => moveCarriage(stepSize)}
              disabled={controlsDisabled}
            />
          </View>

          {/* Bottom Vertical (Arc Down) */}
          <View style={styles.row}>
            <ControlButton
              icon={<ChevronDown size={32} color="#fff" />}
              onPress={() => moveArc(-stepSize)}
              disabled={controlsDisabled}
            />
          </View>
        </View>

        {/* ─── Emergency Stop ─── */}
        <View style={styles.emergencySection}>
          <TouchableOpacity
            style={[styles.stopBtn, controlsDisabled && styles.disabledBtn]}
            disabled={controlsDisabled}
            onPress={confirmEmergencyStop}
          >
            <ShieldAlert size={24} color="#fff" />
            <Text style={styles.stopBtnText}>EMERGENCY STOP</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BG },
  container: { flex: 1 },
  content: {
    padding: 16,
    paddingBottom: 40,
    alignItems: "center",
  },
  card: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: 16,
  },
  statusHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: NAVY,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  offlineHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: DANGER_BG,
    padding: 10,
    borderRadius: 8,
    marginTop: 12,
  },
  offlineHintText: {
    fontSize: 12,
    color: DANGER,
    fontWeight: "600",
  },
  selectorLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: MUTED,
    marginBottom: 10,
  },
  selectorRow: {
    flexDirection: "row",
    gap: 10,
  },
  selectorBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: PAGE_BG,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  selectorBtnActive: {
    backgroundColor: GOLD_TINT,
    borderColor: GOLD,
  },
  selectorText: {
    fontSize: 15,
    fontWeight: "700",
    color: MUTED,
  },
  selectorTextActive: {
    color: GOLD_DARK,
  },
  readoutRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  readoutLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: MUTED,
  },
  readoutValue: {
    fontSize: 22,
    fontWeight: "800",
    color: NAVY,
    fontFamily: "monospace",
  },
  statusRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    flexDirection: "row",
    justifyContent: "center",
  },
  statusActionText: {
    fontSize: 12,
    color: MUTED,
    fontWeight: "600",
  },
  padContainer: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginVertical: 6,
  },
  button: {
    width: 72,
    height: 72,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: NAVY,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  homeButton: {
    backgroundColor: GOLD,
    borderWidth: 1,
    borderColor: GOLD_DARK,
  },
  disabledBtn: {
    opacity: 0.4,
  },
  emergencySection: {
    width: "100%",
  },
  stopBtn: {
    flexDirection: "row",
    backgroundColor: DANGER,
    borderWidth: 2,
    borderColor: "#f87171",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: DANGER,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  stopBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
});

export default Control;