// ============================================================================
// Firebase Admin (server side)
// ============================================================================
// Used to verify the ID token the browser gets after "Continue with Google".
// The service account is read from FIREBASE_SERVICE_ACCOUNT, which may be:
//   * the service-account JSON on one line
//   * the same JSON base64-encoded (handy on Render, avoids quoting issues)
//   * a path to a .json file
//
// Without it Google sign-in is disabled server-side (the client can still sign
// in with Firebase, but the API will not create a user or issue a session).
// ============================================================================
const fs = require('fs');

let admin = null;
let initTried = false;
let initError = null;

function parseServiceAccount(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (value.startsWith('{')) return JSON.parse(value);
  if (value.startsWith('/') || /^[A-Za-z]:\\/.test(value)) return JSON.parse(fs.readFileSync(value, 'utf8'));
  // Assume base64-encoded JSON.
  return JSON.parse(Buffer.from(value, 'base64').toString('utf8'));
}

function getAdmin() {
  if (admin) return admin;
  if (initTried) return null;
  initTried = true;
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) return null;
    const account = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (!account) return null;
    admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(account) });
    console.log('Firebase Admin ready for project:', account.project_id || '(unknown)');
    return admin;
  } catch (e) {
    initError = e;
    console.error('Firebase Admin init failed:', e.message);
    return null;
  }
}

const isConfigured = () => !!getAdmin();

// Resolves the decoded token, or throws with a readable message.
async function verifyIdToken(idToken) {
  const a = getAdmin();
  if (!a) throw new Error(initError ? 'Firebase Admin not initialised: ' + initError.message : 'FIREBASE_SERVICE_ACCOUNT not configured');
  if (typeof idToken !== 'string' || !idToken) throw new Error('idToken is required');
  return a.auth().verifyIdToken(idToken, true);
}

module.exports = { getAdmin, verifyIdToken, isConfigured };
