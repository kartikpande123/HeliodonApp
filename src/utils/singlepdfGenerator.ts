// src/utils/singlepdfGenerator.ts
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Alert, Platform } from "react-native";

export type ReportData = {
  id: string;
  place: string;
  lat: string;
  lon: string;
  tz: string;
  date: string;
  time: string;
  altitude: string;
  azimuth: string;
  arcAngle: string;
  carriageAngle: string;
  sunrise: string;
  sunset: string;
};

// New Auth Details Type
export type AuthDetails = {
  role: "student" | "admin";
  name?: string; // e.g. "John Doe (1RV20CS001)"
  loginTime: string; // ISO string
};

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const pad2 = (n: number) => String(n).padStart(2, "0");

const makeFileName = () => {
  const d = new Date();
  return `Heliodon_Report_${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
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

export const generatePDF = async (reports: ReportData[], auth: AuthDetails) => {
  if (!reports || reports.length === 0) return;

  try {
    const loginDate = new Date(auth.loginTime);
    const loginString = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(loginDate);

    // Build the user info header block
    const userHeaderHtml = `
      <div style="margin-bottom: 20px; padding: 10px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; font-size: 12px; display: flex; justify-content: space-between;">
        <div>
          <strong style="color: #0f172a;">User:</strong> ${auth.role === "student" ? esc(auth.name || "Student") : "Administrator"}
        </div>
        <div>
          <strong style="color: #0f172a;">Logged in:</strong> ${loginString}
        </div>
      </div>
    `;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Heliodon Report</title>
          <style>
            @page { margin: 20mm; }
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
            
            .report-page { 
              height: 45vh; /* Takes roughly half the page height */
              page-break-after: always;
              display: flex;
              flex-direction: column;
              border: 1px solid #e3e8f1; 
              border-radius: 12px; 
              padding: 20px;
              margin-bottom: 10px;
            }
            
            .header { text-align: center; margin-bottom: 15px; border-bottom: 2px solid #f2b53a; padding-bottom: 10px; }
            .header h1 { color: #0b1428; margin: 0; font-size: 20px; }
            .header p { color: #64748b; margin: 5px 0 0 0; font-size: 12px; }
            
            .report-header { display: flex; justify-content: space-between; border-bottom: 1px solid #e3e8f1; padding-bottom: 8px; margin-bottom: 12px; }
            .place-name { font-weight: bold; font-size: 16px; color: #0b1428; }
            .date { color: #64748b; font-size: 13px; }
            
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; flex-grow: 1; }
            .data-item { background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #f1f5f9; }
            .label { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 4px; }
            .value { font-size: 15px; font-weight: bold; color: #0b1428; }
            
            .manual-space { 
              height: 45vh; /* Bottom half reserved for manual */
              display: flex;
              align-items: center;
              justify-content: center;
              border: 2px dashed #cbd5e1;
              border-radius: 12px;
              color: #94a3b8;
              font-size: 14px;
              page-break-after: always;
            }
            .manual-space:last-child { page-break-after: auto; }
          </style>
        </head>
        <body>
          ${reports.map((r, index) => `
            <div class="report-page">
              <div class="header">
                <h1>Heliodon Solar Report</h1>
                <p>Generated on ${new Date().toLocaleDateString()}</p>
              </div>
              
              ${userHeaderHtml}

              <div class="report-header">
                <span class="place-name">${index + 1}. ${esc(r.place)}</span>
                <span class="date">${r.date} | ${r.time} (${r.tz})</span>
              </div>
              <div class="grid">
                <div class="data-item"><div class="label">Latitude</div><div class="value">${r.lat}°</div></div>
                <div class="data-item"><div class="label">Longitude</div><div class="value">${r.lon}°</div></div>
                <div class="data-item"><div class="label">Altitude</div><div class="value">${r.altitude}°</div></div>
                <div class="data-item"><div class="label">Azimuth</div><div class="value">${r.azimuth}°</div></div>
                <div class="data-item"><div class="label">Arc Motor Angle</div><div class="value">${r.arcAngle}°</div></div>
                <div class="data-item"><div class="label">Carriage Motor Angle</div><div class="value">${r.carriageAngle}°</div></div>
                <div class="data-item"><div class="label">Sunrise</div><div class="value">${r.sunrise}</div></div>
                <div class="data-item"><div class="label">Sunset</div><div class="value">${r.sunset}</div></div>
              </div>
            </div>
            
            <div class="manual-space">
              [ Space reserved for User Manual Image ]
            </div>
          `).join('')}
        </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html: htmlContent });
    const name = makeFileName();

    if (Platform.OS === "android" && (await saveToAndroidFolder(uri, name))) {
      Alert.alert("Downloaded", `${name}.pdf saved to the selected folder.`);
      return;
    }

    if (await Sharing.isAvailableAsync()) {
      const namedUri = `${FileSystem.cacheDirectory}${name}.pdf`;
      await FileSystem.copyAsync({ from: uri, to: namedUri });
      await Sharing.shareAsync(namedUri, {
        mimeType: "application/pdf",
        dialogTitle: "Save Heliodon Report",
        UTI: "com.adobe.pdf",
      });
    } else {
      Alert.alert("Error", "Saving or sharing is not available on this device.");
    }
  } catch (error: any) {
    console.error("PDF Generation Error:", error);
    Alert.alert("Error", "Failed to generate PDF report.");
  }
};