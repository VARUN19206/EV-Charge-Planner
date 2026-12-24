'use client';
// Browser-local accounts (no server, no email service). Passwords are never stored in plain text:
// PBKDF2-SHA256 (150k iterations, random salt) via WebCrypto. Accounts live only in THIS browser's localStorage.
import { useSyncExternalStore } from 'react';
import { setProfileName } from './storage';

const USERS = 'evcp_users_v1', SESSION = 'evcp_session_v1';
export type User = { email: string; name: string; salt: string; hash: string; question: string; aSalt: string; aHash: string; createdAt: string };
export type Session = { email: string; name: string } | null;

export const QUESTIONS = ['What was the name of your first school?', 'What is your favourite city in Karnataka?', 'What was your first EV or vehicle?', 'What is your best friend’s first name?'];

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = () => hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
async function pbkdf2(secret: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, key, 256));
}
const readUsers = (): User[] => { try { return JSON.parse(localStorage.getItem(USERS) || '[]'); } catch { return []; } };
const writeUsers = (u: User[]) => localStorage.setItem(USERS, JSON.stringify(u));
const norm = (e: string) => e.trim().toLowerCase();
const emit = () => window.dispatchEvent(new Event('evcp-auth'));

export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
export function passwordIssue(p: string): string | null {
  if (p.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Password must contain at least one letter and one number.';
  return null;
}
export function passwordStrength(p: string): 0 | 1 | 2 | 3 {
  let s = 0; if (p.length >= 8) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s as 0 | 1 | 2 | 3;
}
type R = { ok: true } | { ok: false; error: string };

function start(u: { email: string; name: string }) {
  localStorage.setItem(SESSION, JSON.stringify({ email: u.email, name: u.name })); setProfileName(u.name); emit();
}
export async function register(name: string, email: string, password: string, question: string, answer: string): Promise<R> {
  name = name.trim(); email = norm(email);
  if (name.length < 2) return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  if (!validEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  const pi = passwordIssue(password); if (pi) return { ok: false, error: pi };
  if (answer.trim().length < 2) return { ok: false, error: 'Enter an answer to your security question (used to reset a forgotten password).' };
  const users = readUsers();
  if (users.some((u) => u.email === email)) return { ok: false, error: 'An account with this email already exists in this browser. Try signing in.' };
  const salt = rnd(), aSalt = rnd();
  users.push({ email, name, salt, hash: await pbkdf2(password, salt), question, aSalt, aHash: await pbkdf2(answer.trim().toLowerCase(), aSalt), createdAt: new Date().toISOString() });
  writeUsers(users); start({ email, name }); return { ok: true };
}
export async function login(email: string, password: string): Promise<R> {
  email = norm(email);
  if (!validEmail(email) || !password) return { ok: false, error: 'Enter your email and password.' };
  const u = readUsers().find((x) => x.email === email);
  if (!u || (await pbkdf2(password, u.salt)) !== u.hash) return { ok: false, error: 'Incorrect email or password.' };
  start(u); return { ok: true };
}
export function questionFor(email: string): string | null { return readUsers().find((u) => u.email === norm(email))?.question ?? null; }
export async function resetPassword(email: string, answer: string, newPassword: string): Promise<R> {
  email = norm(email);
  const users = readUsers(), u = users.find((x) => x.email === email);
  if (!u) return { ok: false, error: 'No account with this email was found in this browser.' };
  const pi = passwordIssue(newPassword); if (pi) return { ok: false, error: pi };
  if ((await pbkdf2(answer.trim().toLowerCase(), u.aSalt)) !== u.aHash) return { ok: false, error: 'That answer does not match.' };
  u.salt = rnd(); u.hash = await pbkdf2(newPassword, u.salt); writeUsers(users); return { ok: true };
}
export function logout() { localStorage.removeItem(SESSION); emit(); }

let cache = { raw: '', val: null as Session };
function snap(): Session {
  let raw = ''; try { raw = localStorage.getItem(SESSION) || ''; } catch { /* ignore */ }
  if (raw !== cache.raw) { let v: Session = null; try { v = raw ? JSON.parse(raw) : null; } catch { /* ignore */ } cache = { raw, val: v }; }
  return cache.val;
}
/** undefined = still checking (server render), null = signed out */
export function useSession(): Session | undefined {
  return useSyncExternalStore((cb) => { window.addEventListener('evcp-auth', cb); window.addEventListener('storage', cb); return () => { window.removeEventListener('evcp-auth', cb); window.removeEventListener('storage', cb); }; }, snap, () => undefined);
}
