const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { startTestServer } = require('./helpers');
const { errorHandler } = require('../src/middleware/errorHandler');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('request ids, error logging and health probes', () => {
  let srv;
  let api;
  before(async () => {
    srv = await startTestServer();
    api = srv.api;
  });
  after(() => srv.stop());

  it('gives every response an X-Request-Id, keeping a well-formed one from the caller', async () => {
    const fresh = await api().get('/api/movies').expect(200);
    assert.match(fresh.headers['x-request-id'], UUID);

    const kept = await api().get('/api/movies').set('X-Request-Id', 'lb-7f3a.42').expect(200);
    assert.equal(kept.headers['x-request-id'], 'lb-7f3a.42');

    // Anything that does not look like an id (log injection, huge values) is replaced.
    const replaced = await api().get('/api/movies').set('X-Request-Id', 'bad id {"level":60}').expect(200);
    assert.match(replaced.headers['x-request-id'], UUID);
    const long = await api().get('/api/movies').set('X-Request-Id', 'a'.repeat(65)).expect(200);
    assert.match(long.headers['x-request-id'], UUID);
  });

  it('logs a 5xx through the request logger and returns the request id, never the stack', () => {
    const logged = [];
    const req = { id: 'req-123', log: { error: (obj, msg) => logged.push({ obj, msg }) } };
    let status;
    let body;
    const res = { status(s) { status = s; return this; }, json(b) { body = b; } };
    errorHandler(new Error('db exploded'), req, res, () => {});
    assert.equal(status, 500);
    assert.equal(body.message, 'Internal server error');
    assert.equal(body.requestId, 'req-123');
    assert.ok(!('stack' in body));
    assert.equal(logged.length, 1);
    assert.equal(logged[0].obj.err.message, 'db exploded');
  });

  it('does not log or tag client errors as server failures', () => {
    const logged = [];
    const req = { id: 'req-456', log: { error: () => logged.push(1) } };
    let body;
    const res = { status() { return this; }, json(b) { body = b; } };
    errorHandler(Object.assign(new SyntaxError('x'), { type: 'entity.parse.failed' }), req, res, () => {});
    assert.equal(logged.length, 0);
    assert.ok(!('requestId' in body));
  });

  it('liveness is always 200; readiness and the summary turn 503 when MongoDB is down', async () => {
    const live = await api().get('/api/health/live').expect(200);
    assert.equal(live.body.status, 'ok');
    assert.equal(typeof live.body.uptime, 'number');
    const ready = await api().get('/api/health/ready').expect(200);
    assert.deepEqual(ready.body, { status: 'ready', db: 'connected' });

    // Simulate a lost connection without tearing down the shared test database.
    Object.defineProperty(mongoose.connection, 'readyState', { get: () => 0, configurable: true });
    try {
      await api().get('/api/health/live').expect(200); // the process itself is fine: do not restart it
      const down = await api().get('/api/health/ready').expect(503);
      assert.deepEqual(down.body, { status: 'not ready', db: 'disconnected' });
      await api().get('/api/health').expect(503);
    } finally {
      delete mongoose.connection.readyState;
    }
    await api().get('/api/health/ready').expect(200);
  });
});
