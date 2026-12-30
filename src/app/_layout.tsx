// src/app/_layout.tsx
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { onValue, ref } from "firebase/database";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import DeviceMovingPopup from "../components/DeviceMovingPopup";
import NoInternetOverlay from "../components/NoInternetOverlay";
import { db } from "../db/firebase";

const HEADER_BG = "#0f1b33";
const GOLD = "#f5b942";

export default function RootLayout() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // ── Device movement state (global) ──
  const [moving, setMoving] = useState(false);
  const [online, setOnline] = useState(false);

  // ── Auth / route gate ──
  const [loggedIn, setLoggedIn] = useState(false);
  const segments = useSegments();

  useEffect(() => {
    const timer = setTimeout(() => setIsCheckingAuth(false), 100);
    return () => clearTimeout(timer);
  }, []);

  // Listen to device/moving + device/online for the whole app
  useEffect(() => {
    const unsub = onValue(ref(db, "device"), (snap) => {
      const v = snap.val() || {};
      setMoving(v.moving === true);
      setOnline(v.online === true);
    });
    return () => unsub();
  }, []);

  // Detect whether the current route is inside the app (not login)
  // Login screen is at segment [0] === "login"
  useEffect(() => {
    const first = segments[0];
    setLoggedIn(first !== "login");
  }, [segments]);

  // Show popup only when:
  //  - device is online
  //  - device is moving
  //  - user is logged in (not on login screen)
  const showPopup = loggedIn && moving && online;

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

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />

      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="simulate" />
      </Stack>

      {/* Global Internet Connection Overlay */}
      <NoInternetOverlay />

      {/* Global Device Moving Popup — only after login */}
      <DeviceMovingPopup visible={showPopup} />
    </SafeAreaProvider>
  );
}