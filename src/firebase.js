import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAXN8QXFur8qqvslTm8LCHk-qL0aCwSXG4",
  authDomain: "business-software-700db.firebaseapp.com",
  projectId: "business-software-700db",
  storageBucket: "business-software-700db.firebasestorage.app",
  messagingSenderId: "967752767631",
  appId: "1:967752767631:web:f647252ffdc792846af8fa",
  measurementId: "G-LXP21NJ6WX"
};

// Initialize Firebase App, Firestore, and Auth
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
