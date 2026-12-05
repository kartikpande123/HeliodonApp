import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowRight, Lock, User, GraduationCap, Shield } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    Image,
    KeyboardAvoidingView,
    Linking,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import logo from "@/assets/images/logo.png";

import { get, ref } from "firebase/database";
import { db } from "../db/firebase";

// Premium "midnight + solar gold" theme
const HEADER_BG = "#0f1b33"; 
const GOLD = "#f5b942"; 
const INACTIVE = "#6b7a99"; 
const BRAND_BASE = "#e8f0ff"; 

// ---------- Sunrise animation ----------
const STAGE_W = 160;
const STAGE_H = 70;
const HORIZON_Y = 52;
const PAD = 24;
const PEAK = 32;
const DIP = 8;
const SUN = 16;
const RAY_BOX = 44;
const STEPS = 24;
const DAY_MS = 5200;
const RAY_COUNT = 8;

const STARS = [
  { left: 24, top: 12, size: 2.5 },
  { left: 56, top: 20, size: 2 },
  { left: 116, top: 14, size: 2.5 },
  { left: 136, top: 26, size: 2 },
];

const SunriseAnimation = () => {
  const travel = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const travelLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(travel, { toValue: 1, duration: DAY_MS, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(travel, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    const spinLoop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })
    );
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(twinkle, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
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

  const translateX = travel.interpolate({ inputRange: input, outputRange: outX });
  const translateY = travel.interpolate({ inputRange: input, outputRange: outY });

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
    twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] })
  );

  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.16] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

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
      />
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
      <Animated.View style={[styles.sunWrap, { transform: [{ translateX }, { translateY }] }]}>
        <Animated.View style={[styles.sunGlow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
        <Animated.View style={[styles.rays, { transform: [{ rotate }] }]}>
          {Array.from({ length: RAY_COUNT }).map((_, i) => (
            <View key={i} style={[styles.rayHolder, { transform: [{ rotate: `${(360 / RAY_COUNT) * i}deg` }] }]}>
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

// ---------- Animated brand text ----------
const BRAND_TEXT = "Heliodon";
const WAVE_MS = 2400;
const WAVE_PAUSE = 1400;
const WAVE_WIDTH = 0.22;

const BrandText = () => {
  const shine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shine, { toValue: 1, duration: WAVE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(WAVE_PAUSE),
        Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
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
          inputRange: [Math.max(center - WAVE_WIDTH, 0), center, Math.min(center + WAVE_WIDTH, 1)],
          extrapolate: "clamp" as const,
        };
        const goldOpacity = shine.interpolate({ ...range, outputRange: [0, 1, 0] });
        const lift = shine.interpolate({ ...range, outputRange: [0, -2.5, 0] });

        return (
          <Animated.View key={i} style={{ transform: [{ translateY: lift }] }}>
            <Text style={[styles.brandLetter, { color: BRAND_BASE }]}>{ch}</Text>
            <Animated.Text style={[styles.brandLetter, styles.brandLetterGold, { opacity: goldOpacity }]}>
              {ch}
            </Animated.Text>
          </Animated.View>
        );
      })}
    </View>
  );
};

export default function LoginScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginMode, setLoginMode] = useState<"student" | "admin">("student");

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const checkExistingSession = async () => {
      try {
        const session = await AsyncStorage.getItem("@heliodon_session");
        setHasSession(!!session);
      } catch (err) {
        console.error("Failed to read session", err);
      } finally {
        setIsCheckingAuth(false);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    };
    checkExistingSession();
  }, [fadeAnim]);

  const handleLogin = async () => {
    if (username.length > 10 || password.length > 10) {
      Alert.alert("Validation Error", "Username and password must be 10 characters or fewer.");
      return;
    }
    if (!/^\d+$/.test(password)) {
      Alert.alert("Validation Error", "Password must contain numbers only.");
      return;
    }
    if (!username.trim() || !password.trim()) {
      Alert.alert("Missing Fields", "Please enter both username and password.");
      return;
    }

    setIsLoading(true);
    try {
      const loginTime = new Date().toISOString(); // Capture timestamp here

      if (loginMode === "admin") {
        const dbRef = ref(db, "loginDetails");
        const snapshot = await get(dbRef);
        if (!snapshot.exists()) throw new Error("Admin authentication database not found.");
        
        const data = snapshot.val();
        if (data.username === username.trim() && data.password === password.trim()) {
          // Store admin session with timestamp
          const userSession = { 
            username: data.username, 
            role: "admin", 
            loginTime 
          };
          await AsyncStorage.setItem("@heliodon_session", JSON.stringify(userSession));
          router.replace("/(tabs)");
        } else {
          throw new Error("Invalid admin credentials.");
        }
      } else {
        const dbRef = ref(db, "studentlogin");
        const snapshot = await get(dbRef);
        if (!snapshot.exists()) throw new Error("Student authentication database not found.");
        
        const data = snapshot.val();
        if (data.userid === username.trim() && data.password === password.trim()) {
          // Store student session with timestamp
          const userSession = { 
            username: data.userid, 
            role: "student", 
            loginTime 
          };
          await AsyncStorage.setItem("@heliodon_session", JSON.stringify(userSession));
          router.replace("/(tabs)");
        } else {
          throw new Error("Invalid student credentials.");
        }
      }
    } catch (error: any) {
      Alert.alert("Login Failed", error.message || "An error occurred during login.");
    } finally {
      setIsLoading(false);
    }
  };

  const openLink = async (url: string) => {
    try { await Linking.openURL(url); } catch { Alert.alert("Error", "Could not open the website."); }
  };

  const handleForgotPassword = () => {
    Alert.alert(
      "Forgot Password",
      "If you forgot your password, please contact the developer to recover it.\n\n📞 Phone: 7022852377\n✉️ Email: aksoftwaredevelopers@gmail.com",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Call", onPress: () => Linking.openURL("tel:7022852377") },
        { text: "Email", onPress: () => Linking.openURL("mailto:aksoftwaredevelopers@gmail.com?subject=Password%20Recovery%20Request") },
      ]
    );
  };

  if (isCheckingAuth) {
    return (
      <View style={{ flex: 1, backgroundColor: HEADER_BG, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={GOLD} />
      </View>
    );
  }

  if (hasSession) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.keyboardView}>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            
            {/* RESPONSIVE LAYOUT */}
            <View style={[styles.mainContainer, isTablet && styles.mainContainerTablet]}>
              
              {/* Left Column (Brand & Animation) */}
              <View style={[styles.heroSection, isTablet && styles.heroSectionTablet]}>
                <SunriseAnimation />
                <View style={styles.brandContainer}>
                  <Image source={logo} style={styles.logo} resizeMode="contain" />
                  <BrandText />
                </View>
                <Text style={styles.subtitle}>Solar Position & Calibration</Text>
              </View>

              {/* Right Column (Login Form) */}
              <View style={[styles.formSection, isTablet && styles.formSectionTablet]}>
                <View style={styles.card}>
                  
                  {/* Toggle */}
                  <View style={styles.toggleContainer}>
                    <TouchableOpacity
                      style={[styles.toggleBtn, loginMode === "student" && styles.toggleBtnActive]}
                      onPress={() => setLoginMode("student")}
                    >
                      <GraduationCap size={18} color={loginMode === "student" ? HEADER_BG : INACTIVE} />
                      <Text style={[styles.toggleText, loginMode === "student" && styles.toggleTextActive]}>Student</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.toggleBtn, loginMode === "admin" && styles.toggleBtnActive]}
                      onPress={() => setLoginMode("admin")}
                    >
                      <Shield size={18} color={loginMode === "admin" ? HEADER_BG : INACTIVE} />
                      <Text style={[styles.toggleText, loginMode === "admin" && styles.toggleTextActive]}>Admin</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Removed Portal Title & Subtitle Here */}

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Username</Text>
                    <View style={styles.inputContainer}>
                      <User size={20} color={INACTIVE} style={styles.inputIcon} />
                      <TextInput
                        style={styles.input}
                        placeholder="Enter User Name"
                        placeholderTextColor="#8a99b5"
                        value={username}
                        onChangeText={setUsername}
                        autoCapitalize="none"
                        maxLength={10}
                        editable={!isLoading}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Password</Text>
                    <View style={styles.inputContainer}>
                      <Lock size={20} color={INACTIVE} style={styles.inputIcon} />
                      <TextInput
                        style={styles.input}
                        placeholder="••••••••"
                        placeholderTextColor="#8a99b5"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        keyboardType="numeric"
                        maxLength={10}
                        editable={!isLoading}
                      />
                      <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                        <Text style={styles.eyeText}>{showPassword ? "Hide" : "Show"}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity style={styles.loginButton} onPress={handleLogin} activeOpacity={0.8} disabled={isLoading}>
                    {isLoading ? (
                      <ActivityIndicator color={HEADER_BG} />
                    ) : (
                      <>
                        <Text style={styles.loginButtonText}>Sign In</Text>
                        <ArrowRight size={18} color={HEADER_BG} style={{ marginLeft: 8 }} />
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotPasswordContainer} activeOpacity={0.7}>
                    <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              <View style={styles.footerDivider} />
              <Text style={styles.footerText}>
                Proudly Made in India 🇮🇳 by{" "}
                <Text style={styles.footerBrand} onPress={() => openLink("https://aksoftwareco.in/")}>AK Software Developers</Text>{" "}
                and{" "}
                <Text style={styles.footerBrand} onPress={() => openLink("https://dimensify3d.in/")}>Dimensify3D</Text>
              </Text>
            </View>

          </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: HEADER_BG },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: "center", padding: 24 },
  
  // Responsive Containers
  mainContainer: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  mainContainerTablet: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    maxWidth: 1000,
    alignSelf: "center",
    marginTop: 40,
  },
  heroSection: {
    alignItems: "center",
    marginBottom: 32,
    width: "100%",
  },
  heroSectionTablet: {
    width: "45%",
    marginBottom: 0,
    alignItems: "flex-start",
  },
  formSection: {
    width: "100%",
  },
  formSectionTablet: {
    width: "45%",
    maxWidth: 420,
  },

  // Header elements
  brandContainer: { flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 12, marginTop: 4 },
  logo: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: "rgba(245,185,66,0.6)" },
  subtitle: { fontSize: 14, color: INACTIVE, fontWeight: "500", letterSpacing: 0.5 },
  brandTextRow: { flexDirection: "row", alignItems: "center" },
  brandLetter: { fontSize: 32, fontWeight: "800", letterSpacing: 1.5 },
  brandLetterGold: { position: "absolute", left: 0, top: 0, color: GOLD, textShadowColor: "rgba(245,185,66,0.55)", textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },

  // Sunrise Animation
  sunStage: { width: STAGE_W, height: STAGE_H, overflow: "hidden", backgroundColor: "transparent", marginBottom: 12 },
  skyGlow: { position: "absolute", left: 10, right: 10, top: HORIZON_Y - 30, height: 40, backgroundColor: "rgba(245,185,66,0.16)", borderRadius: 40 },
  star: { position: "absolute", backgroundColor: "#ffe9b8" },
  trailDot: { position: "absolute", width: 2.5, height: 2.5, borderRadius: 1.25, backgroundColor: "rgba(245,185,66,0.35)" },
  sunWrap: { position: "absolute", left: PAD - RAY_BOX / 2, top: HORIZON_Y - RAY_BOX / 2, width: RAY_BOX, height: RAY_BOX, alignItems: "center", justifyContent: "center" },
  sunGlow: { position: "absolute", width: RAY_BOX, height: RAY_BOX, borderRadius: RAY_BOX / 2, backgroundColor: "rgba(245,185,66,0.45)" },
  rays: { position: "absolute", width: RAY_BOX, height: RAY_BOX },
  rayHolder: { position: "absolute", width: RAY_BOX, height: RAY_BOX, alignItems: "center" },
  ray: { width: 2, height: 6, borderRadius: 1, backgroundColor: "rgba(245,185,66,0.85)", marginTop: 1 },
  sunCore: { width: SUN, height: SUN, borderRadius: SUN / 2, backgroundColor: GOLD, shadowColor: GOLD, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 10, elevation: 4 },
  ground: { position: "absolute", left: 0, right: 0, top: HORIZON_Y, bottom: 0, backgroundColor: HEADER_BG },
  horizon: { position: "absolute", left: 10, right: 10, top: HORIZON_Y, height: 1.5, backgroundColor: "rgba(245,185,66,0.5)" },

  // Card & Inputs
  card: { backgroundColor: "#ffffff", borderRadius: 24, padding: 28, shadowColor: "#000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.25, shadowRadius: 20, elevation: 10, borderTopWidth: 4, borderTopColor: GOLD },
  toggleContainer: { flexDirection: "row", backgroundColor: "#f4f6fa", borderRadius: 10, padding: 4, marginBottom: 24 }, // Adjusted margin bottom
  toggleBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 8, gap: 6 },
  toggleBtnActive: { backgroundColor: GOLD, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  toggleText: { fontSize: 14, fontWeight: "600", color: INACTIVE },
  toggleTextActive: { color: HEADER_BG, fontWeight: "800" },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 13, fontWeight: "700", color: HEADER_BG, marginBottom: 8, letterSpacing: 0.3 },
  inputContainer: { flexDirection: "row", alignItems: "center", backgroundColor: "#f4f6fa", borderRadius: 12, borderWidth: 1, borderColor: "#e1e6f0", paddingHorizontal: 16, height: 54 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 15, color: HEADER_BG, fontWeight: "500", height: "100%" },
  eyeIcon: { padding: 4 },
  eyeText: { fontSize: 12, fontWeight: "700", color: GOLD },
  loginButton: { backgroundColor: GOLD, flexDirection: "row", alignItems: "center", justifyContent: "center", height: 54, borderRadius: 12, marginTop: 12, shadowColor: GOLD, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  loginButtonText: { fontSize: 16, fontWeight: "800", color: HEADER_BG, letterSpacing: 0.5 },
  forgotPasswordContainer: { alignItems: "center", marginTop: 18 },
  forgotPasswordText: { fontSize: 13, fontWeight: "600", color: INACTIVE, textDecorationLine: "underline" },

  // Footer
  footer: { alignItems: "center", marginTop: 40, paddingHorizontal: 12 },
  footerDivider: { width: 36, height: 3, borderRadius: 2, backgroundColor: GOLD, marginBottom: 12 },
  footerText: { fontSize: 12, color: INACTIVE, textAlign: "center", lineHeight: 18 },
  footerBrand: { fontWeight: "700", color: GOLD },
});