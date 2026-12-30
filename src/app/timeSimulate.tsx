// src/app/timeSimulate.tsx
import TimeSim from "@/components/TimeSim";
import { Stack, useRouter } from "expo-router";
import { Clock } from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SimulationToggle from "../components/SimulationToggle";

const HEADER_BG = "#0f1b33";
const GOLD = "#f5b942";

const TimeSimulate = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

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
});

export default TimeSimulate;
