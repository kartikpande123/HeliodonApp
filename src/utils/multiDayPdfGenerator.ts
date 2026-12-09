import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Alert, Platform } from "react-native";

export type SimulationDay = {
  dateStr: string;
  timeStr: string;
  lat: string;
  lon: string;
  altitude: string;
  azimuth: string;
  arcAngle: string;
  carriageAngle: string;
};

export type AuthDetails = {
  role: "student" | "admin";
  name?: string;
  usn?: string; // NEW: student USN / Reg No
  loginTime: string;
};

// Max simulation length. All days go into ONE PDF (one page per day).
export const MAX_SIM_DAYS = 15;

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pad2 = (n: number) => String(n).padStart(2, "0");

const makeFileName = (studentName?: string) => {
  const d = new Date();
  const timeStr = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;
  const safeName = studentName
    ? studentName.replace(/[^a-z0-9]/gi, "_").substring(0, 10)
    : "Simulation";
  return `Heliodon_MultiDay_${safeName}_${timeStr}`;
};

const saveToAndroidFolder = async (uri: string, name: string) => {
  const SAF = FileSystem.StorageAccessFramework;
  const permission = await SAF.requestDirectoryPermissionsAsync();
  if (!permission.granted) return false;
  const data = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const target = await SAF.createFileAsync(
    permission.directoryUri,
    name,
    "application/pdf",
  );
  await FileSystem.writeAsStringAsync(target, data, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return true;
};

const getLogoBase64 = async () => {
  try {
    const asset = Asset.fromModule(require("../../assets/images/logo.png"));
    await asset.downloadAsync();
    if (!asset.localUri) return "";
    const base64 = await FileSystem.readAsStringAsync(asset.localUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return `data:image/png;base64,${base64}`;
  } catch (e) {
    return "";
  }
};

export const generateMultiDayPDF = async (
  days: SimulationDay[],
  auth: AuthDetails,
) => {
  if (!days || days.length === 0) return;

  try {
    const loginString = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(auth.loginTime));
    const logoBase64 = await getLogoBase64();

    // Student: show Name and USN side by side
    const userInfoHtml =
      auth.role === "student"
        ? `<strong>Name:</strong> ${esc(auth.name || "Student")}${
            auth.usn
              ? ` &nbsp;|&nbsp; <strong>USN:</strong> ${esc(auth.usn)}`
              : ""
          }`
        : `<strong>Role:</strong> Administrator`;

    // ONE PDF containing every day (one page per day)
    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Heliodon Simulation Report</title>
          <style>
            @page { size: A4; margin: 15mm; }
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            .page-container { page-break-after: always; display: flex; flex-direction: column; height: 100%; }
            .page-container:last-child { page-break-after: auto; }
            .report-box { border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; background-color: #ffffff; height: 52%; display: flex; flex-direction: column; box-sizing: border-box; }
            .header { text-align: center; margin-bottom: 16px; border-bottom: 3px solid #f2b53a; padding-bottom: 12px; display: flex; align-items: center; justify-content: center; gap: 12px; }
            .logo { width: 48px; height: 48px; flex-shrink: 0; background-repeat: no-repeat; background-position: center; background-size: contain; ${
              logoBase64 ? `background-image: url('${logoBase64}');` : ""
            } }
            .header h1 { color: #0b1428; margin: 0; font-size: 24px; font-weight: 900; }
            .header p { color: #64748b; margin: 4px 0 0 0; font-size: 13px; font-weight: 600; }
            .user-info { display: flex; justify-content: space-between; font-size: 13px; background: #f8fafc; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; border: 1px solid #e2e8f0; font-weight: 600; }
            .summary-block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
            .summary-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 15px; }
            .summary-row:last-child { margin-bottom: 0; }
            .summary-key { font-weight: 800; color: #c48a14; text-transform: uppercase; font-size: 12px; }
            .summary-value { font-weight: 800; color: #0b1428; text-align: right; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex-grow: 1; }
            .data-item { background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #e2e8f0; border-left: 4px solid #f2b53a; display: flex; flex-direction: column; justify-content: center; }
            .data-key { font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 2px; }
            .data-value { font-size: 16px; font-weight: 800; color: #0b1428; }
            .footer-note { text-align: center; font-size: 11px; color: #94a3b8; margin-top: auto; padding-top: 12px; font-weight: 600; }
            .diagram-space { height: 43%; border: 2px dashed #cbd5e1; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 18px; font-weight: 700; margin-top: 3%; }
          </style>
        </head>
        <body>
          ${days
            .map(
              (r, index) => `
            <div class="page-container">
              <div class="report-box">
                <div class="header">
                  ${logoBase64 ? `<div class="logo"></div>` : ""}
                  <div>
                    <h1>Heliodon Sim Report</h1>
                    <p>Generated on ${new Date().toLocaleDateString()}</p>
                  </div>
                </div>
                <div class="user-info">
                  <span>${userInfoHtml}</span>
                  <span><strong>Logged in:</strong> ${loginString}</span>
                </div>
                <div class="summary-block">
                  <div class="summary-row">
                    <span class="summary-key">Day (${index + 1}/${days.length})</span>
                    <span class="summary-value">${r.dateStr} | ${r.timeStr}</span>
                  </div>
                </div>

                <div class="grid">
                  <div class="data-item"><div class="data-key">Latitude</div><div class="data-value">${r.lat}°</div></div>
                  <div class="data-item"><div class="data-key">Longitude</div><div class="data-value">${r.lon}°</div></div>
                  <div class="data-item"><div class="data-key">Altitude</div><div class="data-value">${r.altitude}°</div></div>
                  <div class="data-item"><div class="data-key">Azimuth</div><div class="data-value">${r.azimuth}°</div></div>
                </div>

                <div class="footer-note">This is a machine generated report.</div>
              </div>
              <div class="diagram-space">Physical Diagram Here</div>
            </div>
          `,
            )
            .join("")}
        </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html: htmlContent });
    const fileNameToUse = makeFileName(
      auth.role === "student" ? auth.name : undefined,
    );

    // Android: save to a chosen folder. iOS / fallback: share sheet.
    if (
      Platform.OS === "android" &&
      (await saveToAndroidFolder(uri, fileNameToUse))
    ) {
      Alert.alert("Success", `${fileNameToUse}.pdf saved.`);
    } else if (await Sharing.isAvailableAsync()) {
      const namedUri = `${FileSystem.cacheDirectory}${fileNameToUse}.pdf`;
      await FileSystem.copyAsync({ from: uri, to: namedUri });
      await Sharing.shareAsync(namedUri, {
        mimeType: "application/pdf",
        dialogTitle: "Save Report",
        UTI: "com.adobe.pdf",
      });
    }
  } catch (error: any) {
    console.error("PDF Generation Error:", error);
    Alert.alert("Error", "Failed to generate PDF report.");
  }
};
