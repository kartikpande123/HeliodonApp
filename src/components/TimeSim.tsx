// src/components/TimeSim.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { onValue, ref, set, update } from "firebase/database";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  MapPin,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  Sunrise,
  Sunset,
  Target,
  Timer,
} from "lucide-react-native";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { db } from "../db/firebase";
import type { AuthDetails, SimulationDay } from "../utils/multiDayPdfGenerator";
import { computeSunResult, getTimezone, nowInZone } from "../utils/solarMath";
import {
  generateTimeSimPDF,
  MAX_SIM_STEPS,
} from "../utils/timeSimPdfGenerator";
import ArcGraph, { SunResult } from "./ArcGraph";
import DegreeWarning from "./DegreeWarning";
import {
  BORDER,
  DANGER,
  GOLD,
  GOLD_DARK,
  INK,
  styles as locStyles,
  MUTED,
  NAVY,
  PAGE_BG,
} from "./LocationAndTimeStyles";

const PHOTON = "https://photon.komoot.io/api/";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const HEADERS = {
  Accept: "application/json",
  "User-Agent": "SunEmulationApp/1.0 (akswdev)",
};

// Hard limit for motor angles written to the database (0°–180° only).
// Calculation and PDF report are NOT limited by this.
const SEND_MAX_DEG = 180;

type Suggestion = {
  label: string;
  main: string;
  sub: string;
  lat: number;
  lon: number;
};

const fmtDate = (d: Date) => {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${d.getFullYear()}`;
};

const fmtTime = (d: Date) =>
  d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Date object that only carries a time of day (computeSunResult reads h/m)
const atTime = (h: number, m = 0) => new Date(2000, 0, 1, h, m, 0, 0);
const toMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const STEPS_PER_DEG = 100;

const compassDir = (az: number) => {
  const dirs = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ];
  return dirs[Math.round(az / 22.5) % 16];
};

// True only when a step's motor angles are within 0°–180°.
const isStepSendable = (s: SimulationDay) => {
  const arc = parseFloat(s.arcAngle);
  const carriage = parseFloat(s.carriageAngle);
  if (!isFinite(arc) || !isFinite(carriage)) return false;
  return (
    arc >= 0 && arc <= SEND_MAX_DEG && carriage >= 0 && carriage <= SEND_MAX_DEG
  );
};

// True only when a SunResult's motor angles are within 0°–180°.
const isResultSendable = (r: SunResult | null) => {
  if (!r) return false;
  const arc = parseFloat(r.arcAngle);
  const carriage = parseFloat(r.carriageAngle);
  if (!isFinite(arc) || !isFinite(carriage)) return false;
  return (
    arc >= 0 && arc <= SEND_MAX_DEG && carriage >= 0 && carriage <= SEND_MAX_DEG
  );
};

// Index of the first step that can be sent to the database, or -1 if none.
const firstSendableIndex = (steps: SimulationDay[]) => {
  for (let i = 0; i < steps.length; i++) {
    if (isStepSendable(steps[i])) return i;
  }
  return -1;
};

const renderTile = (
  icon: ReactNode,
  label: string,
  value: string,
  sub?: string,
) => (
  <View key={label} style={locStyles.tileWrap}>
    <View style={locStyles.tile}>
      <View style={locStyles.tileHead}>
        <View style={locStyles.tileIcon}>{icon}</View>
        <Text style={locStyles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={locStyles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!sub && <Text style={locStyles.tileSub}>{sub}</Text>}
    </View>
  </View>
);

export default function TimeSim() {
  // --- Inputs ---
  const [useCoords, setUseCoords] = useState(false);
  const [place, setPlace] = useState("");
  const [latInput, setLatInput] = useState("");
  const [lonInput, setLonInput] = useState("");
  const [selectedLat, setSelectedLat] = useState<number | null>(null);
  const [selectedLon, setSelectedLon] = useState<number | null>(null);
  const [selectedTz, setSelectedTz] = useState<string | null>(null);

  // ONE date, fixed start/end time (editable), interval in minutes
  const [simDate, setSimDate] = useState(new Date());
  const [startTime, setStartTime] = useState(atTime(6, 0)); // 6:00 AM
  const [endTime, setEndTime] = useState(atTime(18, 0)); // 6:00 PM
  const [intervalStr, setIntervalStr] = useState("60");
  const [pickerMode, setPickerMode] = useState<"date" | "start" | "end" | null>(
    null,
  );

  // --- Keep the interval input visible above the keyboard ---
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const intervalY = useRef(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [intervalFocused, setIntervalFocused] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKeyboardHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!intervalFocused || keyboardHeight === 0) return;
    // wait for the extra bottom padding to be laid out, then scroll
    const id = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: intervalY.current, animated: true });
    }, 100);
    return () => clearTimeout(id);
  }, [intervalFocused, keyboardHeight]);

  // --- Autocomplete ---
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSugg, setShowSugg] = useState(false);
  const [suggLoading, setSuggLoading] = useState(false);
  const selectedRef = useRef<Suggestion | null>(null);

  // --- Simulation state ---
  const [isSimulating, setIsSimulating] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [simSteps, setSimSteps] = useState<SimulationDay[]>([]);
  const [simResults, setSimResults] = useState<SunResult[]>([]);
  const [currentResult, setCurrentResult] = useState<SunResult | null>(null);
  const [isWritingDb, setIsWritingDb] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // --- Degree warning ---
  const [degreeWarn, setDegreeWarn] = useState(false);

  // --- Loading states ---
  const [starting, setStarting] = useState(false);
  const [graphicPending, setGraphicPending] = useState(false);
  const [activeAction, setActiveAction] = useState<"next" | "prev" | null>(
    null,
  );
  const [stopping, setStopping] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  // --- Start button fill animation (0 - 100) ---
  const fillAnim = useRef(new Animated.Value(0)).current;
  const [fillPct, setFillPct] = useState(0);

  // Guard against animation callbacks firing after unmount (fixes Android
  // "Calculated frame index should never be lower than 0" crashes).
  const mountedRef = useRef(true);
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const navBusy = isWritingDb || graphicPending;

  // --- Device Status ---
  const [isOnline, setIsOnline] = useState(false);
  const [deviceLoading, setDeviceLoading] = useState(true);

  // --- Auth State ---
  const [authDetails, setAuthDetails] = useState<AuthDetails | null>(null);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [studentUsn, setStudentUsn] = useState("");

  // --- Location sync ---
  const syncToken = useRef(0);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSynced = useRef<{ lat: number; lon: number; tz: string } | null>(
    null,
  );

  // How many calculations the current inputs will produce
  const plannedSteps = useMemo(() => {
    const iv = parseInt(intervalStr, 10);
    if (!iv || iv <= 0) return 0;
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    return e >= s ? Math.floor((e - s) / iv) + 1 : 0;
  }, [intervalStr, startTime, endTime]);

  // Keep the percentage text in sync with the animated fill
  useEffect(() => {
    const id = fillAnim.addListener(({ value }) => {
      if (mountedRef.current) setFillPct(Math.round(value));
    });
    return () => fillAnim.removeListener(id);
  }, [fillAnim]);

  // Smoothly move the fill to a target percentage.
  // useNativeDriver is FALSE (width can't use native driver anyway), and we
  // guard against unmount + stop the active animation so no frame callback
  // runs on a dead component.
  const animateFillTo = (to: number, duration = 220) =>
    new Promise<void>((resolve) => {
      if (!mountedRef.current) {
        resolve();
        return;
      }
      activeAnimRef.current?.stop();
      const anim = Animated.timing(fillAnim, {
        toValue: to,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      });
      activeAnimRef.current = anim;
      anim.start(() => {
        if (activeAnimRef.current === anim) activeAnimRef.current = null;
        resolve();
      });
    });

  const resetFill = () => {
    activeAnimRef.current?.stop();
    activeAnimRef.current = null;
    fillAnim.stopAnimation();
    fillAnim.setValue(0);
    if (mountedRef.current) setFillPct(0);
  };

  useEffect(() => {
    mountedRef.current = true;

    (async () => {
      try {
        const sessionRaw = await AsyncStorage.getItem("@heliodon_session");
        if (sessionRaw && mountedRef.current) {
          const session = JSON.parse(sessionRaw);
          setAuthDetails({
            role: session.role || "student",
            loginTime: session.loginTime || new Date().toISOString(),
          });
        }
      } catch {}
    })();

    const deviceRef = ref(db, "device/online");
    const unsubscribe = onValue(deviceRef, (snapshot) => {
      if (!mountedRef.current) return;
      setIsOnline(snapshot.val() === true);
      setDeviceLoading(false);
    });

    return () => {
      mountedRef.current = false;
      unsubscribe();
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
      fillAnim.stopAnimation();
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
  }, []);

  // Timezone lookup. When the place really changes, jump the DATE to that
  // place's today. Start/end times stay as the user set them (6 AM – 6 PM).
  const syncLocation = (lat: number, lon: number, immediate = false) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    const run = async () => {
      const token = ++syncToken.current;
      const tz = await getTimezone(lat, lon);
      if (token !== syncToken.current || !mountedRef.current) return;
      setSelectedTz(tz);
      if (!tz) return;

      const prev = lastSynced.current;
      const same =
        !!prev &&
        prev.tz === tz &&
        Math.abs(prev.lat - lat) < 1e-4 &&
        Math.abs(prev.lon - lon) < 1e-4;
      lastSynced.current = { lat, lon, tz };
      if (same) return;

      setSimDate(nowInZone(tz));
    };
    if (immediate) run();
    else syncTimer.current = setTimeout(run, 600);
  };

  // --- Autocomplete Effect ---
  useEffect(() => {
    const q = place.trim();
    if (!showSugg || q.length < 1) {
      setSuggestions([]);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setSuggLoading(true);
        let features: any[] = [];
        try {
          const res = await fetch(
            `${PHOTON}?q=${encodeURIComponent(q)}&limit=6`,
            { signal: ctrl.signal, headers: HEADERS },
          );
          if (!res.ok) throw new Error(`photon ${res.status}`);
          const data = await res.json();
          features = data.features || [];
        } catch (err: any) {
          if (err?.name === "AbortError") throw err;
          const res2 = await fetch(
            `${NOMINATIM}?format=json&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`,
            { signal: ctrl.signal, headers: HEADERS },
          );
          if (!res2.ok) throw new Error(`nominatim ${res2.status}`);
          const arr = await res2.json();
          features = arr.map((r: any) => ({
            properties: {
              name: r.name || String(r.display_name).split(",")[0],
              county: r.address?.county || r.address?.state_district,
              state: r.address?.state,
              country: r.address?.country,
            },
            geometry: {
              coordinates: [parseFloat(r.lon), parseFloat(r.lat)],
            },
          }));
        }
        const seen = new Set<string>();
        const list: Suggestion[] = features
          .map((f: any) => {
            const p = f.properties || {};
            const parts = [p.name, p.county || p.district, p.state, p.country]
              .filter(Boolean)
              .filter(
                (x: string, i: number, a: string[]) => a.indexOf(x) === i,
              );
            return {
              label: parts.join(", "),
              main: p.name || parts[0],
              sub: parts.slice(1).join(", "),
              lat: f.geometry.coordinates[1],
              lon: f.geometry.coordinates[0],
            };
          })
          .filter((x: Suggestion) => {
            if (!x.label || seen.has(x.label)) return false;
            seen.add(x.label);
            return true;
          });
        if (mountedRef.current) setSuggestions(list);
      } catch (e: any) {
        if (e?.name !== "AbortError" && mountedRef.current) setSuggestions([]);
      } finally {
        if (mountedRef.current) setSuggLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [place, showSugg]);

  const pickSuggestion = (sg: Suggestion) => {
    selectedRef.current = sg;
    setPlace(sg.label);
    setShowSugg(false);
    setSuggestions([]);
    setSelectedLat(sg.lat);
    setSelectedLon(sg.lon);
    setUseCoords(false);
    setLatInput(sg.lat.toFixed(4));
    setLonInput(sg.lon.toFixed(4));
    syncLocation(sg.lat, sg.lon, true);
  };

  const handleLatChange = (v: string) => {
    const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      setLatInput(m[1]);
      setLonInput(m[2]);
      const lat = parseFloat(m[1]);
      const lon = parseFloat(m[2]);
      if (
        isFinite(lat) &&
        isFinite(lon) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lon) <= 180
      ) {
        setSelectedLat(lat);
        setSelectedLon(lon);
        syncLocation(lat, lon);
      }
      return;
    }
    setLatInput(v);
    const lat = parseFloat(v);
    if (isFinite(lat) && Math.abs(lat) <= 90) {
      setSelectedLat(lat);
      if (selectedLon !== null) syncLocation(lat, selectedLon);
    } else {
      setSelectedLat(null);
    }
  };

  const handleLonChange = (v: string) => {
    setLonInput(v);
    const lon = parseFloat(v);
    if (isFinite(lon) && Math.abs(lon) <= 180) {
      setSelectedLon(lon);
      if (selectedLat !== null) syncLocation(selectedLat, lon);
    } else {
      setSelectedLon(null);
    }
  };

  const onPickerChange = (e: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") setPickerMode(null);
    if (e.type === "dismissed" || !selected) return;
    if (pickerMode === "date") setSimDate(selected);
    else if (pickerMode === "start") setStartTime(selected);
    else if (pickerMode === "end") setEndTime(selected);
  };

  // Writes the step's angles to Firebase ONLY if they are within 0°–180°.
  // The UI/graph/result are always updated regardless, so the simulation
  // and report still work for >180° steps.
  const updateHardwareAndUI = async (
    steps: SimulationDay[],
    results: SunResult[],
    index: number,
  ) => {
    const step = steps[index];
    const sendable = isStepSendable(step);

    if (sendable) {
      setIsWritingDb(true);
      setGraphicPending(true); // cleared by ArcGraph's onRendered

      try {
        await set(ref(db, "motor/current"), {
          arcAngle: parseFloat(step.arcAngle),
          carriageAngle: parseFloat(step.carriageAngle),
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        console.warn("Failed to write DB", e);
      }
    } else {
      // Out of 0°–180°: skip the DB write entirely, but still refresh the UI.
      setGraphicPending(true);
    }

    if (!mountedRef.current) return sendable;
    setCurrentResult(results[index]);
    setCurrentIndex(index);
    setIsWritingDb(false);
    return sendable;
  };

  // Worst-case arc offset from centre (90°) among all steps.
  const maxArcOffset = (steps: SimulationDay[]) =>
    steps.reduce((max, d) => {
      const off = Math.abs(parseFloat(d.arcAngle) - 90);
      return off > max ? off : max;
    }, 0);

  // Worst-case arc angle (the step furthest from 90°) — shown in the popup.
  const worstArcAngle = (steps: SimulationDay[]) =>
    steps.reduce((worst, d) => {
      const cur = parseFloat(d.arcAngle);
      return Math.abs(cur - 90) > Math.abs(worst - 90) ? cur : worst;
    }, 90);

  // Stored between the warning and the confirm so we don't recompute.
  const pendingStart = useRef<{
    steps: SimulationDay[];
    results: SunResult[];
  } | null>(null);

  const finishStart = async (steps: SimulationDay[], results: SunResult[]) => {
    try {
      // Find the first step that is actually within 0°–180° so the
      // simulation starts from a sendable point instead of an invalid one.
      const firstIdx = firstSendableIndex(steps);

      // Stage 3: send the first valid step to the machine (80 → 100%)
      await animateFillTo(85, 150);
      if (firstIdx >= 0) {
        await updateHardwareAndUI(steps, results, firstIdx);
      } else {
        // No step is sendable: don't write to DB at all, but still enter
        // simulation mode so the user can review & generate the report.
        setGraphicPending(true);
        setCurrentResult(results[0]);
        setCurrentIndex(0);
        Alert.alert(
          "Angle Out of Range",
          `No step is within 0°–${SEND_MAX_DEG}°. The database was not updated. The report can still be generated.`,
        );
      }
      await animateFillTo(100, 200);
      await sleep(250); // let the user see the full bar

      if (!mountedRef.current) return;

      // Stop/clear the fill animation BEFORE switching to Simulation Mode
      // so no frame callback fires during the mode switch.
      resetFill();

      setSimSteps(steps);
      setSimResults(results);
      setIsSimulating(true);
    } catch (err: any) {
      setGraphicPending(false);
      if (mountedRef.current) {
        Alert.alert(
          "Error",
          `Could not start simulation: ${err?.message || "unknown error"}`,
        );
      }
    } finally {
      if (mountedRef.current) setStarting(false);
      resetFill();
    }
  };

  const startSimulation = async () => {
    if (starting) return;

    if (selectedLat === null || selectedLon === null) {
      Alert.alert(
        "Location Required",
        "Please select a place or enter valid latitude and longitude.",
      );
      return;
    }

    const interval = parseInt(intervalStr, 10);
    if (!interval || interval <= 0) {
      Alert.alert("Invalid Interval", "Enter minutes greater than 0.");
      return;
    }
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    if (e < s) {
      Alert.alert("Invalid Time", "End time must be after start time.");
      return;
    }
    const count = Math.floor((e - s) / interval) + 1;
    if (count > MAX_SIM_STEPS) {
      Alert.alert(
        "Limit Exceeded",
        `${count} calculations needed. Maximum is ${MAX_SIM_STEPS}. Increase the interval.`,
      );
      return;
    }

    resetFill();
    setStarting(true);
    await new Promise((r) => setTimeout(r, 0));

    try {
      // Stage 1: validation done, now time zone (0 → 20%)
      animateFillTo(8, 150);

      let tz = selectedTz;
      if (!tz) {
        tz = await getTimezone(selectedLat, selectedLon);
        if (!tz) {
          Alert.alert(
            "Timezone",
            "Couldn't detect the time zone for this place. Check your internet.",
          );
          return; // finally{} clears `starting`
        }
        setSelectedTz(tz);
      }
      await animateFillTo(20, 200);

      const placeName =
        place.trim() || `${selectedLat.toFixed(4)}, ${selectedLon.toFixed(4)}`;
      const day = startOfDay(simDate);
      const dateStr = fmtDate(day);

      const steps: SimulationDay[] = [];
      const results: SunResult[] = [];

      // Stage 2: calculate every time step (20 → 80%)
      let done = 0;
      for (let m = s; m <= e; m += interval) {
        const t = atTime(Math.floor(m / 60), m % 60);
        const res = computeSunResult(
          day,
          t,
          selectedLat,
          selectedLon,
          tz,
          placeName,
        );
        results.push(res);
        steps.push({
          dateStr,
          timeStr: fmtTime(t),
          lat: res.lat,
          lon: res.lon,
          altitude: res.altitude,
          azimuth: res.azimuth,
          arcAngle: res.arcAngle,
          carriageAngle: res.carriageAngle,
        });
        done++;
        // small pause so the fill visibly moves for each step
        await animateFillTo(20 + (done / count) * 60, 60);
      }

      // Stage 2.5: if ANY step's arc goes more than 45° from centre,
      // show the DegreeWarning once and wait for the user to proceed.
      if (maxArcOffset(steps) > 45) {
        pendingStart.current = { steps, results };
        await animateFillTo(80, 150);
        resetFill();
        if (mountedRef.current) setStarting(false);
        setDegreeWarn(true);
        return;
      }

      // No warning needed — finish immediately.
      await finishStart(steps, results);
    } catch (err: any) {
      setGraphicPending(false);
      if (mountedRef.current) {
        Alert.alert(
          "Error",
          `Could not start simulation: ${err?.message || "unknown error"}`,
        );
        setStarting(false);
      }
      resetFill();
    }
  };

  // Called from DegreeWarning's "Area is clear, proceed"
  const confirmDegreeStart = async () => {
    setDegreeWarn(false);
    const pending = pendingStart.current;
    pendingStart.current = null;
    if (!pending) return;

    setStarting(true);
    await new Promise((r) => setTimeout(r, 0));
    resetFill();
    await finishStart(pending.steps, pending.results);
  };

  // Called from DegreeWarning's Cancel
  const cancelDegreeStart = () => {
    setDegreeWarn(false);
    pendingStart.current = null;
  };

  const handleNext = () => {
    if (navBusy || currentIndex >= simSteps.length - 1) return;
    setActiveAction("next");
    updateHardwareAndUI(simSteps, simResults, currentIndex + 1);
  };
  const handlePrev = () => {
    if (navBusy || currentIndex <= 0) return;
    setActiveAction("prev");
    updateHardwareAndUI(simSteps, simResults, currentIndex - 1);
  };

  const stopSimulation = async () => {
    if (navBusy || stopping || pdfBusy) return;
    setStopping(true);
    try {
      await set(ref(db, "motor/current"), {
        arcAngle: "HOME",
        carriageAngle: "HOME",
        timestamp: new Date().toISOString(),
      });
    } catch (e) {
      Alert.alert("Error", "Could not send the machine to HOME.");
    }
    if (mountedRef.current) setStopping(false);

    if (authDetails?.role === "student") {
      setStudentName("");
      setStudentUsn("");
      setShowStudentModal(true);
    } else {
      executePDF(simSteps);
    }
  };

  const executePDF = async (
    steps: SimulationDay[],
    name?: string,
    usn?: string,
  ) => {
    setPdfBusy(true);
    try {
      await generateTimeSimPDF(steps, { ...authDetails!, name, usn });
    } catch (e) {
      if (mountedRef.current) {
        setPdfBusy(false);
        Alert.alert("Error", "Could not generate the PDF. Please try again.");
      }
      return;
    }
    if (!mountedRef.current) return;
    setPdfBusy(false);
    setIsSimulating(false);
    setSimSteps([]);
    setSimResults([]);
    setCurrentIndex(0);
    setCurrentResult(null);
  };

  const submitStudentInfo = () => {
    if (!studentName.trim() || !studentUsn.trim()) {
      Alert.alert("Required", "Please enter your Name and USN.");
      return;
    }
    const name = studentName.trim();
    const usn = studentUsn.trim();
    setShowStudentModal(false);
    setStudentName("");
    setStudentUsn("");
    executePDF(simSteps, name, usn);
  };

  const cancelStudentInfo = () => {
    setShowStudentModal(false);
    setStudentName("");
    setStudentUsn("");
  };

  const resetMachine = async () => {
    if (isResetting || starting) return;
    if (!isOnline) {
      Alert.alert(
        "Device Offline",
        "Reset is available when the device is online.",
      );
      return;
    }
    setIsResetting(true);
    try {
      const timestamp = new Date().toISOString();
      await update(ref(db), {
        Emergency: { stop: false, timestamp },
        "motor/current": {
          arcAngle: "HOME",
          carriageAngle: "HOME",
          timestamp,
        },
      });
      Alert.alert("Reset", "Machine has been sent to HOME.");
    } catch (e) {
      Alert.alert("Error", "Failed to reset machine.");
    }
    if (mountedRef.current) setIsResetting(false);
  };

  const openGoogleMaps = async () => {
    let url = "https://www.google.com/maps";
    if (selectedLat !== null && selectedLon !== null) {
      url = `https://www.google.com/maps/search/?api=1&query=${selectedLat},${selectedLon}`;
    } else if (place.trim()) {
      url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Error", "Could not open Google Maps.");
    }
  };

  // ── UI: Active Simulation Mode ──
  if (isSimulating && simSteps.length > 0) {
    const step = simSteps[currentIndex];
    const prevDisabled = currentIndex === 0 || navBusy || stopping || pdfBusy;
    const nextDisabled =
      currentIndex === simSteps.length - 1 || navBusy || stopping || pdfBusy;
    const isLast = currentIndex === simSteps.length - 1;
    const stopDisabled = !isLast || navBusy || stopping || pdfBusy;

    const currentSendable = isResultSendable(currentResult);

    return (
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.headerTitle}>Time Simulation</Text>
          <Text style={styles.headerSub}>
            Step {currentIndex + 1} of {simSteps.length}
          </Text>

          <View style={styles.summaryBlock}>
            <Text style={styles.summaryRow}>
              <Text style={styles.key}>Date:</Text> {step.dateStr}
            </Text>
            <Text style={styles.summaryRow}>
              <Text style={styles.key}>Time:</Text> {step.timeStr}
            </Text>
            <Text style={styles.summaryRow}>
              <Text style={styles.key}>Interval:</Text> {intervalStr} min
            </Text>
            <Text style={styles.summaryRow}>
              <Text style={styles.key}>Location:</Text> {step.lat}°, {step.lon}°
            </Text>
            {!!currentResult?.tz && (
              <Text style={styles.summaryRow}>
                <Text style={styles.key}>Time zone:</Text> {currentResult.tz}
              </Text>
            )}
          </View>

          <ArcGraph
            result={currentResult}
            onRendered={() => setGraphicPending(false)}
          />

          {navBusy && (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color={GOLD_DARK} />
              <Text style={styles.statusText}>
                {isWritingDb ? "Sending to machine…" : "Updating graphic…"}
              </Text>
            </View>
          )}

          {!currentSendable && currentResult && (
            <View style={locStyles.warn}>
              <Text style={locStyles.warnText}>
                Motor angle is outside 0°–{SEND_MAX_DEG}°. This step was NOT
                sent to the machine. The report is still available.
              </Text>
            </View>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.navBtn, prevDisabled && styles.disabled]}
              onPress={handlePrev}
              disabled={prevDisabled}
            >
              {navBusy && activeAction === "prev" ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <ChevronLeft size={20} color="#fff" />
              )}
              <Text style={styles.navBtnText}>Prev</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.navBtn, nextDisabled && styles.disabled]}
              onPress={handleNext}
              disabled={nextDisabled}
            >
              <Text style={styles.navBtnText}>Next</Text>
              {navBusy && activeAction === "next" ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <ChevronRight size={20} color="#fff" />
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.stopBtn, stopDisabled && styles.disabled]}
            onPress={stopSimulation}
            disabled={stopDisabled}
          >
            {stopping || pdfBusy ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Square size={16} color="#fff" />
            )}
            <Text style={styles.stopBtnText}>
              {stopping
                ? "Sending to HOME…"
                : pdfBusy
                  ? "Generating PDF…"
                  : "End & Save PDF"}
            </Text>
          </TouchableOpacity>
          {!isLast && (
            <Text style={styles.lockHint}>
              Reach the last step ({simSteps.length}) to end and save the PDF.
            </Text>
          )}
        </View>

        {currentResult && (
          <View style={locStyles.card}>
            <View style={locStyles.cardAccent} />
            <View style={locStyles.placeRow}>
              <View style={locStyles.placeBadge}>
                <MapPin size={16} color={GOLD} />
              </View>
              <Text style={locStyles.placeText} numberOfLines={2}>
                {currentResult.place}
              </Text>
            </View>
            <View style={locStyles.metaRow}>
              <Text style={locStyles.metaText}>
                Lat:{" "}
                <Text style={locStyles.metaBold}>{currentResult.lat}°</Text>
              </Text>
              <Text style={locStyles.metaText}>
                Lon:{" "}
                <Text style={locStyles.metaBold}>{currentResult.lon}°</Text>
              </Text>
              <Text style={locStyles.metaText}>
                TZ: <Text style={locStyles.metaBold}>{currentResult.tz}</Text>
              </Text>
              <Text style={locStyles.metaText}>
                UTC:{" "}
                <Text style={locStyles.metaBold}>
                  {currentResult.utcISO.split("T")[1].slice(0, 5)}
                </Text>
              </Text>
            </View>

            {parseFloat(currentResult.altitude) <= 0 && (
              <View style={locStyles.warn}>
                <Moon size={16} color="#92400e" />
                <Text style={locStyles.warnText}>
                  Sun is below the horizon.
                </Text>
              </View>
            )}

            <View style={locStyles.grid}>
              {renderTile(
                <Compass size={16} color="#2563eb" />,
                "Azimuth",
                `${currentResult.azimuth}°`,
                compassDir(parseFloat(currentResult.azimuth)),
              )}
              {renderTile(
                <ChevronDown size={16} color="#0ea5e9" />,
                "Altitude",
                `${currentResult.altitude}°`,
                currentResult.isAboveHorizon
                  ? "Above horizon"
                  : "Below horizon",
              )}
              {renderTile(
                <Target size={16} color="#64748b" />,
                "Zenith Angle",
                `${currentResult.zenith}°`,
                "90° − alt",
              )}
              {renderTile(
                <Sunrise size={16} color="#f59e0b" />,
                "Sunrise",
                currentResult.sunrise,
              )}
              {renderTile(
                <RefreshCw size={16} color="#8b5cf6" />,
                "Arc Angle",
                `${currentResult.arcAngle}°`,
                "Motor 1",
              )}
              {renderTile(
                <Settings size={16} color="#ec4899" />,
                "Carriage Angle",
                `${currentResult.carriageAngle}°`,
                "Motor 2",
              )}
              {renderTile(
                <Sunset size={16} color="#ea580c" />,
                "Sunset",
                currentResult.sunset,
              )}
              {renderTile(
                <Settings size={16} color="#64748b" />,
                "Motor Steps",
                `${Math.round(parseFloat(currentResult.arcAngle) * STEPS_PER_DEG)} / ${Math.round(parseFloat(currentResult.carriageAngle) * STEPS_PER_DEG)}`,
                "Arc / Carriage",
              )}
            </View>
          </View>
        )}

        {/* Student Modal */}
        <Modal visible={showStudentModal} transparent animationType="fade">
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.modalOverlay}
          >
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Student Details</Text>
              <Text style={styles.modalSub}>
                Please enter your details to include in the generated report.
              </Text>

              <Text style={styles.inputLabel}>Name *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Enter your name"
                placeholderTextColor="#000"
                value={studentName}
                onChangeText={setStudentName}
                maxLength={20}
              />

              <Text style={styles.inputLabel}>USN / Reg No *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Enter USN / Reg No"
                placeholderTextColor="#000"
                value={studentUsn}
                onChangeText={setStudentUsn}
                maxLength={20}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={cancelStudentInfo}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalSubmit}
                  onPress={submitStudentInfo}
                >
                  <Text style={styles.modalSubmitText}>Generate PDF</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Degree Warning Popup (safety net) */}
        <DegreeWarning
          visible={degreeWarn}
          arcAngle={worstArcAngle(simSteps)}
          onCancel={cancelDegreeStart}
          onConfirm={confirmDegreeStart}
        />
      </ScrollView>
    );
  }

  // ── UI: Setup Mode ──
  const startDisabled =
    selectedLat === null ||
    selectedLon === null ||
    !isOnline ||
    starting ||
    isResetting ||
    plannedSteps === 0;

  // Dim the button only when it is disabled for a reason OTHER than loading,
  // so the fill animation stays bright while calculating.
  const startDimmed = startDisabled && !starting;

  const fillWidth = fillAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
    extrapolate: "clamp",
  });

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.page}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: 16 + keyboardHeight },
      ]}
      keyboardShouldPersistTaps="always"
    >
      <View style={styles.card}>
        {/* Device Status */}
        <View style={styles.deviceRow}>
          <Text style={styles.deviceLabel}>Device Status</Text>
          {deviceLoading ? (
            <ActivityIndicator size="small" color={GOLD} />
          ) : (
            <View
              style={[
                styles.devicePill,
                {
                  backgroundColor: isOnline
                    ? "rgba(16,185,129,0.15)"
                    : "rgba(239,68,68,0.15)",
                  borderColor: isOnline ? "#34d399" : "#f87171",
                },
              ]}
            >
              <View
                style={[
                  styles.deviceDot,
                  { backgroundColor: isOnline ? "#10b981" : "#ef4444" },
                ]}
              />
              <Text
                style={[
                  styles.devicePillText,
                  { color: isOnline ? "#065f46" : "#991b1b" },
                ]}
              >
                {isOnline ? "Online" : "Offline"}
              </Text>
            </View>
          )}
        </View>
        {!deviceLoading && !isOnline && (
          <View style={styles.offlineHint}>
            <Text style={styles.offlineHintText}>
              Device is offline. Simulation is disabled.
            </Text>
          </View>
        )}

        {/* Location Toggle */}
        <View style={styles.segmentedControl}>
          <TouchableOpacity
            style={[styles.segmentBtn, !useCoords && styles.segmentBtnActive]}
            onPress={() => setUseCoords(false)}
          >
            <MapPin size={14} color={!useCoords ? GOLD : MUTED} />
            <Text
              style={[
                styles.segmentText,
                !useCoords && styles.segmentTextActive,
              ]}
            >
              Place name
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, useCoords && styles.segmentBtnActive]}
            onPress={() => setUseCoords(true)}
          >
            <Crosshair size={14} color={useCoords ? GOLD : MUTED} />
            <Text
              style={[
                styles.segmentText,
                useCoords && styles.segmentTextActive,
              ]}
            >
              Lat & Long
            </Text>
          </TouchableOpacity>
        </View>

        {/* Place Input */}
        {!useCoords && (
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Place</Text>
            <View style={styles.inputWrapper}>
              <MapPin size={16} color={GOLD_DARK} style={{ marginRight: 8 }} />
              <TextInput
                style={styles.inputInner}
                placeholder="e.g. Dharwad, Karnataka"
                placeholderTextColor="#94a3b8"
                value={place}
                onChangeText={(t) => {
                  selectedRef.current = null;
                  setPlace(t);
                  setShowSugg(true);
                  setSelectedLat(null);
                  setSelectedLon(null);
                  setSelectedTz(null);
                }}
                onFocus={() => {
                  if (place.trim()) setShowSugg(true);
                }}
              />
              {suggLoading && (
                <ActivityIndicator size="small" color={GOLD_DARK} />
              )}
            </View>

            {showSugg && suggestions.length > 0 && (
              <View style={styles.suggBox}>
                {suggestions.map((sg, i) => (
                  <TouchableOpacity
                    key={`${sg.label}-${i}`}
                    style={styles.suggItem}
                    onPress={() => pickSuggestion(sg)}
                  >
                    <MapPin size={14} color={GOLD_DARK} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.suggMain} numberOfLines={1}>
                        {sg.main}
                      </Text>
                      {!!sg.sub && (
                        <Text style={styles.suggSub} numberOfLines={1}>
                          {sg.sub}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Lat/Long Input */}
        {useCoords && (
          <View style={styles.row}>
            <View style={[styles.inputGroup, { flex: 1, marginRight: 6 }]}>
              <Text style={styles.label}>Latitude</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.inputInner}
                  placeholder="e.g. 15.4589"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numbers-and-punctuation"
                  value={latInput}
                  onChangeText={handleLatChange}
                />
              </View>
            </View>
            <View style={[styles.inputGroup, { flex: 1, marginLeft: 6 }]}>
              <Text style={styles.label}>Longitude</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.inputInner}
                  placeholder="e.g. 75.0078"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numbers-and-punctuation"
                  value={lonInput}
                  onChangeText={handleLonChange}
                />
              </View>
            </View>
          </View>
        )}

        <TouchableOpacity style={styles.mapsBtn} onPress={openGoogleMaps}>
          <ExternalLink size={16} color={NAVY} />
          <Text style={styles.mapsBtnText}>Open Google Maps</Text>
        </TouchableOpacity>

        {!!selectedTz && (
          <Text style={styles.tzHint}>Local time zone · {selectedTz}</Text>
        )}

        <Text style={styles.label}>Date</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setPickerMode("date")}
        >
          <Calendar size={16} color={GOLD_DARK} />
          <Text style={styles.inputText}>{fmtDate(simDate)}</Text>
        </TouchableOpacity>

        <Text style={styles.label}>Start Time</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setPickerMode("start")}
        >
          <Clock size={16} color={GOLD_DARK} />
          <Text style={styles.inputText}>{fmtTime(startTime)}</Text>
        </TouchableOpacity>

        <Text style={styles.label}>End Time</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setPickerMode("end")}
        >
          <Clock size={16} color={GOLD_DARK} />
          <Text style={styles.inputText}>{fmtTime(endTime)}</Text>
        </TouchableOpacity>

        <View
          onLayout={(e) => {
            intervalY.current = e.nativeEvent.layout.y;
          }}
        >
          <Text style={styles.label}>Interval (minutes)</Text>
          <View style={[styles.input, { marginBottom: 6 }]}>
            <Timer size={16} color={GOLD_DARK} />
            <TextInput
              style={styles.intervalInput}
              value={intervalStr}
              onChangeText={(t) => setIntervalStr(t.replace(/[^0-9]/g, ""))}
              onFocus={() => setIntervalFocused(true)}
              onBlur={() => setIntervalFocused(false)}
              keyboardType="number-pad"
              placeholder="e.g. 60"
              placeholderTextColor="#94a3b8"
              maxLength={4}
            />
          </View>
          <Text style={styles.stepsHint}>
            {plannedSteps > 0
              ? `${plannedSteps} calculation${plannedSteps > 1 ? "s" : ""} will be made`
              : "Check start time, end time and interval"}
            {plannedSteps > MAX_SIM_STEPS ? ` (max ${MAX_SIM_STEPS})` : ""}
          </Text>
        </View>

        {pickerMode && (
          <DateTimePicker
            value={
              pickerMode === "date"
                ? simDate
                : pickerMode === "start"
                  ? startTime
                  : endTime
            }
            mode={pickerMode === "date" ? "date" : "time"}
            onChange={onPickerChange}
          />
        )}

        {/* Start button with percentage colour-fill loading */}
        <TouchableOpacity
          style={[
            styles.startBtn,
            starting && styles.startBtnLoading,
            startDimmed && styles.disabled,
          ]}
          onPress={startSimulation}
          disabled={startDisabled}
          activeOpacity={0.85}
        >
          {starting && (
            <Animated.View
              pointerEvents="none"
              style={[styles.startFill, { width: fillWidth }]}
            />
          )}
          {starting ? (
            <Play size={18} color={NAVY} />
          ) : (
            <Play size={18} color={startDimmed ? MUTED : NAVY} />
          )}
          <Text style={[styles.startBtnText, startDimmed && { color: MUTED }]}>
            {starting ? `Starting… ${fillPct}%` : "Start Simulation"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.resetBtn,
            (isResetting || starting) && styles.disabled,
          ]}
          onPress={resetMachine}
          disabled={isResetting || starting}
        >
          {isResetting ? (
            <ActivityIndicator size="small" color={NAVY} />
          ) : (
            <RotateCcw size={16} color={NAVY} />
          )}
          <Text style={styles.resetBtnText}>
            {isResetting ? "Resetting..." : "Reset Machine"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Degree Warning Popup */}
      <DegreeWarning
        visible={degreeWarn}
        arcAngle={
          pendingStart.current ? worstArcAngle(pendingStart.current.steps) : 90
        }
        onCancel={cancelDegreeStart}
        onConfirm={confirmDegreeStart}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BG },
  content: { padding: 16 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: MUTED,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  input: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    height: 48,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  inputText: { fontSize: 15, color: NAVY, fontWeight: "600" },
  intervalInput: {
    flex: 1,
    fontSize: 15,
    color: NAVY,
    fontWeight: "600",
    height: "100%",
  },
  stepsHint: {
    fontSize: 12,
    color: MUTED,
    fontWeight: "600",
    marginBottom: 16,
  },
  startBtn: {
    backgroundColor: GOLD,
    height: 52,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 10,
    overflow: "hidden", // clips the fill to the rounded corners
  },
  // While loading: pale gold track, the solid GOLD fill grows over it
  startBtnLoading: { backgroundColor: "#f9e3ad" },
  startFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: GOLD,
  },
  startBtnText: { fontSize: 16, fontWeight: "800", color: NAVY },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: NAVY,
    textAlign: "center",
  },
  headerSub: {
    fontSize: 14,
    color: MUTED,
    textAlign: "center",
    marginBottom: 16,
  },
  summaryBlock: {
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
  },
  summaryRow: { fontSize: 15, color: NAVY, marginBottom: 4 },
  key: { fontWeight: "700", color: GOLD_DARK },
  btnRow: { flexDirection: "row", gap: 12, marginTop: 16 },
  navBtn: {
    flex: 1,
    backgroundColor: NAVY,
    height: 48,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  navBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  stopBtn: {
    backgroundColor: "#dc2626",
    height: 48,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  stopBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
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
  modalTitle: { fontSize: 18, fontWeight: "800", color: NAVY, marginBottom: 6 },
  modalSub: { fontSize: 13, color: MUTED, marginBottom: 16 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: NAVY, marginBottom: 6 },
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
  modalCancelText: { color: MUTED, fontSize: 14, fontWeight: "600" },
  modalSubmit: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: GOLD,
  },
  modalSubmitText: { color: NAVY, fontSize: 14, fontWeight: "800" },

  row: { flexDirection: "row" },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#f1f4f9",
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 9,
    gap: 6,
  },
  segmentBtnActive: { backgroundColor: NAVY },
  segmentText: { fontSize: 13, fontWeight: "600", color: MUTED },
  segmentTextActive: { color: GOLD },

  inputGroup: { marginBottom: 12 },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
  },
  inputInner: { flex: 1, fontSize: 15, color: INK, height: "100%" },
  suggBox: {
    marginTop: 6,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    overflow: "hidden",
  },
  suggItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  suggMain: { fontSize: 14, fontWeight: "600", color: INK },
  suggSub: { fontSize: 11, color: MUTED },

  mapsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: NAVY,
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 6,
  },
  mapsBtnText: { color: NAVY, fontSize: 14, fontWeight: "700" },
  tzHint: { fontSize: 12, color: MUTED, marginBottom: 16, textAlign: "center" },

  deviceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  deviceLabel: { fontSize: 13, fontWeight: "700", color: MUTED },
  devicePill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  deviceDot: { width: 8, height: 8, borderRadius: 4 },
  devicePillText: { fontSize: 12, fontWeight: "700" },
  offlineHint: {
    backgroundColor: "#fef2f2",
    padding: 10,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: "center",
  },
  offlineHintText: { fontSize: 12, color: DANGER, fontWeight: "600" },

  resetBtn: {
    backgroundColor: "#e2e8f0",
    height: 48,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  resetBtnText: { color: NAVY, fontSize: 14, fontWeight: "700" },

  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  statusText: { fontSize: 12, fontWeight: "700", color: MUTED },
  lockHint: {
    fontSize: 12,
    color: MUTED,
    textAlign: "center",
    marginTop: 8,
  },
});