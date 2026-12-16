import { doc, getDoc, setDoc } from "firebase/firestore";
import { getFirebaseClients } from "./firebase";
import type { UserPreferencesDoc } from "./types";

export async function loadUserPreferences(
  uid: string
): Promise<UserPreferencesDoc | null> {
  const { db } = getFirebaseClients();
  if (!db) return null;

  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  return snap.data() as UserPreferencesDoc;
}

export async function saveUserPreferences(
  uid: string,
  prefs: Partial<UserPreferencesDoc>
): Promise<void> {
  const { db } = getFirebaseClients();
  if (!db) return;

  const ref = doc(db, "users", uid);
  await setDoc(
    ref,
    {
      ...prefs,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}
