import { onValue, ref, update } from "firebase/database";
import {
  Activity,
  Clock,
  Cpu,
  Fan,
  Gauge,
  Hand,
  HardDrive,
  Lock,
  Power,
  Radio,
  Wifi,
  Wind,
  Zap,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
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
import Svg, { Path } from "react-native-svg";
import { db } from "../../db/firebase"; // Adjust path if needed

// ─── Theme ──────────────────────────────────────────────────────────────────
const NAVY = "#0b1428";
const NAVY_CARD = "#14213d";
const GOLD = "#f2b53a";
const PAGE_BG = "#f3f5fa";
const MUTED = "#64748b";
const GREEN = "#10b981";
const RED = "#ef4444";

const DEVICE_NAME = "SS-001@KLETech";
const SOFTWARE_VERSION = "1.0.0";

// ─── Types ──────────────────────────────────────────────────────────────────
type MotorData = { L1: number; L2: number; position: number; speed: number };
type MotorsState = { N17_1: MotorData; N23_2: MotorData; N34_2: MotorData };
type FanMode = "automatic" | "manual";
type FanStatus = "on" | "off";
type FanState = {
  mode: FanMode;
  status: FanStatus; // used in manual mode
  autostatus: number; // used in automatic mode: 1 = spinning, 0 = stopped
  speed: number; // real RPM from DB
  updatedAt: number;
};
type FanEvent = {
  id: number;
  time: string;
  text: string;
  tone: "on" | "off" | "info";
};

// ─── Skeleton ───────────────────────────────────────────────────────────────
const Skeleton = ({
  width,
  height,
  borderRadius = 6,
}: {
  width: number | string;
  height: number;
  borderRadius?: number;
}) => {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const step = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: 800,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([step(1), step(0.45)]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View
      style={{
        width: width as any,
        height,
        borderRadius,
        backgroundColor: "rgba(255,255,255,0.1)",
        opacity: pulse,
      }}
    />
  );
};

// ─── Speed Arc Gauge ────────────────────────────────────────────────────────
const SpeedGauge = ({
  speed,
  maxSpeed = 2000,
}: {
  speed: number;
  maxSpeed?: number;
}) => {
  const size = 160;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = Math.PI * radius;
  const percentage = Math.min(Math.max(speed / maxSpeed, 0), 1);
  const strokeDashoffset = circumference - percentage * circumference;
  const arc = `M ${strokeWidth / 2} ${size / 2} A ${radius} ${radius} 0 0 1 ${size - strokeWidth / 2} ${size / 2}`;

  let activeColor = "#2a3a5c";
  if (speed >= 1 && speed <= 600) activeColor = "#f2b53a";
  else if (speed > 600 && speed <= 1500) activeColor = "#10b981";
  else if (speed > 1500) activeColor = "#ef4444";

  return (
    <View
      style={{
        width: size,
        height: size / 2,
        alignItems: "center",
        justifyContent: "center",
        marginVertical: 10,
      }}
    >
      <Svg width={size} height={size / 2} viewBox={`0 0 ${size} ${size / 2}`}>
        <Path
          d={arc}
          fill="none"
          stroke="#2a3a5c"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <Path
          d={arc}
          fill="none"
          stroke={activeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </Svg>
      <View style={styles.gaugeTextWrap}>
        <Text style={styles.gaugeValue}>{speed}</Text>
        <Text style={styles.gaugeUnit}>RPM</Text>
      </View>
    </View>
  );
};

// ─── Status Pill ────────────────────────────────────────────────────────────
const StatusPill = ({ active, label }: { active: boolean; label: string }) => (
  <View
    style={[
      styles.statusPill,
      active ? styles.pillActive : styles.pillInactive,
    ]}
  >
    <View
      style={[
        styles.statusDot,
        { backgroundColor: active ? "#10b981" : "#ef4444" },
      ]}
    />
    <Text
      style={[styles.statusLabel, { color: active ? "#34d399" : "#f87171" }]}
    >
      {label}
    </Text>
  </View>
);

// ─── Fan Control Card ───────────────────────────────────────────────────────
const FanCard = ({
  fan,
  pending,
  events,
  onChangeMode,
  onChangeStatus,
}: {
  fan: FanState | null;
  pending: "mode" | "status" | null;
  events: FanEvent[];
  onChangeMode: (m: FanMode) => void;
  onChangeStatus: (s: FanStatus) => void;
}) => {
  const spin = useRef(new Animated.Value(0)).current;
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  // Manual follows `status`; Automatic follows `autostatus`
  const isManual = fan?.mode === "manual";
  const isRunning = fan
    ? fan.mode === "manual"
      ? fan.status === "on"
      : fan.autostatus === 1
    : false;

  // Faster RPM = faster spin (500ms – 1800ms per turn)
  const rpm = fan?.speed ?? 0;
  const spinDuration = Math.round(
    1800 - (Math.min(Math.max(rpm, 0), 2000) / 2000) * 1300,
  );

  useEffect(() => {
    loopRef.current?.stop();
    spin.setValue(0);
    if (isRunning) {
      loopRef.current = Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: spinDuration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loopRef.current.start();
    }
    return () => loopRef.current?.stop();
  }, [isRunning, spinDuration]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  // ── Loading skeleton (first load) ──
  if (!fan) {
    return (
      <View style={styles.fanCard}>
        <View style={styles.fanHeader}>
          <Skeleton width={150} height={22} />
          <Skeleton width={90} height={26} borderRadius={13} />
        </View>
        <View style={{ alignItems: "center", marginVertical: 18 }}>
          <Skeleton width={96} height={96} borderRadius={48} />
        </View>
        <View style={{ alignItems: "center", marginBottom: 18 }}>
          <Skeleton width={160} height={80} borderRadius={14} />
        </View>
        <Skeleton width={"100%"} height={46} borderRadius={14} />
        <View style={{ height: 12 }} />
        <Skeleton width={"100%"} height={52} borderRadius={14} />
        <View style={{ height: 12 }} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1 }}>
              <Skeleton width={"100%"} height={60} borderRadius={12} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  const busy = pending !== null;
  const controlsLocked = !isManual || busy;
  const onActive = isManual && fan.status === "on";
  const offActive = isManual && fan.status === "off";
  const idleBtn = {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderColor: "rgba(255,255,255,0.12)",
  };

  return (
    <View style={styles.fanCard}>
      {/* Header */}
      <View style={styles.fanHeader}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={styles.motorIconBadge}>
            <Wind size={16} color={GOLD} />
          </View>
          <Text style={styles.fanTitle}>Cooling Unit</Text>
        </View>
        <View
          style={[
            styles.fanStatePill,
            {
              backgroundColor: isRunning
                ? "rgba(16,185,129,0.15)"
                : "rgba(239,68,68,0.12)",
              borderColor: isRunning
                ? "rgba(16,185,129,0.4)"
                : "rgba(239,68,68,0.35)",
            },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isRunning ? "#34d399" : "#f87171" },
            ]}
          />
          <Text
            style={[
              styles.heroStatusText,
              { color: isRunning ? "#6ee7b7" : "#fca5a5" },
            ]}
          >
            {isRunning ? "SPINNING" : "STOPPED"}
          </Text>
        </View>
      </View>

      {/* Spinning fan graphic */}
      <View style={styles.fanVisualWrap}>
        <View
          style={[
            styles.fanGlow,
            {
              backgroundColor: isRunning
                ? "rgba(16,185,129,0.14)"
                : "rgba(255,255,255,0.04)",
            },
          ]}
        >
          <View
            style={[
              styles.fanCircle,
              {
                borderColor: isRunning
                  ? "rgba(16,185,129,0.55)"
                  : "rgba(255,255,255,0.15)",
              },
            ]}
          >
            <Animated.View style={{ transform: [{ rotate }] }}>
              <Fan
                size={46}
                color={isRunning ? "#34d399" : "rgba(255,255,255,0.35)"}
                strokeWidth={1.8}
              />
            </Animated.View>
          </View>
        </View>
      </View>

      {/* RPM gauge */}
      <View style={styles.fanGaugeWrap}>
        <SpeedGauge speed={fan.speed} maxSpeed={2000} />
        <Text style={styles.fanCaption}>
          {isManual
            ? `Manual control · ${isRunning ? "running" : "stopped"}`
            : `Auto control · sensor signal ${fan.autostatus}`}
        </Text>
      </View>

      {/* Mode selector */}
      <Text style={styles.fanSectionLabel}>OPERATION MODE</Text>
      <View style={styles.segment}>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={busy}
          onPress={() => onChangeMode("automatic")}
          style={[styles.segmentBtn, !isManual && styles.segmentBtnActive]}
        >
          <Zap size={15} color={!isManual ? NAVY : "rgba(255,255,255,0.6)"} />
          <Text
            style={[styles.segmentText, !isManual && styles.segmentTextActive]}
          >
            Automatic
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={busy}
          onPress={() => onChangeMode("manual")}
          style={[styles.segmentBtn, isManual && styles.segmentBtnActive]}
        >
          <Hand size={15} color={isManual ? NAVY : "rgba(255,255,255,0.6)"} />
          <Text
            style={[styles.segmentText, isManual && styles.segmentTextActive]}
          >
            Manual
          </Text>
        </TouchableOpacity>
      </View>

      {/* ON / OFF controls */}
      <View style={styles.fanSectionRow}>
        <Text style={styles.fanSectionLabel}>MANUAL CONTROL</Text>
        {pending ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ActivityIndicator size="small" color={GOLD} />
            <Text style={styles.syncText}>Syncing…</Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.controlRow, !isManual && { opacity: 0.45 }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={controlsLocked}
          onPress={() => onChangeStatus("on")}
          style={[
            styles.ctrlBtn,
            onActive
              ? { backgroundColor: "rgba(16,185,129,0.2)", borderColor: GREEN }
              : idleBtn,
          ]}
        >
          <Power
            size={18}
            color={onActive ? "#34d399" : "rgba(255,255,255,0.6)"}
          />
          <Text
            style={[
              styles.ctrlText,
              { color: onActive ? "#6ee7b7" : "rgba(255,255,255,0.7)" },
            ]}
          >
            ON
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={controlsLocked}
          onPress={() => onChangeStatus("off")}
          style={[
            styles.ctrlBtn,
            offActive
              ? { backgroundColor: "rgba(239,68,68,0.18)", borderColor: RED }
              : idleBtn,
          ]}
        >
          <Power
            size={18}
            color={offActive ? "#f87171" : "rgba(255,255,255,0.6)"}
          />
          <Text
            style={[
              styles.ctrlText,
              { color: offActive ? "#fca5a5" : "rgba(255,255,255,0.7)" },
            ]}
          >
            OFF
          </Text>
        </TouchableOpacity>
      </View>

      {!isManual && (
        <View style={styles.lockNote}>
          <Lock size={13} color={GOLD} />
          <Text style={styles.lockNoteText}>
            Automatic mode is active. The fan follows the auto signal, so ON /
            OFF is locked. Switch to Manual to control it yourself.
          </Text>
        </View>
      )}

      {/* Info tiles */}
      <View style={styles.infoRow}>
        <View style={styles.infoTile}>
          <Gauge size={14} color={GOLD} />
          <Text style={styles.infoValue}>{fan.speed}</Text>
          <Text style={styles.infoLabel}>SPEED RPM</Text>
        </View>
        <View style={styles.infoTile}>
          {isManual ? (
            <Hand size={14} color={GOLD} />
          ) : (
            <Zap size={14} color={GOLD} />
          )}
          <Text style={styles.infoValue}>{isManual ? "Manual" : "Auto"}</Text>
          <Text style={styles.infoLabel}>MODE</Text>
        </View>
        <View style={styles.infoTile}>
          <Radio size={14} color={GOLD} />
          <Text style={styles.infoValue}>
            {fan.autostatus === 1 ? "Active" : "Idle"}
          </Text>
          <Text style={styles.infoLabel}>AUTO SIGNAL</Text>
        </View>
      </View>

      <View style={styles.syncedRow}>
        <Clock size={12} color="rgba(255,255,255,0.4)" />
        <Text style={styles.syncedText}>
          Last synced{" "}
          {new Date(fan.updatedAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </Text>
      </View>

      {/* Recent activity */}
      {events.length > 0 && (
        <View style={styles.activityBox}>
          <Text style={styles.fanSectionLabel}>RECENT ACTIVITY</Text>
          {events.map((e) => (
            <View key={e.id} style={styles.activityRow}>
              <View
                style={[
                  styles.activityDot,
                  {
                    backgroundColor:
                      e.tone === "on"
                        ? "#34d399"
                        : e.tone === "off"
                          ? "#f87171"
                          : GOLD,
                  },
                ]}
              />
              <Text style={styles.activityText}>{e.text}</Text>
              <Text style={styles.activityTime}>{e.time}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

// ─── Main Screen ────────────────────────────────────────────────────────────
export default function Device() {
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [motors, setMotors] = useState<MotorsState | null>(null);

  // Fan state
  const [fan, setFan] = useState<FanState | null>(null);
  const [pending, setPending] = useState<"mode" | "status" | null>(null);
  const [events, setEvents] = useState<FanEvent[]>([]);
  const prevFan = useRef<{ mode: FanMode; running: boolean } | null>(null);
  const eventId = useRef(0);

  const pushEvent = (text: string, tone: FanEvent["tone"]) => {
    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setEvents((prev) =>
      [{ id: eventId.current++, time, text, tone }, ...prev].slice(0, 3),
    );
  };

  // 1. Device status listener (always running)
  useEffect(() => {
    const unsubDevice = onValue(
      ref(db, "device/online"),
      (snapshot) => setIsOnline(snapshot.val() === true),
      () => setIsOnline(false),
    );
    return () => unsubDevice();
  }, []);

  // 2. Motor + fan listeners (only while the device is online)
  useEffect(() => {
    if (isOnline !== true) {
      // Clear old values so stale data is never shown
      setMotors(null);
      setFan(null);
      setPending(null);
      setEvents([]);
      prevFan.current = null;
      return;
    }

    const unsubMotors = onValue(
      ref(db, "moterdetails"),
      (snapshot) => {
        const data = snapshot.val();
        const getMotor = (key: string): MotorData => {
          const m = data?.[key];
          return {
            L1: Number(m?.L1 ?? 0),
            L2: Number(m?.L2 ?? 0),
            position: Number(m?.position ?? 0),
            speed: Number(m?.speed ?? 0),
          };
        };
        setMotors({
          N17_1: getMotor("N17(1)"),
          N23_2: getMotor("N23(2)"),
          N34_2: getMotor("N34(2)"),
        });
      },
      (err) => console.error("Motor DB Error:", err),
    );

    const unsubFan = onValue(
      ref(db, "fandetails"),
      (snapshot) => {
        const data = snapshot.val() || {};
        const mode: FanMode =
          String(data.mode ?? "automatic").toLowerCase() === "manual"
            ? "manual"
            : "automatic";
        const status: FanStatus =
          String(data.status ?? "off").toLowerCase() === "on" ? "on" : "off";
        const autostatus = Number(data.autostatus) === 1 ? 1 : 0;
        const speed = Number(data.speed) || 0;
        const running = mode === "manual" ? status === "on" : autostatus === 1;

        // Log real changes (skip the first load)
        const prev = prevFan.current;
        if (prev) {
          if (prev.mode !== mode) {
            pushEvent(
              `Mode changed to ${mode === "manual" ? "Manual" : "Automatic"}`,
              "info",
            );
          }
          if (prev.running !== running) {
            pushEvent(
              running ? "Fan started spinning" : "Fan stopped",
              running ? "on" : "off",
            );
          }
        }
        prevFan.current = { mode, running };

        setFan({ mode, status, autostatus, speed, updatedAt: Date.now() });
      },
      (err) => {
        console.error("Fan DB Error:", err);
        Alert.alert("Connection error", "Unable to read fan details.");
      },
    );

    return () => {
      unsubMotors();
      unsubFan();
    };
  }, [isOnline]);

  // ── Fan write handlers (blocked while offline) ──
  const handleChangeMode = async (mode: FanMode) => {
    if (isOnline !== true || !fan || fan.mode === mode || pending) return;
    setPending("mode");
    try {
      await update(ref(db, "fandetails"), { mode });
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Could not change fan mode. Please try again.");
    } finally {
      setPending(null);
    }
  };

  const handleChangeStatus = async (status: FanStatus) => {
    // Guard: only works in manual mode
    if (
      isOnline !== true ||
      !fan ||
      fan.mode !== "manual" ||
      fan.status === status ||
      pending
    )
      return;
    setPending("status");
    try {
      await update(ref(db, "fandetails"), { status });
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Could not update fan status. Please try again.");
    } finally {
      setPending(null);
    }
  };

  const loading = isOnline === null;
  const online = isOnline === true;

  const renderMotorCard = (title: string, data?: MotorData) => {
    if (!data) return null;
    return (
      <View style={styles.motorCard}>
        <View style={styles.motorHeader}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={styles.motorIconBadge}>
              <Activity size={16} color={GOLD} />
            </View>
            <Text style={styles.motorTitle}>{title}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.motorPositionLabel}>MOTOR POSITION</Text>
            <Text style={styles.motorPosition}>
              {data.position.toFixed(1)}°
            </Text>
          </View>
        </View>
        <View style={styles.gaugeContainer}>
          <SpeedGauge speed={data.speed} maxSpeed={2000} />
        </View>
        <View style={styles.limitRow}>
          <StatusPill active={data.L1 === 1} label="L1 LIMIT" />
          <StatusPill active={data.L2 === 1} label="L2 LIMIT" />
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.page} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Device Summary Hero ── */}
        <View style={styles.hero}>
          <View style={styles.heroHeaderRow}>
            <View style={styles.heroTitleBadge}>
              <Cpu color={GOLD} size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroEyebrow}>DEVICE OVERVIEW</Text>
              <Text style={styles.heroTitleText}>{DEVICE_NAME}</Text>
            </View>
          </View>

          <View style={styles.heroInfoRow}>
            <Text style={styles.heroInfoLabel}>System Status</Text>
            {loading ? (
              <Skeleton width={80} height={24} borderRadius={12} />
            ) : (
              <View
                style={[
                  styles.heroStatusPill,
                  {
                    backgroundColor: online
                      ? "rgba(16,185,129,0.15)"
                      : "rgba(239,68,68,0.15)",
                    borderColor: online
                      ? "rgba(16,185,129,0.4)"
                      : "rgba(239,68,68,0.4)",
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: online ? "#34d399" : "#f87171" },
                  ]}
                />
                <Text
                  style={[
                    styles.heroStatusText,
                    { color: online ? "#6ee7b7" : "#fca5a5" },
                  ]}
                >
                  {online ? "Online" : "Offline"}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.detailsGrid}>
            <View style={styles.detailsGridItem}>
              <Wifi size={16} color={GOLD} />
              <View style={{ marginLeft: 8 }}>
                <Text style={styles.detailsLabel}>Version</Text>
                <Text style={styles.detailsValue}>{SOFTWARE_VERSION}</Text>
              </View>
            </View>
            <View style={styles.detailsGridItem}>
              <HardDrive size={16} color={GOLD} />
              <View style={{ marginLeft: 8 }}>
                <Text style={styles.detailsLabel}>Hardware</Text>
                <Text style={styles.detailsValue}>SS-001</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Motor + Fan sections: only when the device is online */}
        {online && (
          <>
            <View style={styles.sectionHeader}>
              <Activity size={20} color={NAVY} />
              <Text style={styles.sectionTitle}>Motor Telemetry</Text>
            </View>

            {!motors ? (
              <View style={styles.loadingMotors}>
                <ActivityIndicator size="large" color={GOLD} />
                <Text style={styles.loadingText}>Connecting to motors...</Text>
              </View>
            ) : (
              <View style={styles.motorGrid}>
                {renderMotorCard("N17 (1)", motors.N17_1)}
                {renderMotorCard("N23 (2)", motors.N23_2)}
                {renderMotorCard("N34 (2)", motors.N34_2)}
              </View>
            )}

            <View style={[styles.sectionHeader, { marginTop: 28 }]}>
              <Wind size={20} color={NAVY} />
              <Text style={styles.sectionTitle}>Fan Control</Text>
            </View>

            <FanCard
              fan={fan}
              pending={pending}
              events={events}
              onChangeMode={handleChangeMode}
              onChangeStatus={handleChangeStatus}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BG },
  pageContent: {
    padding: 16,
    paddingBottom: 40,
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
  },

  /* Hero */
  hero: {
    backgroundColor: NAVY,
    borderRadius: 22,
    padding: 20,
    marginBottom: 24,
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
    fontSize: 18,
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
    marginBottom: 16,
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
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  detailsGrid: { flexDirection: "row", gap: 12 },
  detailsGridItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  detailsLabel: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  detailsValue: { color: "#fff", fontSize: 14, fontWeight: "700" },

  /* Section header */
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingLeft: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: NAVY,
    letterSpacing: -0.5,
  },

  /* Fan card */
  fanCard: {
    backgroundColor: NAVY_CARD,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  fanHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fanTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.5,
  },
  fanStatePill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1,
  },
  fanVisualWrap: { alignItems: "center", marginTop: 18 },
  fanGlow: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  fanCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(11,20,40,0.6)",
  },
  fanGaugeWrap: { alignItems: "center", marginTop: 10, marginBottom: 18 },
  fanCaption: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255,255,255,0.5)",
    letterSpacing: 0.4,
  },
  fanSectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "rgba(255,255,255,0.4)",
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  fanSectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },
  syncText: { fontSize: 11, fontWeight: "700", color: GOLD, marginBottom: 8 },
  segment: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    borderRadius: 11,
  },
  segmentBtnActive: { backgroundColor: GOLD },
  segmentText: {
    fontSize: 13,
    fontWeight: "700",
    color: "rgba(255,255,255,0.6)",
  },
  segmentTextActive: { color: NAVY, fontWeight: "800" },
  controlRow: { flexDirection: "row", gap: 12 },
  ctrlBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  ctrlText: { fontSize: 14, fontWeight: "800", letterSpacing: 0.8 },
  lockNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "rgba(242,181,58,0.08)",
    borderWidth: 1,
    borderColor: "rgba(242,181,58,0.25)",
  },
  lockNoteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "500",
    color: "rgba(255,255,255,0.7)",
  },
  infoRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  infoTile: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    gap: 4,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
    fontVariant: ["tabular-nums"],
  },
  infoLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "rgba(255,255,255,0.4)",
    letterSpacing: 1,
  },
  syncedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },
  syncedText: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.4)",
    fontVariant: ["tabular-nums"],
  },
  activityBox: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 5,
  },
  activityDot: { width: 7, height: 7, borderRadius: 4 },
  activityText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "rgba(255,255,255,0.8)",
  },
  activityTime: {
    fontSize: 11,
    color: "rgba(255,255,255,0.4)",
    fontVariant: ["tabular-nums"],
  },

  /* Motor section */
  loadingMotors: {
    padding: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: { marginTop: 12, color: MUTED, fontSize: 14, fontWeight: "500" },
  motorGrid: { gap: 16 },
  motorCard: {
    backgroundColor: NAVY_CARD,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  motorHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  motorIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(242,181,58,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  motorTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.5,
    marginTop: 4,
  },
  motorPositionLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "rgba(255,255,255,0.4)",
    letterSpacing: 1,
    marginBottom: 2,
  },
  motorPosition: {
    fontSize: 18,
    fontWeight: "900",
    color: GOLD,
    fontVariant: ["tabular-nums"],
  },
  gaugeContainer: { alignItems: "center", marginBottom: 16 },
  gaugeTextWrap: { position: "absolute", bottom: 15, alignItems: "center" },
  gaugeValue: {
    fontSize: 38,
    fontWeight: "900",
    color: "#fff",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1,
  },
  gaugeUnit: {
    fontSize: 13,
    fontWeight: "700",
    color: "rgba(255,255,255,0.4)",
    marginTop: -4,
    letterSpacing: 1,
  },

  /* Limit switches */
  limitRow: { flexDirection: "row", gap: 12 },
  statusPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
    borderWidth: 1,
  },
  pillActive: {
    backgroundColor: "rgba(16,185,129,0.1)",
    borderColor: "rgba(16,185,129,0.3)",
  },
  pillInactive: {
    backgroundColor: "rgba(239,68,68,0.05)",
    borderColor: "rgba(239,68,68,0.2)",
  },
  statusLabel: { fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
});
