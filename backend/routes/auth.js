// ============================================================================
// Google sign-in (server side)
// ============================================================================
// The browser signs in with the Firebase Web SDK (Google provider) and sends
// the resulting ID token here. We verify it with Firebase Admin, store/find the
// user in MongoDB and return our own session token (JWT), so the database and
// the API never trust anything the client simply claims.
//
//   GET  /api/auth/status   which sign-in methods are configured
//   POST /api/auth/google   { idToken } -> { token, user }
//   GET  /api/auth/me       Authorization: Bearer <token> -> { user }
// ============================================================================
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const rateLimit = require('../middleware/rateLimit');
const firebase = require('../services/firebase');

const router = express.Router();
router.use(rateLimit({ windowMs: 10 * 60 * 1000, max: 40 }));

const SESSION_TTL_SEC = 7 * 24 * 60 * 60;   // 7 days

function session(user) {
  return jwt.sign(
    { r: 'user', uid: String(user._id), email: user.email || '' },
    process.env.JWT_SECRET,
    { expiresIn: SESSION_TTL_SEC }
  );
}

function publicUser(u) {
  return {
    id: String(u._id),
    email: u.email || '',
    name: u.name || '',
    picture: u.picture || '',
    provider: u.provider || 'google',
    mobile: u.mobile || '',
    createdAt: u.createdAt
  };
}

router.get('/status', (req, res) => {
  res.json({
    ok: true,
    google: firebase.isConfigured(),
    otp: {
      email: !!(process.env.BREVO_API_KEY || (process.env.SMTP_HOST && process.env.SMTP_USER)),
      sms: !!process.env.FAST2SMS_KEY
    },
    session: !!process.env.JWT_SECRET
  });
});

router.post('/google', async (req, res) => {
  if (!process.env.JWT_SECRET) return res.status(503).json({ ok: false, error: 'Server session not configured (set JWT_SECRET)' });
  if (!firebase.isConfigured()) return res.status(503).json({ ok: false, error: 'Google sign-in not configured (set FIREBASE_SERVICE_ACCOUNT)' });

  try {
    const decoded = await firebase.verifyIdToken((req.body || {}).idToken);
    if (!decoded || !decoded.uid) return res.status(401).json({ ok: false, error: 'Invalid token' });

    const now = new Date();
    const user = await User.findOneAndUpdate(
      { firebaseUid: decoded.uid },
      {
        $set: {
          email: String(decoded.email || '').toLowerCase(),
          name: decoded.name || '',
          picture: decoded.picture || '',
          provider: decoded.firebase && decoded.firebase.sign_in_provider || 'google',
          emailVerified: !!decoded.email_verified,
          lastLoginAt: now
        },
        $setOnInsert: { firebaseUid: decoded.uid },
        $inc: { signInCount: 1 }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({ ok: true, token: session(user), expiresIn: SESSION_TTL_SEC, user: publicUser(user) });
  } catch (e) {
    console.error('google sign-in failed:', e.message);
    const bad = /token|expired|argument|invalid/i.test(e.message);
    res.status(bad ? 401 : 500).json({ ok: false, error: bad ? 'Could not verify the Google sign-in' : 'Sign-in failed' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.r !== 'user') throw new Error('wrong audience');
    const user = await User.findById(payload.uid);
    if (!user) return res.status(404).json({ ok: false, error: 'User not found' });
    res.json({ ok: true, user: publicUser(user) });
  } catch {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
});

module.exports = router;
