import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

export const APP = process.env.APP_URL || 'http://localhost:8080';
export const API = process.env.API_URL || 'http://localhost:5000/api';

export async function getJson<T = unknown>(p: string): Promise<T> {
  const res = await fetch(`${API}${p}`);
  if (!res.ok) throw new Error(`GET ${p}: ${res.status}`);
  return (await res.json()) as T;
}

/** The admin login, from the environment or backend/.env. Never printed. */
export function adminCredentials() {
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) return { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
  const envFile = path.join(__dirname, '..', '..', 'backend', '.env');
  const env = Object.fromEntries(
    fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
  return { email: env.ADMIN_EMAIL as string, password: env.ADMIN_PASSWORD as string };
}

interface LoginOptions {
  email: string;
  password: string;
  name?: string;
  register?: boolean;
  admin?: boolean;
}

/**
 * Logs in from inside the page, as the app does (CSRF token, then the login call), so the
 * browser context keeps the HttpOnly session cookie. Resolves to the login's HTTP status.
 */
export async function apiLogin(page: Page, options: LoginOptions): Promise<number> {
  return page.evaluate(
    async ({ api, email, password, name, register, admin }) => {
      const { csrfToken } = await (await fetch(`${api}/csrf`, { credentials: 'include' })).json();
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken };
      if (register) await fetch(`${api}/users`, { method: 'POST', credentials: 'include', headers, body: JSON.stringify({ name, email, password }) });
      const res = await fetch(`${api}/users/${admin ? 'admin/' : ''}login`, {
        method: 'POST',
        credentials: 'include',
        headers: admin ? { ...headers, 'X-Auth-Scope': 'admin' } : headers,
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) return res.status;
      const { csrfToken: _c, ...user } = await res.json();
      localStorage.setItem(admin ? 'adminUser' : 'user', JSON.stringify(user));
      return res.status;
    },
    { api: API, register: false, admin: false, name: '', ...options },
  );
}
