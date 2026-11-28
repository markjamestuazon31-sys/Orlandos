import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAuth } from 'firebase/auth';

// ============================================
// Your Firebase Config (Orlando's Grill Tracker)
// ============================================

const firebaseConfig = {
  apiKey: "AIzaSyClQ9Uk3QulvNK7qVZxnC4XLdKfomg4gtc",
  authDomain: "orlandos-grill-tracker.firebaseapp.com",
  // IMPORTANT: You still need to create the Realtime Database
  // and replace this databaseURL with the real one from Firebase Console
  databaseURL: "https://orlandos-grill-tracker-default-rtdb.firebaseio.com",
  projectId: "orlandos-grill-tracker",
  storageBucket: "orlandos-grill-tracker.firebasestorage.app",
  messagingSenderId: "123986098086",
  appId: "1:123986098086:web:6c7326924b470e5c130167",
  measurementId: "G-F09H3YR4BT"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export default app;
