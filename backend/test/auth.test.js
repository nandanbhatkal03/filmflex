const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, registerUser, createAdmin } = require('./helpers');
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
    assert.ok(res.body.token);
    assert.equal(res.body.password, undefined);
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
    assert.ok(ok.body.token);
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
    assert.ok(admin.token);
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
    const otherSession = (await api().post('/api/users/login').send({ email: u.email, password: u.password })).body.token;
    const wrong = await api().put('/api/users/profile/password').set(u.auth).send({ currentPassword: 'nope', newPassword: 'newsecret1' });
    assert.equal(wrong.status, 400);
    const res = await api().put('/api/users/profile/password').set(u.auth).send({ currentPassword: u.password, newPassword: 'newsecret1' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal((await api().get('/api/users/profile').set({ Authorization: `Bearer ${otherSession}` })).status, 401);
    assert.equal((await api().get('/api/users/profile').set(u.auth)).status, 401);
    assert.equal((await api().get('/api/users/profile').set({ Authorization: `Bearer ${res.body.token}` })).status, 200);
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

  it('rejects malformed and tampered tokens', async () => {
    assert.equal((await api().get('/api/users/profile').set({ Authorization: 'Bearer garbage' })).status, 401);
    const u = await registerUser(api);
    const [h, p] = u.token.split('.');
    const forged = `${h}.${p}.invalidsignature`;
    assert.equal((await api().get('/api/users/profile').set({ Authorization: `Bearer ${forged}` })).status, 401);
  });
});
