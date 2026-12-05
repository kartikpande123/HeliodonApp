import { onValue, ref, update } from "firebase/database";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Settings,
  RotateCw,
  Cpu,
  ArrowUp,
  Circle,
} from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../db/firebase";

// ─── Theme (matches LocationAndTime) ────────────────────────────────────────
const NAVY = "#0b1428";
const GOLD = "#f2b53a";
const GOLD_DARK = "#c48a14";
const GOLD_TINT = "#fff8e6";
const PAGE_BG = "#f3f5fa";
const BORDER = "#e3e8f1";
const INK = "#0f172a";
const MUTED = "#64748b";
const DARK_GREEN = "#166534";

// ─── Skeleton Loader Component ──────────────────────────────────────────────
const Skeleton = ({
  width,
  height,
  borderRadius = 6,
  style,
}: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: any;
}) => {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          backgroundColor: "#e2e8f0",
          borderRadius,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
};

const PressScale = ({
  onPress,
  style,
  children,
  disabled,
}: {
  onPress: () => void;
  style?: any;
  children: React.ReactNode;
  disabled?: boolean;
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (val: number) => {
    Animated.spring(scale, {
      toValue: val,
      useNativeDriver: true,
      speed: 40,
      bounciness: 0,
    }).start();
  };
  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
      activeOpacity={0.9}
      disabled={disabled}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </TouchableOpacity>
  );
};

const Reveal = ({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: React.ReactNode;
  style?: any;
}) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 500,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 500,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [delay]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

// ─── Helpers ────────────────────────────────────────────────────────────────
const formatDate = (date: Date) => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

const calculateStatus = (dateString: string) => {
  if (!dateString)
    return {
      status: "Needs calibration",
      color: "#ef4444",
      nextDate: "Not set",
    };

  const lastDate = new Date(dateString);
  const nextDate = new Date(lastDate);
  nextDate.setMonth(nextDate.getMonth() + 1);

  const today = new Date();
  const diffDays = Math.ceil(
    (nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays > 5) {
    return {
      status: "Operational",
      color: "#10b981",
      nextDate: nextDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };
  } else if (diffDays > 0 && diffDays <= 5) {
    return {
      status: `Calibration due in ${diffDays} days`,
      color: "#f59e0b",
      nextDate: nextDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };
  } else {
    return {
      status: "Calibrate today",
      color: "#ef4444",
      nextDate: nextDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };
  }
};

export default function Calibration() {
  const [isCalibrating, setIsCalibrating] = useState<
    "all" | "arc" | "carriage" | "carrier" | null
  >(null);

  // Loading States
  const [deviceLoading, setDeviceLoading] = useState(true);
  const [calLoading, setCalLoading] = useState(true);

  // Device status state
  const [isOnline, setIsOnline] = useState(false);

  // Store last calibrated dates separately
  const [lastDates, setLastDates] = useState({
    arc: "2024-05-15T14:30:00.000Z",
    carriage: "2024-06-01T10:00:00.000Z",
    carrier: "2024-06-10T09:15:00.000Z",
  });

  // ── Device Status Listener & 10s Offline Timer ──
  useEffect(() => {
    const deviceRef = ref(db, "device/online");
let offlineTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = onValue(
      deviceRef,
      (snapshot) => {
        const online = snapshot.val() === true;
        setIsOnline(online);
        setDeviceLoading(false);

        // Clear existing timer
        if (offlineTimer) {
          clearTimeout(offlineTimer);
          offlineTimer = null;
        }

        // If online is true, set a 10s timer to flip it back to false
        if (online) {
          offlineTimer = setTimeout(async () => {
            try {
              await update(ref(db, "device"), { online: false });
            } catch (error) {
              console.error("Failed to set device offline after 10s:", error);
            }
          }, 10000);
        }
      },
      (error) => {
        console.error("Device status error:", error);
        setDeviceLoading(false);
      },
    );

    return () => {
      unsubscribe();
      if (offlineTimer) clearTimeout(offlineTimer);
    };
  }, []);

  // ── Calibration Data Listener ──
  useEffect(() => {
    const dbRef = ref(db, "calibration");
    const unsubscribe = onValue(
      dbRef,
      (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setLastDates((prev) => ({
            arc: data.arc?.latestDate || prev.arc,
            carriage: data.carriage?.latestDate || prev.carriage,
            carrier: data.carrier?.latestDate || prev.carrier,
          }));
        }
        setCalLoading(false);
      },
      (error) => {
        console.error("Calibration data error:", error);
        setCalLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  // ── Auto-Reset Logic (Every 30 seconds) ──
  useEffect(() => {
    const resetFlags = async (data: any) => {
      const now = Date.now();
      const updates: Record<string, any> = {};
      let hasUpdates = false;

      ["arc", "carriage", "carrier"].forEach((key) => {
        const item = data?.[key];
        if (item && item.calibrate === true && item.latestDate) {
          const diffMinutes =
            (now - new Date(item.latestDate).getTime()) / 60000;
          if (diffMinutes >= 5) {
            updates[`calibration/${key}/calibrate`] = false;
            hasUpdates = true;
          }
        }
      });

      if (hasUpdates) {
        try {
          await update(ref(db), updates);
        } catch (e) {
          console.error("Failed to auto-reset calibration flags:", e);
        }
      }
    };

    const interval = setInterval(() => {
      onValue(
        ref(db, "calibration"),
        (snapshot) => {
          if (snapshot.exists()) resetFlags(snapshot.val());
        },
        { onlyOnce: true },
      );
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const handleCalibrate = async (
    target: "all" | "arc" | "carriage" | "carrier",
  ) => {
    setIsCalibrating(target);
    try {
      const now = new Date();
      const timestamp = now.toISOString();

      const updates: Record<string, any> = {};

      if (target === "all") {
        updates["calibration/arc"] = { latestDate: timestamp, calibrate: true };
        updates["calibration/carriage"] = {
          latestDate: timestamp,
          calibrate: true,
        };
        updates["calibration/carrier"] = {
          latestDate: timestamp,
          calibrate: true,
        };

        setLastDates({
          arc: timestamp,
          carriage: timestamp,
          carrier: timestamp,
        });
      } else {
        updates[`calibration/${target}`] = {
          latestDate: timestamp,
          calibrate: true,
        };

        setLastDates((prev) => ({ ...prev, [target]: timestamp }));
      }

      await update(ref(db), updates);

      Alert.alert(
        "Success",
        `${target === "all" ? "All components" : target.toUpperCase()} calibration triggered successfully!`,
      );
    } catch (error: any) {
      console.error(error);
      Alert.alert(
        "Error",
        "Failed to send calibration command. Please try again.",
      );
    } finally {
      setIsCalibrating(null);
    }
  };

  // Generate notifications dynamically based on lastDates
  const notifications = [
    { id: 1, part: "Arc Motor", ...calculateStatus(lastDates.arc) },
    { id: 2, part: "Carriage Motor", ...calculateStatus(lastDates.carriage) },
    { id: 3, part: "Carrier Mechanism", ...calculateStatus(lastDates.carrier) },
  ];

  // Device must be online AND no calibration in progress for buttons to be active
  const actionsDisabled = !isOnline || isCalibrating !== null;

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Device Info Header (Plain Navy Hero) ── */}
        <Reveal>
          <View style={styles.hero}>
            <View style={styles.heroHeaderRow}>
              <View style={styles.heroTitleBadge}>
                <Cpu color={GOLD} size={18} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>DEVICE NAME</Text>
                <Text style={styles.heroTitleText}>SS-001@KLETech</Text>
              </View>
            </View>

            <View style={styles.heroInfoRow}>
              <Text style={styles.heroInfoLabel}>Device Status</Text>
              {deviceLoading ? (
                <Skeleton width={80} height={24} borderRadius={12} />
              ) : (
                <View
                  style={[
                    styles.heroStatusPill,
                    {
                      backgroundColor: isOnline
                        ? "rgba(16,185,129,0.16)"
                        : "rgba(239,68,68,0.16)",
                      borderColor: isOnline
                        ? "rgba(16,185,129,0.45)"
                        : "rgba(239,68,68,0.45)",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: isOnline ? "#34d399" : "#f87171" },
                    ]}
                  />
                  <Text
                    style={[
                      styles.heroStatusText,
                      { color: isOnline ? "#6ee7b7" : "#fca5a5" },
                    ]}
                  >
                    {isOnline ? "Online" : "Offline"}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Reveal>

        {/* ── Notification Box ── */}
        <Reveal delay={100}>
          <View style={styles.card}>
            <View style={styles.cardAccent} />
            <View style={styles.titleRow}>
              <View style={[styles.titleBadge, { backgroundColor: "#fef2f2" }]}>
                <AlertTriangle color="#dc2626" size={18} />
              </View>
              <Text style={styles.titleText}>Calibration Alerts</Text>
            </View>

            {calLoading ? (
              <View style={{ gap: 16 }}>
                {[1, 2, 3].map((_, i) => (
                  <View
                    key={i}
                    style={{ flexDirection: "row", alignItems: "center" }}
                  >
                    <Skeleton
                      width={32}
                      height={32}
                      borderRadius={10}
                      style={{ marginRight: 12 }}
                    />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Skeleton width="50%" height={14} />
                      <Skeleton width="80%" height={12} />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              notifications.map((note, index) => (
                <View
                  key={note.id}
                  style={[
                    styles.notificationRow,
                    index !== notifications.length - 1 &&
                      styles.notificationBorder,
                  ]}
                >
                  <View
                    style={[
                      styles.notificationIconWrap,
                      { backgroundColor: `${note.color}15` },
                    ]}
                  >
                    <Circle size={8} color={note.color} fill={note.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notificationPart}>{note.part}</Text>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={[
                          styles.notificationStatus,
                          { color: note.color },
                        ]}
                      >
                        {note.status}
                      </Text>
                      <Text style={styles.nextDateText}>
                        Next: {note.nextDate}
                      </Text>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        </Reveal>

        {/* ── Last Calibration Info (Individual) ── */}
        <Reveal delay={200}>
          <View style={styles.lastCalHeaderRow}>
            <Text style={styles.lastCalHeaderText}>Last Calibration Dates</Text>
          </View>

          <View style={styles.lastCalGrid}>
            <View style={styles.lastCalCardSmall}>
              <Text style={styles.smallLabel}>Arc</Text>
              {calLoading ? (
                <Skeleton width={70} height={14} />
              ) : (
                <Text style={styles.smallDate}>
                  {formatDate(new Date(lastDates.arc))}
                </Text>
              )}
            </View>
            <View style={styles.lastCalCardSmall}>
              <Text style={styles.smallLabel}>Carriage</Text>
              {calLoading ? (
                <Skeleton width={70} height={14} />
              ) : (
                <Text style={styles.smallDate}>
                  {formatDate(new Date(lastDates.carriage))}
                </Text>
              )}
            </View>
            <View style={styles.lastCalCardSmall}>
              <Text style={styles.smallLabel}>Carrier</Text>
              {calLoading ? (
                <Skeleton width={70} height={14} />
              ) : (
                <Text style={styles.smallDate}>
                  {formatDate(new Date(lastDates.carrier))}
                </Text>
              )}
            </View>
          </View>
        </Reveal>

        {/* ── Action Buttons ── */}
        <Reveal delay={300}>
          <Text style={styles.sectionLabel}>Calibration Actions</Text>

          {/* Offline hint */}
          {!deviceLoading && !isOnline && (
            <View style={styles.offlineHint}>
              <AlertTriangle size={14} color="#dc2626" />
              <Text style={styles.offlineHintText}>
                Device is offline. Calibration is unavailable until the device
                comes back online.
              </Text>
            </View>
          )}

          <PressScale
            style={[
              styles.actionButton,
              styles.btnAll,
              actionsDisabled && styles.disabledBtn,
            ]}
            onPress={() => handleCalibrate("all")}
            disabled={actionsDisabled}
          >
            <View style={styles.btnContent}>
              <Settings color={NAVY} size={20} />
              <Text style={styles.btnTextAll}>Calibrate All</Text>
            </View>
            {isCalibrating === "all" && (
              <ActivityIndicator color={NAVY} size="small" />
            )}
          </PressScale>

          <PressScale
            style={[
              styles.actionButton,
              styles.btnArc,
              actionsDisabled && styles.disabledBtn,
            ]}
            onPress={() => handleCalibrate("arc")}
            disabled={actionsDisabled}
          >
            <View style={styles.btnContent}>
              <RotateCw color={NAVY} size={20} />
              <Text style={styles.btnTextArc}>Calibrate Arc Only</Text>
            </View>
            {isCalibrating === "arc" && (
              <ActivityIndicator color={NAVY} size="small" />
            )}
          </PressScale>

          <PressScale
            style={[
              styles.actionButton,
              styles.btnCarriage,
              actionsDisabled && styles.disabledBtn,
            ]}
            onPress={() => handleCalibrate("carriage")}
            disabled={actionsDisabled}
          >
            <View style={styles.btnContent}>
              <ArrowUp color="#fff" size={20} />
              <Text style={styles.btnTextCarriage}>
                Calibrate Carriage Only
              </Text>
            </View>
            {isCalibrating === "carriage" && (
              <ActivityIndicator color="#fff" size="small" />
            )}
          </PressScale>

          <PressScale
            style={[
              styles.actionButton,
              styles.btnCarrier,
              actionsDisabled && styles.disabledBtn,
            ]}
            onPress={() => handleCalibrate("carrier")}
            disabled={actionsDisabled}
          >
            <View style={styles.btnContent}>
              <RotateCw color="#fff" size={20} />
              <Text style={styles.btnTextCarrier}>Calibrate Carrier Only</Text>
            </View>
            {isCalibrating === "carrier" && (
              <ActivityIndicator color="#fff" size="small" />
            )}
          </PressScale>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BG },
  // Added maxWidth and alignSelf to make it responsive on tablets
  pageContent: { 
    padding: 16, 
    paddingBottom: 40,
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
  },

  /* ── Hero (Plain Navy) ── */
  hero: {
    backgroundColor: NAVY,
    borderRadius: 22,
    padding: 20,
    paddingTop: 22,
    marginBottom: 16,
    overflow: "hidden",
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  heroTitleBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(242,181,58,0.14)",
    borderWidth: 1,
    borderColor: "rgba(242,181,58,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroEyebrow: {
    color: GOLD,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.6,
    marginBottom: 2,
  },
  heroTitleText: {
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.2,
  },
  heroInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  heroInfoLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "rgba(255,255,255,0.72)",
  },
  heroStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1,
  },
  heroStatusText: { fontSize: 12, fontWeight: "800", letterSpacing: 0.3 },

  /* Reusable Card */
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 18,
    paddingTop: 20,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    marginBottom: 16,
  },
  cardAccent: {
    position: "absolute",
    top: 0,
    left: 20,
    width: 44,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: GOLD,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 10,
  },
  titleBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },
  titleText: {
    fontSize: 18,
    fontWeight: "800",
    color: NAVY,
    letterSpacing: 0.2,
  },

  /* Device Info (legacy, kept for safety; not used in new hero) */
  deviceInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  deviceInfoLabel: { fontSize: 13, fontWeight: "600", color: MUTED },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: { fontSize: 12, fontWeight: "700" },

  /* Notification Box */
  notificationRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  notificationBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  notificationIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  notificationPart: {
    fontSize: 14,
    fontWeight: "700",
    color: INK,
    marginBottom: 2,
  },
  notificationStatus: {
    fontSize: 12,
    fontWeight: "600",
  },
  nextDateText: {
    fontSize: 10,
    color: MUTED,
    fontWeight: "600",
  },

  /* Last Calibration Info (Grid) */
  lastCalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
    marginLeft: 4,
  },
  lastCalHeaderText: {
    fontSize: 14,
    fontWeight: "800",
    color: NAVY,
  },
  lastCalGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 24,
    gap: 10,
  },
  lastCalCardSmall: {
    flex: 1,
    backgroundColor: GOLD_TINT,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: GOLD,
    alignItems: "center",
  },
  smallLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: GOLD_DARK,
    marginBottom: 4,
  },
  smallDate: {
    fontSize: 11,
    fontWeight: "800",
    color: NAVY,
    textAlign: "center",
  },

  /* Buttons Section */
  sectionLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: NAVY,
    marginBottom: 12,
    marginLeft: 4,
  },
  offlineHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  offlineHintText: {
    flex: 1,
    fontSize: 12,
    color: "#dc2626",
    fontWeight: "500",
  },
  disabledBtn: { opacity: 0.45 },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  /* Specific Button Themes */
  btnAll: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: BORDER,
  },
  btnTextAll: { fontSize: 15, fontWeight: "700", color: NAVY },

  btnArc: {
    backgroundColor: "#e2e8f0", // grey bg
  },
  btnTextArc: { fontSize: 15, fontWeight: "700", color: NAVY },

  btnCarriage: {
    backgroundColor: NAVY, // dark navy/greenish
  },
  btnTextCarriage: { fontSize: 15, fontWeight: "700", color: "#fff" },

  btnCarrier: {
    backgroundColor: DARK_GREEN, // dark green
  },
  btnTextCarrier: { fontSize: 15, fontWeight: "700", color: "#fff" },
});