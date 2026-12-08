import { initializeApp } from "firebase/app";
import { getDatabase, ref, onValue, update } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database
export const db = getDatabase(app);

// ── GLOBAL DEVICE OFFLINE TIMER (Set to 20 minutes for testing) ──
let offlineTimer: ReturnType<typeof setTimeout> | null = null;

onValue(ref(db, "device/online"), (snapshot) => {
  const isOnline = snapshot.val() === true;

  // Clear any existing timer to reset the countdown
  if (offlineTimer) {
    clearTimeout(offlineTimer);
    offlineTimer = null;
  }

  // If the device just said "I am online", start the timer
  if (isOnline) {
    offlineTimer = setTimeout(async () => {
      try {
        await update(ref(db, "device"), { online: false });
      } catch (error) {
        console.error("Failed to set device offline after 20 minutes:", error);
      }
    }, 1200000); // 1,200,000 milliseconds = 20 minutes
  }
});