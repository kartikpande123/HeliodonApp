import { AlertTriangle } from "lucide-react-native";
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

const NAVY = "#0f1b33";
const DANGER = "#b91c1c";
const LINE = "#e2e8f0";
const CENTER = 90;
const LIMIT = 45;

const STEPS = [
  "Ensure a person is standing beside the machine.",
  "Keep hands clear of the moving arc.",
  "Be ready to support the arc if any fault occurs.",
  "Press Reset Machine immediately if movement is abnormal.",
];

type Props = {
  visible: boolean;
  arcAngle?: number;
  carriageAngle?: number; // accepted but not shown: only the arc is limited
  onConfirm: () => void; // user acknowledged, proceed
  onCancel: () => void; // user aborted the send
};

const DegreeWarning = ({
  visible,
  arcAngle = CENTER,
  onConfirm,
  onCancel,
}: Props) => {
  const offset = Math.abs(arcAngle - CENTER);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={s.backdrop}>
        <View style={s.card} accessibilityViewIsModal>
          <View style={s.header}>
            <AlertTriangle size={26} color="#fff" />
            <View style={s.flex}>
              <Text style={s.title}>Large arc movement</Text>
              <Text style={s.subtitle}>
                Confirmation required before sending
              </Text>
            </View>
          </View>

          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <Text style={s.body}>
              The requested arc angle is more than {LIMIT}° from centre. The arc
              assembly will travel a wide range and may become unstable or fall
              if not supervised.
            </Text>

            <Text style={s.heading}>Requested arc position</Text>
            <View style={s.table}>
              <View style={[s.row, s.tableHead]}>
                <Text style={[s.headCell, s.flex]}>Arc angle</Text>
                <Text style={[s.headCell, s.num]}>From centre</Text>
              </View>
              <View style={[s.row, s.divider, offset > LIMIT && s.rowOver]}>
                <Text style={[s.cell, s.flex]}>{arcAngle.toFixed(2)}°</Text>
                <Text style={[s.cell, s.num, offset > LIMIT && s.over]}>
                  {offset.toFixed(2)}°
                </Text>
              </View>
            </View>

            <Text style={s.heading}>Before you proceed</Text>
            {STEPS.map((step, i) => (
              <View key={step} style={s.step}>
                <Text style={s.stepNumber}>{i + 1}</Text>
                <Text style={[s.body, s.flex]}>{step}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={s.actions}>
            <Pressable
              style={[s.button, s.cancel]}
              onPress={onCancel}
              accessibilityRole="button"
            >
              <Text style={s.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[s.button, s.confirm]}
              onPress={onConfirm}
              accessibilityRole="button"
            >
              <Text style={s.confirmText}>Area is clear, proceed</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(3,10,24,0.75)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "90%",
    backgroundColor: "#fff",
    borderRadius: 14,
    overflow: "hidden",
    elevation: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 18,
    backgroundColor: DANGER,
  },
  title: { fontSize: 18, fontWeight: "800", color: "#fff" },
  subtitle: { marginTop: 2, fontSize: 12, color: "#fee2e2" },
  scroll: { flexGrow: 0 },
  content: { padding: 18 },
  body: { fontSize: 13, lineHeight: 20, color: "#475569" },
  heading: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: "800",
    color: NAVY,
  },
  table: {
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 8,
    overflow: "hidden",
  },
  row: { flexDirection: "row", paddingVertical: 10, paddingHorizontal: 12 },
  tableHead: { backgroundColor: "#f1f5f9", paddingVertical: 7 },
  divider: { borderTopWidth: 1, borderTopColor: LINE },
  rowOver: { backgroundColor: "#fef2f2" },
  headCell: { fontSize: 11, fontWeight: "700", color: "#64748b" },
  cell: { fontSize: 14, fontWeight: "700", color: NAVY },
  num: { width: 90, textAlign: "right", fontVariant: ["tabular-nums"] },
  over: { color: DANGER },
  step: { flexDirection: "row", gap: 10, marginBottom: 6 },
  stepNumber: {
    width: 20,
    height: 20,
    borderRadius: 4,
    backgroundColor: "#f1f5f9",
    textAlign: "center",
    lineHeight: 20,
    fontSize: 11,
    fontWeight: "800",
    color: NAVY,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: LINE,
    backgroundColor: "#f8fafc",
  },
  button: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cancel: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
  },
  cancelText: { fontSize: 14, fontWeight: "700", color: "#334155" },
  confirm: { flex: 1.7, backgroundColor: NAVY },
  confirmText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
  },
});

export default DegreeWarning;
