const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require('firebase-admin');
admin.initializeApp();

// Set global options to us-central1
setGlobalOptions({ region: "us-central1" });

/**
 * Cloud Function (2nd Gen) to permanently delete a user account from Firebase Auth.
 * This triggers the "Delete User Data" extension.
 * 
 * We set invoker: "public" to allow the Firebase SDK to call this function 
 * without Cloud Run blocking it at the IAM level. Internal Auth check still applies.
 */
exports.deleteUserAccount = onCall(
  { invoker: "public" }, 
  async (request) => {
    // 1. Security Check: Must be authenticated via Firebase Auth
    if (!request.auth) {
      throw new Error("unauthenticated: You must be logged in.");
    }

    // 2. Security Check: Must be an admin
    const callerUid = request.auth.uid;
    const callerDoc = await admin.firestore().collection('users').doc(callerUid).get();
    const callerData = callerDoc.data();

    if (!callerData || callerData.role !== 'admin') {
      throw new Error("permission-denied: Only administrators can delete accounts.");
    }

    const targetUid = request.data.uid;
    if (!targetUid) {
      throw new Error("invalid-argument: Target user UID is required.");
    }

    try {
      // 3. Delete from Firebase Auth (This triggers the Extension)
      await admin.auth().deleteUser(targetUid);
      return { success: true };
    } catch (error) {
      console.error("Deletion failed for UID:", targetUid, error);
      throw new Error("internal: " + error.message);
    }
  }
);

const paystackSecretKey = defineSecret("PAYSTACK_SECRET_KEY");

function studentCatalogEntry(quiz) {
  return {
    title: quiz.title || "",
    subjectTitle: quiz.subjectTitle || "",
    description: quiz.description || "",
    allowedPrograms: quiz.allowedPrograms || [],
    timeLimit: quiz.timeLimit || 0,
    totalQuestions: quiz.totalQuestions || 0,
    published: true,
    createdAt: quiz.createdAt || 0,
    status: quiz.status || "active",
    showResults: quiz.showResults === true,
    availableFrom: quiz.availableFrom || null,
    availableUntil: quiz.availableUntil || null,
    institution: quiz.institution || "",
    level: quiz.level || "",
    defaultMarkPerQuestion: quiz.defaultMarkPerQuestion || 1,
    accessRestricted: Array.isArray(quiz.allowedUsers) && quiz.allowedUsers.length > 0,
  };
}

exports.activateMembership = onCall(
  { invoker: "public", secrets: [paystackSecretKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "You must be logged in.");
    }

    const reference = request.data.reference;
    if (typeof reference !== "string" || !/^[A-Za-z0-9_-]+$/.test(reference)) {
      throw new HttpsError("invalid-argument", "A valid payment reference is required.");
    }

    const db = admin.firestore();
    const userRef = db.collection("users").doc(request.auth.uid);
    const userSnapshot = await userRef.get();
    const userData = userSnapshot.data();
    if (!userData || userData.role !== "student") {
      throw new HttpsError("permission-denied", "Student profile not found.");
    }

    const settingsSnapshot = await db.collection("membership_settings").doc("config").get();
    const settings = settingsSnapshot.data() || {};
    const levelToKey = {
      "100": "form1",
      "200": "form2",
      "300": "form3",
      Candidate: "candidate",
    };
    const levelSettings = settings[levelToKey[userData.level || "100"]];
    if (!levelSettings || levelSettings.paymentRequired !== true || !(levelSettings.price > 0)) {
      throw new HttpsError("failed-precondition", "Payment is not enabled for this level.");
    }

    const verification = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecretKey.value()}` } }
    );
    if (!verification.ok) {
      throw new HttpsError("internal", "Payment verification failed.");
    }
    const result = await verification.json();
    const transaction = result.data;
    const expectedAmount = Math.round(levelSettings.price * 100);
    const expectedEmail = (userData.email || request.auth.token.email || "").toLowerCase();
    if (
      result.status !== true ||
      transaction?.status !== "success" ||
      transaction?.currency !== "GHS" ||
      transaction?.amount !== expectedAmount ||
      transaction?.customer?.email?.toLowerCase() !== expectedEmail
    ) {
      throw new HttpsError("permission-denied", "The payment could not be verified for this account.");
    }

    const paymentRef = db.collection("payments").doc(reference);
    await db.runTransaction(async (transaction) => {
      const [currentPayment, currentUser] = await Promise.all([
        transaction.get(paymentRef),
        transaction.get(userRef),
      ]);
      if (!currentUser.exists || currentUser.data().level !== userData.level) {
        throw new HttpsError("failed-precondition", "Your student profile changed. Please contact administration.");
      }
      if (currentPayment.exists) {
        if (currentPayment.data().userId !== request.auth.uid) {
          throw new HttpsError("already-exists", "This payment reference has already been used.");
        }
        if (currentPayment.data().status === "success" && currentUser.data().membershipStatus === "active") {
          return;
        }
        throw new HttpsError("already-exists", "This payment reference has already been used.");
      }

      transaction.set(userRef, {
        membershipStatus: "active",
        paid: true,
      }, { merge: true });

      transaction.set(paymentRef, {
        email: expectedEmail,
        formLevel: userData.level || "100",
        amount: levelSettings.price,
        status: "success",
        reference,
        userId: request.auth.uid,
        isRenewal: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    return { success: true };
  }
);

exports.syncStudentQuizCatalog = onDocumentWritten("quizzes/{quizId}", async (event) => {
  const quizId = event.params.quizId;
  const after = event.data?.after;
  const firestore = admin.firestore();
  const catalogRef = firestore.collection("quiz_catalog").doc(quizId);
  const oldCode = event.data?.before?.data()?.quizCode;
  const quiz = after?.exists ? after.data() : null;

  if (!quiz || quiz.published !== true) {
    await catalogRef.delete();
  } else {
    await catalogRef.set(studentCatalogEntry(quiz));
  }

  const codeCollection = firestore.collection("quiz_codes");
  const newCode = quiz?.published === true && typeof quiz.quizCode === "string"
    ? quiz.quizCode.trim()
    : "";
  if (oldCode && oldCode !== newCode) {
    await codeCollection.doc(oldCode).delete();
  }

  if (newCode) {
    await codeCollection.doc(newCode).set({
      quizId,
      published: true,
      availableUntil: quiz.availableUntil || null,
    });
  }
});

exports.backfillStudentQuizCatalog = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "You must be logged in.");
    }

    const firestore = admin.firestore();
    const adminSnapshot = await firestore.collection("users").doc(request.auth.uid).get();
    const isSystemOwner = request.auth.uid === "lcfFiLMTu3WULPpiXb4joCX1W3s1" ||
      request.auth.token.email?.toLowerCase() === "nelymsjnr@gmail.com";
    if (!isSystemOwner && adminSnapshot.data()?.role !== "admin") {
      throw new HttpsError("permission-denied", "Only administrators can sync the student quiz catalog.");
    }

    const migrationRef = firestore.collection("system").doc("quizCatalogMigration");
    if ((await migrationRef.get()).exists) {
      return { synced: false };
    }

    const quizzes = await firestore.collection("quizzes").where("published", "==", true).get();
    for (let offset = 0; offset < quizzes.docs.length; offset += 450) {
      const batch = firestore.batch();
      quizzes.docs.slice(offset, offset + 450).forEach((quizDoc) => {
        const quiz = quizDoc.data();
        batch.set(firestore.collection("quiz_catalog").doc(quizDoc.id), studentCatalogEntry(quiz));
        if (typeof quiz.quizCode === "string" && quiz.quizCode.trim()) {
          batch.set(firestore.collection("quiz_codes").doc(quiz.quizCode.trim()), {
            quizId: quizDoc.id,
            published: true,
            availableUntil: quiz.availableUntil || null,
          });
        }
      });
      await batch.commit();
    }

    await migrationRef.set({ completedAt: admin.firestore.FieldValue.serverTimestamp() });
    return { synced: true, count: quizzes.size };
  }
);
