/**
 * NYCON ENGINEERS — FIREBASE CLOUD CONFIGURATION
 * Public web client config (protected by Firebase Authentication + Cloud Firestore Security Rules).
 * Never put service-account keys, admin passwords, or private tokens here.
 */
window.NYCON_FIREBASE_CONFIG = {
    projectId: "nycon-engineers-2026",
    appId: "1:361132260258:web:7407dfc8145a5d935490fb",
    storageBucket: "nycon-engineers-2026.firebasestorage.app",
    apiKey: "AIzaSyBb9-_TKSYuMtYEltLP2Uo_tdsB7dP-Uy0",
    authDomain: "nycon-engineers-2026.firebaseapp.com",
    messagingSenderId: "361132260258"
};

window.NyconFirebase = (function () {
    if (typeof firebase === 'undefined' || !window.NYCON_FIREBASE_CONFIG || !window.NYCON_FIREBASE_CONFIG.projectId) {
        return { ready: false };
    }
    try {
        const app = firebase.apps && firebase.apps.length
            ? firebase.app()
            : firebase.initializeApp(window.NYCON_FIREBASE_CONFIG);
        const auth = firebase.auth();
        const db = firebase.firestore();
        return {
            ready: true,
            app,
            auth,
            db,
            config: window.NYCON_FIREBASE_CONFIG
        };
    } catch (err) {
        console.error('Nycon Firebase init failed:', err);
        return { ready: false };
    }
})();
