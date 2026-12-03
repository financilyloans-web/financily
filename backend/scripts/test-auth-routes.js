// Smoke test for the auth router: no database and no Firebase credentials are
// needed. It checks that /status reports configuration and that /google refuses
// cleanly (503) when FIREBASE_SERVICE_ACCOUNT is absent.
//   node scripts/test-auth-routes.js
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-value-for-smoke-test-0123456789';
delete process.env.FIREBASE_SERVICE_ACCOUNT;

const http = require('http');
const express = require('express');
const router = require('../routes/auth');

const app = express();
app.use(express.json());
app.use('/api/auth', router);

const server = app.listen(0, async () => {
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, opts) => {
    const r = await fetch(base + path, opts);
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };

  let failures = 0;
  const check = (label, cond, extra) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' ' + JSON.stringify(extra) : ''));
    if (!cond) failures++;
  };

  const status = await call('/api/auth/status');
  check('status 200', status.status === 200, status.body);
  check('status reports google=false', status.body.google === false, status.body);
  check('status reports session=true', status.body.session === true, status.body);
  check('status reports otp block', !!status.body.otp, status.body);

  const google = await call('/api/auth/google', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: 'not-a-real-token' })
  });
  check('google without service account -> 503', google.status === 503, google.body);

  const me = await call('/api/auth/me');
  check('me without token -> 401', me.status === 401, me.body);

  const meBad = await call('/api/auth/me', { headers: { Authorization: 'Bearer nope' } });
  check('me with bad token -> 401', meBad.status === 401, meBad.body);

  server.close();
  console.log(failures ? failures + ' check(s) failed' : 'All auth route checks passed');
  process.exit(failures ? 1 : 0);
});
