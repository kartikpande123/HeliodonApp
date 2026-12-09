// src/components/singleReport.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FileDown, FilePlus2, Trash2, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AuthDetails,
  generatePDF,
  ReportData,
} from "../utils/singlepdfGenerator";
import type { SunResult } from "./ArcGraph";
import { BORDER, GOLD, INK, MUTED, NAVY } from "./LocationAndTimeStyles";

const STORAGE_KEY = "heliodon.reports.v1";

const toReport = (r: SunResult): ReportData => {
  const when = new Date(r.utcISO);
  return {
    id: `${r.lat},${r.lon},${r.utcISO}`,
    place: r.place,
    lat: r.lat,
    lon: r.lon,
    tz: r.tz,
    date: new Intl.DateTimeFormat("en-GB", {
      timeZone: r.tz,
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(when),
    time: new Intl.DateTimeFormat("en-IN", {
      timeZone: r.tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(when),
    altitude: r.altitude,
    azimuth: r.azimuth,
    arcAngle: r.arcAngle,
    carriageAngle: r.carriageAngle,
    sunrise: r.sunrise,
    sunset: r.sunset,
  };
};

type Props = {
  result: SunResult | null;
  calculating?: boolean;
};

const SingleReport = ({ result, calculating = false }: Props) => {
  const [reports, setReports] = useState<ReportData[]>([]);
  const [ready, setReady] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [authDetails, setAuthDetails] = useState<AuthDetails | null>(null);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [studentUsn, setStudentUsn] = useState("");
  const [pendingReportList, setPendingReportList] = useState<ReportData[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setReports(parsed);

        const sessionRaw = await AsyncStorage.getItem("@heliodon_session");
        if (sessionRaw) {
          const session = JSON.parse(sessionRaw);
          setAuthDetails({
            role: session.role || "student",
            loginTime: session.loginTime || new Date().toISOString(),
          });
        }
      } catch (e) {
        console.warn("Could not load data:", e);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const save = async (next: ReportData[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setReports(next);
    } catch {
      Alert.alert("Error", "Could not update saved reports.");
    }
  };

  const current = result ? toReport(result) : null;
  const isAdded = !!current && reports.some((r) => r.id === current.id);

  const addDisabled =
    !ready || !current || isAdded || calculating || generating;
  const generateDisabled =
    !ready || generating || calculating || (!current && reports.length === 0);

  const addToReport = () => {
    if (current && !isAdded) save([...reports, current]);
  };

  const executePDFGeneration = async (
    list: ReportData[],
    name?: string,
    usn?: string,
  ) => {
    if (!authDetails) return;
    setGenerating(true);

    await generatePDF(list, {
      ...authDetails,
      name: name,
      usn: usn,
    });

    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
      setReports([]);

      // Clear name and USN after successful generation
      setStudentName("");
      setStudentUsn("");
    } catch (e) {
      console.warn("Could not clear saved reports", e);
    }

    setGenerating(false);
  };

  const handleGenerateClick = () => {
    let listToGenerate: ReportData[] = [];

    if (reports.length === 0) {
      if (current) listToGenerate = [current];
    } else if (current && !isAdded) {
      Alert.alert(
        "Include current result?",
        `${current.place} is not in your saved list yet.`,
        [
          { text: "Saved only", onPress: () => processAuthFlow(reports) },
          {
            text: "Include it",
            onPress: async () => {
              const next = [...reports, current];
              await save(next);
              processAuthFlow(next);
            },
          },
        ],
        { cancelable: true },
      );
      return;
    } else {
      listToGenerate = reports;
    }

    processAuthFlow(listToGenerate);
  };

  const processAuthFlow = (list: ReportData[]) => {
    if (authDetails?.role === "student") {
      setPendingReportList(list);
      // always start with empty fields: no prefill from a previous report
      setStudentName("");
      setStudentUsn("");
      setShowStudentModal(true);
    } else {
      executePDFGeneration(list);
    }
  };

  // Both Name and USN are required
  const submitStudentInfo = () => {
    if (!studentName.trim() || !studentUsn.trim()) {
      Alert.alert("Required", "Please enter your Name and USN.");
      return;
    }
    setShowStudentModal(false);
    executePDFGeneration(
      pendingReportList,
      studentName.trim(),
      studentUsn.trim(),
    );
  };

  const confirmClear = () =>
    Alert.alert("Clear all reports?", "This removes every saved entry.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => save([]) },
    ]);

  return (
    <View style={s.wrap}>
      <View style={s.buttonColumn}>
        <TouchableOpacity
          style={[s.button, s.addButton, addDisabled && s.disabled]}
          onPress={addToReport}
          disabled={addDisabled}
          activeOpacity={0.8}
        >
          <FilePlus2 size={17} color={NAVY} />
          <Text style={s.addText} numberOfLines={1}>
            {isAdded ? "Added" : "Add to Report"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[s.button, s.generateButton, generateDisabled && s.disabled]}
          onPress={handleGenerateClick}
          disabled={generateDisabled}
          activeOpacity={0.8}
        >
          {generating ? (
            <ActivityIndicator size="small" color={GOLD} />
          ) : (
            <FileDown size={17} color={GOLD} />
          )}
          <Text style={s.generateText} numberOfLines={1}>
            {generating ? "Generating…" : "Generate Report"}
          </Text>
        </TouchableOpacity>
      </View>

      {reports.length > 0 && (
        <View style={s.list}>
          <View style={s.listHead}>
            <Text style={s.listTitle}>Saved for report ({reports.length})</Text>
            <TouchableOpacity
              style={s.clearButton}
              onPress={confirmClear}
              disabled={generating}
            >
              <Trash2 size={13} color="#dc2626" />
              <Text style={s.clearText}>Clear all</Text>
            </TouchableOpacity>
          </View>

          {reports.map((r, i) => (
            <View key={r.id} style={s.item}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemPlace} numberOfLines={1}>
                  {i + 1}. {r.place}
                </Text>
                <Text style={s.itemMeta}>
                  {r.date} | {r.time}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => save(reports.filter((x) => x.id !== r.id))}
                disabled={generating}
                hitSlop={10}
                accessibilityLabel={`Remove ${r.place}`}
              >
                <X size={16} color={MUTED} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {/* Modal for Student Name + USN (both required) */}
      <Modal visible={showStudentModal} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={s.modalOverlay}
        >
          <View style={s.modalBox}>
            <Text style={s.modalTitle}>Student Details</Text>
            <Text style={s.modalSub}>
              Please enter your details to include in the generated report.
            </Text>

            <Text style={s.inputLabel}>Name (Max 20 chars) *</Text>
            <TextInput
              style={s.modalInput}
              placeholder="Enter your name"
              placeholderTextColor={MUTED}
              value={studentName}
              onChangeText={setStudentName}
              maxLength={20}
            />

            <Text style={s.inputLabel}>USN / Reg No (Max 20 chars) *</Text>
            <TextInput
              style={s.modalInput}
              placeholder="Enter USN / Reg No"
              placeholderTextColor={MUTED}
              value={studentUsn}
              onChangeText={setStudentUsn}
              maxLength={20}
            />

            <View style={s.modalActions}>
              <TouchableOpacity
                style={s.modalCancel}
                onPress={() => {
                  setShowStudentModal(false);
                  setStudentName("");
                  setStudentUsn("");
                }}
              >
                <Text style={s.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.modalSubmit}
                onPress={submitStudentInfo}
              >
                <Text style={s.modalSubmitText}>Generate PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const s = StyleSheet.create({
  wrap: { marginTop: 12 },
  buttonColumn: { gap: 12 },
  button: {
    height: 52,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    gap: 7,
  },
  addButton: { borderWidth: 1.5, borderColor: NAVY, backgroundColor: "#fff" },
  generateButton: { backgroundColor: NAVY },
  disabled: { opacity: 0.5 },
  addText: { color: NAVY, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  generateText: { color: GOLD, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  list: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 12,
  },
  listHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  listTitle: { fontSize: 12, fontWeight: "700", color: MUTED },
  clearButton: { flexDirection: "row", alignItems: "center", gap: 4 },
  clearText: { fontSize: 12, fontWeight: "700", color: "#dc2626" },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  itemPlace: { fontSize: 13, fontWeight: "600", color: INK },
  itemMeta: { fontSize: 11, color: MUTED, marginTop: 1 },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(11, 20, 40, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalBox: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: NAVY,
    marginBottom: 6,
  },
  modalSub: {
    fontSize: 13,
    color: MUTED,
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: NAVY,
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: "#f4f6fa",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: INK,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
    marginTop: 8,
  },
  modalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
  },
  modalCancelText: {
    color: MUTED,
    fontSize: 14,
    fontWeight: "600",
  },
  modalSubmit: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: GOLD,
  },
  modalSubmitText: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "800",
  },
});

export default SingleReport;
