// src/components/StartupChecklist.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ArrowRight, Check, ShieldCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// Saved after "Enter App"; removed on logout so the next login shows it again
export const CHECKLIST_KEY = "@heliodon_checklist_done";

// Replace these with the real device checks later
const ITEMS = Array.from({ length: 10 }, (_, i) => `Checkbox-${i + 1}`);

const NAVY = "#0f1b33";
const GOLD = "#f5b942";

const Row = ({
  label,
  checked,
  onPress,
  bold,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  bold?: boolean;
}) => (
  <TouchableOpacity
    style={[styles.row, checked && styles.rowChecked]}
    onPress={onPress}
    activeOpacity={0.7}
    accessibilityRole="checkbox"
    accessibilityState={{ checked }}
  >
    <View style={[styles.box, checked && styles.boxChecked]}>
      {checked && <Check size={14} color={NAVY} strokeWidth={3.5} />}
    </View>
    <Text style={[styles.rowText, bold && styles.rowTextBold]}>{label}</Text>
  </TouchableOpacity>
);

export default function StartupChecklist() {
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState<boolean[]>(ITEMS.map(() => false));

  useEffect(() => {
    AsyncStorage.getItem(CHECKLIST_KEY)
      .then((done) => setVisible(done !== "true"))
      .catch(() => setVisible(true)); // if unsure, show the checklist
  }, []);

  const count = checked.filter(Boolean).length;
  const allChecked = count === ITEMS.length;

  const toggle = (index: number) =>
    setChecked((prev) => prev.map((v, i) => (i === index ? !v : v)));

  const toggleAll = () => setChecked(ITEMS.map(() => !allChecked));

  const enterApp = async () => {
    if (!allChecked) return;
    setVisible(false);
    try {
      await AsyncStorage.setItem(CHECKLIST_KEY, "true");
    } catch (e) {
      console.warn("Could not save checklist state", e);
    }
  };

  return (
    // Empty onRequestClose: Android back button can't skip the checklist
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.badge}>
              <ShieldCheck size={24} color={GOLD} />
            </View>
            <Text style={styles.title}>Heliodon Device Startup Checklist</Text>
            <Text style={styles.subtitle}>
              Confirm each item before operating the device.
            </Text>
            <Text style={styles.progress}>
              {count} of {ITEMS.length} completed
            </Text>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {ITEMS.map((label, i) => (
              <Row
                key={label}
                label={label}
                checked={checked[i]}
                onPress={() => toggle(i)}
              />
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <Row label="Check all" checked={allChecked} onPress={toggleAll} bold />
            <TouchableOpacity
              style={[styles.button, !allChecked && styles.buttonOff]}
              onPress={enterApp}
              disabled={!allChecked}
              activeOpacity={0.85}
            >
              <Text style={styles.buttonText}>Enter App</Text>
              <ArrowRight size={18} color={NAVY} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(11,20,38,0.75)",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 22,
    overflow: "hidden",
  },
  header: { backgroundColor: NAVY, alignItems: "center", padding: 18 },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245,185,66,0.14)",
    borderWidth: 1,
    borderColor: "rgba(245,185,66,0.55)",
    marginBottom: 10,
  },
  title: { color: "#fff", fontSize: 18, fontWeight: "800", textAlign: "center" },
  subtitle: { color: "#b6c2dc", fontSize: 12, marginTop: 4, textAlign: "center" },
  progress: { color: GOLD, fontSize: 12, fontWeight: "700", marginTop: 8 },
  list: { flexGrow: 0, flexShrink: 1 },
  listContent: { padding: 14, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  rowChecked: { borderColor: GOLD, backgroundColor: "#fff8e7" },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#94a3b8",
    alignItems: "center",
    justifyContent: "center",
  },
  boxChecked: { backgroundColor: GOLD, borderColor: GOLD },
  rowText: { fontSize: 14, fontWeight: "600", color: NAVY },
  rowTextBold: { fontWeight: "800" },
  footer: {
    padding: 14,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  button: {
    height: 50,
    borderRadius: 12,
    backgroundColor: GOLD,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonOff: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: "800", color: NAVY },
});