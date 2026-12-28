import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeServer, type FakeReply, type SentRequest } from '@/test/fake-adapter';

const ID = '0123456789abcdef01234567';
const user = { _id: ID, name: 'Asha', email: 'asha@example.com', phone: '9876543210', role: 'user' as const };

/**
 * A fresh copy of the API client for each test (it keeps the CSRF token in module
 * state), talking to a fake server instead of the network.
 */
async function loadApi(route: (req: SentRequest) => FakeReply | undefined) {
  vi.resetModules();
  const axios = (await import('axios')).default;
  let tokens = 0; // the fake server's CSRF tokens are csrf-1, csrf-2, ... in the order they are issued
  const server = createFakeServer((req) => {
    if (req.method === 'GET' && req.url === '/csrf') return { data: { csrfToken: `csrf-${++tokens}` } };
    return route(req);
  });
  axios.defaults.adapter = server.adapter;
  const api = await import('./api');
  return { ...api, sent: server.sent, calls: (url: string) => server.sent.filter((r) => r.url === url) };
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('CSRF protection', () => {
  it('sends no token on reads, and fetches one token for all writes', async () => {
    const api = await loadApi(() => ({ data: {} }));
    await api.moviesAPI.getById(ID);
    expect(api.sent[0].headers['X-CSRF-Token']).toBeUndefined();

    await Promise.all([api.showtimesAPI.lockSeats(ID, ['A1']), api.showtimesAPI.releaseSeats(ID, ['A1'])]);
    await api.showtimesAPI.lockSeats(ID, ['A2']);
    expect(api.calls('/csrf')).toHaveLength(1);
    const writes = api.sent.filter((r) => r.method === 'POST');
    expect(writes).toHaveLength(3);
    for (const w of writes) expect(w.headers['X-CSRF-Token']).toBe('csrf-1');
  });

  it('uses the token a login returns, and keeps it out of what is stored', async () => {
    const api = await loadApi((req) => (req.url === '/users/login' ? { data: { ...user, csrfToken: 'from-login' } } : { data: {} }));
    const stored = await api.authAPI.login({ email: user.email, password: 'secret123' });
    expect(stored).toEqual(user);
    expect(localStorage.getItem('user')).not.toContain('from-login');
    await api.showtimesAPI.lockSeats(ID, ['B1']);
    expect(api.calls(`/showtimes/${ID}/lock-seats`)[0].headers['X-CSRF-Token']).toBe('from-login');
  });

  it('retries once with a fresh token when the server says the token is stale, then gives up', async () => {
    let refusals = 0;
    const api = await loadApi((req) => {
      if (req.url.endsWith('/lock-seats') && req.headers['X-CSRF-Token'] === 'csrf-1') {
        refusals++;
        return { status: 403, data: { message: 'Invalid CSRF token' } };
      }
      return { data: { message: 'ok', seats: ['A1'], lockedUntil: new Date().toISOString() } };
    });
    await expect(api.showtimesAPI.lockSeats(ID, ['A1'])).resolves.toMatchObject({ message: 'ok' });
    expect(refusals).toBe(1);
    expect(api.calls('/csrf')).toHaveLength(2);

    const stubborn = await loadApi((req) => (req.url.endsWith('/lock-seats') ? { status: 403, data: { message: 'Invalid CSRF token' } } : undefined));
    await expect(stubborn.showtimesAPI.lockSeats(ID, ['A1'])).rejects.toMatchObject({ response: { status: 403 } });
    expect(stubborn.calls(`/showtimes/${ID}/lock-seats`)).toHaveLength(2); // one retry, no loop
  });
});

describe('admin scope', () => {
  it('marks admin requests with X-Auth-Scope and leaves customer requests alone', async () => {
    const api = await loadApi(() => ({ data: {} }));
    await api.adminDashboardAPI.getStats();
    await api.adminSettingsAPI.getAll();
    await api.adminMoviesAPI.delete(ID);
    await api.moviesAPI.getById(ID);
    await api.showtimesAPI.lockSeats(ID, ['A1']);
    const scope = (url: string) => api.calls(url)[0].headers['X-Auth-Scope'];
    expect(scope('/admin/dashboard/stats')).toBe('admin');
    expect(scope('/settings')).toBe('admin');
    expect(api.sent.find((r) => r.method === 'DELETE')?.headers['X-Auth-Scope']).toBe('admin');
    expect(api.sent.find((r) => r.method === 'GET' && r.url === `/movies/${ID}`)?.headers['X-Auth-Scope']).toBeUndefined();
    expect(scope(`/showtimes/${ID}/lock-seats`)).toBeUndefined();
  });
});

describe('expired sessions', () => {
  it('a 401 clears the stored customer and tells the app the session ended', async () => {
    window.history.replaceState(null, '', '/login'); // already on the login page: no redirect
    localStorage.setItem('user', JSON.stringify(user));
    const ended: unknown[] = [];
    window.addEventListener('ff:session-ended', (e) => ended.push((e as CustomEvent).detail), { once: true });
    const api = await loadApi(() => ({ status: 401, data: { message: 'Please log in' } }));
    await expect(api.profileAPI.getProfile()).rejects.toBeTruthy();
    expect(localStorage.getItem('user')).toBeNull();
    expect(ended).toEqual([{ admin: false }]);
  });

  it('a 401 from the session check itself is an answer, not an expiry', async () => {
    localStorage.setItem('user', JSON.stringify(user));
    const ended = vi.fn();
    window.addEventListener('ff:session-ended', ended, { once: true });
    const api = await loadApi(() => ({ status: 401, data: { message: 'Please log in' } }));
    await expect(api.authAPI.restoreSession()).resolves.toBeNull();
    expect(ended).not.toHaveBeenCalled();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('keeps the stored user when the session check fails for another reason (offline, 500)', async () => {
    localStorage.setItem('user', JSON.stringify(user));
    const api = await loadApi(() => ({ status: 500, data: { message: 'Internal server error' } }));
    await expect(api.authAPI.restoreSession()).rejects.toBeTruthy();
    expect(api.authAPI.getCurrentUser()).toEqual(user);
  });
});

describe('pages and errors', () => {
  it('reads the pagination headers into a page', async () => {
    const api = await loadApi(() => ({
      data: [{ title: 'A' }, { title: 'B' }],
      headers: { 'x-total-count': '7', 'x-page': '2', 'x-per-page': '2', 'x-total-pages': '4' },
    }));
    const page = await api.moviesAPI.getPage(2, { search: 'a' }, 2);
    expect(page).toMatchObject({ total: 7, page: 2, perPage: 2, totalPages: 4 });
    expect(page.items).toHaveLength(2);
    expect(api.sent[0].params).toEqual({ search: 'a', page: 2, limit: 2 });
  });

  it('falls back to a single page when the headers are missing', async () => {
    const api = await loadApi(() => ({ data: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }));
    expect(await api.moviesAPI.getPage(1)).toMatchObject({ total: 3, page: 1, perPage: 3, totalPages: 1 });
  });

  it('gives the server message and status of a failed request, and a fallback otherwise', async () => {
    const api = await loadApi(() => ({ status: 409, data: { message: 'Seats taken', unavailableSeats: ['A1'] } }));
    const err = await api.showtimesAPI.lockSeats(ID, ['A1']).catch((e: unknown) => e);
    expect(api.apiErrorMessage(err)).toBe('Seats taken');
    expect(api.apiErrorOf(err)).toEqual({ status: 409, body: { message: 'Seats taken', unavailableSeats: ['A1'] } });
    expect(api.apiErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
    expect(api.apiErrorMessage('nope', 'Custom')).toBe('Custom');
    expect(api.apiErrorOf(new Error('boom'))).toEqual({});
  });
});
