import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { db } from './jsonDb.js';

export function safeUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

export function listUsers() {
  return db.users().map(safeUser);
}

export async function verifyUser(username, password) {
  const user = db.users().find(u => u.username === username);
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? safeUser(user) : null;
}

export async function createUser({ username, password, role = 'user', name = '' }) {
  if (!username || !password) throw new Error('username and password are required');
  const users = db.users();
  if (users.some(u => u.username === username)) throw new Error('username already exists');
  const user = {
    id: nanoid(12), username, name, role,
    passwordHash: await bcrypt.hash(password, 12),
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  users.push(user); db.saveUsers(users);
  return safeUser(user);
}

export async function updateUser(id, patch) {
  const users = db.users();
  const i = users.findIndex(u => u.id === id);
  if (i < 0) throw new Error('user not found');
  for (const key of ['username','name','role']) if (patch[key] !== undefined) users[i][key] = patch[key];
  if (patch.password) users[i].passwordHash = await bcrypt.hash(patch.password, 12);
  users[i].updatedAt = new Date().toISOString();
  db.saveUsers(users); return safeUser(users[i]);
}

export function deleteUser(id) {
  const users = db.users();
  const next = users.filter(u => u.id !== id);
  if (next.length === users.length) throw new Error('user not found');
  db.saveUsers(next);
  return { ok: true };
}
