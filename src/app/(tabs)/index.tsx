import { useRouter } from "expo-router";
import { SafeAreaView, ScrollView } from "react-native";
import LocationAndTime from "../../components/LocationAndTime";
import SimulationToggle from "../../components/SimulationToggle";

export default function Index() {
  const router = useRouter();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {/* "One Time Simulation" is this screen, so it stays selected.
            Tapping "Multiple Simulation" just opens the simulate tab. */}
        <SimulationToggle
          value="one"
          onChange={(mode) => {
            if (mode === "multiple") router.navigate("/simulate");
          }}
        />
        <LocationAndTime />
      </ScrollView>
    </SafeAreaView>
  );
}