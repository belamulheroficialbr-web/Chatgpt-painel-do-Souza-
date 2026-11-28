import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import type { UserRole } from './db.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const GUARD_FILE = path.join(DATA_DIR, 'login_security.json');

// Progressive lockout steps (after 3 incorrect attempts):
// 30s -> 2m -> 5m -> 15m -> 30m (hard cap, never permanent)
export const LOCK_DURATIONS_SECONDS = [30, 120, 300, 900, 1800] as const;
export const ATTEMPTS_BEFORE_FIRST_LOCK = 3;
const ORIGIN_SPRAY_THRESHOLD = 12;
const DECAY_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_AUDIT_EVENTS = 500;
const MAX_TRUSTED_ORIGINS = 12;

export type SuspiciousEventType =
  | 'failed_attempt'
  | 'lockout_triggered'
  | 'blocked_while_locked'
  | 'origin_spray_lockout'
  | 'distributed_shield_lockout'
  | 'recovered_after_lock';

interface LockBucket {
  failedAttempts: number;
  lockLevel: number; // 0 = unlocked, 1..5 = current escalation tier
  lockedUntil: number | null; // epoch ms
  lastAttemptAt: number; // epoch ms
}

interface AccountShieldBucket {
  trustedOrigins: string[];
  untrustedFailures: number;
  lockLevel: number;
  lockedUntil: number | null;
  distinctFailingOrigins: Record<string, number>; // originHash -> lastAttemptAt
  lastAttemptAt: number;
}

export interface SuspiciousLoginEvent {
  id: string;
  timestamp: string;
  event: SuspiciousEventType;
  loginType: UserRole;
  identifierHash: string;
  identifierMasked: string;
  originHash: string;
  userAgent: string;
  attemptCount: number;
  lockLevel: number;
  lockSeconds: number;
}

interface LoginSecurityStore {
  serverSalt: string;
  primaryBuckets: Record<string, LockBucket>;
  originBuckets: Record<string, LockBucket>;
  accountShields: Record<string, AccountShieldBucket>;
  auditEvents: SuspiciousLoginEvent[];
}

export interface LoginAllowanceResult {
  allowed: boolean;
  locked: boolean;
  lockedUntil: number | null;
  retryAfterSeconds: number;
  lockLevel: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  scope: 'none' | 'primary' | 'origin' | 'distributed';
}

let inMemoryStore: LoginSecurityStore | null = null;

function createDefaultStore(): LoginSecurityStore {
  return {
    serverSalt: crypto.randomBytes(32).toString('hex'),
    primaryBuckets: {},
    originBuckets: {},
    accountShields: {},
    auditEvents: [],
  };
}

function readStore(): LoginSecurityStore {
  if (inMemoryStore) return inMemoryStore;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(GUARD_FILE)) {
    const initial = createDefaultStore();
    inMemoryStore = initial;
    writeStore(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(GUARD_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LoginSecurityStore>;
    const normalized: LoginSecurityStore = {
      serverSalt:
        typeof parsed.serverSalt === 'string' && parsed.serverSalt.length >= 16
          ? parsed.serverSalt
          : crypto.randomBytes(32).toString('hex'),
      primaryBuckets: parsed.primaryBuckets || {},
      originBuckets: parsed.originBuckets || {},
      accountShields: parsed.accountShields || {},
      auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
    };
    inMemoryStore = normalized;
    return normalized;
  } catch {
    const fallback = createDefaultStore();
    inMemoryStore = fallback;
    writeStore(fallback);
    return fallback;
  }
}

function pruneExpiredState(store: LoginSecurityStore, now: number): void {
  const cutoff = now - DECAY_WINDOW_MS;

  for (const [key, bucket] of Object.entries(store.primaryBuckets)) {
    const isLocked = bucket.lockedUntil !== null && bucket.lockedUntil > now;
    if (!isLocked && bucket.lastAttemptAt < cutoff) {
      delete store.primaryBuckets[key];
    }
  }

  for (const [key, bucket] of Object.entries(store.originBuckets)) {
    const isLocked = bucket.lockedUntil !== null && bucket.lockedUntil > now;
    if (!isLocked && bucket.lastAttemptAt < cutoff) {
      delete store.originBuckets[key];
    }
  }

  for (const [key, shield] of Object.entries(store.accountShields)) {
    for (const [origKey, ts] of Object.entries(shield.distinctFailingOrigins)) {
      if (ts < cutoff) {
        delete shield.distinctFailingOrigins[origKey];
      }
    }
    const isLocked = shield.lockedUntil !== null && shield.lockedUntil > now;
    if (!isLocked && shield.lastAttemptAt < cutoff) {
      if (shield.trustedOrigins.length === 0) {
        delete store.accountShields[key];
      } else {
        shield.untrustedFailures = 0;
        shield.lockLevel = 0;
        shield.lockedUntil = null;
      }
    }
  }

  if (store.auditEvents.length > MAX_AUDIT_EVENTS) {
    store.auditEvents = store.auditEvents.slice(0, MAX_AUDIT_EVENTS);
  }
}

function writeStore(store: LoginSecurityStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  pruneExpiredState(store, Date.now());
  inMemoryStore = store;
  const tmpFile = `${GUARD_FILE}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, GUARD_FILE);
}

function normalizeClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').trim() || 'unknown';
}

function hmacDigest(salt: string, value: string): string {
  return crypto.createHmac('sha256', salt).update(value).digest('hex').slice(0, 32);
}

export function normalizeLoginIdentifier(
  loginType: UserRole,
  identifier: string
): string {
  const cleaned = String(identifier || '').trim().toLowerCase();
  if (loginType === 'admin') {
    return cleaned;
  }
  return cleaned;
}

function maskIdentifier(identifier: string): string {
  if (!identifier) return '***';
  const atIndex = identifier.indexOf('@');
  if (atIndex > 0) {
    const local = identifier.slice(0, atIndex);
    const domain = identifier.slice(atIndex + 1);
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
  }
  const visible = identifier.slice(0, Math.min(2, identifier.length));
  return `${visible}***`;
}

function sanitizeUserAgent(req: Request): string {
  const raw = req.headers['user-agent'];
  if (typeof raw !== 'string') return 'unknown';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || 'unknown';
}

function lockDurationForLevel(level: number): number {
  const idx = Math.max(0, Math.min(LOCK_DURATIONS_SECONDS.length - 1, level - 1));
  return LOCK_DURATIONS_SECONDS[idx];
}

function refreshBucketDecay(bucket: LockBucket, now: number): void {
  if (bucket.lockedUntil !== null && bucket.lockedUntil <= now) {
    bucket.lockedUntil = null;
  }
  if (now - bucket.lastAttemptAt > DECAY_WINDOW_MS) {
    bucket.failedAttempts = 0;
    bucket.lockLevel = 0;
    bucket.lockedUntil = null;
  }
}

function getKeys(
  store: LoginSecurityStore,
  loginType: UserRole,
  identifier: string,
  req: Request
) {
  const normalizedId = normalizeLoginIdentifier(loginType, identifier);
  const ip = normalizeClientIp(req);
  const originHash = hmacDigest(store.serverSalt, `origin:${ip}`);
  const identifierHash = hmacDigest(
    store.serverSalt,
    `id:${loginType}:${normalizedId || '__empty__'}`
  );
  return {
    normalizedId,
    originHash,
    identifierHash,
    primaryKey: `${originHash}::${loginType}::${identifierHash}`,
    originKey: `origin::${originHash}`,
    accountKey: `account::${loginType}::${identifierHash}`,
  };
}

function appendAuditEvent(
  store: LoginSecurityStore,
  params: {
    event: SuspiciousEventType;
    loginType: UserRole;
    identifierHash: string;
    normalizedId: string;
    originHash: string;
    req: Request;
    attemptCount: number;
    lockLevel: number;
    lockSeconds: number;
  }
): void {
  store.auditEvents.unshift({
    id: `sec_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    event: params.event,
    loginType: params.loginType,
    identifierHash: params.identifierHash,
    identifierMasked: maskIdentifier(params.normalizedId),
    originHash: params.originHash,
    userAgent: sanitizeUserAgent(params.req),
    attemptCount: params.attemptCount,
    lockLevel: params.lockLevel,
    lockSeconds: params.lockSeconds,
  });
  if (store.auditEvents.length > MAX_AUDIT_EVENTS) {
    store.auditEvents.length = MAX_AUDIT_EVENTS;
  }
}

export function checkLoginAllowance(params: {
  loginType: UserRole;
  identifier: string;
  req: Request;
}): LoginAllowanceResult {
  const store = readStore();
  const now = Date.now();
  const keys = getKeys(store, params.loginType, params.identifier, params.req);

  const primary = store.primaryBuckets[keys.primaryKey];
  if (primary) refreshBucketDecay(primary, now);

  const origin = store.originBuckets[keys.originKey];
  if (origin) refreshBucketDecay(origin, now);

  const shield = store.accountShields[keys.accountKey];
  if (shield) {
    if (shield.lockedUntil !== null && shield.lockedUntil <= now) {
      shield.lockedUntil = null;
    }
    if (now - shield.lastAttemptAt > DECAY_WINDOW_MS) {
      shield.untrustedFailures = 0;
      shield.lockLevel = 0;
      shield.lockedUntil = null;
      shield.distinctFailingOrigins = {};
    }
  }

  const isTrustedOrigin = Boolean(
    shield && shield.trustedOrigins.includes(keys.originHash)
  );

  // Pick highest active lockout across applicable scopes
  let activeUntil = 0;
  let activeLevel = 0;
  let activeScope: LoginAllowanceResult['scope'] = 'none';

  if (primary?.lockedUntil && primary.lockedUntil > now) {
    activeUntil = primary.lockedUntil;
    activeLevel = primary.lockLevel;
    activeScope = 'primary';
  }
  if (origin?.lockedUntil && origin.lockedUntil > now && origin.lockedUntil > activeUntil) {
    activeUntil = origin.lockedUntil;
    activeLevel = origin.lockLevel;
    activeScope = 'origin';
  }
  if (
    !isTrustedOrigin &&
    shield?.lockedUntil &&
    shield.lockedUntil > now &&
    shield.lockedUntil > activeUntil
  ) {
    activeUntil = shield.lockedUntil;
    activeLevel = shield.lockLevel;
    activeScope = 'distributed';
  }

  const attemptsUsed = primary?.failedAttempts ?? 0;
  const attemptsRemaining = Math.max(0, ATTEMPTS_BEFORE_FIRST_LOCK - attemptsUsed);

  if (activeUntil > now) {
    return {
      allowed: false,
      locked: true,
      lockedUntil: activeUntil,
      retryAfterSeconds: Math.max(1, Math.ceil((activeUntil - now) / 1000)),
      lockLevel: activeLevel,
      attemptsUsed,
      attemptsRemaining: 0,
      scope: activeScope,
    };
  }

  return {
    allowed: true,
    locked: false,
    lockedUntil: null,
    retryAfterSeconds: 0,
    lockLevel: primary?.lockLevel ?? 0,
    attemptsUsed,
    attemptsRemaining,
    scope: 'none',
  };
}

export function recordBlockedAttempt(params: {
  loginType: UserRole;
  identifier: string;
  req: Request;
  allowance: LoginAllowanceResult;
}): void {
  const store = readStore();
  const keys = getKeys(store, params.loginType, params.identifier, params.req);
  appendAuditEvent(store, {
    event: 'blocked_while_locked',
    loginType: params.loginType,
    identifierHash: keys.identifierHash,
    normalizedId: keys.normalizedId,
    originHash: keys.originHash,
    req: params.req,
    attemptCount: params.allowance.attemptsUsed,
    lockLevel: params.allowance.lockLevel,
    lockSeconds: params.allowance.retryAfterSeconds,
  });
  writeStore(store);
}

export function recordFailedLoginAttempt(params: {
  loginType: UserRole;
  identifier: string;
  req: Request;
}): LoginAllowanceResult {
  const store = readStore();
  const now = Date.now();
  const keys = getKeys(store, params.loginType, params.identifier, params.req);

  // 1. Primary per-(origin + role + identifier) bucket
  const primary: LockBucket = store.primaryBuckets[keys.primaryKey] || {
    failedAttempts: 0,
    lockLevel: 0,
    lockedUntil: null,
    lastAttemptAt: now,
  };
  refreshBucketDecay(primary, now);
  primary.failedAttempts += 1;
  primary.lastAttemptAt = now;

  let triggeredPrimaryLock = false;
  if (primary.failedAttempts >= ATTEMPTS_BEFORE_FIRST_LOCK) {
    primary.lockLevel = Math.min(
      LOCK_DURATIONS_SECONDS.length,
      primary.lockLevel + 1
    );
    const lockSeconds = lockDurationForLevel(primary.lockLevel);
    primary.lockedUntil = now + lockSeconds * 1000;
    triggeredPrimaryLock = true;
  }
  store.primaryBuckets[keys.primaryKey] = primary;

  // 2. Origin-wide spray bucket (prevents enumerating multiple usernames from same origin)
  const origin: LockBucket = store.originBuckets[keys.originKey] || {
    failedAttempts: 0,
    lockLevel: 0,
    lockedUntil: null,
    lastAttemptAt: now,
  };
  refreshBucketDecay(origin, now);
  origin.failedAttempts += 1;
  origin.lastAttemptAt = now;

  let triggeredOriginLock = false;
  if (origin.failedAttempts >= ORIGIN_SPRAY_THRESHOLD) {
    const failuresPastThreshold =
      origin.failedAttempts - ORIGIN_SPRAY_THRESHOLD;
    // Trigger on threshold, then escalate on subsequent failures after lock expiration
    if (failuresPastThreshold === 0 || origin.lockLevel > 0) {
      origin.lockLevel = Math.min(
        LOCK_DURATIONS_SECONDS.length,
        origin.lockLevel + 1
      );
      const lockSeconds = lockDurationForLevel(origin.lockLevel);
      origin.lockedUntil = now + lockSeconds * 1000;
      triggeredOriginLock = true;
    }
  }
  store.originBuckets[keys.originKey] = origin;

  // 3. Distributed Account Shield (protects account from rotating IPs while shielding trusted origins from third-party DoS)
  const shield: AccountShieldBucket = store.accountShields[keys.accountKey] || {
    trustedOrigins: [],
    untrustedFailures: 0,
    lockLevel: 0,
    lockedUntil: null,
    distinctFailingOrigins: {},
    lastAttemptAt: now,
  };
  if (shield.lockedUntil !== null && shield.lockedUntil <= now) {
    shield.lockedUntil = null;
  }
  if (now - shield.lastAttemptAt > DECAY_WINDOW_MS) {
    shield.untrustedFailures = 0;
    shield.lockLevel = 0;
    shield.lockedUntil = null;
    shield.distinctFailingOrigins = {};
  }

  const isTrustedOrigin = shield.trustedOrigins.includes(keys.originHash);
  let triggeredDistributedLock = false;
  if (!isTrustedOrigin) {
    shield.untrustedFailures += 1;
    shield.distinctFailingOrigins[keys.originHash] = now;
    shield.lastAttemptAt = now;

    const distinctOriginCount = Object.keys(shield.distinctFailingOrigins).length;
    if (distinctOriginCount >= 2 && shield.untrustedFailures >= ATTEMPTS_BEFORE_FIRST_LOCK) {
      shield.lockLevel = Math.min(
        LOCK_DURATIONS_SECONDS.length,
        shield.lockLevel + 1
      );
      const lockSeconds = lockDurationForLevel(shield.lockLevel);
      shield.lockedUntil = now + lockSeconds * 1000;
      triggeredDistributedLock = true;
    }
  }
  store.accountShields[keys.accountKey] = shield;

  // Determine strongest resulting state
  let activeUntil = 0;
  let activeLevel = primary.lockLevel;
  let activeScope: LoginAllowanceResult['scope'] = 'none';

  if (primary.lockedUntil && primary.lockedUntil > now) {
    activeUntil = primary.lockedUntil;
    activeLevel = primary.lockLevel;
    activeScope = 'primary';
  }
  if (origin.lockedUntil && origin.lockedUntil > now && origin.lockedUntil > activeUntil) {
    activeUntil = origin.lockedUntil;
    activeLevel = origin.lockLevel;
    activeScope = 'origin';
  }
  if (
    !isTrustedOrigin &&
    shield.lockedUntil &&
    shield.lockedUntil > now &&
    shield.lockedUntil > activeUntil
  ) {
    activeUntil = shield.lockedUntil;
    activeLevel = shield.lockLevel;
    activeScope = 'distributed';
  }

  const retryAfterSeconds =
    activeUntil > now ? Math.max(1, Math.ceil((activeUntil - now) / 1000)) : 0;

  let eventType: SuspiciousEventType = 'failed_attempt';
  if (triggeredOriginLock) {
    eventType = 'origin_spray_lockout';
  } else if (triggeredDistributedLock) {
    eventType = 'distributed_shield_lockout';
  } else if (triggeredPrimaryLock) {
    eventType = 'lockout_triggered';
  }

  appendAuditEvent(store, {
    event: eventType,
    loginType: params.loginType,
    identifierHash: keys.identifierHash,
    normalizedId: keys.normalizedId,
    originHash: keys.originHash,
    req: params.req,
    attemptCount: primary.failedAttempts,
    lockLevel: activeLevel,
    lockSeconds: retryAfterSeconds,
  });

  writeStore(store);

  if (activeUntil > now) {
    return {
      allowed: false,
      locked: true,
      lockedUntil: activeUntil,
      retryAfterSeconds,
      lockLevel: activeLevel,
      attemptsUsed: primary.failedAttempts,
      attemptsRemaining: 0,
      scope: activeScope,
    };
  }

  return {
    allowed: true,
    locked: false,
    lockedUntil: null,
    retryAfterSeconds: 0,
    lockLevel: primary.lockLevel,
    attemptsUsed: primary.failedAttempts,
    attemptsRemaining: Math.max(0, ATTEMPTS_BEFORE_FIRST_LOCK - primary.failedAttempts),
    scope: 'none',
  };
}

export function recordSuccessfulLogin(params: {
  loginType: UserRole;
  identifier: string;
  req: Request;
}): void {
  const store = readStore();
  const now = Date.now();
  const keys = getKeys(store, params.loginType, params.identifier, params.req);

  const prevPrimary = store.primaryBuckets[keys.primaryKey];
  const hadPriorFailures = Boolean(
    prevPrimary && (prevPrimary.failedAttempts > 0 || prevPrimary.lockLevel > 0)
  );

  // Clear primary & origin counters upon legitimate authentication
  delete store.primaryBuckets[keys.primaryKey];
  delete store.originBuckets[keys.originKey];

  // Register this origin as trusted for the account so third-party attacks cannot lock out legitimate access
  const shield: AccountShieldBucket = store.accountShields[keys.accountKey] || {
    trustedOrigins: [],
    untrustedFailures: 0,
    lockLevel: 0,
    lockedUntil: null,
    distinctFailingOrigins: {},
    lastAttemptAt: now,
  };
  shield.trustedOrigins = [
    keys.originHash,
    ...shield.trustedOrigins.filter((h) => h !== keys.originHash),
  ].slice(0, MAX_TRUSTED_ORIGINS);
  shield.untrustedFailures = 0;
  shield.lockLevel = 0;
  shield.lockedUntil = null;
  shield.lastAttemptAt = now;
  store.accountShields[keys.accountKey] = shield;

  if (hadPriorFailures) {
    appendAuditEvent(store, {
      event: 'recovered_after_lock',
      loginType: params.loginType,
      identifierHash: keys.identifierHash,
      normalizedId: keys.normalizedId,
      originHash: keys.originHash,
      req: params.req,
      attemptCount: prevPrimary?.failedAttempts ?? 0,
      lockLevel: prevPrimary?.lockLevel ?? 0,
      lockSeconds: 0,
    });
  }

  writeStore(store);
}

export function formatLockoutDurationPtBr(seconds: number): string {
  const clamped = Math.max(1, Math.ceil(seconds));
  if (clamped < 60) {
    return `${clamped} segundo${clamped === 1 ? '' : 's'}`;
  }
  const mins = Math.floor(clamped / 60);
  const remSecs = clamped % 60;
  if (remSecs === 0) {
    return `${mins} minuto${mins === 1 ? '' : 's'}`;
  }
  return `${mins} min e ${remSecs}s`;
}

export interface SanitizedSecurityAuditItem {
  id: string;
  timestamp: string;
  event: SuspiciousEventType;
  loginType: UserRole;
  identifierMasked: string;
  originTag: string;
  userAgent: string;
  attemptCount: number;
  lockLevel: number;
  lockSeconds: number;
}

export interface LoginSecurityOverview {
  progressiveLockout: {
    active: boolean;
    attemptsBeforeFirstLock: number;
    durationsSeconds: number[];
    originSprayThreshold: number;
    decayWindowMinutes: number;
    activePrimaryLocks: number;
    activeOriginLocks: number;
    activeDistributedShields: number;
    totalTrackedEvents: number;
  };
  portalCounts: Record<
    UserRole,
    {
      activeLocks: number;
      suspiciousEvents: number;
      lastEventAt: string | null;
    }
  >;
  auditEvents: SanitizedSecurityAuditItem[];
}

export function getLoginSecurityOverview(): LoginSecurityOverview {
  const now = Date.now();
  const emptyCounts = (): LoginSecurityOverview['portalCounts'] => ({
    admin: { activeLocks: 0, suspiciousEvents: 0, lastEventAt: null },
    cliente: { activeLocks: 0, suspiciousEvents: 0, lastEventAt: null },
    profissional: { activeLocks: 0, suspiciousEvents: 0, lastEventAt: null },
  });

  if (!inMemoryStore && !fs.existsSync(GUARD_FILE)) {
    return {
      progressiveLockout: {
        active: true,
        attemptsBeforeFirstLock: ATTEMPTS_BEFORE_FIRST_LOCK,
        durationsSeconds: [...LOCK_DURATIONS_SECONDS],
        originSprayThreshold: ORIGIN_SPRAY_THRESHOLD,
        decayWindowMinutes: Math.round(DECAY_WINDOW_MS / 60000),
        activePrimaryLocks: 0,
        activeOriginLocks: 0,
        activeDistributedShields: 0,
        totalTrackedEvents: 0,
      },
      portalCounts: emptyCounts(),
      auditEvents: [],
    };
  }

  const store = readStore();
  const portalCounts = emptyCounts();

  let activePrimaryLocks = 0;
  for (const [key, bucket] of Object.entries(store.primaryBuckets)) {
    if (bucket.lockedUntil !== null && bucket.lockedUntil > now) {
      activePrimaryLocks += 1;
      const parts = key.split('::');
      const role = parts[1] as UserRole | undefined;
      if (role && portalCounts[role]) {
        portalCounts[role].activeLocks += 1;
      }
    }
  }

  let activeOriginLocks = 0;
  for (const bucket of Object.values(store.originBuckets)) {
    if (bucket.lockedUntil !== null && bucket.lockedUntil > now) {
      activeOriginLocks += 1;
    }
  }

  let activeDistributedShields = 0;
  for (const shield of Object.values(store.accountShields)) {
    if (shield.lockedUntil !== null && shield.lockedUntil > now) {
      activeDistributedShields += 1;
    }
  }

  for (const ev of store.auditEvents) {
    if (portalCounts[ev.loginType]) {
      portalCounts[ev.loginType].suspiciousEvents += 1;
      if (!portalCounts[ev.loginType].lastEventAt) {
        portalCounts[ev.loginType].lastEventAt = ev.timestamp;
      }
    }
  }

  const auditEvents: SanitizedSecurityAuditItem[] = store.auditEvents
    .slice(0, 60)
    .map((ev) => ({
      id: ev.id,
      timestamp: ev.timestamp,
      event: ev.event,
      loginType: ev.loginType,
      identifierMasked: ev.identifierMasked,
      originTag: `orig_${ev.originHash.slice(0, 8)}`,
      userAgent: ev.userAgent,
      attemptCount: ev.attemptCount,
      lockLevel: ev.lockLevel,
      lockSeconds: ev.lockSeconds,
    }));

  return {
    progressiveLockout: {
      active: true,
      attemptsBeforeFirstLock: ATTEMPTS_BEFORE_FIRST_LOCK,
      durationsSeconds: [...LOCK_DURATIONS_SECONDS],
      originSprayThreshold: ORIGIN_SPRAY_THRESHOLD,
      decayWindowMinutes: Math.round(DECAY_WINDOW_MS / 60000),
      activePrimaryLocks,
      activeOriginLocks,
      activeDistributedShields,
      totalTrackedEvents: store.auditEvents.length,
    },
    portalCounts,
    auditEvents,
  };
}
