// src/utils/solarMath.ts
// Same algorithm and conventions as LocationAndTime.tsx (suncalc 1.x style).
import type { SunResult } from "../components/ArcGraph";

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

// azimuth measured from SOUTH, both values in radians
export function getSunPosition(date: Date, lat: number, lng: number) {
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

export function getSunTimes(date: Date, lat: number, lng: number) {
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
export function solarToMotorAngles(azimuthDeg: number, elevationDeg: number) {
  const A = (azimuthDeg * Math.PI) / 180;
  const h = (elevationDeg * Math.PI) / 180;
  const X = Math.cos(h) * Math.sin(A);
  const Y = Math.cos(h) * Math.cos(A);
  const Z = Math.sin(h);
  const carriage = (Math.acos(Math.max(-1, Math.min(1, X))) * 180) / Math.PI;
  let arc: number;
  if (Math.abs(Y) < 1e-10 && Math.abs(Z) < 1e-10) arc = 90.0;
  else arc = 90 + (Math.atan2(-Y, Z) * 180) / Math.PI;
  return { arc, carriage };
}

// ─── Timezone helpers ────────────────────────────────────────────────────────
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

// local wall-clock date + time at a location → real UTC instant
export const localToUTC = (dateObj: Date, timeObj: Date, tz: string) => {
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
// local fields (getHours, getDate...) hold that place's time.
export const nowInZone = (tz: string) => {
  const p = tzParts(makeTzFmt(tz), Date.now());
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
};

// ─── Timezone lookup (retry + Open-Meteo fallback) ───────────────────────────
const TIMEAPI = "https://timeapi.io/api/TimeZone/coordinate";
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";

export async function getTimezone(
  lat: number,
  lon: number,
): Promise<string | null> {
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
}

// ─── Full result, identical to LocationAndTime.runCompute ────────────────────
export function computeSunResult(
  date: Date,
  time: Date,
  lat: number,
  lon: number,
  tz: string,
  placeName: string,
): SunResult {
  const utc = localToUTC(date, time, tz);
  const pos = getSunPosition(utc, lat, lon);

  const toDeg = (rad: number) => rad * (180 / Math.PI);
  const altitude = toDeg(pos.altitude);
  const azimuth = (toDeg(pos.azimuth) + 180) % 360;
  const zenith = 90 - altitude;

  const motor = solarToMotorAngles(azimuth, altitude);
  const times = getSunTimes(utc, lat, lon);

  const fmtT = (d?: Date) => {
    if (!d || !isFinite(d.getTime())) return "N/A";
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  };

  return {
    place: placeName.split(",").slice(0, 2).join(", "),
    lat: lat.toFixed(5),
    lon: lon.toFixed(5),
    tz,
    altitude: altitude.toFixed(3),
    zenith: zenith.toFixed(3),
    azimuth: azimuth.toFixed(3),
    arcAngle: motor.arc.toFixed(2),
    carriageAngle: motor.carriage.toFixed(2),
    sunrise: fmtT(times.sunrise),
    sunset: fmtT(times.sunset),
    isAboveHorizon: altitude > 0,
    utcISO: utc.toISOString(),
  };
}

// Kept for backwards compatibility with any other caller
export const calculateSolarData = (
  date: Date,
  time: Date,
  lat: number,
  lon: number,
  tz: string = "Asia/Kolkata",
) => {
  const r = computeSunResult(date, time, lat, lon, tz, "");
  return {
    altitude: r.altitude,
    azimuth: r.azimuth,
    arcAngle: r.arcAngle,
    carriageAngle: r.carriageAngle,
  };
};
