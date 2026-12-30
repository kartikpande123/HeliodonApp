import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { onValue, ref, set, update } from "firebase/database";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  MapPin,
  Moon,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Send,
  Settings,
  Sun,
  Sunrise,
  Sunset,
  Target,
  X,
  XCircle,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Svg, {
  Circle,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { db } from "../db/firebase"; // Adjust path if necessary
import ArcGraph, { SunResult } from "./ArcGraph";
import DegreeWarning from "./DegreeWarning";
import {
  DANGER,
  GOLD,
  GOLD_DARK,
  MUTED,
  NAVY,
  styles,
} from "./LocationAndTimeStyles";
import SingleReport from "./singleReport";

// ─── Constants ───────────────────────────────────────────────────────────────
const PHOTON = "https://photon.komoot.io/api/";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REV = "https://nominatim.openstreetmap.org/reverse";
const TIMEAPI = "https://timeapi.io/api/TimeZone/coordinate";
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const HEADERS = {
  Accept: "application/json",
  "User-Agent": "SunEmulationApp/1.0 (akswdev)",
};

const STEPS_PER_DEG = 100;

// Hard limit for motor angles written to the database (0°–180° only).
const SEND_MAX_DEG = 180;

// 180° warning auto-dismiss time (exactly 10 seconds)
const DEGREE_WARN_DISMISS_MS = 10000;

// Send-status message timing
const STATUS_FADE_IN_MS = 300;
const STATUS_VISIBLE_MS = 5000;
const STATUS_FADE_OUT_MS = 500;

// 180° blocked-send error pill auto-dismiss (exactly 10 seconds)
const STATUS_ERROR_VISIBLE_MS = 10000;

// Day-length chart
const ROWS = 144; // 10-minute rows
const CH_HEIGHT = 260;
const M = { left: 24, right: 6, top: 6, bottom: 18 };
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
// index = 0 night, 1 astronomical, 2 nautical, 3 civil, 4 day
const BAND_COLORS = ["#04112b", "#0b3a73", "#2a6cb0", "#6ea6e0", "#b7d4ff"];
const bandOf = (altDeg: number) =>
  altDeg > -0.833
    ? 4
    : altDeg > -6
      ? 3
      : altDeg > -12
        ? 2
        : altDeg > -18
          ? 1
          : 0;

// ─── Helpers ─────────────────────────────────────────────────────────────────
const pad2 = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) =>
  `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
const fmtTime = (t: Date) => {
  const h = t.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad2(t.getMinutes())} ${h >= 12 ? "PM" : "AM"}`;
};
const fmtHM = (mins: number) =>
  `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ─── Sun position / sunrise-sunset (same algorithm as suncalc 1.x, always radians) ───
const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toJulian = (d: Date) => d.valueOf() / DAY_MS - 0.5 + J1970;
const fromJulian = (j: number) => new Date((j + 0.5 - J1970) * DAY_MS);
const toDays = (d: Date) => toJulian(d) - J2000;

const rightAscension = (l: number, b: number) =>
  Math.atan2(
    Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
    Math.cos(l),
  );
const declination = (l: number, b: number) =>
  Math.asin(
    Math.sin(b) * Math.cos(OBLIQUITY) +
      Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l),
  );
const solarMeanAnomaly = (d: number) => RAD * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (M: number) => {
  const C =
    RAD *
    (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const P = RAD * 102.9372;
  return M + C + P + Math.PI;
};

// azimuth is measured from SOUTH (like suncalc), both values in radians
function getSunPosition(date: Date, lat: number, lng: number) {
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toDays(date);
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  const dec = declination(L, 0);
  const ra = rightAscension(L, 0);
  const H = RAD * (280.16 + 360.9856235 * d) - lw - ra;
  return {
    azimuth: Math.atan2(
      Math.sin(H),
      Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi),
    ),
    altitude: Math.asin(
      Math.sin(phi) * Math.sin(dec) +
        Math.cos(phi) * Math.cos(dec) * Math.cos(H),
    ),
  };
}

function getSunTimes(date: Date, lat: number, lng: number) {
  const J0 = 0.0009;
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const d = toDays(date);
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + (0 + lw) / (2 * Math.PI) + n;
  const M = solarMeanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = declination(L, 0);
  const transit = (x: number) =>
    J2000 + x + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const Jnoon = transit(ds);

  const h0 = -0.833 * RAD;
  const w = Math.acos(
    (Math.sin(h0) - Math.sin(phi) * Math.sin(dec)) /
      (Math.cos(phi) * Math.cos(dec)),
  );
  const Jset = transit(J0 + (w + lw) / (2 * Math.PI) + n);
  const Jrise = Jnoon - (Jset - Jnoon);

  return { sunrise: fromJulian(Jrise), sunset: fromJulian(Jset) };
}

// Inverse kinematics: solar position → motor angles
function solarToMotorAngles(azimuthDeg: number, elevationDeg: number) {
  const A = (azimuthDeg * Math.PI) / 180;
  const h = (elevationDeg * Math.PI) / 180;

  const X = Math.cos(h) * Math.sin(A);
  const Y = Math.cos(h) * Math.cos(A);
  const Z = Math.sin(h);

  const carriage = (Math.acos(Math.max(-1, Math.min(1, X))) * 180) / Math.PI;

  let arc: number;
  if (Math.abs(Y) < 1e-10 && Math.abs(Z) < 1e-10) {
    arc = 90.0;
  } else {
    arc = 90 + (Math.atan2(-Y, Z) * 180) / Math.PI;
  }
  return { arc, carriage };
}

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

// Timezone helpers
const makeTzFmt = (tz: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

const tzParts = (fmt: Intl.DateTimeFormat, ms: number) => {
  const p: Record<string, string> = {};
  fmt.formatToParts(ms).forEach((x) => {
    p[x.type] = x.value;
  });
  return p;
};

// offset (ms) of the timezone from UTC at a given instant
const tzOffsetMs = (fmt: Intl.DateTimeFormat, ms: number) => {
  const p = tzParts(fmt, ms);
  return (
    Date.UTC(
      +p.year,
      +p.month - 1,
      +p.day,
      +p.hour % 24,
      +p.minute,
      +p.second,
    ) - ms
  );
};

// minutes since local midnight, in the given timezone
const localMinutesOfDay = (fmt: Intl.DateTimeFormat, d?: Date | null) => {
  if (!d || !isFinite(d.getTime())) return null;
  const p = tzParts(fmt, d.getTime());
  return (+p.hour % 24) * 60 + +p.minute;
};

// local wall-clock date + time at a location → real UTC instant
const localToUTC = (dateObj: Date, timeObj: Date, tz: string) => {
  const roughUTC = Date.UTC(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate(),
    timeObj.getHours(),
    timeObj.getMinutes(),
  );
  const parts = tzParts(makeTzFmt(tz), roughUTC);
  const tzMs = Date.UTC(
    +parts.year,
    +parts.month - 1,
    +parts.day,
    +parts.hour % 24,
    +parts.minute,
  );
  return new Date(roughUTC + (roughUTC - tzMs));
};

// Current wall-clock date/time AT the given timezone, returned as a Date whose
// local fields (getHours, getDate...) hold that place's time. The date/time
// state in this file is always used in exactly this "wall-clock" form.
const nowInZone = (tz: string) => {
  const p = tzParts(makeTzFmt(tz), Date.now());
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
};

type Suggestion = {
  label: string;
  main: string;
  sub: string;
  lat: number;
  lon: number;
};

type Geo = {
  query: string;
  lat: number;
  lon: number;
  tz: string;
  displayName: string;
};

type SendStatus = { type: "success" | "error"; msg: string };

// FIX: true when two resolved locations are the same physical place
const isSameLocation = (a: Geo | null, lat: number, lon: number, tz: string) =>
  !!a &&
  a.tz === tz &&
  Math.abs(a.lat - lat) < 1e-4 &&
  Math.abs(a.lon - lon) < 1e-4;

// ─── Small animated UI pieces ────────────────────────────────────────────────

// Fade + slide-up on mount
const Reveal = ({
  delay = 0,
  style,
  children,
}: {
  delay?: number;
  style?: any;
  children: React.ReactNode;
}) => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 480,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [16, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

// Subtle press-scale button
const PressScale = ({
  onPress,
  disabled,
  style,
  children,
}: {
  onPress?: () => void;
  disabled?: boolean;
  style?: any;
  children: React.ReactNode;
}) => {
  const s = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(s, {
      toValue: value,
      speed: 40,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => to(0.97)}
      onPressOut={() => to(1)}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

// Segmented control with a sliding navy thumb
type SegOption = {
  key: string;
  label: string;
  icon: (color: string) => React.ReactNode;
};
const Segmented = ({
  options,
  value,
  onChange,
}: {
  options: SegOption[];
  value: string;
  onChange: (k: string) => void;
}) => {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const idx = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const segW = w > 0 ? (w - 8) / options.length : 0;

  useEffect(() => {
    if (!segW) return;
    Animated.spring(x, {
      toValue: idx * segW,
      speed: 16,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  }, [idx, segW]);

  return (
    <View
      style={styles.segmentedControl}
      onLayout={(e) => setW(e.nativeEvent.layout.width - 2)}
    >
      {segW > 0 && (
        <Animated.View
          style={[
            styles.segmentThumb,
            { width: segW, transform: [{ translateX: x }] },
          ]}
        />
      )}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={styles.segmentBtn}
            activeOpacity={0.8}
            onPress={() => onChange(o.key)}
          >
            {o.icon(active ? GOLD : MUTED)}
            <Text
              numberOfLines={1}
              style={[styles.segmentText, active && styles.segmentTextActive]}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// Pulsing placeholder shown while a calculation is running
const SkeletonCard = () => {
  const p = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(p, {
          toValue: 0.45,
          duration: 800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View style={{ opacity: p }}>
      <View style={[styles.skelLine, { width: "55%", height: 16 }]} />
      <View style={[styles.skelLine, { width: "85%", marginTop: 10 }]} />
      <View style={styles.skelGrid}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={styles.skelTile} />
        ))}
      </View>
    </Animated.View>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
const LocationAndTime = () => {
  // ── Inputs ──
  const [useCoords, setUseCoords] = useState(false);
  const [timeMode, setTimeMode] = useState<"picker" | "chart">("picker");
  const [place, setPlace] = useState("");
  const [latInput, setLatInput] = useState("");
  const [lonInput, setLonInput] = useState("");
  const [date, setDate] = useState(new Date());
  const [time, setTime] = useState(new Date());
  const [picker, setPicker] = useState<"date" | "time" | null>(null);
  const [focused, setFocused] = useState<"place" | "lat" | "lon" | null>(null);

  // ── Calculation ──
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SunResult | null>(null);

  // ── Calculate button fill animation (0 - 100) ──
  const fillAnim = useRef(new Animated.Value(0)).current;
  const [fillPct, setFillPct] = useState(0);

  // ── Firebase ──
  const [sending, setSending] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [sendStatus, setSendStatus] = useState<SendStatus | null>(null);

  // ── Degree warning ──
  const [degreeWarn, setDegreeWarn] = useState(false);

  // ── 180° inline warning visibility (auto-dismiss + manual X) ──
  const [showResultWarn, setShowResultWarn] = useState(false);
  const resultWarnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearResultWarnTimer = () => {
    if (resultWarnTimer.current) {
      clearTimeout(resultWarnTimer.current);
      resultWarnTimer.current = null;
    }
  };

  const dismissResultWarn = () => {
    clearResultWarnTimer();
    setShowResultWarn(false);
  };

  const showResultWarnTemporarily = () => {
    clearResultWarnTimer();
    setShowResultWarn(true);
    resultWarnTimer.current = setTimeout(() => {
      setShowResultWarn(false);
      resultWarnTimer.current = null;
    }, DEGREE_WARN_DISMISS_MS);
  };

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      clearResultWarnTimer();
      statusAnim.current?.stop();
    };
  }, []);

  // ── Device status ──
  const [isOnline, setIsOnline] = useState(false);
  const [deviceLoading, setDeviceLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onValue(ref(db, "device/online"), (snapshot) => {
      setIsOnline(snapshot.val() === true);
      setDeviceLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const controlsDisabled = !isOnline;

  // Keep the percentage text in sync with the animated fill
  useEffect(() => {
    const id = fillAnim.addListener(({ value }) => {
      setFillPct(Math.round(value));
    });
    return () => fillAnim.removeListener(id);
  }, [fillAnim]);

  // Smoothly move the fill to a target percentage
  const animateFillTo = (to: number, duration = 220) =>
    new Promise<void>((resolve) => {
      Animated.timing(fillAnim, {
        toValue: to,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false, // width can't use the native driver
      }).start(() => resolve());
    });

  const resetFill = () => {
    fillAnim.stopAnimation();
    fillAnim.setValue(0);
    setFillPct(0);
  };

  // ── Send-status animation ──
  const statusOpacity = useRef(new Animated.Value(0)).current;
  const statusShift = useRef(new Animated.Value(8)).current;
  const statusAnim = useRef<Animated.CompositeAnimation | null>(null);
  const statusHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Resolved location ──
  const [geo, setGeo] = useState<Geo | null>(null);
  // FIX: ref that is always current, so async code never reads a stale `geo`
  const geoRef = useRef<Geo | null>(null);
  const applyGeo = (g: Geo) => {
    geoRef.current = g;
    setGeo(g);
  };
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");

  // ── Autocomplete ──
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSugg, setShowSugg] = useState(false);
  const [suggLoading, setSuggLoading] = useState(false);
  const [suggMsg, setSuggMsg] = useState("");
  const selectedRef = useRef<Suggestion | null>(null);

  const currentQuery = useCoords
    ? `coords:${parseFloat(latInput)},${parseFloat(lonInput)}`
    : place.trim();

  // ─── Send-status helpers ───────────────────────────────────────────────────
  const clearStatusTimer = () => {
    if (statusHideTimer.current) {
      clearTimeout(statusHideTimer.current);
      statusHideTimer.current = null;
    }
  };

  const clearStatus = () => {
    clearStatusTimer();
    statusAnim.current?.stop();
    statusAnim.current = null;
    statusOpacity.setValue(0);
    statusShift.setValue(8);
    setSendStatus(null);
  };

  // visibleMs: how long the pill stays before auto-fading (when autoHide = true)
  const showStatus = (
    status: SendStatus,
    autoHide: boolean,
    visibleMs: number = STATUS_VISIBLE_MS,
  ) => {
    clearStatusTimer();
    statusAnim.current?.stop();
    statusOpacity.setValue(0);
    statusShift.setValue(8);
    setSendStatus(status);

    const fadeIn = Animated.parallel([
      Animated.timing(statusOpacity, {
        toValue: 1,
        duration: STATUS_FADE_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(statusShift, {
        toValue: 0,
        duration: STATUS_FADE_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const anim = autoHide
      ? Animated.sequence([
          fadeIn,
          Animated.delay(visibleMs),
          Animated.timing(statusOpacity, {
            toValue: 0,
            duration: STATUS_FADE_OUT_MS,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      : fadeIn;

    statusAnim.current = anim;
    anim.start(({ finished }) => {
      if (finished && autoHide) {
        statusAnim.current = null;
        setSendStatus(null);
      }
    });
  };

  // ─── API helpers ───────────────────────────────────────────────────────────
  const getTimezone = async (
    lat: number,
    lon: number,
  ): Promise<string | null> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`${TIMEAPI}?latitude=${lat}&longitude=${lon}`);
        const data = await res.json();
        if (data?.timeZone) return data.timeZone as string;
      } catch {}
      try {
        const res = await fetch(
          `${OPEN_METEO}?latitude=${lat}&longitude=${lon}&current=temperature_2m&timezone=auto`,
        );
        const data = await res.json();
        if (data?.timezone) return data.timezone as string;
      } catch {}
    }
    return null;
  };

  const reverseName = async (lat: number, lon: number): Promise<string> => {
    try {
      const res = await fetch(
        `${NOMINATIM_REV}?format=json&zoom=10&lat=${lat}&lon=${lon}`,
        { headers: HEADERS },
      );
      const data = await res.json();
      if (data.display_name) return data.display_name as string;
    } catch {}
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  };

  const resolveGeo = async (
    onError: (msg: string) => void,
  ): Promise<{ geo: Geo; now: Date | null } | null> => {
    const cur = geoRef.current;
    if (cur && cur.query === currentQuery) return { geo: cur, now: null };

    let lat: number;
    let lon: number;
    let displayName: string;

    if (useCoords) {
      lat = parseFloat(latInput);
      lon = parseFloat(lonInput);
      if (!isFinite(lat) || !isFinite(lon)) {
        onError("Enter both latitude and longitude.");
        return null;
      }
      if (lat < -90 || lat > 90) {
        onError("Latitude must be between -90 and 90.");
        return null;
      }
      if (lon < -180 || lon > 180) {
        onError("Longitude must be between -180 and 180.");
        return null;
      }
      displayName = await reverseName(lat, lon);
    } else {
      const q = place.trim();
      if (!q) {
        onError("Please fill in the place field.");
        return null;
      }
      const sel = selectedRef.current;
      if (sel && sel.label === q) {
        lat = sel.lat;
        lon = sel.lon;
        displayName = sel.label;
      } else {
        try {
          const res = await fetch(
            `${NOMINATIM}?format=json&limit=1&q=${encodeURIComponent(q)}`,
            { headers: HEADERS },
          );
          const data = await res.json();
          if (!data.length) {
            onError("Place not found. Try a more specific name.");
            return null;
          }
          lat = parseFloat(data[0].lat);
          lon = parseFloat(data[0].lon);
          displayName = data[0].display_name;
        } catch {
          onError("Couldn't look up that place. Check your internet.");
          return null;
        }
      }
    }

    const tz = await getTimezone(lat, lon);
    if (!tz) {
      onError(
        "Couldn't detect the time zone for this place. Check your internet.",
      );
      return null;
    }
    const g: Geo = { query: currentQuery, lat, lon, tz, displayName };

    const sameLocation = isSameLocation(geoRef.current, lat, lon, tz);
    applyGeo(g);

    if (sameLocation) return { geo: g, now: null };

    const now = nowInZone(tz);
    setDate(now);
    setTime(now);
    return { geo: g, now };
  };

  // ─── Calculation ───────────────────────────────────────────────────────────
  const runCompute = (g: Geo, dateObj: Date, timeObj: Date) => {
    const { lat, lon, tz, displayName } = g;
    const utc = localToUTC(dateObj, timeObj, tz);
    const pos = getSunPosition(utc, lat, lon);

    const toDeg = (rad: number) => rad * (180 / Math.PI);
    const altitude = toDeg(pos.altitude);
    const azimuth = (toDeg(pos.azimuth) + 180) % 360;
    const zenith = 90 - altitude;

    const motor = solarToMotorAngles(azimuth, altitude);
    const times = getSunTimes(utc, lat, lon);

    const fmtTimeStr = (d?: Date) => {
      if (!d || !isFinite(d.getTime())) return "N/A";
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(d);
    };

    const nextResult: SunResult = {
      place: displayName.split(",").slice(0, 2).join(", "),
      lat: lat.toFixed(5),
      lon: lon.toFixed(5),
      tz,
      altitude: altitude.toFixed(3),
      zenith: zenith.toFixed(3),
      azimuth: azimuth.toFixed(3),
      arcAngle: motor.arc.toFixed(2),
      carriageAngle: motor.carriage.toFixed(2),
      sunrise: fmtTimeStr(times.sunrise),
      sunset: fmtTimeStr(times.sunset),
      isAboveHorizon: altitude > 0,
      utcISO: utc.toISOString(),
    };

    setResult(nextResult);

    // If the new result exceeds 180°, show the inline warning for 10 s.
    if (!canSendToDatabase(nextResult)) {
      showResultWarnTemporarily();
    } else {
      dismissResultWarn();
    }
  };

  const calculate = async () => {
    if (loading) return;
    setError("");
    clearStatus();
    setShowSugg(false);
    setSuggestions([]);
    resetFill();
    setLoading(true);
    await new Promise((r) => setTimeout(r, 0));

    try {
      animateFillTo(55, 1800);
      const r = await resolveGeo(setError);

      if (r) {
        await animateFillTo(65, 150);
        runCompute(r.geo, r.now ?? date, r.now ?? time);
        await animateFillTo(100, 250);
        await sleep(250);
      }
    } catch (e: any) {
      setError(`Calculation failed: ${e?.message || "unknown error"}`);
    }
    setLoading(false);
    resetFill();
  };

  const loadGeo = async () => {
    setGeoError("");
    setGeoLoading(true);
    await resolveGeo(setGeoError);
    setGeoLoading(false);
  };

  // ─── Firebase Send ─────────────────────────────────────────────────────────
  // True only when both motor angles are within the valid 0°–180° range.
  const canSendToDatabase = (res: SunResult | null) => {
    if (!res) return false;
    const arc = parseFloat(res.arcAngle);
    const carriage = parseFloat(res.carriageAngle);
    if (!isFinite(arc) || !isFinite(carriage)) return false;
    return (
      arc >= 0 &&
      arc <= SEND_MAX_DEG &&
      carriage >= 0 &&
      carriage <= SEND_MAX_DEG
    );
  };

  const doSend = async () => {
    if (!result || !isOnline) return;

    // Hard guard: never write >180° (or <0°) values to Firebase.
    if (!canSendToDatabase(result)) {
      clearStatus();
      showStatus(
        {
          type: "error",
          msg: `Cannot send: angles must be 0°–${SEND_MAX_DEG}°. You can still generate the report.`,
        },
        true, // auto-hide
        STATUS_ERROR_VISIBLE_MS, // after exactly 10s
      );
      showResultWarnTemporarily();
      return;
    }

    setSending(true);
    clearStatus();

    try {
      await set(ref(db, "motor/current"), {
        arcAngle: parseFloat(result.arcAngle),
        carriageAngle: parseFloat(result.carriageAngle),
        timestamp: new Date().toISOString(),
      });
      showStatus(
        { type: "success", msg: "Sent to machine successfully." },
        true,
      );
    } catch (err: any) {
      showStatus({ type: "error", msg: `Send failed: ${err.message}` }, false);
    } finally {
      setSending(false);
    }
  };

  const sendToMachine = async () => {
    if (!result || !isOnline) return;

    const arc = parseFloat(result.arcAngle);
    const carriage = parseFloat(result.carriageAngle);

    // Block anything outside 0°–180° before it can reach the database.
    if (
      arc < 0 ||
      arc > SEND_MAX_DEG ||
      carriage < 0 ||
      carriage > SEND_MAX_DEG
    ) {
      clearStatus();
      showStatus(
        {
          type: "error",
          msg: `Cannot send: angles must be 0°–${SEND_MAX_DEG}°. You can still generate the report.`,
        },
        true, // auto-hide
        STATUS_ERROR_VISIBLE_MS, // after exactly 10s
      );
      showResultWarnTemporarily();
      return;
    }

    // Existing soft warning around the 45°–135° arc sweet spot.
    const arcOffset = Math.abs(arc - 90);
    if (arcOffset > 45) {
      clearStatus();
      setDegreeWarn(true);
      return;
    }

    await doSend();
  };

  // ─── Firebase Reset ────────────────────────────────────────────────────────
  const resetMachine = async () => {
    if (!isOnline) return;

    setResetting(true);
    clearStatus();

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
      showStatus({ type: "success", msg: "Machine reset successfully." }, true);
    } catch (err: any) {
      showStatus({ type: "error", msg: `Reset failed: ${err.message}` }, false);
    } finally {
      setResetting(false);
    }
  };

  // ─── Autocomplete ──────────────────────────────────────────────────────────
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
        setSuggMsg("");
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
        setSuggestions(list);
        if (!list.length) setSuggMsg("No places found");
      } catch (e: any) {
        if (e?.name !== "AbortError") {
          setSuggestions([]);
          setSuggMsg("Couldn't load suggestions. Check your internet.");
        }
      } finally {
        setSuggLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [place, showSugg]);

  const pickSuggestion = async (sg: Suggestion) => {
    selectedRef.current = sg;
    setPlace(sg.label);
    setShowSugg(false);
    setSuggestions([]);

    const tz = await getTimezone(sg.lat, sg.lon);
    if (!tz || selectedRef.current !== sg) return;

    const sameLocation = isSameLocation(geoRef.current, sg.lat, sg.lon, tz);

    applyGeo({
      query: sg.label,
      lat: sg.lat,
      lon: sg.lon,
      tz,
      displayName: sg.label,
    });

    if (!sameLocation) {
      const now = nowInZone(tz);
      setDate(now);
      setTime(now);
    }
  };

  useEffect(() => {
    if (!useCoords) return;
    const lat = parseFloat(latInput);
    const lon = parseFloat(lonInput);
    if (
      !isFinite(lat) ||
      !isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    )
      return;
    const id = setTimeout(() => {
      resolveGeo(() => {});
    }, 700);
    return () => clearTimeout(id);
  }, [useCoords, latInput, lonInput]);

  const handleLatChange = (v: string) => {
    const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      setLatInput(m[1]);
      setLonInput(m[2]);
    } else {
      setLatInput(v);
    }
  };

  // ─── Date / time picker + Google Maps ──────────────────────────────────────
  const onPickerChange = (e: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") setPicker(null);
    if (e.type === "dismissed" || !selected) return;
    if (picker === "date") setDate(selected);
    else if (picker === "time") setTime(selected);
  };

  const setNow = async () => {
    const r = await resolveGeo(() => {});
    const tz = r?.geo.tz ?? geoRef.current?.tz;
    const n = tz ? nowInZone(tz) : new Date();
    setDate(n);
    setTime(n);
  };

  const openGoogleMaps = async () => {
    let url = "https://www.google.com/maps";
    const lat = parseFloat(latInput);
    const lon = parseFloat(lonInput);
    if (isFinite(lat) && isFinite(lon)) {
      url = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
    } else if (place.trim()) {
      url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Error", "Could not open Google Maps.");
    }
  };

  const openLink = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Error", "Could not open the website.");
    }
  };

  // ─── Day-length chart (all state + maths lives here) ───────────────────────
  const chartReady =
    timeMode === "chart" && !!geo && geo.query === currentQuery;
  const [chartW, setChartW] = useState(0);
  const [grid, setGrid] = useState<Uint8Array | null>(null);

  const year = date.getFullYear();
  const daysInYear =
    (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const plotW = Math.max(10, chartW - M.left - M.right);
  const plotH = CH_HEIGHT - M.top - M.bottom;
  const cw = plotW / daysInYear;
  const ch = plotH / ROWS;

  const tzFmt = useMemo(() => (geo ? makeTzFmt(geo.tz) : null), [geo?.tz]);

  useEffect(() => {
    if (!chartReady || !geo || !tzFmt) return;
    setGrid(null);
    const id = setTimeout(() => {
      const g = new Uint8Array(daysInYear * ROWS);
      for (let d = 0; d < daysInYear; d++) {
        const offset = tzOffsetMs(tzFmt, Date.UTC(year, 0, 1 + d, 12, 0));
        const base = Date.UTC(year, 0, 1 + d, 0, 0) - offset;
        for (let r = 0; r < ROWS; r++) {
          const utc = new Date(base + (r * 10 + 5) * 60000);
          const alt =
            (getSunPosition(utc, geo.lat, geo.lon).altitude * 180) / Math.PI;
          g[d * ROWS + r] = bandOf(alt);
        }
      }
      setGrid(g);
    }, 30);
    return () => clearTimeout(id);
  }, [chartReady, tzFmt, geo?.lat, geo?.lon, year, daysInYear]);

  const bandPaths = useMemo(() => {
    if (!grid || !chartW) return null;
    const paths: string[] = ["", "", "", "", ""];
    for (let d = 0; d < daysInYear; d++) {
      let runStart = 0;
      for (let r = 1; r <= ROWS; r++) {
        if (r === ROWS || grid[d * ROWS + r] !== grid[d * ROWS + runStart]) {
          const b = grid[d * ROWS + runStart];
          const x = (M.left + d * cw).toFixed(2);
          const y = (M.top + runStart * ch).toFixed(2);
          const w = (cw + 0.5).toFixed(2);
          const h = ((r - runStart) * ch + 0.5).toFixed(2);
          paths[b] += `M${x} ${y}h${w}v${h}h-${w}z`;
          runStart = r;
        }
      }
    }
    return paths;
  }, [grid, chartW, daysInYear, cw, ch]);

  const months = useMemo(() => {
    const out: { x: number; cx: number; label: string }[] = [];
    for (let m = 0; m < 12; m++) {
      const start = Math.round(
        (Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 864e5,
      );
      const end = Math.round(
        (Date.UTC(year, m + 1, 1) - Date.UTC(year, 0, 1)) / 864e5,
      );
      out.push({
        x: M.left + start * cw,
        cx: M.left + ((start + end) / 2) * cw,
        label: MONTHS[m],
      });
    }
    return out;
  }, [year, cw]);

  const doy = Math.floor(
    (Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 1)) /
      864e5,
  );
  const minsOfDay = time.getHours() * 60 + time.getMinutes();
  const selX = M.left + (doy + 0.5) * cw;
  const selY = M.top + (minsOfDay / 1440) * plotH;

  const sunTimes = useMemo((): (number | null)[] => {
    if (!chartReady || !geo || !tzFmt) return [null, null];
    const offset = tzOffsetMs(
      tzFmt,
      Date.UTC(year, date.getMonth(), date.getDate(), 12, 0),
    );
    const noon = new Date(
      Date.UTC(year, date.getMonth(), date.getDate(), 12, 0) - offset,
    );
    const t = getSunTimes(noon, geo.lat, geo.lon);
    return [
      localMinutesOfDay(tzFmt, t.sunrise),
      localMinutesOfDay(tzFmt, t.sunset),
    ];
  }, [chartReady, tzFmt, year, date, geo?.lat, geo?.lon]);

  const live = useRef<any>({});
  live.current = {
    plotW,
    plotH,
    daysInYear,
    year,
    onChange: (d: Date, t: Date) => {
      setDate(d);
      setTime(t);
    },
    onCommit: (d: Date, t: Date) => {
      const g = geoRef.current;
      if (g) runCompute(g, d, t);
    },
  };
  const pending = useRef<{ d: Date; t: Date } | null>(null);

  const pickFromTouch = (px: number, py: number) => {
    const L = live.current;
    const fx = Math.min(1, Math.max(0, (px - M.left) / L.plotW));
    const fy = Math.min(1, Math.max(0, (py - M.top) / L.plotH));
    const d = Math.min(L.daysInYear - 1, Math.floor(fx * L.daysInYear));
    const mm = Math.min(1435, Math.round((fy * 1440) / 5) * 5);
    const dd = new Date(L.year, 0, 1 + d);
    const tt = new Date(L.year, 0, 1, Math.floor(mm / 60), mm % 60);
    pending.current = { d: dd, t: tt };
    L.onChange(dd, tt);
  };

  const commitTouch = () => {
    const p = pending.current;
    pending.current = null;
    if (p) live.current.onCommit(p.d, p.t);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) =>
        pickFromTouch(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderMove: (e) =>
        pickFromTouch(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderRelease: () => commitTouch(),
      onPanResponderTerminate: () => commitTouch(),
    }),
  ).current;

  const changeYear = (delta: number) => {
    const nd = new Date(
      date.getFullYear() + delta,
      date.getMonth(),
      date.getDate(),
    );
    setDate(nd);
    const g = geoRef.current;
    if (g) runCompute(g, nd, time);
  };

  let tileIdx = 0;
  const renderTile = (
    icon: React.ReactNode,
    label: string,
    value: string,
    sub?: string,
  ) => (
    <Reveal key={label} delay={tileIdx++ * 55} style={styles.tileWrap}>
      <View style={styles.tile}>
        <View style={styles.tileHead}>
          <View style={styles.tileIcon}>{icon}</View>
          <Text style={styles.tileLabel} numberOfLines={1}>
            {label}
          </Text>
        </View>
        <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {!!sub && <Text style={styles.tileSub}>{sub}</Text>}
      </View>
    </Reveal>
  );

  const fillWidth = fillAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
    extrapolate: "clamp",
  });

  // Convenience: are the current result angles sendable?
  const resultSendable = canSendToDatabase(result);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      keyboardShouldPersistTaps="always"
    >
      {/* ── Card 1: Location & Time ── */}
      <Reveal>
        <View style={styles.card}>
          <View style={styles.cardAccent} />
          <View style={styles.titleRow}>
            <View style={styles.titleBadge}>
              <MapPin color={GOLD} size={18} />
            </View>
            <Text style={styles.titleText}>Location & Time</Text>
          </View>

          <Segmented
            value={useCoords ? "coords" : "place"}
            onChange={(k) => setUseCoords(k === "coords")}
            options={[
              {
                key: "place",
                label: "Place name",
                icon: (c) => <MapPin size={14} color={c} />,
              },
              {
                key: "coords",
                label: "Lat & Long",
                icon: (c) => <Crosshair size={14} color={c} />,
              },
            ]}
          />

          {!useCoords && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Place</Text>
              <View
                style={[
                  styles.inputWrapper,
                  focused === "place" && styles.inputFocused,
                ]}
              >
                <MapPin
                  size={16}
                  color={focused === "place" ? GOLD_DARK : MUTED}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.inputInner}
                  placeholder="e.g. Dharwad, Karnataka"
                  placeholderTextColor="#94a3b8"
                  selectionColor={GOLD_DARK}
                  value={place}
                  autoCorrect={false}
                  autoCapitalize="words"
                  onChangeText={(t) => {
                    selectedRef.current = null;
                    setPlace(t);
                    setShowSugg(true);
                  }}
                  onFocus={() => {
                    setFocused("place");
                    if (place.trim()) setShowSugg(true);
                  }}
                  onBlur={() => setFocused(null)}
                />
                {suggLoading && (
                  <ActivityIndicator size="small" color={GOLD_DARK} />
                )}
              </View>

              {showSugg &&
                !suggLoading &&
                !!suggMsg &&
                suggestions.length === 0 && (
                  <Text style={styles.suggMsg}>{suggMsg}</Text>
                )}

              {showSugg && suggestions.length > 0 && (
                <View
                  style={styles.suggBox}
                  onStartShouldSetResponder={() => true}
                >
                  {suggestions.map((sg, i) => (
                    <TouchableOpacity
                      key={`${sg.label}-${i}`}
                      style={[
                        styles.suggItem,
                        i === suggestions.length - 1 && {
                          borderBottomWidth: 0,
                        },
                      ]}
                      activeOpacity={0.7}
                      onPressIn={() => pickSuggestion(sg)}
                    >
                      <MapPin
                        size={14}
                        color={GOLD_DARK}
                        style={{ marginTop: 3 }}
                      />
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

          {useCoords && (
            <View>
              <View style={styles.row}>
                <View style={[styles.inputGroup, { flex: 1, marginRight: 6 }]}>
                  <Text style={styles.label}>Latitude</Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      focused === "lat" && styles.inputFocused,
                    ]}
                  >
                    <TextInput
                      style={styles.inputInner}
                      placeholder="e.g. 12.9716"
                      placeholderTextColor="#94a3b8"
                      selectionColor={GOLD_DARK}
                      keyboardType="numbers-and-punctuation"
                      value={latInput}
                      onChangeText={handleLatChange}
                      onFocus={() => setFocused("lat")}
                      onBlur={() => setFocused(null)}
                    />
                  </View>
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 6 }]}>
                  <Text style={styles.label}>Longitude</Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      focused === "lon" && styles.inputFocused,
                    ]}
                  >
                    <TextInput
                      style={styles.inputInner}
                      placeholder="e.g. 77.5946"
                      placeholderTextColor="#94a3b8"
                      selectionColor={GOLD_DARK}
                      keyboardType="numbers-and-punctuation"
                      value={lonInput}
                      onChangeText={setLonInput}
                      onFocus={() => setFocused("lon")}
                      onBlur={() => setFocused(null)}
                    />
                  </View>
                </View>
              </View>

              <PressScale style={styles.mapsButton} onPress={openGoogleMaps}>
                <ExternalLink size={14} color={NAVY} />
                <Text style={styles.mapsButtonText}>Open Google Maps</Text>
              </PressScale>

              <Text style={styles.helperText}>
                In Google Maps, long-press the exact spot and tap the
                coordinates to copy them. Then paste them into the Latitude box
                and both fields fill in.
              </Text>
            </View>
          )}

          <Text style={[styles.label, { marginTop: 20 }]}>Date & Time</Text>

          <Segmented
            value={timeMode}
            onChange={(k) => setTimeMode(k as "picker" | "chart")}
            options={[
              {
                key: "picker",
                label: "Picker",
                icon: (c) => <Calendar size={14} color={c} />,
              },
              {
                key: "chart",
                label: "Day chart",
                icon: (c) => <Sun size={14} color={c} />,
              },
            ]}
          />

          {timeMode === "picker" ? (
            <>
              <View style={styles.row}>
                <View style={[styles.inputGroup, { flex: 1, marginRight: 6 }]}>
                  <Text style={styles.label}>Date</Text>
                  <TouchableOpacity
                    style={[
                      styles.inputWrapper,
                      picker === "date" && styles.inputFocused,
                    ]}
                    onPress={() => setPicker("date")}
                    activeOpacity={0.7}
                  >
                    <Calendar
                      size={16}
                      color={GOLD_DARK}
                      style={styles.inputIcon}
                    />
                    <Text style={styles.inputText} numberOfLines={1}>
                      {fmtDate(date)}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.inputGroup, { flex: 1, marginLeft: 6 }]}>
                  <Text style={styles.label}>Time</Text>
                  <TouchableOpacity
                    style={[
                      styles.inputWrapper,
                      picker === "time" && styles.inputFocused,
                    ]}
                    onPress={() => setPicker("time")}
                    activeOpacity={0.7}
                  >
                    <Clock
                      size={16}
                      color={GOLD_DARK}
                      style={styles.inputIcon}
                    />
                    <Text style={styles.inputText} numberOfLines={1}>
                      {fmtTime(time)}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={styles.nowBtn}
                onPress={setNow}
                activeOpacity={0.7}
              >
                <RotateCw size={13} color={GOLD_DARK} />
                <Text style={styles.nowBtnText}>Use current date & time</Text>
              </TouchableOpacity>

              {geo && geo.query === currentQuery && (
                <Text style={styles.hint}>
                  Local time at this place · {geo.tz}
                </Text>
              )}

              {picker && (
                <View>
                  <DateTimePicker
                    value={picker === "date" ? date : time}
                    mode={picker}
                    is24Hour={false}
                    minuteInterval={5}
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    onChange={onPickerChange}
                  />
                  {Platform.OS === "ios" && (
                    <TouchableOpacity
                      style={styles.doneBtn}
                      onPress={() => setPicker(null)}
                    >
                      <Text style={styles.doneBtnText}>Done</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </>
          ) : chartReady && geo ? (
            <Reveal>
              <View style={styles.chartTop}>
                <View style={styles.readout}>
                  <View style={styles.readoutItem}>
                    <Calendar size={14} color={GOLD_DARK} />
                    <Text style={styles.readoutText}>{fmtDate(date)}</Text>
                  </View>
                  <View style={styles.readoutItem}>
                    <Clock size={14} color={GOLD_DARK} />
                    <Text style={styles.readoutText}>{fmtTime(time)}</Text>
                  </View>
                </View>
                <View style={styles.yearGroup}>
                  <TouchableOpacity
                    style={styles.yearBtn}
                    onPress={() => changeYear(-1)}
                  >
                    <Text style={styles.yearBtnText}>‹</Text>
                  </TouchableOpacity>
                  <Text style={styles.yearText}>{year}</Text>
                  <TouchableOpacity
                    style={styles.yearBtn}
                    onPress={() => changeYear(1)}
                  >
                    <Text style={styles.yearBtnText}>›</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View
                style={styles.chartWrap}
                onLayout={(e) => setChartW(e.nativeEvent.layout.width)}
              >
                {chartW > 0 && (
                  <View style={{ width: chartW, height: CH_HEIGHT }}>
                    <Svg width={chartW} height={CH_HEIGHT} pointerEvents="none">
                      <Rect
                        x={0}
                        y={0}
                        width={chartW}
                        height={CH_HEIGHT}
                        fill="#f8fafc"
                      />

                      {bandPaths &&
                        bandPaths.map((d, i) =>
                          d ? (
                            <Path key={i} d={d} fill={BAND_COLORS[i]} />
                          ) : null,
                        )}

                      {months.map((m) => (
                        <React.Fragment key={m.label}>
                          <Line
                            x1={m.x}
                            y1={M.top}
                            x2={m.x}
                            y2={M.top + plotH}
                            stroke="rgba(255,255,255,0.18)"
                            strokeWidth={1}
                          />
                          <SvgText
                            x={m.cx}
                            y={CH_HEIGHT - 5}
                            fontSize={9}
                            fill="#64748b"
                            textAnchor="middle"
                          >
                            {m.label}
                          </SvgText>
                        </React.Fragment>
                      ))}

                      {Array.from({ length: 24 }, (_, h) => h).map((h) => {
                        const gy = M.top + (h / 24) * plotH;
                        return (
                          <React.Fragment key={h}>
                            <Line
                              x1={M.left}
                              y1={gy}
                              x2={M.left + plotW}
                              y2={gy}
                              stroke="rgba(255,255,255,0.10)"
                              strokeWidth={1}
                            />
                            {h % 3 === 0 && (
                              <SvgText
                                x={M.left - 4}
                                y={gy + 9}
                                fontSize={9}
                                fill="#64748b"
                                textAnchor="end"
                              >
                                {pad2(h)}
                              </SvgText>
                            )}
                          </React.Fragment>
                        );
                      })}

                      {bandPaths && (
                        <>
                          <Line
                            x1={selX}
                            y1={M.top}
                            x2={selX}
                            y2={M.top + plotH}
                            stroke="#ef4444"
                            strokeWidth={1}
                            strokeDasharray="4,3"
                          />
                          <Line
                            x1={M.left}
                            y1={selY}
                            x2={M.left + plotW}
                            y2={selY}
                            stroke="#ef4444"
                            strokeWidth={1}
                            strokeDasharray="4,3"
                          />

                          {sunTimes.map((m, i) => {
                            if (m === null) return null;
                            const my = M.top + (m / 1440) * plotH;
                            const flip = selX > chartW - 50;
                            return (
                              <React.Fragment key={i}>
                                <Circle
                                  cx={selX}
                                  cy={my}
                                  r={3}
                                  fill="#fff"
                                  stroke="#ef4444"
                                  strokeWidth={1}
                                />
                                <SvgText
                                  x={flip ? selX - 6 : selX + 6}
                                  y={my + (m < 720 ? 12 : -5)}
                                  fontSize={11}
                                  fill="#ef4444"
                                  textAnchor={flip ? "end" : "start"}
                                >
                                  {fmtHM(m)}
                                </SvgText>
                              </React.Fragment>
                            );
                          })}

                          <Circle
                            cx={selX}
                            cy={selY}
                            r={5}
                            fill="#dc2626"
                            stroke="#fff"
                            strokeWidth={1.5}
                          />
                        </>
                      )}
                    </Svg>

                    <View
                      style={StyleSheet.absoluteFill}
                      {...pan.panHandlers}
                    />

                    {!bandPaths && (
                      <View style={styles.chartLoading} pointerEvents="none">
                        <ActivityIndicator size="small" color={GOLD_DARK} />
                        <Text style={styles.chartLoadingText}>
                          Building chart…
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>

              <View style={styles.legend}>
                {(
                  [
                    ["Day", 4],
                    ["Civil", 3],
                    ["Nautical", 2],
                    ["Astronomical", 1],
                    ["Night", 0],
                  ] as [string, number][]
                ).map(([label, i]) => (
                  <View key={label} style={styles.legendItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        { backgroundColor: BAND_COLORS[i] },
                      ]}
                    />
                    <Text style={styles.legendText}>{label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.hint}>
                Tap or drag on the chart to choose date (x-axis) and time
                (y-axis). Times are local to {geo.tz}.
              </Text>
            </Reveal>
          ) : (
            <View style={styles.chartPlaceholder}>
              <View style={styles.placeholderIcon}>
                <Clock size={22} color={GOLD_DARK} />
              </View>
              <Text style={styles.chartPlaceholderText}>
                Enter a place or coordinates above, then load the day-length
                chart to pick the date and time by tapping it.
              </Text>
              {!!geoError && (
                <Text style={styles.geoErrorText}>{geoError}</Text>
              )}
              <PressScale
                style={styles.loadChartBtn}
                onPress={loadGeo}
                disabled={geoLoading}
              >
                {geoLoading ? (
                  <ActivityIndicator size="small" color={GOLD} />
                ) : (
                  <Text style={styles.loadChartBtnText}>Load chart</Text>
                )}
              </PressScale>
            </View>
          )}

          {!!error && (
            <Reveal style={styles.errorBox}>
              <XCircle size={16} color="#dc2626" />
              <Text style={styles.errorText}>{error}</Text>
            </Reveal>
          )}

          <PressScale
            style={styles.primaryButton}
            onPress={calculate}
            disabled={loading}
          >
            {loading && (
              <View pointerEvents="none" style={localStyles.calcFillClip}>
                <Animated.View
                  style={[localStyles.calcFill, { width: fillWidth }]}
                />
              </View>
            )}
            <RotateCw size={18} color={GOLD} />
            <Text style={styles.primaryButtonText} numberOfLines={1}>
              {loading ? `Calculating… ${fillPct}%` : "Calculate Position"}
            </Text>
          </PressScale>
        </View>
      </Reveal>

      {/* ── Card 2: Mechanism View ── */}
      <Reveal delay={120}>
        <View style={styles.card}>
          <View style={styles.cardAccent} />
          <View style={styles.titleRow}>
            <View style={styles.titleBadge}>
              <Sun color={GOLD} size={18} />
            </View>
            <Text style={styles.titleText}>Mechanism View</Text>
          </View>
          <ArcGraph result={result} />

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
              <AlertTriangle size={14} color={DANGER} />
              <Text style={styles.offlineHintText}>
                Device is offline. Controls are disabled.
              </Text>
            </View>
          )}

          <PressScale
            style={[
              styles.successButton,
              (!result || sending || controlsDisabled) && styles.disabledBtn,
              { marginTop: 16 },
            ]}
            onPress={sendToMachine}
            disabled={!result || sending || controlsDisabled}
          >
            {sending ? (
              <>
                <ActivityIndicator color={NAVY} size="small" />
                <Text style={styles.sendButtonText} numberOfLines={1}>
                  Sending…
                </Text>
              </>
            ) : (
              <>
                <Send size={18} color={NAVY} />
                <Text style={styles.sendButtonText} numberOfLines={1}>
                  Send to Machine
                </Text>
              </>
            )}
          </PressScale>

          <PressScale
            style={[
              styles.resetButton,
              (resetting || controlsDisabled) && styles.disabledBtn,
              { marginTop: 12 },
            ]}
            onPress={resetMachine}
            disabled={resetting || controlsDisabled}
          >
            {resetting ? (
              <>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.resetButtonText} numberOfLines={1}>
                  Resetting…
                </Text>
              </>
            ) : (
              <>
                <RotateCcw size={18} color="#fff" />
                <Text style={styles.resetButtonText} numberOfLines={1}>
                  Reset Machine
                </Text>
              </>
            )}
          </PressScale>

          {sendStatus && (
            <Animated.View
              style={[
                styles.statusPill,
                sendStatus.type === "success"
                  ? styles.statusPillSuccess
                  : styles.statusPillError,
                {
                  opacity: statusOpacity,
                  transform: [{ translateY: statusShift }],
                },
              ]}
            >
              {/* Left-side icon removed for error pill; kept for success */}
              {sendStatus.type === "success" && (
                <CheckCircle2 size={16} color="#16a34a" />
              )}
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      sendStatus.type === "success" ? "#15803d" : "#dc2626",
                    flex: 1,
                  },
                ]}
              >
                {sendStatus.msg}
              </Text>
              {/* Bigger, clearly-tappable X on the right */}
              <TouchableOpacity
                onPress={clearStatus}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={localStyles.closeBtn}
                activeOpacity={0.7}
              >
                <X size={20} color="#dc2626" strokeWidth={2.6} />
              </TouchableOpacity>
            </Animated.View>
          )}

          <SingleReport result={result} calculating={loading} />
        </View>
      </Reveal>

      {loading && !result && (
        <View style={styles.card}>
          <View style={styles.cardAccent} />
          <SkeletonCard />
        </View>
      )}

      {result && (
        <Reveal>
          <View style={styles.card}>
            <View style={styles.cardAccent} />
            <View style={styles.placeRow}>
              <View style={styles.placeBadge}>
                <MapPin size={16} color={GOLD} />
              </View>
              <Text style={styles.placeText} numberOfLines={2}>
                {result.place}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaText}>
                Lat: <Text style={styles.metaBold}>{result.lat}°</Text>
              </Text>
              <Text style={styles.metaText}>
                Lon: <Text style={styles.metaBold}>{result.lon}°</Text>
              </Text>
              <Text style={styles.metaText}>
                TZ: <Text style={styles.metaBold}>{result.tz}</Text>
              </Text>
              <Text style={styles.metaText}>
                UTC:{" "}
                <Text style={styles.metaBold}>
                  {result.utcISO.split("T")[1].slice(0, 5)}
                </Text>
              </Text>
            </View>

            {parseFloat(result.altitude) <= 0 && (
              <View style={styles.warn}>
                <Moon size={16} color="#92400e" />
                <Text style={styles.warnText}>Sun is below the horizon.</Text>
              </View>
            )}

            {!resultSendable && showResultWarn && (
              <View style={styles.warn}>
                <AlertTriangle size={16} color="#92400e" />
                <Text style={[styles.warnText, { flex: 1 }]}>
                  Motor angle is outside 0°–{SEND_MAX_DEG}°. Calculation and
                  report are still available, but sending to the machine is
                  blocked.
                </Text>
                <TouchableOpacity
                  onPress={dismissResultWarn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={localStyles.closeBtn}
                  activeOpacity={0.7}
                >
                  <X size={20} color="#92400e" strokeWidth={2.6} />
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.grid}>
              {renderTile(
                <Compass size={16} color="#2563eb" />,
                "Azimuth",
                `${result.azimuth}°`,
                compassDir(parseFloat(result.azimuth)),
              )}
              {renderTile(
                <ChevronDown size={16} color="#0ea5e9" />,
                "Altitude",
                `${result.altitude}°`,
                result.isAboveHorizon ? "Above horizon" : "Below horizon",
              )}
              {renderTile(
                <Target size={16} color="#64748b" />,
                "Zenith Angle",
                `${result.zenith}°`,
                "90° − alt",
              )}
              {renderTile(
                <Sunrise size={16} color="#f59e0b" />,
                "Sunrise",
                result.sunrise,
              )}
              {renderTile(
                <RefreshCw size={16} color="#8b5cf6" />,
                "Arc Angle",
                `${result.arcAngle}°`,
                "Motor 1",
              )}
              {renderTile(
                <Settings size={16} color="#ec4899" />,
                "Carriage Angle",
                `${result.carriageAngle}°`,
                "Motor 2",
              )}
              {renderTile(
                <Sunset size={16} color="#ea580c" />,
                "Sunset",
                result.sunset,
              )}
              {renderTile(
                <Settings size={16} color="#64748b" />,
                "Motor Steps",
                `${Math.round(parseFloat(result.arcAngle) * STEPS_PER_DEG)} / ${Math.round(parseFloat(result.carriageAngle) * STEPS_PER_DEG)}`,
                "Arc / Carriage",
              )}
            </View>
          </View>
        </Reveal>
      )}

      <DegreeWarning
        visible={degreeWarn}
        arcAngle={result ? parseFloat(result.arcAngle) : 0}
        carriageAngle={result ? parseFloat(result.carriageAngle) : 0}
        onCancel={() => setDegreeWarn(false)}
        onConfirm={async () => {
          setDegreeWarn(false);
          await doSend();
        }}
      />

      <Reveal delay={250} style={styles.footer}>
        <View style={styles.footerDivider} />
        <Text style={styles.footerText}>
          Proudly Made in India 🇮🇳 by{" "}
          <Text
            style={styles.footerBrand}
            onPress={() => openLink("https://aksoftwareco.in/")}
          >
            AK Software Developers
          </Text>{" "}
          and{" "}
          <Text
            style={styles.footerBrand}
            onPress={() => openLink("https://dimensify3d.in/")}
          >
            Dimensify3D
          </Text>
        </Text>
      </Reveal>
    </ScrollView>
  );
};

const localStyles = StyleSheet.create({
  calcFillClip: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 12,
    overflow: "hidden",
  },
  calcFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(242,181,58,0.38)",
  },
  // Larger, obvious tappable X circle on the right of warning pills
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(220,38,38,0.12)",
    marginLeft: 6,
  },
});

export default LocationAndTime;