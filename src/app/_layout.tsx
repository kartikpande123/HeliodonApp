// src/app/_layout.tsx
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import NoInternetOverlay from "../components/NoInternetOverlay"; // Added Import

const HEADER_BG = "#0f1b33";
const GOLD = "#f5b942";

export default function RootLayout() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    // Just simulate a quick splash check to let things load cleanly.
    // The actual redirecting will be handled by the screens themselves.
    const timer = setTimeout(() => setIsCheckingAuth(false), 100);
    return () => clearTimeout(timer);
  }, []);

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
    </SafeAreaProvider>
  );
}
