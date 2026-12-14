export interface AdminSessionUser {
  email: string;
  name: string;
  role: 'super_admin' | 'admin';
}

export interface AdminLoginPayload {
  token: string;
  admin: AdminSessionUser;
  expiresAt?: number;
}

export interface IpSecurityPolicy {
  enabled: boolean;
  maxFailsBeforeLock: number;
  lockDurationMinutes: number;
  maxLocksBeforeBlacklist: number;
}

export interface IpSecurityStatus {
  allowed: boolean;
  blacklisted: boolean;
  locked: boolean;
  lockedUntil: number | null;
  remainingSeconds: number;
  lockCount: number;
  failedAttempts: number;
  blacklistReason: string | null;
  policy?: IpSecurityPolicy;
}

export interface IpSecurityRecordItem {
  ip: string;
  failedAttempts: number;
  lockCount: number;
  lockedUntil: number | null;
  blacklisted: boolean;
  blacklistedAt: string | null;
  blacklistReason: string | null;
  lastFailedAt: string | null;
  lastAttemptEmail: string | null;
  isLocked: boolean;
  remainingSeconds: number;
  history: Array<{
    at: string;
    event: string;
    email?: string;
    detail?: string;
  }>;
}

export interface ManagedAdminUser {
  email: string;
  name: string;
  role: 'super_admin' | 'admin';
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  isEnvManaged?: boolean;
}

// Keep Bearer session token strictly in JS memory (never in localStorage/sessionStorage)
let inMemoryAdminToken: string | null = null;

export function setInMemoryAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
}

export function getInMemoryAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function getAdminAuthHeaders(): Record<string, string> {
  if (!inMemoryAdminToken) return {};
  return {
    Authorization: `Bearer ${inMemoryAdminToken}`,
  };
}
