const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, registerUser, createAdmin, cookiesFrom, sessionFrom } = require('./helpers');
const emailService = require('../src/services/emailService');

describe('users and auth', () => {
  let srv;
  let api;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
  });
  after(() => srv.stop());

  it('registers a user and ignores a role in the request', async () => {
    const res = await api().post('/api/users').send({ name: 'Eve', email: 'eve@example.com', password: 'secret123', role: 'admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.role, 'user');
    assert.equal(res.body.password, undefined);
    assert.equal(res.body.token, undefined, 'the session token is never in the body');
    assert.match(res.body.csrfToken, /^[a-f0-9]{64}$/);
    const setCookie = res.headers['set-cookie'].join('\n');
    assert.match(setCookie, /ff_user=[^;]+;.*HttpOnly/i);
    assert.match(setCookie, /ff_user=[^;]+;.*SameSite=Lax/i);
    assert.match(setCookie, /ff_csrf=[a-f0-9]{64};.*HttpOnly/i);
  });

  it('rejects a duplicate email with 409 and bad input with 400', async () => {
    const dup = await api().post('/api/users').send({ name: 'Eve', email: 'EVE@example.com', password: 'secret123' });
    assert.equal(dup.status, 409);
    const bad = await api().post('/api/users').send({ name: 'E', email: 'nope', password: '1' });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.errors.length >= 2);
  });

  it('logs in with the right password only', async () => {
    const ok = await api().post('/api/users/login').send({ email: 'eve@example.com', password: 'secret123' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.token, undefined);
    assert.ok(cookiesFrom(ok).ff_user, 'login sets the session cookie');
    const wrong = await api().post('/api/users/login').send({ email: 'eve@example.com', password: 'wrongpass' });
    assert.equal(wrong.status, 401);
    const unknown = await api().post('/api/users/login').send({ email: 'ghost@example.com', password: 'secret123' });
    assert.equal(unknown.status, 401);
    assert.equal(unknown.body.message, wrong.body.message);
  });

  it('refuses admin login for a normal user, with the same message as a wrong password', async () => {
    const res = await api().post('/api/users/admin/login').send({ email: 'eve@example.com', password: 'secret123' });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid admin credentials');
    const admin = await createAdmin(api);
    assert.equal(admin.role, 'admin');
    assert.ok(admin.token, 'admin login sets the ff_admin cookie');
  });

  it('gets and updates the profile, including an optional date of birth', async () => {
    const u = await registerUser(api);
    const p = await api().get('/api/users/profile').set(u.auth);
    assert.equal(p.status, 200);
    assert.equal(p.body.totalBookings, 0);
    const upd = await api().put('/api/users/profile').set(u.auth).send({ phone: '9999999999', location: 'Karwar', dateOfBirth: '1995-05-17', role: 'admin' });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.phone, '9999999999');
    assert.equal(upd.body.role, 'user');
    assert.ok(upd.body.dateOfBirth.startsWith('1995-05-17'));
    assert.equal((await api().get('/api/users/profile')).status, 401);
  });

  it('changing the password logs out other sessions and returns a working new token', async () => {
    const u = await registerUser(api);
    const otherSession = sessionFrom(await api().post('/api/users/login').send({ email: u.email, password: u.password }));
    const wrong = await api().put('/api/users/profile/password').set(u.auth).send({ currentPassword: 'nope', newPassword: 'newsecret1' });
    assert.equal(wrong.status, 400);
    const res = await api().put('/api/users/profile/password').set(u.auth).send({ currentPassword: u.password, newPassword: 'newsecret1' });
    assert.equal(res.status, 200);
    assert.equal(res.body.token, undefined);
    const renewed = sessionFrom(res);
    assert.notEqual(renewed.token, u.token);
    assert.equal((await api().get('/api/users/profile').set(otherSession.auth)).status, 401);
    assert.equal((await api().get('/api/users/profile').set(u.auth)).status, 401);
    assert.equal((await api().get('/api/users/profile').set(renewed.auth)).status, 200);
    const login = await api().post('/api/users/login').send({ email: u.email, password: 'newsecret1' });
    assert.equal(login.status, 200);
  });

  it('resets a forgotten password with a single-use token', async () => {
    const u = await registerUser(api);
    let link = null;
    const original = emailService.sendPasswordReset;
    emailService.sendPasswordReset = async (_user, url) => { link = url; };
    try {
      const unknown = await api().post('/api/password/forgot').send({ email: 'nobody@example.com' });
      const known = await api().post('/api/password/forgot').send({ email: u.email });
      assert.equal(unknown.status, 200);
      assert.equal(known.body.message, unknown.body.message);
    } finally {
      emailService.sendPasswordReset = original;
    }
    const token = new URL(link).searchParams.get('token');
    assert.equal((await api().get(`/api/password/validate/${token}`)).body.valid, true);
    assert.equal((await api().get('/api/password/validate/abc')).body.valid, false);

    const reset = await api().post('/api/password/reset').send({ token, password: 'brandnew1' });
    assert.equal(reset.status, 200);
    assert.equal((await api().get('/api/users/profile').set(u.auth)).status, 401, 'old sessions are logged out');
    assert.equal((await api().post('/api/users/login').send({ email: u.email, password: 'brandnew1' })).status, 200);
    const again = await api().post('/api/password/reset').send({ token, password: 'another12' });
    assert.equal(again.status, 400, 'token is single use');
  });

  it('rejects malformed and tampered session cookies', async () => {
    assert.equal((await api().get('/api/users/profile').set({ Cookie: 'ff_user=garbage' })).status, 401);
    const u = await registerUser(api);
    const [h, p] = u.token.split('.');
    const forged = `${h}.${p}.invalidsignature`;
    assert.equal((await api().get('/api/users/profile').set({ Cookie: `ff_user=${forged}` })).status, 401);
  });

  it('no longer accepts a bearer token', async () => {
    const u = await registerUser(api);
    assert.equal((await api().get('/api/users/profile').set({ Authorization: `Bearer ${u.token}` })).status, 401);
  });

  it('refuses a write with a session cookie but a missing or wrong CSRF token', async () => {
    const u = await registerUser(api);
    const body = { phone: '8888888888' };
    const none = await api().put('/api/users/profile').set({ Cookie: `ff_user=${u.token}; ff_csrf=${u.csrf}` }).send(body);
    assert.equal(none.status, 403);
    const wrong = await api().put('/api/users/profile').set({ ...u.auth, 'X-CSRF-Token': 'f'.repeat(64) }).send(body);
    assert.equal(wrong.status, 403);
    const noCookie = await api().put('/api/users/profile').set({ Cookie: u.cookie, 'X-CSRF-Token': u.csrf }).send(body);
    assert.equal(noCookie.status, 403, 'the header alone is not enough');
    assert.equal((await api().get('/api/users/profile').set({ Cookie: u.cookie })).status, 200, 'reads need no CSRF token');
    const ok = await api().put('/api/users/profile').set(u.auth).send(body);
    assert.equal(ok.status, 200);
  });

  it('hands out a CSRF token to anonymous visitors', async () => {
    const res = await api().get('/api/csrf');
    assert.equal(res.status, 200);
    assert.match(res.body.csrfToken, /^[a-f0-9]{64}$/);
    assert.equal(cookiesFrom(res).ff_csrf, res.body.csrfToken);
  });

  it('restores the session from the cookie and logs out', async () => {
    const u = await registerUser(api);
    const s = await api().get('/api/users/session').set(u.auth);
    assert.equal(s.status, 200);
    assert.equal(s.body.email, u.email);
    assert.equal(s.body.csrfToken, u.csrf);
    assert.equal(s.headers['cache-control'], 'no-store', 'session answers are never cached');
    assert.equal((await api().get('/api/users/session')).status, 401);
    const out = await api().post('/api/users/logout').set(u.auth);
    assert.equal(out.status, 200);
    assert.match(out.headers['set-cookie'].join('\n'), /ff_user=;.*Expires=Thu, 01 Jan 1970/i);
  });

  it('keeps the customer and admin sessions apart', async () => {
    const admin = await createAdmin(api);
    const withoutScope = { Cookie: admin.auth.Cookie, 'X-CSRF-Token': admin.csrf };
    assert.equal((await api().get('/api/admin/dashboard/stats').set(withoutScope)).status, 401, 'the admin cookie is only read with X-Auth-Scope: admin');
    assert.equal((await api().get('/api/admin/dashboard/stats').set(admin.auth)).status, 200);
    const u = await registerUser(api);
    assert.equal((await api().get('/api/admin/dashboard/stats').set({ ...u.auth, 'X-Auth-Scope': 'admin' })).status, 401);
    assert.equal((await api().get('/api/admin/dashboard/stats').set(u.auth)).status, 403);
  });

  it('rejects MongoDB operators in the body or query', async () => {
    const login = await api().post('/api/users/login').send({ email: { $ne: null }, password: 'x' });
    assert.equal(login.status, 400);
    const nested = await api().post('/api/users/login').send({ email: 'a@b.co', password: { 'a.b': 1 } });
    assert.equal(nested.status, 400);
    // Express 5's simple query parser never nests (status[$ne] stays a flat key), so the risk is a top-level $ key.
    const query = await api().get('/api/movies?$where=1');
    assert.equal(query.status, 400);
  });
});
