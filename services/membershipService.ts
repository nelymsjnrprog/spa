import { db, functions } from "../core/firebase";
import { httpsCallable } from "firebase/functions";
import {
  doc, getDoc, setDoc, onSnapshot, collection, query, orderBy, limit, getDocs, where,
  writeBatch, DocumentReference
} from "firebase/firestore";
import { MembershipSettings, MembershipLevelSettings, PaymentRecord, UserProfile } from "../core/types";

const SETTINGS_DOC_ID = "config";

/**
 * Default settings when none exist in Firestore yet
 */
const DEFAULT_SETTINGS: MembershipSettings = {
  form1: { paymentRequired: false, price: 0 },
  form2: { paymentRequired: false, price: 0 },
  form3: { paymentRequired: false, price: 0 },
  candidate: { paymentRequired: false, price: 0 },
};

/**
 * Map UI level string (100, 200, 300) to Firestore field name (form1, form2, form3)
 */
const levelToFormKey = (level: string): keyof MembershipSettings => {
  switch (level) {
    case '100': return 'form1';
    case '200': return 'form2';
    case '300': return 'form3';
    case 'Candidate': return 'candidate';
    default: return 'form1';
  }
};

/**
 * membershipService — Membership Settings & Payment Records
 */
export const membershipService = {

  /**
   * Revoke all successful payments linked to a student and reset membership access.
   */
  async revokeStudentPayments(student: Pick<UserProfile, "uid" | "email">): Promise<string[]> {
    const paymentsCollection = collection(db, "payments");
    const paymentQueries = [
      getDocs(query(paymentsCollection, where("userId", "==", student.uid))),
    ];
    const email = student.email?.trim();
    if (email) {
      paymentQueries.push(getDocs(query(paymentsCollection, where("email", "==", email))));
      const normalizedEmail = email.toLowerCase();
      if (normalizedEmail !== email) {
        paymentQueries.push(getDocs(query(paymentsCollection, where("email", "==", normalizedEmail))));
      }
    }
    const paymentSnapshots = await Promise.all(paymentQueries);

    const paymentRefs = new Map<string, DocumentReference>();
    for (const paymentDoc of paymentSnapshots.flatMap(snapshot => snapshot.docs)) {
      if (paymentDoc.data().status === "success") {
        paymentRefs.set(paymentDoc.id, paymentDoc.ref);
      }
    }

    const paymentEntries = [...paymentRefs.entries()];
    const userRef = doc(db, "users", student.uid);
    if (paymentEntries.length === 0) {
      const batch = writeBatch(db);
      batch.update(userRef, { membershipStatus: "pending", paid: false });
      await batch.commit();
      return [];
    }

    for (let start = 0; start < paymentEntries.length; start += 499) {
      const entries = paymentEntries.slice(start, start + 499);
      const batch = writeBatch(db);
      for (const [, paymentRef] of entries) {
        batch.update(paymentRef, { status: "revoked" });
      }
      if (start + entries.length === paymentEntries.length) {
        batch.update(userRef, { membershipStatus: "pending", paid: false });
      }
      await batch.commit();
    }

    return paymentEntries.map(([paymentId]) => paymentId);
  },

  /**
   * Get membership settings (one-time fetch)
   */
  async getMembershipSettings(): Promise<MembershipSettings> {
    try {
      const docRef = doc(db, "membership_settings", SETTINGS_DOC_ID);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { ...DEFAULT_SETTINGS, ...docSnap.data() } as MembershipSettings;
      }
      return DEFAULT_SETTINGS;
    } catch (err) {
      console.error("Failed to fetch membership settings:", err);
      return DEFAULT_SETTINGS;
    }
  },

  /**
   * Subscribe to membership settings (real-time)
   */
  subscribeMembershipSettings(callback: (settings: MembershipSettings) => void) {
    const docRef = doc(db, "membership_settings", SETTINGS_DOC_ID);
    return onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        callback({ ...DEFAULT_SETTINGS, ...snap.data() } as MembershipSettings);
      } else {
        callback(DEFAULT_SETTINGS);
      }
    }, (error) => {
      console.error("Membership settings listener error:", error);
      callback(DEFAULT_SETTINGS);
    });
  },

  /**
   * Update settings for all levels (super_admin only)
   */
  async updateAllSettings(settings: MembershipSettings): Promise<void> {
    const docRef = doc(db, "membership_settings", SETTINGS_DOC_ID);
    await setDoc(docRef, settings, { merge: true });
  },

  /**
   * Update settings for a single level (super_admin only)
   */
  async updateLevelSettings(level: string, settings: MembershipLevelSettings): Promise<void> {
    const formKey = levelToFormKey(level);
    const docRef = doc(db, "membership_settings", SETTINGS_DOC_ID);
    await setDoc(docRef, { [formKey]: settings }, { merge: true });
  },

  /**
   * Get settings for a specific level
   */
  getFormLevelSettings(settings: MembershipSettings, level: string): MembershipLevelSettings {
    const formKey = levelToFormKey(level);
    return settings[formKey] || { paymentRequired: false, price: 0 };
  },

  /**
   * Get recent payments (admin view)
   */
  async getRecentPayments(maxResults: number = 50): Promise<PaymentRecord[]> {
    const q = query(
      collection(db, "payments"),
      orderBy("createdAt", "desc"),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      // Handle both number and Timestamp
      let createdAt = data.createdAt;
      if (createdAt && typeof createdAt.toDate === 'function') {
        createdAt = createdAt.toDate().getTime();
      } else if (!createdAt) {
        createdAt = Date.now();
      }

      return { 
        ...data,
        id: d.id, 
        createdAt 
      } as PaymentRecord;
    });
  },

  /** Centralized membership access for payment-required routes. */
  checkAccess(profile: UserProfile | null, settings: MembershipSettings): boolean {
    if (!profile) return false;
    if (profile.role === 'admin') return true; 
    
    // Keep legacy paid profiles aligned with the Firestore access rules.
    if (profile.membershipStatus === 'active' || profile.paid === true) return true;

    // Levels configured without a required payment remain freely accessible.
    const levelSettings = this.getFormLevelSettings(settings, profile.level || '100');
    return levelSettings.paymentRequired === false;
  },

  /**
   * Activate membership for an existing user 
   */
  async activateMembership(reference: string): Promise<void> {
    const activate = httpsCallable(functions, "activateMembership");
    await activate({ reference });
  },

  /**
   * Check if a user has a successful payment record for a specific level
   */
  async hasPaidForLevel(userId: string, level: string): Promise<boolean> {
    try {
      const q = query(
        collection(db, "payments"),
        where("userId", "==", userId),
        where("formLevel", "==", level),
        where("status", "==", "success"),
        limit(1)
      );
      const snap = await getDocs(q);
      return !snap.empty;
    } catch (err) {
      console.error("Error checking payment history:", err);
      return false;
    }
  },

  levelToFormKey,
};
