import { SafeAreaView, ScrollView } from "react-native";
import LocationAndTime from "../../components/LocationAndTime";

export default function Index() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <LocationAndTime />
      </ScrollView>
    </SafeAreaView>
  );
}
