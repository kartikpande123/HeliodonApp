import { Calendar, Clock } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    PanResponder,
    StyleSheet,
    Text,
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
import * as SunCalc from "suncalc";

export type Geo = {
  query: string;
  lat: number;
  lon: number;
  tz: string;
  displayName: string;
};

type Props = {
  geo: Geo;
  date: Date;
  time: Date;
  onChange: (d: Date, t: Date) => void;
  onYearChange: (delta: number) => void;
};

// ─── Timezone helpers ───────────────────────────────────────────────────────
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

const localMinutesOfDay = (
  fmt: Intl.DateTimeFormat,
  date?: Date | null,
): number | null => {
  if (!date || !isFinite(date.getTime())) return null;
  const p = tzParts(fmt, date.getTime());
  return (+p.hour % 24) * 60 + +p.minute;
};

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
const pad2 = (n: number) => String(n).padStart(2, "0");
const fmtHM = (mins: number) =>
  `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
const fmtDate = (d: Date) =>
  `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
const fmtTime12 = (t: Date) => {
  const h = t.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad2(t.getMinutes())} ${h >= 12 ? "PM" : "AM"}`;
};

// Band colours: index = 0 night, 1 astronomical, 2 nautical, 3 civil, 4 day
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

const ROWS = 144; // 10-minute rows
const HEIGHT = 260;
const M = { left: 24, right: 6, top: 6, bottom: 18 };

export default function DayLengthChart({
  geo,
  date,
  time,
  onChange,
  onYearChange,
}: Props) {
  const [width, setWidth] = useState(0);
  const [grid, setGrid] = useState<Uint8Array | null>(null);

  const year = date.getFullYear();
  const daysInYear =
    (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const plotW = Math.max(10, width - M.left - M.right);
  const plotH = HEIGHT - M.top - M.bottom;
  const cw = plotW / daysInYear;
  const ch = plotH / ROWS;

  const fmt = useMemo(() => makeTzFmt(geo.tz), [geo.tz]);

  // ── Band classification grid: only recomputed when location or year changes ──
  useEffect(() => {
    setGrid(null);
    const id = setTimeout(() => {
      const g = new Uint8Array(daysInYear * ROWS);
      for (let d = 0; d < daysInYear; d++) {
        const offset = tzOffsetMs(fmt, Date.UTC(year, 0, 1 + d, 12, 0));
        const base = Date.UTC(year, 0, 1 + d, 0, 0) - offset;
        for (let r = 0; r < ROWS; r++) {
          const utc = new Date(base + (r * 10 + 5) * 60000);
          const alt =
            (SunCalc.getPosition(utc, geo.lat, geo.lon).altitude * 180) /
            Math.PI;
          g[d * ROWS + r] = bandOf(alt);
        }
      }
      setGrid(g);
    }, 30);
    return () => clearTimeout(id);
  }, [fmt, geo.lat, geo.lon, year, daysInYear]);

  // ── One SVG path per colour band (much lighter than thousands of Rects) ──
  const bandPaths = useMemo(() => {
    if (!grid || !width) return null;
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
  }, [grid, width, daysInYear, cw, ch]);

  // ── Month labels / grid lines ──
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

  // ── Selection markers ──
  const doy = Math.floor(
    (Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 1)) /
      864e5,
  );
  const mins = time.getHours() * 60 + time.getMinutes();
  const x = M.left + (doy + 0.5) * cw;
  const y = M.top + (mins / 1440) * plotH;

  const sunTimes = useMemo(() => {
    const offset = tzOffsetMs(
      fmt,
      Date.UTC(year, date.getMonth(), date.getDate(), 12, 0),
    );
    const noon = new Date(
      Date.UTC(year, date.getMonth(), date.getDate(), 12, 0) - offset,
    );
    // cast: the installed suncalc typings don't match the runtime result
    const t = SunCalc.getTimes(noon, geo.lat, geo.lon) as any;
    return [
      localMinutesOfDay(fmt, t.sunrise as Date | undefined),
      localMinutesOfDay(fmt, t.sunset as Date | undefined),
    ] as (number | null)[];
  }, [fmt, year, date, geo.lat, geo.lon]);

  // ── Touch / drag to choose date (x) and time (y) ──
  const live = useRef({ plotW, plotH, daysInYear, year, onChange });
  live.current = { plotW, plotH, daysInYear, year, onChange };

  const pick = (px: number, py: number) => {
    const L = live.current;
    const fx = Math.min(1, Math.max(0, (px - M.left) / L.plotW));
    const fy = Math.min(1, Math.max(0, (py - M.top) / L.plotH));
    const d = Math.min(L.daysInYear - 1, Math.floor(fx * L.daysInYear));
    const mm = Math.min(1435, Math.round((fy * 1440) / 5) * 5);
    L.onChange(
      new Date(L.year, 0, 1 + d),
      new Date(L.year, 0, 1, Math.floor(mm / 60), mm % 60),
    );
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) =>
        pick(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderMove: (e) =>
        pick(e.nativeEvent.locationX, e.nativeEvent.locationY),
    }),
  ).current;

  return (
    <View>
      {/* Readout + year controls */}
      <View style={styles.topRow}>
        <View style={styles.readout}>
          <View style={styles.readoutItem}>
            <Calendar size={14} color="#64748b" />
            <Text style={styles.readoutText}>{fmtDate(date)}</Text>
          </View>
          <View style={styles.readoutItem}>
            <Clock size={14} color="#64748b" />
            <Text style={styles.readoutText}>{fmtTime12(time)}</Text>
          </View>
        </View>
        <View style={styles.yearGroup}>
          <TouchableOpacity
            style={styles.yearBtn}
            onPress={() => onYearChange(-1)}
          >
            <Text style={styles.yearBtnText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.yearText}>{year}</Text>
          <TouchableOpacity
            style={styles.yearBtn}
            onPress={() => onYearChange(1)}
          >
            <Text style={styles.yearBtnText}>›</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Chart */}
      <View
        style={styles.chartWrap}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {width > 0 && (
          <View style={{ width, height: HEIGHT }}>
            <Svg width={width} height={HEIGHT} pointerEvents="none">
              <Rect x={0} y={0} width={width} height={HEIGHT} fill="#f8fafc" />

              {bandPaths &&
                bandPaths.map((d, i) =>
                  d ? <Path key={i} d={d} fill={BAND_COLORS[i]} /> : null,
                )}

              {/* month grid lines + labels */}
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
                    y={HEIGHT - 5}
                    fontSize={9}
                    fill="#64748b"
                    textAnchor="middle"
                  >
                    {m.label}
                  </SvgText>
                </React.Fragment>
              ))}

              {/* hour grid lines + labels (every 3 h to avoid crowding) */}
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

              {/* crosshair */}
              {bandPaths && (
                <>
                  <Line
                    x1={x}
                    y1={M.top}
                    x2={x}
                    y2={M.top + plotH}
                    stroke="#ef4444"
                    strokeWidth={1}
                    strokeDasharray="4,3"
                  />
                  <Line
                    x1={M.left}
                    y1={y}
                    x2={M.left + plotW}
                    y2={y}
                    stroke="#ef4444"
                    strokeWidth={1}
                    strokeDasharray="4,3"
                  />

                  {/* sunrise / sunset markers */}
                  {sunTimes.map((m, i) => {
                    if (m === null) return null;
                    const my = M.top + (m / 1440) * plotH;
                    const flip = x > width - 50;
                    return (
                      <React.Fragment key={i}>
                        <Circle
                          cx={x}
                          cy={my}
                          r={3}
                          fill="#fff"
                          stroke="#ef4444"
                          strokeWidth={1}
                        />
                        <SvgText
                          x={flip ? x - 6 : x + 6}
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

                  {/* selected point */}
                  <Circle
                    cx={x}
                    cy={y}
                    r={5}
                    fill="#dc2626"
                    stroke="#fff"
                    strokeWidth={1.5}
                  />
                </>
              )}
            </Svg>

            {/* Transparent touch layer */}
            <View style={StyleSheet.absoluteFill} {...pan.panHandlers} />

            {!bandPaths && (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <Text style={styles.loadingText}>Building chart…</Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Band legend */}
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
              style={[styles.legendSwatch, { backgroundColor: BAND_COLORS[i] }]}
            />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.hint}>
        Tap or drag on the chart to choose date (x-axis) and time (y-axis).
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "nowrap",
    gap: 6,
    marginBottom: 8,
  },
  readout: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  readoutItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  readoutText: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  yearGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
  },
  yearBtn: { paddingHorizontal: 7, paddingVertical: 2 },
  yearBtnText: { fontSize: 15, color: "#475569" },
  yearText: {
    minWidth: 38,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: "#0f172a",
    backgroundColor: "#f1f5f9",
    paddingVertical: 6,
  },
  chartWrap: {
    width: "100%",
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(248,250,252,0.85)",
  },
  loadingText: { fontSize: 13, color: "#64748b" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  legendText: { fontSize: 11, color: "#64748b" },
  hint: { fontSize: 11, color: "#94a3b8", marginTop: 4 },
});
