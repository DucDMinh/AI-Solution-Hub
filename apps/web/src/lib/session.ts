import { apiRequest, apiRequestVoid } from './api-client';

export interface SessionUser {
  username: string;
}

export interface SessionInfo {
  authenticated: boolean;
  user: SessionUser | null;
}

export async function getSession(): Promise<SessionInfo> {
  return apiRequest<SessionInfo>('/api/auth/session');
}

export async function isAuthenticated(): Promise<boolean> {
  const session = await getSession();
  return session.authenticated;
}

export async function login(username: string, password: string): Promise<SessionInfo> {
  await apiRequestVoid('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    headers: { 'Content-Type': 'application/json' },
  });
  return getSession();
}

export async function logout(): Promise<void> {
  await apiRequestVoid('/api/auth/logout', { method: 'POST' });
}

export async function clearSession(): Promise<void> {
  await logout();
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiRequestVoid('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
    headers: { 'Content-Type': 'application/json' },
  });
}
