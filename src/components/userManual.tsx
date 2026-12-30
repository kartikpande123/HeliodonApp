import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  ShieldCheck,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

// ─── Theme (matches the rest of the app) ─────────────────────────────────────
const NAVY = "#0b1428";
const GOLD = "#f2b53a";
const GOLD_DARK = "#c48a14";
const GOLD_TINT = "#fff8e6";
const PAGE_BG = "#f3f5fa";
const BORDER = "#e3e8f1";
const INK = "#0f172a";
const MUTED = "#64748b";
const DANGER = "#dc2626";
const DANGER_BG = "#fef2f2";

// ─── Content model ───────────────────────────────────────────────────────────
// Use **double asterisks** to bold part of a sentence.
type Item = string | { text: string; sub: string[] };

type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "ul"; items: Item[] }
  | { t: "ol"; items: Item[] }
  | { t: "table"; head: [string, string]; rows: [string, string][] }
  | { t: "speed"; rows: { color: string; label: string; range: string }[] }
  | { t: "tip"; text: string }
  | { t: "warn"; text: string };

type Section = {
  id: number;
  title: string;
  badge?: string; // small pill next to the title, e.g. "ADMIN"
  blocks: Block[];
};

const SECTIONS: Section[] = [
  {
    id: 1,
    title: "Introduction",
    blocks: [
      {
        t: "p",
        text: "The Heliodon app calculates the sun’s position for any place and time, shows it on a 3D model, and sends the matching motor angles to the physical Heliodon machine. It can also step the machine through several days in a row or through a range of times on a single day, and produce PDF reports.",
      },
      { t: "p", text: "There are two kinds of users:" },
      {
        t: "ul",
        items: [
          "**Students** can calculate positions, run simulations, view the device, generate PDF reports and use the Emergency Stop.",
          "**Admins** can do everything above, plus manual motor control and calibration.",
        ],
      },
    ],
  },
  {
    id: 2,
    title: "What You Need",
    blocks: [
      {
        t: "ul",
        items: [
          "An Android phone or tablet with a working internet connection.",
          "The Heliodon machine, powered on. Its controller (ESP32) joins a Wi-Fi network that the developer has already set up, so users never enter Wi-Fi details.",
          "Login details given to you by the administrator.",
        ],
      },
    ],
  },
  {
    id: 3,
    title: "Logging In",
    blocks: [
      {
        t: "ol",
        items: [
          "Open the Heliodon app.",
          "**Students:** enter your assigned username and numeric password. **Admins:** switch to Admin and enter the administrator credentials.",
          "Your session is saved. Use the **Logout** button in the top-right corner to sign out.",
        ],
      },
      {
        t: "tip",
        text: "Forgot your username or password? Please contact the developer (AK Software Developers) for recovery. Passwords cannot be reset inside the app.",
      },
    ],
  },
  {
    id: 4,
    title: "Calculation Tab",
    blocks: [
      {
        t: "p",
        text: "This is the main screen. Work from top to bottom: choose a place, choose a date and time, then press **Calculate Position**.",
      },
      { t: "h", text: "4.1  Choosing the location" },
      {
        t: "p",
        text: "Use the switch at the top to choose **Place name** or **Lat & Long**.",
      },
      { t: "h", text: "Place name" },
      {
        t: "ul",
        items: [
          "Start typing a place, for example “Dharwad, Karnataka”. Suggestions appear automatically as you type. Tap the correct one.",
          "The place name is filled in for you and the time zone is detected automatically.",
          "If you type a name without choosing a suggestion, the app searches for it when you press Calculate. If you see “Place not found”, make the name more specific.",
        ],
      },
      { t: "h", text: "Lat & Long" },
      {
        t: "ul",
        items: [
          "Enter the latitude (−90 to 90) and the longitude (−180 to 180).",
          "**Shortcut:** paste both numbers together, for example 15.4589, 75.0078, into the Latitude box and both fields fill in at once.",
          "Press **Open Google Maps** to find exact coordinates. In Google Maps, long-press the exact spot, tap the coordinates to copy them, return to the app and paste them into the Latitude box.",
          "The time zone is detected automatically from the coordinates.",
        ],
      },
      { t: "h", text: "4.2  Choosing the date and time" },
      {
        t: "p",
        text: "There are two ways to set the date and time. Switch between them with the **Picker / Day chart** control.",
      },
      { t: "h", text: "Picker (normal)" },
      {
        t: "ul",
        items: [
          "Tap **Date** and **Time** to set them with the standard pickers.",
          "**Use current date & time** sets the current date and time at the selected place, not at your own location. For example, if you chose Tokyo, it uses the time it is in Tokyo right now.",
          "A line under the buttons shows the local time zone of the place, for example “Local time at this place · Asia/Kolkata”.",
          "When you pick a new place, the date and time jump to that place’s current local time. Picking the same place again does not change what you set.",
        ],
      },
      { t: "h", text: "Day chart" },
      {
        t: "ul",
        items: [
          "Enter a place or coordinates first, then press **Load chart**.",
          "The horizontal axis shows the days of the year (Jan to Dec). The vertical axis shows the time of day (00 to 24 hours, local to the place).",
          "The colours show how bright the sky is: Day, Civil, Nautical, Astronomical and Night. A legend sits below the chart.",
          "Tap or drag on the chart to choose the date (left to right) and the time (top to bottom). The red dot is your selection, and the two small markers on the selected day show the sunrise and sunset times.",
          "Use the ‹ › arrows to change the year.",
          "The date and time you chose are shown above the chart, and the result is recalculated when you lift your finger.",
        ],
      },
      { t: "h", text: "4.3  Calculate Position" },
      {
        t: "p",
        text: "Press **Calculate Position**. A results card appears with the place, latitude, longitude, time zone and UTC time, followed by these values:",
      },
      {
        t: "table",
        head: ["Value", "Meaning"],
        rows: [
          [
            "Azimuth",
            "Compass direction of the sun, with the compass point (for example SSE)",
          ],
          ["Altitude", "Height of the sun above the horizon"],
          ["Zenith Angle", "90° minus the altitude"],
          ["Sunrise / Sunset", "Local times for that date"],
          ["Arc Angle (Motor 1)", "Angle the arc motor must move to"],
          ["Carriage Angle (Motor 2)", "Angle the carriage motor must move to"],
          [
            "Motor Steps",
            "The same two angles expressed as motor steps (arc / carriage)",
          ],
        ],
      },
      {
        t: "warn",
        text: "If the sun is below the horizon, a yellow “Sun is below the horizon” warning is shown.",
      },
      { t: "h", text: "4.4  Mechanism View" },
      {
        t: "p",
        text: "The Mechanism View shows a 3D model for the calculated position. Touch and drag to rotate the scene and look at it from different angles. The **Device Status** badge shows whether the machine is Online or Offline.",
      },
      { t: "h", text: "4.5  Send to Machine and Reset Machine" },
      {
        t: "ul",
        items: [
          "**Send to Machine** sends the arc and carriage angles to the physical machine. It only works when you have a result and the device is Online. A green message confirms success; a red message appears if it failed.",
          "**Reset Machine** sends the machine back to HOME (90° / 90°).",
          "If the device is Offline, both buttons are disabled.",
        ],
      },
      { t: "h", text: "4.6  Angle Limits & Safety Warnings" },
      {
        t: "ul",
        items: [
          "**45° Soft Warning:** If the calculated Arc Angle is more than 45° away from the centre (90°) — i.e. below 45° or above 135° — a warning popup appears before sending to the machine. This gives you a chance to check the physical area is clear before the machine moves.",
          "**0°–180° Hard Limit:** Both the Arc and Carriage motors are physically restricted to 0° to 180°. Any calculated value outside 0°–180° is still computed and can be added to a PDF report, but it will **not** be sent to the machine/database. A warning banner appears on the result card, and a red error message is shown if you try to send it.",
          "**Machine Moving Popup:** When you press Send to Machine (or move the motors in Control), a popup appears showing the machine is moving. It stays visible until the machine physically reaches its target angle, then disappears automatically.",
        ],
      },
    ],
  },
  {
    id: 5,
    title: "Multi-Day Simulation",
    blocks: [
      {
        t: "p",
        text: "This feature runs the same time of day across a range of days. The physical machine moves for every day you step through.",
      },
      {
        t: "warn",
        text: "Limit: a simulation can cover a maximum of 15 days.",
      },
      { t: "h", text: "5.1  Setting up" },
      {
        t: "ol",
        items: [
          "Check that Device Status shows **Online**. If it is Offline, Start Simulation is disabled.",
          "Choose a place or coordinates, exactly as in section 4.1. Choose a suggestion from the list (or enter valid coordinates), otherwise Start Simulation stays disabled.",
          "Choose the **Start Date** and **End Date**. The end date cannot be before the start date, and the range cannot be longer than 15 days.",
          "Choose the **Daily Simulation Time**.",
          "Press **Start Simulation**. Day 1 is sent to the machine first, then the simulation screen opens.",
        ],
      },
      {
        t: "p",
        text: "When you choose a new place, the dates and time are set to that place’s current local date and time, and you can change them afterwards. The setup screen also has a **Reset Machine to HOME** button.",
      },
      { t: "h", text: "5.2  During the simulation" },
      {
        t: "p",
        text: "The screen shows “Day X of N”, the date, time, location and time zone, the 3D graphic, and the **Prev**, **Next** and **End & Save PDF** buttons. Below it, a details card shows the same values as section 4.3 for the day on screen.",
      },
      {
        t: "ul",
        items: [
          "**Next / Prev:** the machine moves to that day’s position. Wait until “Sending to machine…” and “Updating graphic…” disappear before pressing again. The buttons are locked while the machine is working.",
          "**End & Save PDF** stays locked until you reach the last day. A hint under the button tells you which day that is.",
        ],
      },
      { t: "h", text: "5.3  Angle Limits in Multi-Day Simulation" },
      {
        t: "ul",
        items: [
          "**45° Warning:** If any day in the selected range has an Arc Angle more than 45° from centre (below 45° or above 135°), the 45° warning popup appears before the simulation starts.",
          "**0°–180° Hard Limit:** The app automatically finds the **first day that is within 0°–180°** and starts from there. Any day whose angles exceed 180° is skipped when sending to the database (a yellow warning banner appears on that day), but all days are still included in the PDF report.",
        ],
      },
      { t: "h", text: "5.4  Ending the simulation" },
      { t: "p", text: "On the last day, press **End & Save PDF**." },
      {
        t: "ol",
        items: [
          "The machine automatically returns to HOME (90° / 90°).",
          "Students are asked for their Name and USN (see section 8.2).",
          "One PDF containing every day (one page per day) is created and saved (see section 8.4).",
        ],
      },
    ],
  },
  {
    id: 6,
    title: "Time Simulation",
    blocks: [
      {
        t: "p",
        text: "Time Simulation steps the machine through a range of times on a single day. You choose one date, a start time, an end time and an interval in minutes, and the app calculates and sends each position in turn.",
      },
      {
        t: "warn",
        text: "Limit: a simulation can cover a maximum of 48 steps. Increase the interval if you need to stay within the limit.",
      },
      { t: "h", text: "6.1  Setting up" },
      {
        t: "ol",
        items: [
          "Check that Device Status shows **Online**. If it is Offline, Start Simulation is disabled and a red hint explains why.",
          "Choose a place or coordinates, exactly as in section 4.1. Choose a suggestion from the list (or enter valid coordinates), otherwise Start Simulation stays disabled.",
          "Choose the **Date**.",
          "Choose the **Start Time** and **End Time**. The end time must be after the start time.",
          "Enter the **Interval (minutes)**. A hint under the field shows how many calculations will be made (for example “7 calculations will be made”).",
          "Press **Start Simulation**. Step 1 is sent to the machine first, then the simulation screen opens.",
        ],
      },
      {
        t: "tip",
        text: "When you choose a new place, the date jumps to that place’s current local date. Start and end times stay as you set them (6:00 AM to 6:00 PM by default).",
      },
      {
        t: "p",
        text: "The setup screen also has a **Reset Machine to HOME** button, which sends the machine to 90° / 90° without starting a simulation.",
      },
      { t: "h", text: "6.2  During the simulation" },
      {
        t: "p",
        text: "The screen shows “Step X of N”, the date, time, interval, location and time zone, the 3D graphic, and the **Prev**, **Next** and **End & Save PDF** buttons. Below it, a details card shows the same values as section 4.3 for the step on screen.",
      },
      {
        t: "ul",
        items: [
          "**Next / Prev:** the machine moves to that step’s position. Wait until “Sending to machine…” and “Updating graphic…” disappear before pressing again. The buttons are locked while the machine is working.",
          "**End & Save PDF** stays locked until you reach the last step. A hint under the button tells you which step that is.",
        ],
      },
      { t: "h", text: "6.3  Angle Limits in Time Simulation" },
      {
        t: "ul",
        items: [
          "**45° Warning:** If any step in the time range has an Arc Angle more than 45° from centre (below 45° or above 135°), the 45° warning popup appears before the simulation starts.",
          "**0°–180° Hard Limit:** The app automatically finds the **first step within 0°–180°** and starts from there. Any step exceeding 180° is skipped for database/machine sending (a yellow warning appears on that step), but every step is still included in the PDF report.",
        ],
      },
      { t: "h", text: "6.4  Ending the simulation" },
      { t: "p", text: "On the last step, press **End & Save PDF**." },
      {
        t: "ol",
        items: [
          "The machine automatically returns to HOME (90° / 90°).",
          "Students are asked for their Name and USN (see section 8.2).",
          "One PDF containing every step (one page per step) is created and saved (see section 8.4).",
        ],
      },
    ],
  },
  {
    id: 7,
    title: "Device Tab",
    blocks: [
      {
        t: "p",
        text: "The Device tab is a live view of the machine. Everything updates automatically.",
      },
      { t: "h", text: "7.1  Device overview" },
      {
        t: "p",
        text: "Shows the device name (SS-001@KLETech), the System Status (Online or Offline), the software version (1.0.0) and the hardware model (SS-001).",
      },
      { t: "h", text: "7.2  Motor telemetry" },
      {
        t: "p",
        text: "There is one card for each motor: **N17 (1)**, **N23 (2)** and **N34 (2)**. Each card shows:",
      },
      {
        t: "ul",
        items: [
          "Motor position in degrees.",
          "A speed gauge in RPM. The colour tells you the speed at a glance:",
        ],
      },
      {
        t: "speed",
        rows: [
          { color: "#94a3b8", label: "Grey", range: "0 RPM (stopped)" },
          { color: GOLD, label: "Gold", range: "1 to 600 RPM (slow)" },
          {
            color: "#10b981",
            label: "Green",
            range: "601 to 1500 RPM (normal)",
          },
          { color: "#ef4444", label: "Red", range: "Above 1500 RPM (high)" },
        ],
      },
      {
        t: "ul",
        items: [
          "**L1 LIMIT** and **L2 LIMIT** indicators. A green indicator means that limit switch is triggered; red means it is not.",
        ],
      },
      {
        t: "p",
        text: "Until the data arrives you will see “Connecting to motors…”. ",
      },
      { t: "h", text: "7.3  Fan control (Cooling Unit)" },
      {
        t: "p",
        text: "The Cooling Unit card shows and controls the machine’s fan.",
      },
      {
        t: "ul",
        items: [
          "The badge shows **SPINNING** or **STOPPED**. The fan icon spins, and spins faster when the RPM is higher.",
          "The RPM gauge shows the real fan speed.",
          {
            text: "**Operation Mode**",
            sub: [
              "**Automatic:** the fan follows the machine’s own automatic signal. The ON and OFF buttons are locked, and a note explains this.",
              "**Manual:** you decide. Press ON or OFF to start or stop the fan.",
            ],
          },
          "“Syncing…” appears briefly while a command is being sent.",
          "Three tiles show the speed (RPM), the mode, and the auto signal (Active or Idle).",
          "**Last synced** shows when the values were last updated.",
          "**Recent activity** lists the last three events, such as mode changes and the fan starting or stopping.",
        ],
      },
      {
        t: "tip",
        text: "Leave the fan in Automatic unless you have a reason to control it yourself.",
      },
    ],
  },
  {
    id: 8,
    title: "Reports",
    blocks: [
      { t: "h", text: "8.1  Single report (Calculation tab)" },
      {
        t: "ol",
        items: [
          "Calculate a position.",
          "Press **Add to Report**. The button changes to “Added”. The same result cannot be added twice.",
          "Repeat for other places or times. The **Saved for report** list shows your entries. Remove one with the ✕, or press **Clear all**.",
          {
            text: "Press **Generate Report**.",
            sub: [
              "If the current result is not in the list yet, the app asks whether to use “Saved only” or “Include it”.",
              "If the list is empty, the report is made for the current result.",
            ],
          },
          "Each entry gets its own page. After the report is generated, the saved list is cleared.",
        ],
      },
      { t: "h", text: "8.2  Student details" },
      {
        t: "p",
        text: "When a student generates a report, a **Student Details** form appears.",
      },
      {
        t: "ul",
        items: [
          "**Name** and **USN / Reg No** are both required (up to 20 characters each). You cannot continue if either is empty.",
          "The form always opens empty. The app does not remember details from a previous report, so type them every time.",
          "Both appear at the top of every page of the PDF, for example “Name: Rahul | USN: 1XX21CS001”.",
          "Admins are not asked. Their reports show “Role: Administrator”.",
        ],
      },
      { t: "h", text: "8.3  What is in the PDF" },
      {
        t: "ul",
        items: [
          "The Heliodon logo, the report title and the date it was generated.",
          "Name and USN (or the Administrator role) and the time you logged in.",
          "For a single report: the location, date, time and time zone. For a simulation: the day number (for example “Day (3/15)”) or step number (for example “Time (3/7)”), date and time.",
          "Latitude, Longitude, Altitude and Azimuth.",
          "A dashed box marked **“Physical Diagram Here”**. This space is for a picture taken by the arc camera. You can print the PDF and attach the photo, or paste the image into the space digitally.",
        ],
      },
      {
        t: "tip",
        text: "A multi-day simulation or a time simulation creates one PDF with one page per day or step. Values above 180° are still included in the PDF even though they are not sent to the machine.",
      },
      { t: "h", text: "8.4  Saving the PDF" },
      {
        t: "ul",
        items: [
          "Your file manager opens so you can choose where to save the PDF (for example Downloads). If you cancel the folder choice, the share menu may be offered instead.",
          "Files are named like Heliodon_MultiDay_Rahul_20261208_1815.pdf or Heliodon_TimeSim_Rahul_20261208_1815.pdf.",
        ],
      },
    ],
  },
  {
    id: 9,
    title: "Control Tab",
    badge: "ADMIN",
    blocks: [
      { t: "p", text: "Use this tab to move the machine by hand." },
      {
        t: "ul",
        items: [
          "**Step size:** choose 2°, 5° or 10°.",
          "**Movement:** use the arrows to move the Arc (up and down) and the Carriage (left and right).",
          "**HOME:** the centre button sends the machine to its starting position (90° / 90°). The Reset button does the same.",
          "**Limits:** the motors are limited, in the app and physically, to 0° to 180°.",
          "**Machine Moving Popup:** while the machine is moving to a new target, a popup is shown and stays visible until the target is reached.",
        ],
      },
    ],
  },
  {
    id: 10,
    title: "Calibration Tab",
    badge: "ADMIN",
    blocks: [
      {
        t: "p",
        text: "Use this tab to re-align the motors when they have drifted out of step with the app.",
      },
      {
        t: "ol",
        items: [
          "Make sure the device is **Online**.",
          "Press **Calibrate All**, or calibrate a single motor (Arc, Carriage or Carrier).",
          "The app records the calibration date and shows a success message.",
        ],
      },
    ],
  },
  {
    id: 11,
    title: "Emergency Stop",
    blocks: [
      {
        t: "warn",
        text: "If the machine moves incorrectly or there is any safety risk, press the red Emergency Stop button straight away.",
      },
      {
        t: "ul",
        items: [
          "It sits in the bottom navigation bar of the app (and in the header for admins).",
          "It stops all motors immediately.",
          "It does **not** return the machine to HOME. It stops it where it is.",
        ],
      },
    ],
  },
  {
    id: 12,
    title: "If the Device Is Offline",
    blocks: [
      { t: "p", text: "When the status shows **Offline**:" },
      {
        t: "ul",
        items: [
          "All controls and simulations are disabled and no commands can be sent.",
          "Check that the machine is powered on.",
          "Check that its Wi-Fi network is available.",
          "The app reconnects by itself once the machine is back online.",
        ],
      },
    ],
  },
  {
    id: 13,
    title: "Safety",
    blocks: [
      {
        t: "ul",
        items: [
          "Never force the motors by hand while the machine is powered on.",
          "The app blocks commands outside 0° to 180°, but always watch the machine while it moves, especially during a Multi-Day Simulation or Time Simulation.",
          "Keep hands and objects clear of the arc and carriage.",
          "A **45° warning** is shown when the arc angle is near the edge of its safe range (below 45° or above 135°). Confirm the area is clear before proceeding.",
          "While the machine is moving, a popup remains on screen until it reaches the target position — do not touch the mechanism during this time.",
          "Press **Emergency Stop** first if anything looks wrong.",
        ],
      },
    ],
  },
  {
    id: 14,
    title: "Troubleshooting",
    blocks: [
      {
        t: "table",
        head: ["Problem", "What to do"],
        rows: [
          [
            "“Place not found”",
            "Type a more specific name, or choose one from the suggestions.",
          ],
          [
            "“Couldn’t detect the time zone”",
            "Check your internet connection and try again.",
          ],
          [
            "Send to Machine is greyed out",
            "You need a calculated result and the device must be Online.",
          ],
          [
            "“Cannot send: angles must be 0°–180°”",
            "The calculated motor angle is outside 0°–180°. The machine cannot move beyond this limit. You can still generate the PDF report.",
          ],
          [
            "“Motor angle is outside 0°–180°” banner",
            "Calculation and report are still available, but sending to the machine is blocked for that result/day/step.",
          ],
          [
            "Start Simulation is greyed out",
            "Choose a place from the suggestions (or enter coordinates) and check that the device is Online.",
          ],
          [
            "“Limit Exceeded” (Multi-Day)",
            "The date range is longer than 15 days. Shorten it.",
          ],
          [
            "“Limit Exceeded” (Time Sim)",
            "The number of steps is more than 48. Increase the interval or shorten the time range.",
          ],
          [
            "End & Save PDF is greyed out",
            "Step through to the last day or step with the Next button.",
          ],
          [
            "The PDF was not saved",
            "Choose a folder when the file manager opens, and check your phone’s storage.",
          ],
          [
            "Cannot log in or forgot details",
            "Contact the developer for username or password recovery.",
          ],
        ],
      },
    ],
  },
  {
    id: 15,
    title: "Glossary",
    blocks: [
      {
        t: "table",
        head: ["Term", "Meaning"],
        rows: [
          ["Azimuth", "The compass direction of the sun, measured from north."],
          ["Altitude", "How high the sun is above the horizon."],
          [
            "Zenith angle",
            "The angle between the sun and straight overhead (90° minus altitude).",
          ],
          ["Arc angle", "The position of the arc motor (Motor 1)."],
          ["Carriage angle", "The position of the carriage motor (Motor 2)."],
          [
            "Motor steps",
            "The motor angle expressed as steps (100 steps per degree).",
          ],
          [
            "Civil, Nautical, Astronomical twilight",
            "Stages of darkness between day and full night, used for the colours in the Day chart.",
          ],
          ["HOME", "The starting position of the machine (90° / 90°)."],
          [
            "USN / Reg No",
            "The student’s university seat or registration number.",
          ],
          [
            "Time Simulation",
            "Stepping the machine through a range of times on a single day, at a fixed interval.",
          ],
          [
            "45° Warning",
            "A safety popup shown when the arc angle is more than 45° away from the 90° centre (i.e. below 45° or above 135°).",
          ],
          [
            "0°–180° Limit",
            "The physical range of the motors. Values outside this range are calculated for reports but are never sent to the machine/database.",
          ],
          [
            "Machine Moving Popup",
            "A popup that appears when the machine starts moving and stays visible until it reaches its target angle.",
          ],
        ],
      },
    ],
  },
];

// ─── Small render helpers ────────────────────────────────────────────────────
// Renders text with **bold** segments.
const Rich = ({ text, style }: { text: string; style?: any }) => (
  <Text style={style}>
    {text.split("**").map((part, i) =>
      i % 2 === 1 ? (
        <Text key={i} style={s.bold}>
          {part}
        </Text>
      ) : (
        part
      ),
    )}
  </Text>
);

const ListItems = ({ items, ordered }: { items: Item[]; ordered: boolean }) => (
  <View style={s.list}>
    {items.map((it, i) => {
      const text = typeof it === "string" ? it : it.text;
      const sub = typeof it === "string" ? [] : it.sub;
      return (
        <View key={i}>
          <View style={s.listRow}>
            {ordered ? (
              <View style={s.numDot}>
                <Text style={s.numDotText}>{i + 1}</Text>
              </View>
            ) : (
              <View style={s.bulletWrap}>
                <View style={s.bullet} />
              </View>
            )}
            <Rich text={text} style={s.bodyText} />
          </View>
          {sub.map((x, j) => (
            <View key={j} style={[s.listRow, s.subRow]}>
              <View style={s.bulletWrap}>
                <View style={s.subBullet} />
              </View>
              <Rich text={x} style={s.bodyText} />
            </View>
          ))}
        </View>
      );
    })}
  </View>
);

const renderBlock = (b: Block, i: number) => {
  switch (b.t) {
    case "p":
      return <Rich key={i} text={b.text} style={[s.bodyText, s.para]} />;
    case "h":
      return (
        <Text key={i} style={s.subHeading}>
          {b.text}
        </Text>
      );
    case "ul":
      return <ListItems key={i} items={b.items} ordered={false} />;
    case "ol":
      return <ListItems key={i} items={b.items} ordered />;
    case "table":
      return (
        <View key={i} style={s.table}>
          <View style={[s.tr, s.trHead]}>
            <Text style={[s.th, s.tdLeft]}>{b.head[0]}</Text>
            <Text style={[s.th, s.tdRight]}>{b.head[1]}</Text>
          </View>
          {b.rows.map((r, j) => (
            <View
              key={j}
              style={[
                s.tr,
                j % 2 === 1 && s.trAlt,
                j === b.rows.length - 1 && s.trLast,
              ]}
            >
              <Text style={[s.tdKey, s.tdLeft]}>{r[0]}</Text>
              <Text style={[s.tdVal, s.tdRight]}>{r[1]}</Text>
            </View>
          ))}
        </View>
      );
    case "speed":
      return (
        <View key={i} style={s.speedBox}>
          {b.rows.map((r) => (
            <View key={r.label} style={s.speedRow}>
              <View style={[s.speedDot, { backgroundColor: r.color }]} />
              <Text style={s.speedLabel}>{r.label}</Text>
              <Text style={s.speedRange}>{r.range}</Text>
            </View>
          ))}
        </View>
      );
    case "tip":
      return (
        <View key={i} style={[s.callout, s.tipBox]}>
          <Lightbulb size={16} color={GOLD_DARK} style={s.calloutIcon} />
          <Rich text={b.text} style={[s.calloutText, { color: "#7a5a0c" }]} />
        </View>
      );
    case "warn":
      return (
        <View key={i} style={[s.callout, s.warnBox]}>
          <AlertTriangle size={16} color={DANGER} style={s.calloutIcon} />
          <Rich text={b.text} style={[s.calloutText, { color: "#991b1b" }]} />
        </View>
      );
  }
};

// ─── Accordion card ──────────────────────────────────────────────────────────
const SectionCard = ({
  section,
  open,
  onToggle,
}: {
  section: Section;
  open: boolean;
  onToggle: () => void;
}) => (
  <View style={[s.card, open && s.cardOpen]}>
    <TouchableOpacity
      style={s.cardHead}
      activeOpacity={0.7}
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${section.id}. ${section.title}`}
    >
      <View style={[s.numBadge, open && s.numBadgeOpen]}>
        <Text style={[s.numBadgeText, open && s.numBadgeTextOpen]}>
          {section.id}
        </Text>
      </View>
      <Text style={s.cardTitle} numberOfLines={2}>
        {section.title}
      </Text>
      {!!section.badge && (
        <View style={s.rolePill}>
          <ShieldCheck size={11} color={GOLD_DARK} />
          <Text style={s.rolePillText}>{section.badge}</Text>
        </View>
      )}
      {open ? (
        <ChevronUp size={18} color={GOLD_DARK} />
      ) : (
        <ChevronDown size={18} color={MUTED} />
      )}
    </TouchableOpacity>

    {open && (
      <View style={s.cardBody}>
        <View style={s.bodyDivider} />
        {section.blocks.map(renderBlock)}
      </View>
    )}
  </View>
);

// ═════════════════════════════════════════════════════════════════════════════
type Props = {
  visible: boolean;
  onClose: () => void;
};

const UserManual = ({ visible, onClose }: Props) => {
  const { width, height } = useWindowDimensions();
  // All sections start collapsed; the user opens them manually.
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const scrollRef = useRef<any>(null);
  const anim = useRef(new Animated.Value(0)).current;

  // Sheet size: nearly full screen on phones, centred card on tablets
  const sheetW = Math.min(width - 24, 760);
  const sheetH = Math.min(height * 0.92, 900);

  useEffect(() => {
    if (!visible) return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [visible]);

  const allOpen = SECTIONS.every((x) => open[x.id]);
  const toggleAll = () => {
    const next: Record<number, boolean> = {};
    SECTIONS.forEach((x) => (next[x.id] = !allOpen));
    setOpen(next);
  };
  const toggle = (id: number) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={s.overlay}>
        {/* tap outside to close */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            s.sheet,
            {
              width: sheetW,
              height: sheetH,
              opacity: anim,
              transform: [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [28, 0],
                  }),
                },
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.97, 1],
                  }),
                },
              ],
            },
          ]}
        >
          {/* ── Header ── */}
          <View style={s.header}>
            <View style={s.headerIcon}>
              <BookOpen size={22} color={GOLD} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.eyebrow}>HELIODON</Text>
              <Text style={s.title}>User Manual</Text>
              <Text style={s.subtitle}>
                Version 1.0 · Solar Simulator & IoT Control · December 2026
              </Text>
            </View>
            <TouchableOpacity
              style={s.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={8}
              accessibilityLabel="Close user manual"
            >
              <X size={18} color="#fff" />
            </TouchableOpacity>
          </View>
          <View style={s.headerAccent} />

          {/* ── Toolbar ── */}
          <View style={s.toolbar}>
            <Text style={s.toolbarText}>{SECTIONS.length} sections</Text>
            <TouchableOpacity
              onPress={toggleAll}
              activeOpacity={0.7}
              hitSlop={8}
            >
              <Text style={s.toolbarLink}>
                {allOpen ? "Collapse all" : "Expand all"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── Sections ── */}
          <ScrollView
            ref={scrollRef}
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {SECTIONS.map((sec) => (
              <SectionCard
                key={sec.id}
                section={sec}
                open={!!open[sec.id]}
                onToggle={() => toggle(sec.id)}
              />
            ))}

            <View style={s.endNote}>
              <View style={s.endLine} />
              <Text style={s.endText}>
                Proudly made in India by AK Software Developers and Dimensify3D.
                {"\n"}© 2026 AK Software Developers. All rights reserved.
              </Text>
            </View>
          </ScrollView>

          {/* ── Footer button ── */}
          <View style={s.footer}>
            <TouchableOpacity
              style={s.doneBtn}
              onPress={onClose}
              activeOpacity={0.85}
            >
              <Text style={s.doneText}>Close</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

export default UserManual;

// ─── Styles ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(11,20,40,0.62)",
    alignItems: "center",
    justifyContent: "center",
  },
  sheet: {
    backgroundColor: PAGE_BG,
    borderRadius: 24,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 16,
  },

  // header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: NAVY,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
  },
  headerIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "rgba(242,181,58,0.14)",
    borderWidth: 1,
    borderColor: "rgba(242,181,58,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    color: GOLD,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.6,
  },
  title: { color: "#fff", fontSize: 21, fontWeight: "800", marginTop: 1 },
  subtitle: {
    color: "rgba(255,255,255,0.68)",
    fontSize: 11,
    marginTop: 3,
    lineHeight: 15,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  headerAccent: { height: 3, backgroundColor: GOLD },

  // toolbar
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 4,
  },
  toolbarText: {
    fontSize: 11,
    fontWeight: "700",
    color: MUTED,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  toolbarLink: { fontSize: 13, fontWeight: "700", color: GOLD_DARK },

  scroll: { flex: 1 },
  scrollContent: { padding: 14, paddingTop: 8, paddingBottom: 20 },

  // accordion card
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 10,
    overflow: "hidden",
  },
  cardOpen: {
    borderColor: GOLD,
    shadowColor: NAVY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 56,
  },
  numBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#eef2f8",
    alignItems: "center",
    justifyContent: "center",
  },
  numBadgeOpen: { backgroundColor: NAVY },
  numBadgeText: { fontSize: 13, fontWeight: "800", color: NAVY },
  numBadgeTextOpen: { color: GOLD },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: NAVY },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: GOLD_TINT,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: "800",
    color: GOLD_DARK,
    letterSpacing: 0.6,
  },
  cardBody: { paddingHorizontal: 14, paddingBottom: 14 },
  bodyDivider: { height: 1, backgroundColor: BORDER, marginBottom: 12 },

  // text
  bodyText: { flex: 1, fontSize: 14, lineHeight: 21, color: "#334155" },
  para: { flex: 0, marginBottom: 10 },
  bold: { fontWeight: "700", color: INK },
  subHeading: {
    fontSize: 13,
    fontWeight: "800",
    color: NAVY,
    marginTop: 8,
    marginBottom: 8,
    letterSpacing: 0.2,
  },

  // lists
  list: { marginBottom: 10, gap: 8 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  subRow: { marginLeft: 22, marginTop: 6 },
  bulletWrap: {
    width: 14,
    height: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: GOLD },
  subBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: GOLD_DARK,
  },
  numDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -0.5,
  },
  numDotText: { fontSize: 11, fontWeight: "800", color: GOLD },

  // callouts
  callout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  calloutIcon: { marginTop: 2 },
  calloutText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: "500" },
  tipBox: { backgroundColor: GOLD_TINT, borderColor: "#fde7ad" },
  warnBox: { backgroundColor: DANGER_BG, borderColor: "#fecaca" },

  // tables
  table: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 10,
  },
  tr: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  trHead: { backgroundColor: NAVY, borderBottomWidth: 0, paddingVertical: 9 },
  trAlt: { backgroundColor: "#f8fafc" },
  trLast: { borderBottomWidth: 0 },
  th: {
    fontSize: 11,
    fontWeight: "800",
    color: GOLD,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  tdKey: { fontSize: 13, fontWeight: "700", color: NAVY, lineHeight: 19 },
  tdVal: { fontSize: 13, color: "#334155", lineHeight: 19 },
  tdLeft: { flex: 4 },
  tdRight: { flex: 6 },

  // speed colour key
  speedBox: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 10,
  },
  speedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  speedDot: { width: 12, height: 12, borderRadius: 6 },
  speedLabel: { width: 52, fontSize: 13, fontWeight: "700", color: NAVY },
  speedRange: { flex: 1, fontSize: 13, color: "#334155" },

  // end note + footer
  endNote: { alignItems: "center", marginTop: 14, paddingHorizontal: 12 },
  endLine: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: GOLD,
    marginBottom: 10,
  },
  endText: { fontSize: 11, color: MUTED, textAlign: "center", lineHeight: 17 },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  doneBtn: {
    height: 50,
    borderRadius: 12,
    backgroundColor: NAVY,
    borderBottomWidth: 3,
    borderBottomColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: {
    color: GOLD,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
});
