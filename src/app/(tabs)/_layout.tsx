import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, Tabs, useRouter } from "expo-router";
import { onValue, ref, set } from "firebase/database";
import {
  Calculator,
  Cpu,
  Gamepad2,
  LogOut,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import logo from "../../../assets/images/logo.png";
import { db } from "../../db/firebase"; // same path the Control screen uses

const HEADER_BG = "#0f1b33";
const TABBAR_BG = "#0b1426";
const GOLD = "#f5b942";
const INACTIVE = "#6b7a99";
const BRAND_BASE = "#e8f0ff";
const STOP_RED = "#dc2626";

const TabIcon = ({ Icon, color, focused }: any) => (
  <View style={styles.iconWrap}>
    <View style={[styles.indicator, focused && styles.indicatorActive]} />
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Icon color={color} size={20} strokeWidth={focused ? 2.4 : 2} />
    </View>
  </View>
);

const TabHeaderTitle = ({ Icon, title }: { Icon: any; title: string }) => (
  <View style={styles.tabHeaderRow}>
    <View style={styles.tabHeaderIconWrap}>
      <Icon color={GOLD} size={18} strokeWidth={2.3} />
    </View>
    <Text style={styles.headerTitle}>{title}</Text>
  </View>
);

const STAGE_W = 84;
const STAGE_H = 38;
const HORIZON_Y = 28;
const PAD = 12;
const PEAK = 17;
const DIP = 5;
const SUN = 10;
const RAY_BOX = 26;
const STEPS = 24;
const DAY_MS = 5200;
const RAY_COUNT = 8;

const STARS = [
  { left: 12, top: 6, size: 2 },
  { left: 30, top: 11, size: 1.5 },
  { left: 62, top: 7, size: 2 },
  { left: 72, top: 14, size: 1.5 },
];

const SunriseAnimation = () => {
  const travel = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const travelLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(travel, {
          toValue: 1,
          duration: DAY_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(travel, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    travelLoop.start();
    glowLoop.start();
    spinLoop.start();
    twinkleLoop.start();

    return () => {
      travelLoop.stop();
      glowLoop.stop();
      spinLoop.stop();
      twinkleLoop.stop();
    };
  }, [travel, glow, spin, twinkle]);

  const input: number[] = [];
  const outX: number[] = [];
  const outY: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    input.push(t);
    outX.push(t * (STAGE_W - PAD * 2));
    outY.push(DIP - (PEAK + DIP) * Math.sin(Math.PI * t));
  }

  const translateX = travel.interpolate({
    inputRange: input,
    outputRange: outX,
  });
  const translateY = travel.interpolate({
    inputRange: input,
    outputRange: outY,
  });

  const skyOpacity = travel.interpolate({
    inputRange: [0, 0.2, 0.5, 0.8, 1],
    outputRange: [0.9, 0.45, 0.2, 0.45, 0.9],
  });
  const starBase = travel.interpolate({
    inputRange: [0, 0.18, 0.82, 1],
    outputRange: [1, 0, 0, 1],
  });
  const starOpacity = Animated.multiply(
    starBase,
    twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
  );
  const glowScale = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.55],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 0.16],
  });
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const dots = [];
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    dots.push(
      <View
        key={i}
        style={[
          styles.trailDot,
          {
            left: PAD + t * (STAGE_W - PAD * 2) - 1,
            top: HORIZON_Y - Math.sin(Math.PI * t) * PEAK - 1,
          },
        ]}
      />,
    );
  }

  return (
    <View style={styles.sunStage}>
      <Animated.View style={[styles.skyGlow, { opacity: skyOpacity }]} />
      {STARS.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            styles.star,
            {
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              borderRadius: s.size / 2,
              opacity: starOpacity,
            },
          ]}
        />
      ))}
      {dots}
      <Animated.View
        style={[
          styles.sunWrap,
          { transform: [{ translateX }, { translateY }] },
        ]}
      >
        <Animated.View
          style={[
            styles.sunGlow,
            { opacity: glowOpacity, transform: [{ scale: glowScale }] },
          ]}
        />
        <Animated.View style={[styles.rays, { transform: [{ rotate }] }]}>
          {Array.from({ length: RAY_COUNT }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.rayHolder,
                { transform: [{ rotate: `${(360 / RAY_COUNT) * i}deg` }] },
              ]}
            >
              <View style={styles.ray} />
            </View>
          ))}
        </Animated.View>
        <View style={styles.sunCore} />
      </Animated.View>
      <View style={styles.ground} />
      <View style={styles.horizon} />
    </View>
  );
};

const BRAND_TEXT = "Heliodon";
const WAVE_MS = 2400;
const WAVE_PAUSE = 1400;
const WAVE_WIDTH = 0.22;

const BrandText = () => {
  const shine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shine, {
          toValue: 1,
          duration: WAVE_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(WAVE_PAUSE),
        Animated.timing(shine, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shine]);

  const letters = BRAND_TEXT.split("");
  const n = letters.length;

  return (
    <View style={styles.brandTextRow}>
      {letters.map((ch, i) => {
        const center = 0.08 + (i / (n - 1)) * 0.84;
        const range = {
          inputRange: [
            Math.max(center - WAVE_WIDTH, 0),
            center,
            Math.min(center + WAVE_WIDTH, 1),
          ],
          extrapolate: "clamp" as const,
        };
        const goldOpacity = shine.interpolate({
          ...range,
          outputRange: [0, 1, 0],
        });
        const lift = shine.interpolate({ ...range, outputRange: [0, -1.5, 0] });

        return (
          <Animated.View key={i} style={{ transform: [{ translateY: lift }] }}>
            <Text style={[styles.brandLetter, { color: BRAND_BASE }]}>
              {ch}
            </Text>
            <Animated.Text
              style={[
                styles.brandLetter,
                styles.brandLetterGold,
                { opacity: goldOpacity },
              ]}
            >
              {ch}
            </Animated.Text>
          </Animated.View>
        );
      })}
    </View>
  );
};

const HeaderBrand = () => (
  <View style={styles.brand}>
    <Image source={logo} style={styles.logo} resizeMode="contain" />
    <BrandText />
  </View>
);

const LogoutButton = () => {
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem("@heliodon_session");
      router.replace("/login");
    } catch (error) {
      console.error("Failed to logout:", error);
      Alert.alert("Error", "Could not log out. Please try again.");
    }
  };

  const confirmLogout = () =>
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: handleLogout },
    ]);

  return (
    <TouchableOpacity
      style={styles.logoutBtn}
      onPress={confirmLogout}
      activeOpacity={0.7}
    >
      <LogOut size={15} color={GOLD} />
      <Text style={styles.logoutText}>Logout</Text>
    </TouchableOpacity>
  );
};

const CalculationHeader = () => (
  <View style={styles.headerRow}>
    <HeaderBrand />
    <View style={styles.animationSlot}>
      <SunriseAnimation />
    </View>
    <LogoutButton />
  </View>
);

// ---------------------------------------------------------
// MAIN TABS LAYOUT WITH ROLE-BASED AUTH GUARD
// ---------------------------------------------------------
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [session, setSession] = useState<{ username: string; role: string } | null>(null);
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const storedSession = await AsyncStorage.getItem("@heliodon_session");
        if (storedSession) {
          setSession(JSON.parse(storedSession));
        }
      } catch (err) {
        console.error("Failed to read session", err);
      } finally {
        setIsCheckingAuth(false);
      }
    };
    checkSession();
  }, []);

  // Device online status (used to enable the student Emergency Stop tab)
  useEffect(() => {
    const unsubscribe = onValue(ref(db, "device/online"), (snapshot) => {
      setIsOnline(snapshot.val() === true);
    });
    return () => unsubscribe();
  }, []);

  // 1. Show loading while checking
  if (isCheckingAuth) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: HEADER_BG,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  // 2. Redirect to login if no session exists
  if (!session) {
    return <Redirect href="/login" />;
  }

  // Determine role
  const isAdmin = session.role === "admin";

  // Emergency stop (same write as the Control screen)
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
        { text: "STOP NOW", style: "destructive", onPress: triggerEmergencyStop },
      ],
    );

  // 3. Render tabs with role-based visibility
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerTitleAlign: "left",
        headerStyle: styles.header,
        headerShadowVisible: false,
        headerTitleStyle: styles.headerTitle,
        headerTintColor: "#ffffff",
        tabBarActiveTintColor: GOLD,
        tabBarInactiveTintColor: INACTIVE,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: [
          styles.tabBar,
          { height: 66 + insets.bottom, paddingBottom: insets.bottom + 6 },
        ],
        tabBarHideOnKeyboard: true,
        // @ts-ignore
        animation: "fade",
      }}
    >
      {/* TAB 1: CALCULATION (Visible to Everyone) */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Calculation",
          headerTitle: () => <CalculationHeader />,
          headerTitleAlign: "center",
          headerRight: () => null,
          headerLeft: () => null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon Icon={Calculator} color={color} focused={focused} />
          ),
        }}
      />

      {/* TAB 2: DEVICE INFO (Admin Only) */}
      <Tabs.Screen
        name="device"
        options={{
          title: "Device Info",
          headerTitle: () => <TabHeaderTitle Icon={Cpu} title="Device Info" />,
          // If not admin, hide the tab completely
          href: isAdmin ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon Icon={Cpu} color={color} focused={focused} />
          ),
        }}
      />

      {/* TAB 3: CALIBRATION (Admin Only) */}
      <Tabs.Screen
        name="calibration"
        options={{
          title: "Calibration",
          headerTitle: () => (
            <TabHeaderTitle Icon={SlidersHorizontal} title="Calibration" />
          ),
          href: isAdmin ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon Icon={SlidersHorizontal} color={color} focused={focused} />
          ),
        }}
      />

      {/* TAB 4: CONTROL (Admin) / EMERGENCY STOP button (Student)
          Students see a red STOP button here (between Calculation and
          Support). It never navigates; it only triggers the emergency stop. */}
      <Tabs.Screen
        name="control"
        options={{
          title: isAdmin ? "Control" : "Emergency Stop",
          headerTitle: () => <TabHeaderTitle Icon={Gamepad2} title="Control" />,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon Icon={Gamepad2} color={color} focused={focused} />
          ),
          tabBarButton: isAdmin
            ? undefined
            : () => (
                <View style={styles.stopItem}>
                  <TouchableOpacity
                    style={[styles.stopBtn, !isOnline && styles.stopBtnOff]}
                    onPress={confirmEmergencyStop}
                    disabled={!isOnline}
                    activeOpacity={0.8}
                  >
                    <ShieldAlert size={18} color="#ffffff" strokeWidth={2.4} />
                    <Text style={styles.stopText} numberOfLines={1}>
                      Emergency Stop
                    </Text>
                  </TouchableOpacity>
                </View>
              ),
        }}
      />

      {/* TAB 5: SUPPORT (Visible to Everyone) */}
      <Tabs.Screen
        name="support"
        options={{
          title: "Support",
          headerTitle: () => <TabHeaderTitle Icon={Users} title="Support" />,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon Icon={Users} color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: HEADER_BG,
    borderBottomWidth: 2,
    borderBottomColor: "rgba(245,185,66,0.55)",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 0.3,
  },
  tabHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  tabHeaderIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245,185,66,0.14)",
    borderWidth: 1,
    borderColor: "rgba(245,185,66,0.55)",
  },
  headerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  animationSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(245,185,66,0.6)",
  },
  brandTextRow: { flexDirection: "row", alignItems: "center" },
  brandLetter: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 1,
  },
  brandLetterGold: {
    position: "absolute",
    left: 0,
    top: 0,
    color: GOLD,
    textShadowColor: "rgba(245,185,66,0.55)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  sunStage: {
    width: STAGE_W,
    height: STAGE_H,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  skyGlow: {
    position: "absolute",
    left: 6,
    right: 6,
    top: HORIZON_Y - 18,
    height: 22,
    backgroundColor: "rgba(245,185,66,0.16)",
    borderRadius: 40,
  },
  star: {
    position: "absolute",
    backgroundColor: "#ffe9b8",
  },
  trailDot: {
    position: "absolute",
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(245,185,66,0.35)",
  },
  sunWrap: {
    position: "absolute",
    left: PAD - RAY_BOX / 2,
    top: HORIZON_Y - RAY_BOX / 2,
    width: RAY_BOX,
    height: RAY_BOX,
    alignItems: "center",
    justifyContent: "center",
  },
  sunGlow: {
    position: "absolute",
    width: RAY_BOX,
    height: RAY_BOX,
    borderRadius: RAY_BOX / 2,
    backgroundColor: "rgba(245,185,66,0.45)",
  },
  rays: {
    position: "absolute",
    width: RAY_BOX,
    height: RAY_BOX,
  },
  rayHolder: {
    position: "absolute",
    width: RAY_BOX,
    height: RAY_BOX,
    alignItems: "center",
  },
  ray: {
    width: 1.5,
    height: 4,
    borderRadius: 1,
    backgroundColor: "rgba(245,185,66,0.85)",
    marginTop: 1,
  },
  sunCore: {
    width: SUN,
    height: SUN,
    borderRadius: SUN / 2,
    backgroundColor: GOLD,
    shadowColor: GOLD,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 4,
  },
  ground: {
    position: "absolute",
    left: 0,
    right: 0,
    top: HORIZON_Y,
    bottom: 0,
    backgroundColor: HEADER_BG,
  },
  horizon: {
    position: "absolute",
    left: 6,
    right: 6,
    top: HORIZON_Y,
    height: 1,
    backgroundColor: "rgba(245,185,66,0.5)",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(245,185,66,0.12)",
    borderWidth: 1,
    borderColor: "rgba(245,185,66,0.55)",
  },
  logoutText: { fontSize: 13, fontWeight: "600", color: GOLD },
  tabBar: {
    backgroundColor: TABBAR_BG,
    borderTopWidth: 1,
    borderTopColor: "rgba(245,185,66,0.25)",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 16,
  },
  tabLabel: { fontSize: 11, fontWeight: "600", marginTop: 2 },
  iconWrap: { alignItems: "center" },
  indicator: {
    width: 20,
    height: 3,
    borderRadius: 2,
    backgroundColor: "transparent",
    marginBottom: 4,
  },
  indicatorActive: { backgroundColor: GOLD },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconPillActive: { backgroundColor: "rgba(245,185,66,0.14)" },
  // Student Emergency Stop tab button
  // paddingBottom lifts the button above the other tabs' level
  stopItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingBottom: 12,
  },
  stopBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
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
    marginTop: 2,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.4,
    color: "#ffffff",
  },
});