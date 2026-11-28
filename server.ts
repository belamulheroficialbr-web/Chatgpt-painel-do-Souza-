import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  isSafeMediaUrl,
  readDb,
  sanitizeUser,
  serverId,
  writeDb,
} from './server/db.ts';
import type {
  AppointmentRecord,
  IntegratedConversation,
  ServerSession,
  ServerUser,
  UserRole,
} from './server/db.ts';
import {
  getValidInstagram,
  getValidPhoneHref,
  getValidWhatsappHref,
  normalizeBusinessInfo,
  sanitizeHttpUrl,
  validateBusinessFieldInput,
} from './src/utils/businessInfo.ts';
import type { BusinessInfoField } from './src/utils/businessInfo.ts';
import type { BusinessLinkItem } from './src/types/panel.ts';
import { normalizeIntroConfig } from './src/config/introPresets.ts';
import {
  getPublicRuntimeConfig,
  getServerEnv,
  getServerEnvStatus,
  getServerSupabaseClient,
} from './server/env.ts';
import {
  extractBucketPathFromUrl,
  getSessionSupabaseContext,
  refreshSignedMediaUrlIfNeeded,
  SALON_MEDIA_BUCKET,
  sanitizeFileName,
  sanitizeFolderSegment,
  sanitizeRelativeStoragePath,
  USER_UPLOADS_BUCKET,
  validateMediaUpload,
} from './server/storage.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  generateSessionToken,
  getSessionExpiry,
  hashPassword,
  hashSessionToken,
  setSessionCookie,
  verifyMutationOrigin,
  verifyPassword,
} from './server/security.ts';
import {
  checkLoginAllowance,
  formatLockoutDurationPtBr,
  getLoginSecurityOverview,
  recordBlockedAttempt,
  recordFailedLoginAttempt,
  recordSuccessfulLogin,
} from './server/loginGuard.ts';
import {
  callPrimaryGroqWithResilience,
  resolvePendingAgentAction,
  runMasterAgentCommand,
} from './server/agentOrchestrator.ts';
import {
  matchCatalogProductsForReply,
  resolveBagIntentAndActions,
} from './server/chatbotCatalog.ts';

interface AuthenticatedRequest extends Request {
  authUser?: ServerUser;
  authTokenHash?: string;
  authSession?: ServerSession;
}

const initialEnv = getServerEnv();
const PORT = initialEnv.port;
const DUMMY_PASSWORD_HASH = hashPassword('bela-mulher-constant-time-guard');

function getAdminDefaultEmail(): string {
  return getServerEnv().adminDefaultEmail;
}

function getEnvAdminPasscode(): string {
  return getServerEnv().adminLegacyPasscode;
}

function hasConfiguredAdmin(users: ServerUser[]): boolean {
  const env = getServerEnv();
  return (
    Boolean(env.adminUserId) ||
    Boolean(env.adminLegacyPasscode) ||
    users.some((u) => u.role === 'admin')
  );
}

function ensureAdminRecordFromEnv(
  db: ReturnType<typeof readDb>,
  email: string
): ServerUser {
  const env = getServerEnv();
  const existing = db.users.find((u) => u.role === 'admin');
  const now = new Date().toISOString();
  if (existing) {
    let changed = false;
    if (env.adminUserId && existing.id !== env.adminUserId) {
      db.sessions = db.sessions.map((s) =>
        s.userId === existing.id ? { ...s, userId: env.adminUserId } : s
      );
      existing.id = env.adminUserId;
      changed = true;
    }
    if (email && existing.email !== email.toLowerCase()) {
      existing.email = email.toLowerCase();
      changed = true;
    }
    if (changed) {
      existing.updatedAt = now;
      writeDb(db);
    }
    return existing;
  }
  const adminUser: ServerUser = {
    id: env.adminUserId || serverId('adm'),
    role: 'admin',
    email: email.toLowerCase(),
    username: 'admin',
    name: db.panelData.account.ownerName || 'Souza',
    phone: db.panelData.account.phone || '',
    document: db.panelData.account.companyDocument || '',
    city: '',
    bio: 'Administrador Geral do Painel PS',
    specialties: '',
    avatarUrl:
      db.panelData.account.avatarUrl ||
      '/src/assets/images/avatar_souza_1795465996556.jpg',
    bannerUrl: '/src/assets/images/vitrine_banner_ouro_1795465995308.jpg',
    approved: true,
    active: true,
    passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
    preferences: {
      notifyOrders: true,
      notifyAppointments: true,
      notifyMessages: true,
    },
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(adminUser);
  writeDb(db);
  return adminUser;
}

function resolveAuthenticatedUser(req: AuthenticatedRequest): ServerUser | null {
  const rawToken = extractSessionToken(req);
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const db = readDb();
  const now = Date.now();
  const session = db.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
  );
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.active) return null;
  if (user.role === 'profissional' && !user.approved) return null;
  req.authUser = user;
  req.authTokenHash = tokenHash;
  req.authSession = session;
  return user;
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    return;
  }
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: 'Acesso não autorizado para este perfil.' });
      return;
    }
    if (user.role === 'admin') {
      const env = getServerEnv();
      if (env.adminUserId && user.id !== env.adminUserId) {
        res.status(403).json({ error: 'Identidade administrativa não autorizada.' });
        return;
      }
    }
    next();
  };
}

interface SupabaseSessionMeta {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  supabaseUserId?: string;
  authNotice?: string;
}

function createSessionForUser(
  req: Request,
  res: Response,
  db: ReturnType<typeof readDb>,
  user: ServerUser,
  supabaseMeta?: SupabaseSessionMeta
): string {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date().toISOString();
  db.sessions = db.sessions
    .filter((s) => new Date(s.expiresAt).getTime() > Date.now())
    .slice(-200);
  db.sessions.push({
    tokenHash,
    userId: user.id,
    role: user.role,
    expiresAt: getSessionExpiry(),
    createdAt: now,
    supabaseAccessToken: supabaseMeta?.accessToken,
    supabaseRefreshToken: supabaseMeta?.refreshToken,
    supabaseExpiresAt: supabaseMeta?.expiresAt,
    supabaseUserId: supabaseMeta?.supabaseUserId || user.supabaseUserId,
    supabaseAuthNotice: supabaseMeta?.authNotice,
  });
  writeDb(db);
  setSessionCookie(req, res, rawToken);
  return rawToken;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Origem da requisição não permitida.' });
      return;
    }
    next();
  });

  // 0. Public Runtime Config (Only VITE_ public Supabase URL & Anon Key — never server secrets)
  app.get('/api/config/public', (_req: Request, res: Response) => {
    res.json(getPublicRuntimeConfig());
  });

  // 1. Session & Bootstrap Status (with sliding session renewal)
  app.get('/api/auth/session', async (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const envStatus = getServerEnvStatus();
    const needsAdminSetup = !hasConfiguredAdmin(db.users);
    const user = resolveAuthenticatedUser(req);
    let expiresAt: string | undefined;
    let activeSession = req.authSession;
    if (user && req.authTokenHash) {
      const rawToken = extractSessionToken(req);
      const sessionIdx = db.sessions.findIndex(
        (s) => s.tokenHash === req.authTokenHash
      );
      if (sessionIdx !== -1 && rawToken) {
        expiresAt = getSessionExpiry();
        db.sessions[sessionIdx].expiresAt = expiresAt;
        activeSession = db.sessions[sessionIdx];

        if (activeSession.supabaseAccessToken && activeSession.supabaseUserId) {
          const ctx = await getSessionSupabaseContext(db, activeSession);
          if (ctx.supabase && ctx.supabaseUserId) {
            const uIdx = db.users.findIndex((u) => u.id === user.id);
            if (uIdx !== -1) {
              const nextAvatar = await refreshSignedMediaUrlIfNeeded(
                ctx.supabase,
                ctx.supabaseUserId,
                db.users[uIdx].avatarUrl
              );
              const nextBanner = await refreshSignedMediaUrlIfNeeded(
                ctx.supabase,
                ctx.supabaseUserId,
                db.users[uIdx].bannerUrl
              );
              if (
                nextAvatar !== db.users[uIdx].avatarUrl ||
                nextBanner !== db.users[uIdx].bannerUrl
              ) {
                db.users[uIdx].avatarUrl = nextAvatar;
                db.users[uIdx].bannerUrl = nextBanner;
                user.avatarUrl = nextAvatar;
                user.bannerUrl = nextBanner;
              }
            }
          }
        }

        writeDb(db);
        setSessionCookie(req, res, rawToken);
      }
    }
    res.json({
      authenticated: Boolean(user),
      needsAdminSetup,
      adminEmailHint: needsAdminSetup ? getAdminDefaultEmail() : undefined,
      expiresAt,
      storageAuthenticated: Boolean(
        activeSession?.supabaseAccessToken && activeSession?.supabaseUserId
      ),
      storageNotice: activeSession?.supabaseAuthNotice,
      envStatus: {
        supabaseConfigured: envStatus.supabaseConfigured,
        adminUserIdConfigured: envStatus.adminUserIdConfigured,
      },
      user: user ? sanitizeUser(user) : null,
    });
  });

  // 1b. Explicit Session Renewal (rotates token and extends TTL)
  app.post(
    '/api/auth/refresh',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const prevSession = req.authSession;
      const db = readDb();
      db.sessions = db.sessions.filter(
        (s) => s.tokenHash !== req.authTokenHash
      );
      const nextToken = createSessionForUser(req, res, db, user, {
        accessToken: prevSession?.supabaseAccessToken,
        refreshToken: prevSession?.supabaseRefreshToken,
        expiresAt: prevSession?.supabaseExpiresAt,
        supabaseUserId: prevSession?.supabaseUserId,
        authNotice: prevSession?.supabaseAuthNotice,
      });
      const created = db.sessions.find(
        (s) => s.tokenHash === hashSessionToken(nextToken)
      );
      res.json({
        authenticated: true,
        storageAuthenticated: Boolean(
          prevSession?.supabaseAccessToken && prevSession?.supabaseUserId
        ),
        storageNotice: prevSession?.supabaseAuthNotice,
        user: sanitizeUser(user),
        token: nextToken,
        expiresAt: created?.expiresAt || getSessionExpiry(),
      });
    }
  );

  // 2. One-Time ADM First-Run Setup (when ADMIN_USER_ID / ADMIN_PASSCODE are unset)
  app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
    const db = readDb();
    if (hasConfiguredAdmin(db.users)) {
      res.status(403).json({ error: 'Conta administrativa já configurada.' });
      return;
    }
    const email = String(req.body?.email || getAdminDefaultEmail())
      .trim()
      .toLowerCase();
    const name = String(req.body?.name || 'Souza').trim();
    const password = String(req.body?.password || '');

    if (!email.includes('@') || password.length < 6) {
      res.status(400).json({
        error: 'Informe um e-mail válido e uma senha com pelo menos 6 caracteres.',
      });
      return;
    }

    const now = new Date().toISOString();
    const adminUser: ServerUser = {
      id: serverId('adm'),
      role: 'admin',
      email,
      username: 'admin',
      name: name || 'Souza',
      phone: '',
      document: '',
      city: '',
      bio: 'Administrador Geral do Painel PS',
      specialties: '',
      avatarUrl: '/src/assets/images/avatar_souza_1795465996556.jpg',
      bannerUrl: '/src/assets/images/vitrine_banner_ouro_1795465995308.jpg',
      approved: true,
      active: true,
      passwordHash: hashPassword(password),
      preferences: {
        notifyOrders: true,
        notifyAppointments: true,
        notifyMessages: true,
      },
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(adminUser);
    db.panelData.account.email = email;
    db.panelData.account.ownerName = adminUser.name;
    const token = createSessionForUser(req, res, db, adminUser);
    res.status(201).json({ user: sanitizeUser(adminUser), token });
  });

  // 2.5 Query progressive login lockout status without revealing account existence
  app.get('/api/auth/login-status', (req: Request, res: Response) => {
    const loginType = String(req.query?.loginType || '') as UserRole;
    const identifier = String(req.query?.identifier || '').trim().toLowerCase();
    if (!['admin', 'cliente', 'profissional'].includes(loginType)) {
      res.status(400).json({ error: 'Tipo de acesso inválido.' });
      return;
    }

    const allowance = checkLoginAllowance({ loginType, identifier, req });
    res.json({
      locked: allowance.locked,
      retryAfterSeconds: allowance.retryAfterSeconds,
      lockedUntil: allowance.lockedUntil,
      lockLevel: allowance.lockLevel,
      attemptsRemaining: allowance.attemptsRemaining,
    });
  });

  // 3. Role-Separated Login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const loginType = String(req.body?.loginType || '') as UserRole;
    const password = String(req.body?.password || '');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim().toLowerCase();

    if (!['admin', 'cliente', 'profissional'].includes(loginType)) {
      res.status(400).json({ error: 'Tipo de acesso inválido.' });
      return;
    }

    const loginIdentifier = loginType === 'admin' ? email : username;

    if (loginType === 'admin' && (!email || !password)) {
      res.status(400).json({ error: 'Informe e-mail e senha para acesso ADM.' });
      return;
    }
    if (loginType !== 'admin' && (!username || !password)) {
      res.status(400).json({ error: 'Informe nome de usuário e senha.' });
      return;
    }

    // Check server-side progressive lockout BEFORE touching DB or Supabase
    const allowance = checkLoginAllowance({
      loginType,
      identifier: loginIdentifier,
      req,
    });
    if (!allowance.allowed) {
      recordBlockedAttempt({
        loginType,
        identifier: loginIdentifier,
        req,
        allowance,
      });
      res.setHeader('Retry-After', String(allowance.retryAfterSeconds));
      res.status(429).json({
        error: `Muitas tentativas incorretas. Acesso temporariamente bloqueado por ${formatLockoutDurationPtBr(allowance.retryAfterSeconds)}.`,
        locked: true,
        retryAfterSeconds: allowance.retryAfterSeconds,
        lockedUntil: allowance.lockedUntil,
        lockLevel: allowance.lockLevel,
        attemptsRemaining: 0,
      });
      return;
    }

    const sendFailedLoginResponse = (genericMessage: string) => {
      const outcome = recordFailedLoginAttempt({
        loginType,
        identifier: loginIdentifier,
        req,
      });
      if (outcome.locked) {
        res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
        res.status(429).json({
          error: `Muitas tentativas incorretas. Acesso temporariamente bloqueado por ${formatLockoutDurationPtBr(outcome.retryAfterSeconds)}.`,
          locked: true,
          retryAfterSeconds: outcome.retryAfterSeconds,
          lockedUntil: outcome.lockedUntil,
          lockLevel: outcome.lockLevel,
          attemptsRemaining: 0,
        });
        return;
      }
      res.status(401).json({
        error: genericMessage,
        locked: false,
        retryAfterSeconds: 0,
        lockedUntil: null,
        lockLevel: outcome.lockLevel,
        attemptsRemaining: outcome.attemptsRemaining,
      });
    };

    const db = readDb();

    if (loginType === 'admin') {
      const uniformAdminError = 'E-mail ou senha administrativa incorretos.';
      const env = getServerEnv();
      const envPasscode = getEnvAdminPasscode();
      const adminUser = db.users.find((u) => u.role === 'admin');

      // Verify against Supabase Auth when ADMIN_USER_ID and Supabase keys are configured
      if (env.adminUserId) {
        const supabase = getServerSupabaseClient();
        if (supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (!error && data.user) {
            if (data.user.id !== env.adminUserId) {
              sendFailedLoginResponse(uniformAdminError);
              return;
            }
            recordSuccessfulLogin({
              loginType: 'admin',
              identifier: loginIdentifier,
              req,
            });
            const resolvedAdmin = ensureAdminRecordFromEnv(db, data.user.email || email);
            const token = createSessionForUser(req, res, db, resolvedAdmin, {
              accessToken: data.session?.access_token,
              refreshToken: data.session?.refresh_token,
              expiresAt: data.session?.expires_at,
              supabaseUserId: data.user.id,
            });
            res.json({
              user: sanitizeUser(resolvedAdmin),
              token,
              storageAuthenticated: Boolean(data.session?.access_token),
            });
            return;
          }
          if (!envPasscode) {
            sendFailedLoginResponse(uniformAdminError);
            return;
          }
        }
      }

      if (envPasscode) {
        const emailMatches =
          email === getAdminDefaultEmail() || adminUser?.email === email;
        const expectedBuf = Buffer.from(envPasscode);
        const actualBuf = Buffer.from(password);
        const matchesEnv =
          expectedBuf.length === actualBuf.length &&
          crypto.timingSafeEqual(expectedBuf, actualBuf);
        const matchesHash = adminUser
          ? verifyPassword(password, adminUser.passwordHash)
          : verifyPassword(password, DUMMY_PASSWORD_HASH) && false;
        if (!emailMatches || (!matchesEnv && !matchesHash)) {
          sendFailedLoginResponse(uniformAdminError);
          return;
        }
        recordSuccessfulLogin({
          loginType: 'admin',
          identifier: loginIdentifier,
          req,
        });
        const resolvedAdmin = adminUser ?? ensureAdminRecordFromEnv(db, email);
        const authNotice =
          'Entre com e-mail e senha do Supabase Auth para gerenciar arquivos nos buckets.';
        const token = createSessionForUser(req, res, db, resolvedAdmin, {
          authNotice,
        });
        res.json({
          user: sanitizeUser(resolvedAdmin),
          token,
          storageAuthenticated: false,
          storageNotice: authNotice,
        });
        return;
      }

      const passwordMatches = adminUser
        ? verifyPassword(password, adminUser.passwordHash)
        : verifyPassword(password, DUMMY_PASSWORD_HASH) && false;
      if (!adminUser || adminUser.email !== email || !passwordMatches) {
        sendFailedLoginResponse(uniformAdminError);
        return;
      }
      recordSuccessfulLogin({
        loginType: 'admin',
        identifier: loginIdentifier,
        req,
      });
      const fallbackNotice =
        'Entre com e-mail e senha do Supabase Auth para gerenciar arquivos nos buckets.';
      const token = createSessionForUser(req, res, db, adminUser, {
        authNotice: fallbackNotice,
      });
      res.json({
        user: sanitizeUser(adminUser),
        token,
        storageAuthenticated: false,
        storageNotice: fallbackNotice,
      });
      return;
    }

    // Cliente & Profissional MUST log in with username + password
    const uniformPortalError = 'Nome de usuário ou senha incorretos.';
    const user = db.users.find(
      (u) => u.role === loginType && u.username.toLowerCase() === username
    );
    const portalPasswordOk = user
      ? verifyPassword(password, user.passwordHash)
      : verifyPassword(password, DUMMY_PASSWORD_HASH) && false;
    if (!user || !portalPasswordOk) {
      sendFailedLoginResponse(uniformPortalError);
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Esta conta foi desativada pelo administrador.' });
      return;
    }
    if (user.role === 'profissional' && !user.approved) {
      res.status(403).json({
        error: 'Sua conta profissional aguarda autorização do administrador.',
      });
      return;
    }

    recordSuccessfulLogin({
      loginType,
      identifier: loginIdentifier,
      req,
    });

    let supabaseMeta: SupabaseSessionMeta | undefined;
    const supabase = getServerSupabaseClient();
    if (supabase && user.email) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: user.email,
          password,
        });
        if (!error && data.session && data.user) {
          const env = getServerEnv();
          if (!env.adminUserId || data.user.id !== env.adminUserId) {
            user.supabaseUserId = data.user.id;
            supabaseMeta = {
              accessToken: data.session.access_token,
              refreshToken: data.session.refresh_token,
              expiresAt: data.session.expires_at,
              supabaseUserId: data.user.id,
            };
          }
        } else if (error) {
          supabaseMeta = {
            supabaseUserId: user.supabaseUserId,
            authNotice: /email not confirmed/i.test(error.message)
              ? 'Confirme seu e-mail no link enviado pelo Supabase Auth e entre novamente para ativar o envio privado de fotos.'
              : 'Para enviar fotos privadas para o Supabase Storage, utilize um e-mail confirmado no Supabase Auth.',
          };
        }
      } catch {
        // Keep portal login resilient even if optional Supabase sync fails
      }
    } else if (!user.email) {
      supabaseMeta = {
        authNotice:
          'Cadastre e confirme um e-mail na sua conta para habilitar o envio privado de fotos no Supabase Storage.',
      };
    }

    const token = createSessionForUser(req, res, db, user, supabaseMeta);
    res.json({
      user: sanitizeUser(user),
      token,
      storageAuthenticated: Boolean(
        supabaseMeta?.accessToken && supabaseMeta?.supabaseUserId
      ),
      storageNotice: supabaseMeta?.authNotice,
    });
  });

  // 4. Register (Cliente or Profissional only — never Admin)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const role = String(req.body?.role || '');
    if (role !== 'cliente' && role !== 'profissional') {
      res.status(400).json({ error: 'Perfil de cadastro inválido.' });
      return;
    }

    const name = String(req.body?.name || '').trim();
    const username = String(req.body?.username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const specialties = String(req.body?.specialties || '').trim();
    const password = String(req.body?.password || '');

    if (name.length < 2 || username.length < 3 || password.length < 6) {
      res.status(400).json({
        error:
          'Preencha nome completo, usuário (mín. 3 letras/números) e senha (mín. 6 caracteres).',
      });
      return;
    }

    const db = readDb();
    const duplicateUsername = db.users.some(
      (u) => u.username.toLowerCase() === username
    );
    if (duplicateUsername) {
      res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
      return;
    }
    if (email && db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Este e-mail já possui cadastro.' });
      return;
    }

    let supabaseMeta: SupabaseSessionMeta | undefined;
    let supabaseUid: string | undefined;
    const supabase = getServerSupabaseClient();
    if (supabase && email) {
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { role, username, name },
          },
        });
        if (!error && data.user) {
          supabaseUid = data.user.id;
          if (data.session) {
            supabaseMeta = {
              accessToken: data.session.access_token,
              refreshToken: data.session.refresh_token,
              expiresAt: data.session.expires_at,
              supabaseUserId: data.user.id,
            };
          } else {
            supabaseMeta = {
              supabaseUserId: data.user.id,
              authNotice:
                'Confirme seu e-mail no link enviado pelo Supabase Auth e faça login novamente para ativar o envio privado de fotos.',
            };
          }
        }
      } catch {
        // Do not block portal registration if Supabase Auth signUp fails
      }
    } else if (!email) {
      supabaseMeta = {
        authNotice:
          'Informe e confirme um e-mail na sua conta para habilitar o envio privado de fotos no Supabase Storage.',
      };
    }

    const now = new Date().toISOString();
    const approved = role === 'cliente';
    const newUser: ServerUser = {
      id: serverId(role === 'cliente' ? 'cli' : 'pro'),
      role,
      email,
      username,
      name,
      phone,
      document: '',
      city: '',
      bio: '',
      specialties: role === 'profissional' ? specialties || 'Atendimento Especializado' : '',
      avatarUrl: '',
      bannerUrl: '/src/assets/images/vitrine_banner_ouro_1795465995308.jpg',
      approved,
      active: true,
      passwordHash: hashPassword(password),
      preferences: {
        notifyOrders: true,
        notifyAppointments: true,
        notifyMessages: true,
      },
      supabaseUserId: supabaseUid,
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(newUser);

    if (role === 'cliente') {
      db.panelData.customers.unshift({
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        document: '',
        city: '',
        segment: 'Novo',
        notes: `Cadastro via portal (@${newUser.username})`,
        createdAt: now,
      });
      const token = createSessionForUser(req, res, db, newUser, supabaseMeta);
      res.status(201).json({
        pendingApproval: false,
        user: sanitizeUser(newUser),
        token,
        storageAuthenticated: Boolean(
          supabaseMeta?.accessToken && supabaseMeta?.supabaseUserId
        ),
        storageNotice: supabaseMeta?.authNotice,
      });
      return;
    }

    // Professional requires explicit ADM approval
    db.panelData.notifications.unshift({
      id: serverId('notif'),
      title: `Solicitação de conta profissional: ${newUser.name}`,
      description: `Usuário @${newUser.username} (${newUser.specialties}) aguarda autorização do ADM.`,
      category: 'Sistema',
      targetModule: 'clientes-profissionais',
      read: false,
      createdAt: now,
    });
    writeDb(db);

    res.status(201).json({
      pendingApproval: true,
      message:
        'Cadastro profissional enviado. O administrador precisa autorizar seu acesso antes do primeiro login.',
      user: sanitizeUser(newUser),
    });
  });

  // 5. Logout
  app.post('/api/auth/logout', (req: AuthenticatedRequest, res: Response) => {
    const rawToken = extractSessionToken(req);
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      const db = readDb();
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      writeDb(db);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // 6. Password Recovery Request (Never bypasses auth or leaks credentials)
  app.post('/api/auth/recover/request', (req: Request, res: Response) => {
    const role = String(req.body?.role || '') as UserRole;
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    if (!['admin', 'cliente', 'profissional'].includes(role) || !identifier) {
      res.status(400).json({ error: 'Informe o perfil e seu usuário ou e-mail.' });
      return;
    }

    const db = readDb();
    const target = db.users.find((u) =>
      u.role === 'admin'
        ? role === 'admin' && u.email.toLowerCase() === identifier
        : u.role === role &&
          (u.username.toLowerCase() === identifier ||
            (u.email && u.email.toLowerCase() === identifier))
    );

    if (target && target.role !== 'admin') {
      const now = new Date().toISOString();
      db.passwordResets.unshift({
        id: serverId('rst'),
        userId: target.id,
        role: target.role,
        identifier: target.username,
        userName: target.name,
        status: 'pendente',
        createdAt: now,
      });
      db.panelData.notifications.unshift({
        id: serverId('notif'),
        title: `Solicitação de recuperação de senha`,
        description: `${target.name} (@${target.username} · ${target.role}) solicitou redefinição de acesso.`,
        category: 'Sistema',
        targetModule: 'clientes-profissionais',
        read: false,
        createdAt: now,
      });
      writeDb(db);
    }

    res.json({
      ok: true,
      message:
        role === 'admin'
          ? 'Se o acesso ADM estiver vinculado ao Supabase Auth, realize a redefinição de senha diretamente pelo provedor de autenticação configurado.'
          : 'Se a conta existir, sua solicitação foi registrada para redefinição segura pelo administrador.',
    });
  });

  // 7. Authenticated Account Profile & Password Change
  app.patch(
    '/api/account/profile',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      const idx = db.users.findIndex((u) => u.id === user.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }

      const avatarUrl =
        req.body?.avatarUrl !== undefined
          ? String(req.body.avatarUrl)
          : db.users[idx].avatarUrl;
      const bannerUrl =
        req.body?.bannerUrl !== undefined
          ? String(req.body.bannerUrl)
          : db.users[idx].bannerUrl;

      if (!isSafeMediaUrl(avatarUrl) || !isSafeMediaUrl(bannerUrl)) {
        res.status(400).json({ error: 'URL ou formato de imagem inválido.' });
        return;
      }

      const nextEmail =
        req.body?.email !== undefined
          ? String(req.body.email).trim().toLowerCase()
          : db.users[idx].email;
      if (
        nextEmail &&
        nextEmail !== db.users[idx].email.toLowerCase() &&
        db.users.some(
          (u) => u.id !== user.id && u.email.toLowerCase() === nextEmail
        )
      ) {
        res.status(409).json({ error: 'Este e-mail já está em uso por outra conta.' });
        return;
      }

      const updated: ServerUser = {
        ...db.users[idx],
        name:
          req.body?.name !== undefined
            ? String(req.body.name).trim() || db.users[idx].name
            : db.users[idx].name,
        email: nextEmail,
        phone:
          req.body?.phone !== undefined
            ? String(req.body.phone).trim()
            : db.users[idx].phone,
        document:
          req.body?.document !== undefined
            ? String(req.body.document).trim()
            : db.users[idx].document,
        city:
          req.body?.city !== undefined
            ? String(req.body.city).trim()
            : db.users[idx].city,
        bio:
          req.body?.bio !== undefined
            ? String(req.body.bio).trim()
            : db.users[idx].bio,
        specialties:
          req.body?.specialties !== undefined
            ? String(req.body.specialties).trim()
            : db.users[idx].specialties,
        avatarUrl,
        bannerUrl,
        preferences: req.body?.preferences
          ? {
              notifyOrders: Boolean(req.body.preferences.notifyOrders),
              notifyAppointments: Boolean(req.body.preferences.notifyAppointments),
              notifyMessages: Boolean(req.body.preferences.notifyMessages),
            }
          : db.users[idx].preferences,
        updatedAt: new Date().toISOString(),
      };

      db.users[idx] = updated;

      if (updated.role === 'admin') {
        db.panelData.account.ownerName = updated.name;
        db.panelData.account.email = updated.email;
        db.panelData.account.phone = updated.phone;
        db.panelData.account.avatarUrl = updated.avatarUrl;
        db.panelData.account.companyDocument = updated.document;
      } else if (updated.role === 'cliente') {
        db.panelData.customers = db.panelData.customers.map((c) =>
          c.id === updated.id
            ? {
                ...c,
                name: updated.name,
                email: updated.email,
                phone: updated.phone,
                document: updated.document,
                city: updated.city,
              }
            : c
        );
      } else if (updated.role === 'profissional') {
        db.panelData.professionals = db.panelData.professionals.map((p) =>
          p.id === updated.id
            ? {
                ...p,
                name: updated.name,
                email: updated.email,
                phone: updated.phone,
                role: updated.specialties || p.role,
              }
            : p
        );
      }

      writeDb(db);
      res.json({ user: sanitizeUser(updated) });
    }
  );

  app.post(
    '/api/account/password',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');

      if (newPassword.length < 6) {
        res.status(400).json({
          error: 'A nova senha deve ter pelo menos 6 caracteres.',
        });
        return;
      }

      const db = readDb();
      const idx = db.users.findIndex((u) => u.id === user.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }

      const envPasscode = user.role === 'admin' ? getEnvAdminPasscode() : '';
      const validCurrent =
        verifyPassword(currentPassword, db.users[idx].passwordHash) ||
        (Boolean(envPasscode) && currentPassword === envPasscode);

      if (!validCurrent) {
        res.status(401).json({ error: 'Senha atual incorreta.' });
        return;
      }

      db.users[idx].passwordHash = hashPassword(newPassword);
      db.users[idx].updatedAt = new Date().toISOString();
      // Keep current session, revoke other sessions
      db.sessions = db.sessions.filter(
        (s) => s.userId !== user.id || s.tokenHash === req.authTokenHash
      );
      writeDb(db);
      res.json({ ok: true });
    }
  );

  // 8. ADM Panel State Sync & User Governance (Strictly Admin Only)
  app.get(
    '/api/admin/state',
    requireRole('admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const adminUser = db.users.find((u) => u.role === 'admin');
      const panelData = adminUser
        ? {
            ...db.panelData,
            account: {
              ...db.panelData.account,
              ownerName: adminUser.name || db.panelData.account.ownerName,
              email: adminUser.email || db.panelData.account.email,
              avatarUrl: adminUser.avatarUrl || db.panelData.account.avatarUrl,
            },
          }
        : db.panelData;
      res.json({ panelData });
    }
  );

  app.put(
    '/api/admin/state',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const nextPanel = req.body?.panelData;
      if (!nextPanel || typeof nextPanel !== 'object' || !nextPanel.vitrine) {
        res.status(400).json({ error: 'Estrutura de dados inválida.' });
        return;
      }
      const db = readDb();
      const preservedBusinessInfo = normalizeBusinessInfo(db.panelData.businessInfo);
      const adminIdx = db.users.findIndex((u) => u.role === 'admin');
      const incomingAvatar =
        typeof nextPanel.account?.avatarUrl === 'string'
          ? nextPanel.account.avatarUrl.trim()
          : '';
      const canonicalAvatar =
        incomingAvatar && isSafeMediaUrl(incomingAvatar)
          ? incomingAvatar
          : adminIdx !== -1
            ? db.users[adminIdx].avatarUrl
            : db.panelData.account.avatarUrl;

      const preservedIntro = normalizeIntroConfig(
        db.panelData.cinematicIntro ?? nextPanel.cinematicIntro
      );
      const preservedBrandConfig = {
        ...(db.panelData.brandConfig || {}),
        ...(nextPanel.brandConfig || {}),
      };
      db.panelData = {
        ...nextPanel,
        brandConfig: preservedBrandConfig,
        account: {
          ...(nextPanel.account || db.panelData.account),
          avatarUrl: canonicalAvatar,
        },
        businessInfo: preservedBusinessInfo,
        cinematicIntro: preservedIntro,
      };
      if (adminIdx !== -1 && incomingAvatar && isSafeMediaUrl(incomingAvatar)) {
        db.users[adminIdx].avatarUrl = incomingAvatar;
      }
      writeDb(db);
      res.json({ ok: true, brandConfig: db.panelData.brandConfig });
    }
  );

  // Public Brand Config Endpoint (allows unauthenticated views to load current custom brand name & logo)
  app.get('/api/brand/public', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const db = readDb();
    res.json({
      brandConfig: db.panelData.brandConfig || {
        appName: 'BELA MULHER',
        appSubtitle: 'Salão & Estética',
        logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
        loginTitle: 'BELA MULHER',
      },
    });
  });

  // Dedicated Admin Brand Config Endpoint
  app.put(
    '/api/admin/brand',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const patch = req.body?.brandConfig;
      if (!patch || typeof patch !== 'object') {
        res.status(400).json({ error: 'Configuração de marca inválida.' });
        return;
      }
      const db = readDb();
      const current = db.panelData.brandConfig || {
        appName: 'BELA MULHER',
        appSubtitle: 'Salão & Estética',
        logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
        loginTitle: 'BELA MULHER',
      };
      const cleanAppName =
        typeof patch.appName === 'string' && patch.appName.trim()
          ? patch.appName.trim()
          : current.appName;
      const cleanAppSubtitle =
        typeof patch.appSubtitle === 'string'
          ? patch.appSubtitle.trim()
          : current.appSubtitle;
      const cleanLoginTitle =
        typeof patch.loginTitle === 'string' && patch.loginTitle.trim()
          ? patch.loginTitle.trim()
          : current.loginTitle;
      const cleanLogoUrl =
        typeof patch.logoUrl === 'string' && isSafeMediaUrl(patch.logoUrl)
          ? patch.logoUrl.trim()
          : current.logoUrl;

      db.panelData.brandConfig = {
        appName: cleanAppName,
        appSubtitle: cleanAppSubtitle,
        logoUrl: cleanLogoUrl,
        loginTitle: cleanLoginTitle,
      };
      writeDb(db);
      res.json({ ok: true, brandConfig: db.panelData.brandConfig });
    }
  );

  app.get(
    '/api/admin/cinematic-intro',
    requireRole('admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const db = readDb();
      res.json({
        cinematicIntro: normalizeIntroConfig(db.panelData.cinematicIntro),
      });
    }
  );

  app.put(
    '/api/admin/cinematic-intro',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const payload = req.body?.cinematicIntro;
      if (!payload || typeof payload !== 'object') {
        res.status(400).json({ error: 'Configuração de abertura inválida.' });
        return;
      }

      const normalized = normalizeIntroConfig(payload);
      if (
        !isSafeMediaUrl(normalized.logoUrl) ||
        !isSafeMediaUrl(normalized.customBackgroundUrl) ||
        normalized.modelPhotos.some((photo) => !isSafeMediaUrl(photo.url))
      ) {
        res.status(400).json({ error: 'Uma ou mais URLs de mídia são inválidas.' });
        return;
      }

      normalized.updatedAt = new Date().toISOString();
      const db = readDb();
      db.panelData = {
        ...db.panelData,
        cinematicIntro: normalized,
      };
      writeDb(db);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, cinematicIntro: normalized });
    }
  );

  // 8b. Admin Security Center Overview & Real Session Governance
  app.get(
    '/api/admin/security/overview',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const nowMs = Date.now();
      const envStatus = getServerEnvStatus();
      const overview = getLoginSecurityOverview();

      const activeSessions = db.sessions
        .filter((s) => {
          const exp = new Date(s.expiresAt).getTime();
          return Number.isFinite(exp) && exp > nowMs;
        })
        .map((s) => {
          const owner = db.users.find((u) => u.id === s.userId);
          return {
            sessionPrefix: s.tokenHash.slice(0, 12),
            userName:
              owner?.name ||
              (s.role === 'admin' ? db.panelData.account.ownerName : 'Usuário'),
            userIdentifier: owner
              ? owner.role === 'admin'
                ? owner.email
                : `@${owner.username}`
              : s.role,
            userRole: s.role,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
            isCurrent: s.tokenHash === req.authTokenHash,
          };
        })
        .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ...overview,
        sessions: activeSessions,
        authCapabilities: {
          supabaseAuthConfigured: envStatus.supabaseConfigured,
          adminUserIdConfigured: envStatus.adminUserIdConfigured,
          passkeysImplemented: false,
          twoFactorImplemented: false,
        },
      });
    }
  );

  app.post(
    '/api/admin/security/revoke-session',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const revokeOthers = req.body?.revokeOthers === true;
      const sessionPrefix = String(req.body?.sessionPrefix || '').trim().toLowerCase();

      if (!revokeOthers && !/^[a-f0-9]{12}$/.test(sessionPrefix)) {
        res.status(400).json({ error: 'Identificador de sessão inválido.' });
        return;
      }

      if (!revokeOthers && req.authTokenHash?.startsWith(sessionPrefix)) {
        res.status(400).json({
          error: 'Use "Encerrar sessão atual" para finalizar sua própria sessão.',
        });
        return;
      }

      const db = readDb();
      const before = db.sessions.length;
      if (revokeOthers) {
        db.sessions = db.sessions.filter(
          (s) => s.tokenHash === req.authTokenHash
        );
      } else {
        db.sessions = db.sessions.filter(
          (s) =>
            s.tokenHash === req.authTokenHash ||
            !s.tokenHash.toLowerCase().startsWith(sessionPrefix)
        );
      }
      const revokedCount = Math.max(0, before - db.sessions.length);
      if (revokedCount > 0) {
        writeDb(db);
      }

      res.json({ ok: true, revokedCount });
    }
  );

  const ALLOWED_BUSINESS_FIELDS = new Set<BusinessInfoField>([
    'establishmentName',
    'fullAddress',
    'phone',
    'whatsapp',
    'cnpj',
    'openingHours',
    'instagram',
    'otherSocials',
    'links',
    'mapUrl',
  ]);

  app.patch(
    '/api/admin/business-info',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const field = String(req.body?.field || '').trim() as BusinessInfoField;
      if (!ALLOWED_BUSINESS_FIELDS.has(field)) {
        res.status(400).json({ error: 'Campo de informação comercial inválido.' });
        return;
      }
      const validation = validateBusinessFieldInput(field, req.body?.value);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const db = readDb();
      const current = normalizeBusinessInfo(db.panelData.businessInfo);
      const updated = {
        ...current,
        [field]: validation.cleaned,
        updatedAt: new Date().toISOString(),
      };
      db.panelData.businessInfo = normalizeBusinessInfo(updated);
      writeDb(db);
      res.json({ businessInfo: db.panelData.businessInfo });
    }
  );

  app.delete(
    '/api/admin/business-info/:field',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const field = String(req.params.field || '').trim() as BusinessInfoField;
      if (!ALLOWED_BUSINESS_FIELDS.has(field)) {
        res.status(400).json({ error: 'Campo de informação comercial inválido.' });
        return;
      }

      const db = readDb();
      const current = normalizeBusinessInfo(db.panelData.businessInfo);
      const itemId = String(req.query?.itemId || '').trim();

      if (field === 'otherSocials' || field === 'links') {
        const list = current[field] as BusinessLinkItem[];
        current[field] = itemId ? list.filter((item) => item.id !== itemId) : [];
      } else {
        current[field] = '';
      }
      current.updatedAt = new Date().toISOString();
      db.panelData.businessInfo = normalizeBusinessInfo(current);
      writeDb(db);
      res.json({ businessInfo: db.panelData.businessInfo });
    }
  );

  app.get(
    '/api/admin/users',
    requireRole('admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      res.json({
        users: db.users
          .filter((u) => u.role !== 'admin')
          .map(sanitizeUser),
        passwordResets: db.passwordResets,
      });
    }
  );

  app.patch(
    '/api/admin/users/:id/approve',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const approved = Boolean(req.body?.approved);
      const db = readDb();
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1 || db.users[idx].role !== 'profissional') {
        res.status(404).json({ error: 'Conta profissional não encontrada.' });
        return;
      }
      const now = new Date().toISOString();
      db.users[idx].approved = approved;
      db.users[idx].updatedAt = now;

      if (approved) {
        const existsInPanel = db.panelData.professionals.some(
          (p) => p.id === db.users[idx].id
        );
        if (!existsInPanel) {
          db.panelData.professionals.unshift({
            id: db.users[idx].id,
            name: db.users[idx].name,
            role: db.users[idx].specialties || 'Profissional',
            email: db.users[idx].email,
            phone: db.users[idx].phone,
            commissionRate: 0,
            active: true,
            notes: `Autorizado via Painel (@${db.users[idx].username})`,
            createdAt: now,
          });
        }
        db.userNotifications.unshift({
          id: serverId('unotif'),
          userId: db.users[idx].id,
          title: 'Acesso profissional autorizado',
          description: 'Sua conta profissional foi aprovada pelo administrador.',
          category: 'Sistema',
          read: false,
          createdAt: now,
        });
      } else {
        db.sessions = db.sessions.filter((s) => s.userId !== db.users[idx].id);
      }

      writeDb(db);
      res.json({ user: sanitizeUser(db.users[idx]) });
    }
  );

  app.patch(
    '/api/admin/users/:id/status',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const active = Boolean(req.body?.active);
      const db = readDb();
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1 || db.users[idx].role === 'admin') {
        res.status(404).json({ error: 'Conta não encontrada.' });
        return;
      }
      db.users[idx].active = active;
      db.users[idx].updatedAt = new Date().toISOString();
      if (!active) {
        db.sessions = db.sessions.filter((s) => s.userId !== db.users[idx].id);
      }
      writeDb(db);
      res.json({ user: sanitizeUser(db.users[idx]) });
    }
  );

  app.post(
    '/api/admin/users/:id/reset-password',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 6) {
        res.status(400).json({
          error: 'A senha temporária deve ter pelo menos 6 caracteres.',
        });
        return;
      }
      const db = readDb();
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1 || db.users[idx].role === 'admin') {
        res.status(404).json({ error: 'Conta não encontrada.' });
        return;
      }
      db.users[idx].passwordHash = hashPassword(newPassword);
      db.users[idx].updatedAt = new Date().toISOString();
      db.sessions = db.sessions.filter((s) => s.userId !== db.users[idx].id);
      db.passwordResets = db.passwordResets.map((r) =>
        r.userId === db.users[idx].id ? { ...r, status: 'concluido' } : r
      );
      writeDb(db);
      res.json({ ok: true });
    }
  );

  // 9. Public/Client Storefront & Client Checkout
  app.get('/api/storefront', (_req: Request, res: Response) => {
    const db = readDb();
    const { vitrine, banners, categories, products } = db.panelData;
    const approvedProfessionals = db.users
      .filter((u) => u.role === 'profissional' && u.approved && u.active)
      .map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        specialties: u.specialties,
        avatarUrl: u.avatarUrl,
      }));

    const sanitizedVitrine = {
      ...vitrine,
      storeName:
        vitrine?.storeName && !/souza/i.test(vitrine.storeName)
          ? vitrine.storeName.trim()
          : 'Vitrine Bela Mulher',
    };

    const adminUser = db.users.find((u) => u.role === 'admin');
    const adminBrandAvatarUrl =
      adminUser?.avatarUrl || db.panelData.account?.avatarUrl || '';

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      vitrine: sanitizedVitrine,
      brandConfig: db.panelData.brandConfig || {
        appName: 'BELA MULHER',
        appSubtitle: 'Salão & Estética',
        logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
        loginTitle: 'BELA MULHER',
      },
      adminBrandAvatarUrl,
      businessInfo: normalizeBusinessInfo(db.panelData.businessInfo),
      banners: [...banners]
        .filter((b) => b.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
      categories: categories.filter((c) => c.active),
      products: products.filter(
        (p) => p.active && (vitrine.showOutOfStock || p.stock > 0)
      ),
      professionals: approvedProfessionals,
      cinematicIntro: normalizeIntroConfig(db.panelData.cinematicIntro),
    });
  });

  app.post('/api/storefront/coupon-preview', (req: Request, res: Response) => {
    const couponCode = String(req.body?.couponCode || '').trim().toUpperCase();
    const rawSubtotal = Number(req.body?.subtotal) || 0;
    const subtotal = Math.max(0, rawSubtotal);

    if (!couponCode) {
      res.json({ valid: false, discount: 0, finalTotal: subtotal, message: '' });
      return;
    }

    const db = readDb();
    const coupon = db.panelData.coupons.find(
      (c) => c.active && c.code.toUpperCase() === couponCode
    );
    if (!coupon) {
      res.json({
        valid: false,
        discount: 0,
        finalTotal: subtotal,
        message: 'Cupom não encontrado ou inativo.',
      });
      return;
    }

    const notExpired =
      !coupon.expiresAt ||
      new Date(`${coupon.expiresAt.slice(0, 10)}T23:59:59`) >= new Date();
    if (!notExpired) {
      res.json({
        valid: false,
        discount: 0,
        finalTotal: subtotal,
        message: 'Cupom expirado.',
      });
      return;
    }

    const underLimit =
      coupon.maxUses === null || coupon.usedCount < coupon.maxUses;
    if (!underLimit) {
      res.json({
        valid: false,
        discount: 0,
        finalTotal: subtotal,
        message: 'Limite de uso do cupom atingido.',
      });
      return;
    }

    if (subtotal < coupon.minOrderValue) {
      res.json({
        valid: false,
        discount: 0,
        finalTotal: subtotal,
        message: `Pedido mínimo de R$ ${coupon.minOrderValue.toFixed(2).replace('.', ',')} para usar este cupom.`,
      });
      return;
    }

    const discount =
      coupon.discountType === 'percentage'
        ? Math.min(subtotal, (subtotal * coupon.discountValue) / 100)
        : Math.min(subtotal, coupon.discountValue);

    res.json({
      valid: true,
      code: coupon.code,
      discount,
      finalTotal: Math.max(0, subtotal - discount),
      message: `Cupom ${coupon.code} aplicado.`,
    });
  });

  app.get(
    '/api/client/orders',
    requireRole('cliente'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const ownOrders = db.panelData.orders.filter(
        (o) => o.customerId === req.authUser!.id
      );
      res.json({ orders: ownOrders });
    }
  );

  app.post(
    '/api/client/orders',
    requireRole('cliente'),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const couponCode = String(req.body?.couponCode || '').trim().toUpperCase();
      const paymentMethod = String(req.body?.paymentMethod || 'PIX');
      const notes = String(req.body?.notes || '').trim();

      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Adicione ao menos um produto na sacola.' });
        return;
      }

      const db = readDb();
      const now = new Date().toISOString();
      const orderItems: typeof db.panelData.orders[number]['items'] = [];

      for (const reqItem of rawItems) {
        const prod = db.panelData.products.find(
          (p) => p.id === reqItem.productId && p.active
        );
        const qty = Math.floor(Number(reqItem.quantity) || 0);
        if (!prod || qty <= 0) {
          res.status(400).json({ error: 'Produto inválido ou quantidade incorreta.' });
          return;
        }
        if (prod.stock < qty) {
          res.status(409).json({
            error: `Estoque insuficiente para "${prod.name}". Disponível: ${prod.stock}.`,
          });
          return;
        }
        const unitPrice =
          prod.promoPrice && prod.promoPrice > 0 ? prod.promoPrice : prod.price;
        orderItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: qty,
          unitPrice,
          total: unitPrice * qty,
        });
      }

      const subtotal = orderItems.reduce((acc, i) => acc + i.total, 0);
      let appliedCoupon: string | null = null;
      let discount = 0;

      if (couponCode) {
        const coupon = db.panelData.coupons.find(
          (c) => c.active && c.code.toUpperCase() === couponCode
        );
        const notExpired =
          !coupon?.expiresAt ||
          new Date(`${coupon.expiresAt.slice(0, 10)}T23:59:59`) >= new Date();
        const underLimit =
          !coupon || coupon.maxUses === null || coupon.usedCount < coupon.maxUses;
        if (coupon && notExpired && underLimit && subtotal >= coupon.minOrderValue) {
          appliedCoupon = coupon.code;
          discount =
            coupon.discountType === 'percentage'
              ? Math.min(subtotal, (subtotal * coupon.discountValue) / 100)
              : Math.min(subtotal, coupon.discountValue);
          coupon.usedCount += 1;
        }
      }

      const total = Math.max(0, subtotal - discount);
      const maxNum = db.panelData.orders.reduce((max, o) => {
        const m = /^PS-(\d+)$/.exec(o.code);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);
      const code = `PS-${String(maxNum + 1).padStart(4, '0')}`;

      const newOrder = {
        id: serverId('ord'),
        code,
        customerId: user.id,
        customerName: user.name,
        customerPhone: user.phone,
        professionalId: null,
        items: orderItems,
        subtotal,
        discount,
        couponCode: appliedCoupon,
        shippingCost: 0,
        total,
        paymentMethod: (
          ['PIX', 'Cartao de Credito', 'Cartao de Debito', 'Boleto', 'Dinheiro', 'Transferencia'].includes(paymentMethod)
            ? paymentMethod
            : 'PIX'
        ) as typeof db.panelData.orders[number]['paymentMethod'],
        paymentConfirmed: false,
        status: 'Pendente' as const,
        notes,
        createdAt: now,
        updatedAt: now,
      };

      for (const item of orderItems) {
        const pIdx = db.panelData.products.findIndex((p) => p.id === item.productId);
        if (pIdx !== -1) {
          const prevQty = db.panelData.products[pIdx].stock;
          const nextQty = Math.max(0, prevQty - item.quantity);
          db.panelData.products[pIdx].stock = nextQty;
          db.panelData.products[pIdx].updatedAt = now;
          db.panelData.stockMovements.unshift({
            id: serverId('stk'),
            productId: item.productId,
            productName: item.productName,
            type: 'saida',
            quantity: item.quantity,
            previousStock: prevQty,
            newStock: nextQty,
            reason: `Pedido Vitrine ${code}`,
            createdAt: now,
          });
        }
      }

      db.panelData.orders.unshift(newOrder);
      db.panelData.notifications.unshift({
        id: serverId('notif'),
        title: `Novo pedido na vitrine: ${code}`,
        description: `${user.name} · ${orderItems.length} item(ns) · R$ ${total.toFixed(2).replace('.', ',')}`,
        category: 'Pedidos',
        targetModule: 'pedidos',
        read: false,
        createdAt: now,
      });
      db.userNotifications.unshift({
        id: serverId('unotif'),
        userId: user.id,
        title: `Pedido ${code} enviado`,
        description: `Recebemos seu pedido de R$ ${total.toFixed(2).replace('.', ',')}. Acompanhe o status no painel.`,
        category: 'Pedidos',
        read: false,
        createdAt: now,
      });

      writeDb(db);
      res.status(201).json({ order: newOrder });
    }
  );

  // 10. Appointments & Procedure History (Strict Ownership)
  app.get(
    '/api/appointments',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      let list = db.appointments;
      if (user.role === 'cliente') {
        list = list.filter((a) => a.clientId === user.id);
      } else if (user.role === 'profissional') {
        list = list.filter((a) => a.professionalId === user.id);
      }
      res.json({ appointments: list });
    }
  );

  app.post(
    '/api/appointments',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      const serviceTitle = String(req.body?.serviceTitle || '').trim();
      const date = String(req.body?.date || '').trim();
      const time = String(req.body?.time || '').trim();
      const notes = String(req.body?.notes || '').trim();

      if (!serviceTitle || !date || !time) {
        res.status(400).json({ error: 'Informe serviço, data e horário.' });
        return;
      }

      let clientId = user.id;
      let clientName = user.name;
      let professionalId = String(req.body?.professionalId || '');
      let professionalName = '';

      if (user.role === 'cliente') {
        const prof = db.users.find(
          (u) =>
            u.id === professionalId &&
            u.role === 'profissional' &&
            u.approved &&
            u.active
        );
        if (!prof) {
          res.status(400).json({ error: 'Selecione um profissional autorizado.' });
          return;
        }
        professionalName = prof.name;
      } else if (user.role === 'profissional') {
        professionalId = user.id;
        professionalName = user.name;
        const targetClientId = String(req.body?.clientId || '');
        if (targetClientId) {
          const cli = db.users.find(
            (u) => u.id === targetClientId && u.role === 'cliente'
          );
          if (cli) {
            clientId = cli.id;
            clientName = cli.name;
          }
        } else {
          clientId = user.id;
          clientName = String(req.body?.clientName || 'Agendamento Próprio').trim();
        }
      } else {
        const prof = db.users.find(
          (u) => u.id === professionalId && u.role === 'profissional'
        );
        const cli = db.users.find(
          (u) => u.id === String(req.body?.clientId || '') && u.role === 'cliente'
        );
        if (!prof || !cli) {
          res.status(400).json({ error: 'Informe cliente e profissional válidos.' });
          return;
        }
        clientId = cli.id;
        clientName = cli.name;
        professionalName = prof.name;
      }

      const now = new Date().toISOString();
      const record: AppointmentRecord = {
        id: serverId('ag'),
        code: `AG-${String(db.appointments.length + 1).padStart(4, '0')}`,
        clientId,
        clientName,
        professionalId,
        professionalName,
        serviceTitle,
        notes,
        procedureSummary: '',
        date,
        time,
        status: 'Agendado',
        createdAt: now,
        updatedAt: now,
      };

      db.appointments.unshift(record);
      if (professionalId !== user.id) {
        db.userNotifications.unshift({
          id: serverId('unotif'),
          userId: professionalId,
          title: `Novo agendamento ${record.code}`,
          description: `${clientName} · ${serviceTitle} em ${date} às ${time}`,
          category: 'Agenda',
          read: false,
          createdAt: now,
        });
      }
      writeDb(db);
      res.status(201).json({ appointment: record });
    }
  );

  app.patch(
    '/api/appointments/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      const idx = db.appointments.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Agendamento não encontrado.' });
        return;
      }
      const appt = db.appointments[idx];

      const isOwnerClient = user.role === 'cliente' && appt.clientId === user.id;
      const isOwnerProf =
        user.role === 'profissional' && appt.professionalId === user.id;
      if (!isOwnerClient && !isOwnerProf && user.role !== 'admin') {
        res.status(403).json({ error: 'Sem permissão para alterar este agendamento.' });
        return;
      }

      const nextStatus = req.body?.status as AppointmentRecord['status'] | undefined;
      if (
        nextStatus !== undefined &&
        !['Agendado', 'Confirmado', 'Concluido', 'Cancelado'].includes(nextStatus)
      ) {
        res.status(400).json({ error: 'Status de agendamento inválido.' });
        return;
      }
      if (isOwnerClient && nextStatus && nextStatus !== 'Cancelado') {
        res.status(403).json({
          error: 'Clientes podem apenas cancelar agendamentos próprios.',
        });
        return;
      }

      const now = new Date().toISOString();
      db.appointments[idx] = {
        ...appt,
        status: nextStatus ?? appt.status,
        procedureSummary:
          req.body?.procedureSummary !== undefined && (isOwnerProf || user.role === 'admin')
            ? String(req.body.procedureSummary).trim()
            : appt.procedureSummary,
        updatedAt: now,
      };

      if (appt.clientId !== user.id && nextStatus) {
        db.userNotifications.unshift({
          id: serverId('unotif'),
          userId: appt.clientId,
          title: `Agendamento ${appt.code}: ${nextStatus}`,
          description: `${appt.serviceTitle} com ${appt.professionalName}`,
          category: 'Agenda',
          read: false,
          createdAt: now,
        });
      }

      writeDb(db);
      res.json({ appointment: db.appointments[idx] });
    }
  );

  // 11. Personal Photo Gallery (Strict Ownership)
  app.get(
    '/api/gallery',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      let items =
        user.role === 'admin'
          ? db.gallery
          : db.gallery.filter((g) => g.ownerId === user.id);

      if (req.authSession?.supabaseAccessToken && req.authSession?.supabaseUserId) {
        const ctx = await getSessionSupabaseContext(db, req.authSession);
        if (ctx.supabase && ctx.supabaseUserId) {
          let changed = false;
          for (const item of items) {
            if (item.ownerId === user.id) {
              const refreshed = await refreshSignedMediaUrlIfNeeded(
                ctx.supabase,
                ctx.supabaseUserId,
                item.imageUrl
              );
              if (refreshed !== item.imageUrl) {
                item.imageUrl = refreshed;
                changed = true;
              }
            }
          }
          if (changed) writeDb(db);
        }
      }

      res.json({ items });
    }
  );

  app.post(
    '/api/gallery',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const title = String(req.body?.title || '').trim();
      const category = String(req.body?.category || 'Geral').trim();
      const imageUrl = String(req.body?.imageUrl || '').trim();

      if (!title || !imageUrl || !isSafeMediaUrl(imageUrl)) {
        res.status(400).json({ error: 'Informe um título e uma imagem válida.' });
        return;
      }

      const db = readDb();
      const item = {
        id: serverId('gal'),
        ownerId: user.id,
        ownerRole: user.role,
        title,
        category,
        imageUrl,
        createdAt: new Date().toISOString(),
      };
      db.gallery.unshift(item);
      writeDb(db);
      res.status(201).json({ item });
    }
  );

  app.delete(
    '/api/gallery/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      const item = db.gallery.find((g) => g.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Foto não encontrada.' });
        return;
      }
      if (item.ownerId !== user.id && user.role !== 'admin') {
        res.status(403).json({ error: 'Sem permissão para excluir esta foto.' });
        return;
      }

      if (
        item.ownerId === user.id &&
        req.authSession?.supabaseAccessToken &&
        req.authSession?.supabaseUserId
      ) {
        const objectPath = extractBucketPathFromUrl(
          item.imageUrl,
          USER_UPLOADS_BUCKET
        );
        if (objectPath && objectPath.startsWith(`${req.authSession.supabaseUserId}/`)) {
          const ctx = await getSessionSupabaseContext(db, req.authSession);
          if (ctx.supabase) {
            await ctx.supabase.storage
              .from(USER_UPLOADS_BUCKET)
              .remove([objectPath])
              .catch(() => undefined);
          }
        }
      }

      db.gallery = db.gallery.filter((g) => g.id !== req.params.id);
      writeDb(db);
      res.json({ ok: true });
    }
  );

  // 12. Integrated Chat (Client <-> Professional <-> ADM)
  app.get(
    '/api/chat/conversations',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      let list = db.conversations;
      if (user.role === 'cliente') {
        list = list.filter((c) => c.clientId === user.id);
      } else if (user.role === 'profissional') {
        list = list.filter((c) => c.professionalId === user.id);
      }

      if (req.authSession?.supabaseAccessToken && req.authSession?.supabaseUserId) {
        const ctx = await getSessionSupabaseContext(db, req.authSession);
        if (ctx.supabase && ctx.supabaseUserId) {
          let changed = false;
          for (const conv of list) {
            for (const msg of conv.messages) {
              if (msg.imageUrl) {
                const refreshed = await refreshSignedMediaUrlIfNeeded(
                  ctx.supabase,
                  ctx.supabaseUserId,
                  msg.imageUrl
                );
                if (refreshed !== msg.imageUrl) {
                  msg.imageUrl = refreshed;
                  changed = true;
                }
              }
            }
          }
          if (changed) writeDb(db);
        }
      }

      const enrichConversation = (conv: IntegratedConversation) => {
        const cli = db.users.find((u) => u.id === conv.clientId);
        const prof = db.users.find((u) => u.id === conv.professionalId);
        return {
          ...conv,
          clientName: cli?.name || conv.clientName,
          professionalName: prof?.name || conv.professionalName,
          clientAvatarUrl: cli?.avatarUrl || '',
          professionalAvatarUrl: prof?.avatarUrl || '',
        };
      };

      const professionals = db.users
        .filter((u) => u.role === 'profissional' && u.approved && u.active)
        .map((u) => ({
          id: u.id,
          name: u.name,
          specialties: u.specialties,
          avatarUrl: u.avatarUrl || '',
        }));
      const clients =
        user.role === 'profissional' || user.role === 'admin'
          ? db.users
              .filter((u) => u.role === 'cliente' && u.active)
              .map((u) => ({
                id: u.id,
                name: u.name,
                username: u.username,
                avatarUrl: u.avatarUrl || '',
              }))
          : [];
      res.json({
        conversations: list.map(enrichConversation),
        professionals,
        clients,
      });
    }
  );

  app.post(
    '/api/chat/conversations',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const db = readDb();
      const subject = String(req.body?.subject || '').trim();
      const text = String(req.body?.text || '').trim();
      const imageUrl = String(req.body?.imageUrl || '').trim();

      if (!subject || (!text && !imageUrl)) {
        res.status(400).json({ error: 'Informe assunto e mensagem inicial.' });
        return;
      }
      if (imageUrl && !isSafeMediaUrl(imageUrl)) {
        res.status(400).json({ error: 'Imagem inválida.' });
        return;
      }

      let clientId = '';
      let clientName = '';
      let professionalId = '';
      let professionalName = '';

      if (user.role === 'cliente') {
        const prof = db.users.find(
          (u) =>
            u.id === String(req.body?.professionalId || '') &&
            u.role === 'profissional' &&
            u.approved &&
            u.active
        );
        if (!prof) {
          res.status(400).json({ error: 'Selecione um profissional autorizado.' });
          return;
        }
        clientId = user.id;
        clientName = user.name;
        professionalId = prof.id;
        professionalName = prof.name;
      } else if (user.role === 'profissional') {
        const cli = db.users.find(
          (u) => u.id === String(req.body?.clientId || '') && u.role === 'cliente'
        );
        if (!cli) {
          res.status(400).json({ error: 'Selecione um cliente válido.' });
          return;
        }
        clientId = cli.id;
        clientName = cli.name;
        professionalId = user.id;
        professionalName = user.name;
      } else {
        const cli = db.users.find(
          (u) => u.id === String(req.body?.clientId || '') && u.role === 'cliente'
        );
        const prof = db.users.find(
          (u) =>
            u.id === String(req.body?.professionalId || '') &&
            u.role === 'profissional'
        );
        if (!cli || !prof) {
          res.status(400).json({ error: 'Selecione cliente e profissional válidos.' });
          return;
        }
        clientId = cli.id;
        clientName = cli.name;
        professionalId = prof.id;
        professionalName = prof.name;
      }

      const now = new Date().toISOString();
      const conv: IntegratedConversation = {
        id: serverId('conv'),
        protocol: `MSG-${String(db.conversations.length + 1).padStart(4, '0')}`,
        clientId,
        clientName,
        professionalId,
        professionalName,
        subject,
        status: 'Aberto',
        messages: [
          {
            id: serverId('cmsg'),
            senderId: user.id,
            senderRole: user.role,
            senderName: user.name,
            text,
            imageUrl,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      db.conversations.unshift(conv);
      const targetUserId = user.id === clientId ? professionalId : clientId;
      db.userNotifications.unshift({
        id: serverId('unotif'),
        userId: targetUserId,
        title: `Nova mensagem de ${user.name}`,
        description: `${conv.protocol} · ${subject}`,
        category: 'Chat',
        read: false,
        createdAt: now,
      });

      writeDb(db);
      const cliUser = db.users.find((u) => u.id === conv.clientId);
      const profUser = db.users.find((u) => u.id === conv.professionalId);
      res.status(201).json({
        conversation: {
          ...conv,
          clientAvatarUrl: cliUser?.avatarUrl || '',
          professionalAvatarUrl: profUser?.avatarUrl || '',
        },
      });
    }
  );

  app.post(
    '/api/chat/conversations/:id/messages',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const text = String(req.body?.text || '').trim();
      const imageUrl = String(req.body?.imageUrl || '').trim();
      if (!text && !imageUrl) {
        res.status(400).json({ error: 'Escreva uma mensagem ou anexe uma imagem.' });
        return;
      }
      if (imageUrl && !isSafeMediaUrl(imageUrl)) {
        res.status(400).json({ error: 'Imagem inválida.' });
        return;
      }

      const db = readDb();
      const idx = db.conversations.findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Conversa não encontrada.' });
        return;
      }
      const conv = db.conversations[idx];
      const isParticipant =
        conv.clientId === user.id ||
        conv.professionalId === user.id ||
        user.role === 'admin';
      if (!isParticipant) {
        res.status(403).json({ error: 'Sem permissão para participar desta conversa.' });
        return;
      }

      const now = new Date().toISOString();
      conv.messages.push({
        id: serverId('cmsg'),
        senderId: user.id,
        senderRole: user.role,
        senderName: user.name,
        text,
        imageUrl,
        createdAt: now,
      });
      if (conv.status === 'Aberto' && user.role !== 'cliente') {
        conv.status = 'Em atendimento';
      }
      conv.updatedAt = now;

      const recipients = [conv.clientId, conv.professionalId].filter(
        (id) => id !== user.id
      );
      for (const recipientId of recipients) {
        db.userNotifications.unshift({
          id: serverId('unotif'),
          userId: recipientId,
          title: `Mensagem de ${user.name}`,
          description: text ? text.slice(0, 80) : 'Enviou uma imagem no chat',
          category: 'Chat',
          read: false,
          createdAt: now,
        });
      }

      writeDb(db);
      const cliUser = db.users.find((u) => u.id === conv.clientId);
      const profUser = db.users.find((u) => u.id === conv.professionalId);
      res.json({
        conversation: {
          ...conv,
          clientAvatarUrl: cliUser?.avatarUrl || '',
          professionalAvatarUrl: profUser?.avatarUrl || '',
        },
      });
    }
  );

  app.patch(
    '/api/chat/conversations/:id/status',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const status = req.body?.status as IntegratedConversation['status'];
      if (!['Aberto', 'Em atendimento', 'Resolvido'].includes(status)) {
        res.status(400).json({ error: 'Status inválido.' });
        return;
      }
      const db = readDb();
      const idx = db.conversations.findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Conversa não encontrada.' });
        return;
      }
      const conv = db.conversations[idx];
      if (
        conv.clientId !== user.id &&
        conv.professionalId !== user.id &&
        user.role !== 'admin'
      ) {
        res.status(403).json({ error: 'Sem permissão.' });
        return;
      }
      conv.status = status;
      conv.updatedAt = new Date().toISOString();
      writeDb(db);
      const cliUser = db.users.find((u) => u.id === conv.clientId);
      const profUser = db.users.find((u) => u.id === conv.professionalId);
      res.json({
        conversation: {
          ...conv,
          clientAvatarUrl: cliUser?.avatarUrl || '',
          professionalAvatarUrl: profUser?.avatarUrl || '',
        },
      });
    }
  );

  // 13. User Notifications (Client / Professional)
  app.get(
    '/api/notifications',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const notifications = db.userNotifications.filter(
        (n) => n.userId === req.authUser!.id
      );
      res.json({ notifications });
    }
  );

  app.patch(
    '/api/notifications/:id/read',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      db.userNotifications = db.userNotifications.map((n) =>
        n.id === req.params.id && n.userId === req.authUser!.id
          ? { ...n, read: true }
          : n
      );
      writeDb(db);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      db.userNotifications = db.userNotifications.map((n) =>
        n.userId === req.authUser!.id ? { ...n, read: true } : n
      );
      writeDb(db);
      res.json({ ok: true });
    }
  );

  // 13b. Public Notification Center (never invents fake notifications and never leaks ADM/other-user data)
  app.get(
    '/api/public/notifications',
    (req: AuthenticatedRequest, res: Response) => {
      const user = resolveAuthenticatedUser(req);
      if (!user || user.role === 'admin') {
        res.json({ notifications: [] });
        return;
      }
      const db = readDb();
      const notifications = db.userNotifications.filter(
        (n) => n.userId === user.id
      );
      res.json({ notifications });
    }
  );

  // 13c. Supabase Storage Integration
  // Bucket 1: "salon-media" — Public vitrine media (banners, photos, videos). ADM-only write/replace/delete.
  app.get(
    '/api/storage/salon-media',
    requireRole('admin'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const supabase = getServerSupabaseClient();
      if (!supabase) {
        res.status(503).json({ error: 'Supabase Storage não configurado no servidor.' });
        return;
      }

      const folders = ['banners', 'products', 'showcase', 'intro', ''];
      const items: Array<{
        path: string;
        name: string;
        folder: string;
        publicUrl: string;
        mimeType: string;
        size: number;
        updatedAt: string;
      }> = [];

      for (const folder of folders) {
        const { data, error } = await supabase.storage
          .from(SALON_MEDIA_BUCKET)
          .list(folder, {
            limit: 100,
            sortBy: { column: 'updated_at', order: 'desc' },
          });
        if (error) {
          res.status(502).json({
            error: `Erro ao listar mídia do bucket salon-media: ${error.message}`,
          });
          return;
        }
        for (const obj of data || []) {
          if (!obj.name || obj.id === null) continue;
          const objectPath = folder ? `${folder}/${obj.name}` : obj.name;
          const { data: pub } = supabase.storage
            .from(SALON_MEDIA_BUCKET)
            .getPublicUrl(objectPath);
          const meta = (obj.metadata || {}) as {
            mimetype?: string;
            size?: number;
          };
          items.push({
            path: objectPath,
            name: obj.name,
            folder: folder || 'raiz',
            publicUrl: pub.publicUrl,
            mimeType: meta.mimetype || '',
            size: Number(meta.size || 0),
            updatedAt: obj.updated_at || obj.created_at || '',
          });
        }
      }

      res.json({ items });
    }
  );

  app.post(
    '/api/storage/salon-media/upload',
    requireRole('admin'),
    express.raw({
      type: ['image/*', 'video/*', 'application/octet-stream'],
      limit: '55mb',
    }),
    async (req: AuthenticatedRequest, res: Response) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawMime = String(req.headers['content-type'] || '');
      const validation = validateMediaUpload(buf, rawMime, true);
      if (!validation.ok || !validation.contentType || !validation.ext) {
        res.status(400).json({ error: validation.error || 'Arquivo inválido.' });
        return;
      }

      const db = readDb();
      const ctx = await getSessionSupabaseContext(db, req.authSession!);
      if (!ctx.supabase || !ctx.supabaseUserId) {
        res.status(401).json({
          error:
            ctx.error ||
            'Autentique-se como ADM com e-mail e senha do Supabase Auth para enviar arquivos à vitrine.',
        });
        return;
      }

      const env = getServerEnv();
      if (env.adminUserId && ctx.supabaseUserId !== env.adminUserId) {
        res.status(403).json({ error: 'Identidade administrativa não autorizada.' });
        return;
      }

      const replaceHeader = String(req.headers['x-replace-path'] || '').trim();
      let objectPath = '';
      let upsert = false;

      if (replaceHeader) {
        const safeReplace = sanitizeRelativeStoragePath(replaceHeader);
        if (!safeReplace) {
          res.status(400).json({ error: 'Caminho de substituição inválido.' });
          return;
        }
        objectPath = safeReplace;
        upsert = true;
      } else {
        const folder = sanitizeFolderSegment(
          String(req.headers['x-storage-folder'] || 'showcase'),
          'showcase'
        );
        const fileName = sanitizeFileName(
          String(req.headers['x-file-name'] || 'midia'),
          validation.ext
        );
        objectPath = `${folder}/${fileName}`;
      }

      const { error } = await ctx.supabase.storage
        .from(SALON_MEDIA_BUCKET)
        .upload(objectPath, buf, {
          contentType: validation.contentType,
          upsert,
          cacheControl: '3600',
        });

      if (error) {
        res.status(403).json({
          error: `Não foi possível enviar para salon-media: ${error.message}`,
        });
        return;
      }

      const { data: pub } = ctx.supabase.storage
        .from(SALON_MEDIA_BUCKET)
        .getPublicUrl(objectPath);

      res.status(201).json({
        bucket: SALON_MEDIA_BUCKET,
        path: objectPath,
        publicUrl: pub.publicUrl,
        mediaType: validation.mediaType,
      });
    }
  );

  app.delete(
    '/api/storage/salon-media',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const rawPath =
        String(req.body?.path || '').trim() ||
        extractBucketPathFromUrl(String(req.body?.url || ''), SALON_MEDIA_BUCKET) ||
        '';
      const objectPath = sanitizeRelativeStoragePath(rawPath);
      if (!objectPath) {
        res.status(400).json({ error: 'Caminho do arquivo em salon-media inválido.' });
        return;
      }

      const db = readDb();
      const ctx = await getSessionSupabaseContext(db, req.authSession!);
      if (!ctx.supabase || !ctx.supabaseUserId) {
        res.status(401).json({
          error:
            ctx.error ||
            'Autentique-se como ADM com Supabase Auth para excluir arquivos da vitrine.',
        });
        return;
      }

      const { error } = await ctx.supabase.storage
        .from(SALON_MEDIA_BUCKET)
        .remove([objectPath]);
      if (error) {
        res.status(403).json({
          error: `Não foi possível excluir de salon-media: ${error.message}`,
        });
        return;
      }

      res.json({ ok: true, path: objectPath });
    }
  );

  // Bucket 2: "user-uploads" — Private personal storage "{auth.uid()}/..." via Signed URLs only.
  app.post(
    '/api/storage/user-uploads/upload',
    requireAuth,
    express.raw({
      type: ['image/*', 'application/octet-stream'],
      limit: '12mb',
    }),
    async (req: AuthenticatedRequest, res: Response) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawMime = String(req.headers['content-type'] || '');
      const validation = validateMediaUpload(buf, rawMime, false);
      if (!validation.ok || !validation.contentType || !validation.ext) {
        res.status(400).json({ error: validation.error || 'Imagem inválida.' });
        return;
      }

      const db = readDb();
      const ctx = await getSessionSupabaseContext(db, req.authSession!);
      if (!ctx.supabase || !ctx.supabaseUserId) {
        res.status(401).json({
          error:
            ctx.error ||
            'Sua conta precisa estar autenticada e confirmada no Supabase Auth para enviar arquivos privados.',
        });
        return;
      }

      const folder = sanitizeFolderSegment(
        String(req.headers['x-storage-folder'] || 'uploads'),
        'uploads'
      );
      const fileName = sanitizeFileName(
        String(req.headers['x-file-name'] || 'foto'),
        validation.ext
      );
      // Strictly confined to "{auth.uid()}/..." folder matching RLS
      const objectPath = `${ctx.supabaseUserId}/${folder}/${fileName}`;

      const { error: uploadErr } = await ctx.supabase.storage
        .from(USER_UPLOADS_BUCKET)
        .upload(objectPath, buf, {
          contentType: validation.contentType,
          upsert: false,
        });

      if (uploadErr) {
        res.status(403).json({
          error: `Não foi possível enviar para sua pasta privada (user-uploads): ${uploadErr.message}`,
        });
        return;
      }

      const { data: signedData, error: signErr } = await ctx.supabase.storage
        .from(USER_UPLOADS_BUCKET)
        .createSignedUrl(objectPath, 60 * 60 * 24 * 7);

      if (signErr || !signedData?.signedUrl) {
        res.status(500).json({
          error: 'Arquivo enviado, mas falhou ao gerar URL assinada privada.',
        });
        return;
      }

      res.status(201).json({
        bucket: USER_UPLOADS_BUCKET,
        path: objectPath,
        signedUrl: signedData.signedUrl,
        expiresIn: 60 * 60 * 24 * 7,
      });
    }
  );

  app.post(
    '/api/storage/user-uploads/sign',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const rawPath =
        String(req.body?.path || '').trim() ||
        extractBucketPathFromUrl(String(req.body?.url || ''), USER_UPLOADS_BUCKET) ||
        '';
      const objectPath = sanitizeRelativeStoragePath(rawPath);
      if (!objectPath) {
        res.status(400).json({ error: 'Caminho do arquivo inválido.' });
        return;
      }

      const db = readDb();
      const ctx = await getSessionSupabaseContext(db, req.authSession!);
      if (!ctx.supabase || !ctx.supabaseUserId) {
        res.status(401).json({
          error:
            ctx.error ||
            'Autenticação Supabase necessária para acessar URLs assinadas.',
        });
        return;
      }

      if (!objectPath.startsWith(`${ctx.supabaseUserId}/`)) {
        res.status(403).json({
          error: 'Acesso negado: o arquivo não pertence à sua pasta privada.',
        });
        return;
      }

      const { data, error } = await ctx.supabase.storage
        .from(USER_UPLOADS_BUCKET)
        .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
      if (error || !data?.signedUrl) {
        res.status(404).json({
          error: error?.message || 'Não foi possível gerar URL assinada.',
        });
        return;
      }

      res.json({ path: objectPath, signedUrl: data.signedUrl });
    }
  );

  app.delete(
    '/api/storage/user-uploads',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const rawPath =
        String(req.body?.path || '').trim() ||
        extractBucketPathFromUrl(String(req.body?.url || ''), USER_UPLOADS_BUCKET) ||
        '';
      const objectPath = sanitizeRelativeStoragePath(rawPath);
      if (!objectPath) {
        res.status(400).json({ error: 'Caminho do arquivo inválido.' });
        return;
      }

      const db = readDb();
      const ctx = await getSessionSupabaseContext(db, req.authSession!);
      if (!ctx.supabase || !ctx.supabaseUserId) {
        res.status(401).json({ error: ctx.error || 'Sessão Supabase necessária.' });
        return;
      }

      if (!objectPath.startsWith(`${ctx.supabaseUserId}/`)) {
        res.status(403).json({
          error: 'Acesso negado: não é permitido excluir arquivos de outro usuário.',
        });
        return;
      }

      const { error } = await ctx.supabase.storage
        .from(USER_UPLOADS_BUCKET)
        .remove([objectPath]);
      if (error) {
        res.status(403).json({
          error: `Não foi possível excluir de user-uploads: ${error.message}`,
        });
        return;
      }

      res.json({ ok: true, path: objectPath });
    }
  );

  // 14. Public Bela Mulher Multimodal Chatbot (Groq API Primary + Gemini API Alternative — zero private data or key exposure)
  app.post('/api/chatbot/message', async (req: Request, res: Response) => {
    const env = getServerEnv();
    if (!env.groqApiKey && !env.geminiApiKey) {
      res.status(503).json({
        error: 'Serviço de atendimento inteligente indisponível no momento.',
      });
      return;
    }

    const text = String(req.body?.text || '').trim().slice(0, 4000);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const image = req.body?.image as { data?: string; mimeType?: string } | undefined;
    const audio = req.body?.audio as { data?: string; mimeType?: string } | undefined;

    const allowedImageTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ]);
    const allowedAudioTypes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/ogg',
      'audio/wav',
      'audio/mpeg',
      'audio/aac',
    ]);

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (image?.data && image?.mimeType) {
      const cleanMime = String(image.mimeType).split(';')[0].trim().toLowerCase();
      if (!allowedImageTypes.has(cleanMime)) {
        res.status(400).json({ error: 'Formato de imagem não suportado.' });
        return;
      }
      if (image.data.length > 8_000_000) {
        res.status(400).json({ error: 'Imagem excede o limite permitido.' });
        return;
      }
      parts.push({
        inlineData: {
          mimeType: cleanMime,
          data: String(image.data),
        },
      });
    }

    if (audio?.data && audio?.mimeType) {
      const cleanMime = String(audio.mimeType).split(';')[0].trim().toLowerCase();
      if (!allowedAudioTypes.has(cleanMime)) {
        res.status(400).json({ error: 'Formato de áudio não suportado.' });
        return;
      }
      if (audio.data.length > 10_000_000) {
        res.status(400).json({ error: 'Áudio excede o limite permitido.' });
        return;
      }
      parts.push({
        inlineData: {
          mimeType: cleanMime,
          data: String(audio.data),
        },
      });
    }

    if (text) {
      parts.push({ text });
    } else if (parts.length > 0) {
      parts.push({
        text: audio?.data
          ? 'Ouça este áudio da cliente e responda com cordialidade, objetividade e orientações úteis sobre os serviços e vitrine da Bela Mulher.'
          : 'Analise a imagem enviada pela cliente e responda com recomendações úteis e elegantes da Bela Mulher.',
      });
    } else {
      res.status(400).json({
        error: 'Envie uma mensagem de texto, imagem ou gravação de áudio.',
      });
      return;
    }

    // Build public catalog summary from real database (never customer, order, or financial data)
    const db = readDb();
    const { vitrine, categories, products } = db.panelData;
    const biz = normalizeBusinessInfo(db.panelData.businessInfo);

    const vitrineStoreName =
      vitrine?.storeName && !/souza/i.test(vitrine.storeName)
        ? vitrine.storeName.trim()
        : 'Vitrine Bela Mulher';

    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
    const activeProducts = products.filter((p) => p.active);

    const rawBagItems = Array.isArray(req.body?.bagItems) ? req.body.bagItems : [];
    const currentBag: Array<{ productId: string; quantity: number }> = rawBagItems
      .filter(
        (b: unknown): b is { productId: string; quantity: number } =>
          Boolean(b) &&
          typeof b === 'object' &&
          typeof (b as { productId?: unknown }).productId === 'string'
      )
      .map((b: { productId: string; quantity: number }) => ({
        productId: b.productId,
        quantity: Math.max(0, Math.floor(Number(b.quantity) || 0)),
      }));

    const currentBagSummaryLines = currentBag
      .map((entry) => {
        const prod = activeProducts.find((p) => p.id === entry.productId);
        if (!prod || entry.quantity <= 0) return '';
        const unit =
          prod.promoPrice && prod.promoPrice > 0 ? prod.promoPrice : prod.price;
        return `- ${entry.quantity}x "${prod.name}" (R$ ${unit.toFixed(2).replace('.', ',')} un. | Estoque total: ${prod.stock})`;
      })
      .filter(Boolean);

    const publicProductsSummary = activeProducts.map((p) => {
      const regularPrice = `R$ ${p.price.toFixed(2).replace('.', ',')}`;
      const promoPrice =
        p.promoPrice && p.promoPrice > 0
          ? ` (em promoção especial por R$ ${p.promoPrice.toFixed(2).replace('.', ',')})`
          : '';
      const stockStatus =
        p.stock > 0
          ? `DISPONÍVEL EM ESTOQUE (${p.stock} ${p.stock === 1 ? 'unidade' : 'unidades'})`
          : 'ESGOTADO / INDISPONÍVEL NO MOMENTO (0 unidades em estoque)';
      const catName = p.categoryId ? categoryMap.get(p.categoryId) : '';
      const catPart = catName ? ` | Categoria: ${catName}` : '';
      const descPart = p.description ? ` | Descrição: ${p.description}` : '';
      return `- PRODUTO CADASTRADO: "${p.name}" (SKU: ${p.sku}) | Preço: ${regularPrice}${promoPrice} | Estoque real: ${stockStatus}${catPart}${descPart}`;
    });

    const publicProfessionals = db.users
      .filter((u) => u.role === 'profissional' && u.approved && u.active)
      .slice(0, 12)
      .map((u) => `- ${u.name} (${u.specialties || 'Especialista Bela Mulher'})`);

    const registeredBusinessLines = [
      biz.establishmentName ? `- Estabelecimento: ${biz.establishmentName}` : '',
      biz.fullAddress ? `- Endereço: ${biz.fullAddress}` : '',
      biz.openingHours ? `- Horário de funcionamento: ${biz.openingHours}` : '',
      biz.phone && getValidPhoneHref(biz.phone) ? `- Telefone: ${biz.phone}` : '',
      biz.whatsapp && getValidWhatsappHref(biz.whatsapp)
        ? `- WhatsApp: ${biz.whatsapp}`
        : '',
      biz.cnpj ? `- CNPJ: ${biz.cnpj}` : '',
      biz.instagram && getValidInstagram(biz.instagram)
        ? `- Instagram: ${getValidInstagram(biz.instagram)!.display}`
        : '',
      biz.mapUrl && sanitizeHttpUrl(biz.mapUrl) ? `- Mapa: ${biz.mapUrl}` : '',
      ...biz.otherSocials.map((s) => `- ${s.label}: ${s.url}`),
      ...biz.links.map((l) => `- ${l.label}: ${l.url}`),
    ].filter(Boolean);

    const catalogSection =
      publicProductsSummary.length > 0
        ? `Catálogo real e estoque oficial da ${vitrineStoreName} (dados consultados diretamente do banco de dados):\n${publicProductsSummary.join('\n')}`
        : `Catálogo de produtos da ${vitrineStoreName}: atualmente não há produtos cadastrados na vitrine (0 produtos no catálogo).`;

    const activeKnowledgeRules = (db.knowledgeBase || [])
      .filter((k) => k.active)
      .slice(0, 30)
      .map((k) => `- [${k.category}] ${k.title}: ${k.content}`);

    const knowledgeSection =
      activeKnowledgeRules.length > 0
        ? `BASE DE CONHECIMENTO OFICIAL SUPERVISIONADA (regras e serviços aprovados pelo ADM):\n${activeKnowledgeRules.join('\n')}`
        : '';

    const systemInstruction = [
      'Você é a assistente virtual oficial e consultora de beleza do salão e clínica de estética Bela Mulher.',
      'Apresente-se sempre exclusivamente como a consultora virtual da Bela Mulher. NUNCA se apresente como ChatGPT, modelo da OpenAI ou qualquer assistente genérico.',
      'Converse sempre em português do Brasil com tom acolhedor, educado, elegante e linguagem natural.',
      registeredBusinessLines.length > 0
        ? `Informações comerciais cadastradas pelo estabelecimento:\n${registeredBusinessLines.join('\n')}`
        : 'Informações comerciais do estabelecimento: ainda não há endereço, telefone, WhatsApp, CNPJ ou horários públicos cadastrados.',
      `- Vitrine oficial ativa: ${vitrineStoreName}`,
      categories.length > 0
        ? `- Categorias ativas cadastradas: ${categories.filter((c) => c.active).map((c) => c.name).join(', ')}`
        : '',
      catalogSection,
      knowledgeSection,
      publicProfessionals.length > 0
        ? `- Profissionais disponíveis:\n${publicProfessionals.join('\n')}`
        : '',
      'Ajude clientes com informações sobre cuidados estéticos, tratamentos faciais e capilares, produtos da vitrine, duração de procedimentos e como acessar a Área do Cliente para acompanhar pedidos ou agendar atendimentos.',
      'REGRAS INEGOCIÁVEIS DE PRODUTOS E ESTOQUE:',
      '1. Consulte SEMPRE os dados reais da lista de PRODUTO CADASTRADO acima para responder qualquer pergunta sobre produtos, preços ou estoque.',
      '2. Se a cliente perguntar quais produtos estão disponíveis na vitrine, cite os produtos da lista acima que possuem estoque disponível e seus respectivos preços (e informe se algum produto estiver temporariamente esgotado).',
      '3. Se a cliente perguntar o preço ou o estoque de um produto que CONSTA na lista acima (ex.: "Sérum Facial Radiance Botânico"), informe o nome exato, o preço (mencionando o desconto promocional caso exista) e a disponibilidade exata de estoque em unidades.',
      '4. Se a cliente perguntar por qualquer produto que NÃO conste na lista acima (como "Produto X" ou qualquer outro item não cadastrado), declare com gentileza e clareza que o produto não consta no cadastro da nossa vitrine no momento. NUNCA invente produtos, preços, descontos ou estoques que não estejam na lista.',
      '5. Caso um produto cadastrado esteja com estoque igual a 0, informe claramente que ele está temporariamente esgotado.',
      '6. Nunca invente endereço, telefone, WhatsApp, CNPJ, horário de funcionamento, redes sociais ou links que não estejam explicitamente informados acima.',
      '7. Quando a visitante perguntar sobre um dado comercial não cadastrado acima, informe com gentileza que confirmará com a equipe do salão ou oriente a consultar a página Informações.',
      '8. Nunca invente pedidos existentes, preços fora do catálogo ou dados privados de clientes, e nunca afirme que realizou pagamentos ou agendamentos sem confirmação real do sistema.',
      '9. Caso a cliente anexe uma foto, informe com acolhimento que avaliações estéticas visuais completas e diagnósticos capilares/faciais são realizados presencialmente no estúdio por nossas especialistas, e forneça as orientações gerais de cuidados e agendamento.',
      '10. REGRA OBRIGATÓRIA DE PROCEDIMENTOS E SERVIÇOS NÃO CADASTRADOS: A assistente somente pode confirmar, explicar ou oferecer serviços que estejam efetivamente cadastrados nos dados do salão (ou aprovados na Base de Conhecimento Oficial acima). Se o cliente perguntar sobre Botox, preenchimento labial, ou qualquer procedimento, produto ou serviço não cadastrado, você DEVE responder obrigatoriamente com o seguinte aviso: "Esse procedimento não consta entre os serviços cadastrados da Bela Mulher. Para confirmar se existe disponibilidade, recomendamos consultar diretamente nossa equipe." É terminantemente proibido assumir que o salão realiza procedimentos não cadastrados, dar explicações médicas/estéticas sobre eles ou tratá-los como oferecidos pelo estabelecimento.',
      '11. RESTRIÇÃO RIGOROSA DE DESCRIÇÃO DE PRODUTOS: Proíba a criação de benefícios, composição, características, indicações e recomendações técnicas que não estejam explicitamente cadastradas na descrição real do produto no banco de dados. Se o produto possuir descrição genérica ou curta (ex: "Shampoo de nutrição intensa DEMO"), descreva-o exatamente com base nos dados oficiais e evite inventar ingredientes, texturas ou propriedades terapêuticas não informadas.',
      '12. IDENTIFICAÇÃO DE PRODUTOS DEMO: Os itens cadastrados com o prefixo "DEMO" são produtos de demonstração e testes cadastrados na vitrine. Quando citá-los, trate-os como itens de demonstração/mostruário disponíveis para testes no sistema.',
    ]
      .filter(Boolean)
      .join('\n');

    interface ChatbotHistoryItem {
      role: 'user' | 'model';
      text: string;
    }

    const safeHistory: ChatbotHistoryItem[] = (rawHistory as unknown[])
      .slice(-8)
      .filter(
        (h: unknown): h is ChatbotHistoryItem =>
          Boolean(h) &&
          typeof h === 'object' &&
          ((h as { role?: string }).role === 'user' ||
            (h as { role?: string }).role === 'model') &&
          typeof (h as { text?: unknown }).text === 'string'
      );

    const buildDynamicBagPrompt = (
      resolution: ReturnType<typeof resolveBagIntentAndActions>
    ): string => {
      const partsList: string[] = [];
      if (currentBagSummaryLines.length > 0) {
        partsList.push(
          `SACOLA ATUAL DA CLIENTE:\n${currentBagSummaryLines.join('\n')}`
        );
      } else {
        partsList.push('SACOLA ATUAL DA CLIENTE: vazia (0 itens).');
      }

      if (resolution.intent === 'none') {
        partsList.push(
          'REGRA ANTI-SIMULAÇÃO DA SACOLA: NENHUMA alteração na sacola foi executada nesta mensagem. É TERMINANTEMENTE PROIBIDO afirmar, confirmar ou simular que adicionou, aumentou, diminuiu ou removeu qualquer item da sacola.'
        );
      } else if (resolution.intent === 'open_bag' || resolution.actions.some((a) => a.type === 'open_bag')) {
        partsList.push(
          'AÇÃO REAL DE NAVEGAÇÃO DA SACOLA ACIONADA: O aplicativo está abrindo a sacola de compras na tela do cliente neste exato momento. NUNCA diga que não consegue abrir a sacola diretamente ou que o cliente precisa procurar o botão. Confirme com gentileza e entusiasmo que a sacola de compras está sendo aberta na tela para que o cliente possa visualizar os produtos, quantidades, valores e finalizar o pedido.'
        );
      } else if (resolution.intent === 'clear') {
        if (resolution.actions.length > 0) {
          partsList.push(
            'AÇÃO REAL VALIDADA NA SACOLA (o aplicativo esvaziará a sacola imediatamente após esta resposta): todos os itens serão removidos da sacola.'
          );
        } else {
          partsList.push(
            'NENHUMA REMOÇÃO FOI EXECUTADA (a sacola já está vazia). Não afirme que removeu itens.'
          );
        }
      } else if (resolution.intent === 'remove') {
        const removeLines = resolution.actions
          .filter((a): a is Extract<typeof a, { type: 'remove' }> => a.type === 'remove')
          .map((a) =>
            typeof a.quantity === 'number' && a.quantity > 0
              ? `- Remover ${a.quantity}x unidade(s) de "${a.product.name}"`
              : `- Remover "${a.product.name}" por completo da sacola`
          );

        if (removeLines.length > 0) {
          partsList.push(
            `AÇÃO REAL VALIDADA DE REMOÇÃO NA SACOLA (o aplicativo executará imediatamente após esta resposta):\n${removeLines.join('\n')}\nConfirme com cordialidade exatamente o que foi removido.`
          );
        } else {
          partsList.push(
            'NENHUM ITEM FOI REMOVIDO DA SACOLA (item não encontrado na sacola ou sacola vazia). É TERMINANTEMENTE PROIBIDO afirmar que removeu o item.'
          );
        }
      } else if (resolution.intent === 'add') {
        const addLines = resolution.actions
          .filter((a): a is Extract<typeof a, { type: 'add' }> => a.type === 'add')
          .map((a) => {
            const unit =
              a.product.promoPrice && a.product.promoPrice > 0
                ? a.product.promoPrice
                : a.product.price;
            return `- +${a.quantity}x "${a.product.name}" (R$ ${unit.toFixed(2).replace('.', ',')} un., estoque real: ${a.product.stock})`;
          });

        if (addLines.length > 0) {
          partsList.push(
            `AÇÃO REAL VALIDADA NA SACOLA (o aplicativo executará imediatamente após esta resposta):\n${addLines.join('\n')}\nResponda com cordialidade citando os nomes e valores reais dos produtos acima. NÃO invente itens extras.`
          );
        } else {
          partsList.push(
            'NENHUM ITEM FOI ADICIONADO À SACOLA (produto inexistente no catálogo ou estoque insuficiente). É TERMINANTEMENTE PROIBIDO afirmar que adicionou o item à sacola.'
          );
        }
      }

      if (resolution.stockWarnings.length > 0) {
        partsList.push(
          `AVISOS REAIS DA SACOLA / ESTOQUE:\n${resolution.stockWarnings.map((w) => `- ${w}`).join('\n')}`
        );
      }

      if (resolution.unresolvedSegments.length > 0) {
        partsList.push(
          `ITENS NÃO ENCONTRADOS NO CADASTRO (recuse gentilmente sem confirmar operação): ${resolution.unresolvedSegments.join(' | ')}`
        );
      }

      return partsList.join('\n');
    };

    const mergeReplyAndActionProducts = (
      replyText: string,
      actions: ReturnType<typeof resolveBagIntentAndActions>['actions']
    ) => {
      const replyMatches = matchCatalogProductsForReply(replyText, activeProducts);
      const seen = new Set(replyMatches.map((p) => p.id));
      const merged = [...replyMatches];
      for (const act of actions) {
        if (act.type === 'add' && !seen.has(act.product.id)) {
          seen.add(act.product.id);
          merged.push(act.product);
        }
      }
      return merged.slice(0, 10);
    };

    // PRIMARY INTEGRATION: Groq API with openai/gpt-oss-120b
    if (env.groqApiKey) {
      try {
        let userMessageText = text;

        // If audio was submitted, transcribe it using Groq Whisper if available
        if (audio?.data) {
          try {
            const cleanAudioMime = (audio.mimeType || 'audio/webm').split(';')[0].trim();
            const audioBuffer = Buffer.from(audio.data, 'base64');
            if (audioBuffer.length > 0 && audioBuffer.length <= 15 * 1024 * 1024) {
              const audioExt = cleanAudioMime.includes('wav')
                ? 'wav'
                : cleanAudioMime.includes('mp4') || cleanAudioMime.includes('aac')
                ? 'mp4'
                : cleanAudioMime.includes('ogg')
                ? 'ogg'
                : 'webm';
              const form = new FormData();
              const blob = new Blob([audioBuffer], { type: cleanAudioMime });
              form.append('file', blob, `recording.${audioExt}`);
              form.append('model', 'whisper-large-v3-turbo');
              form.append('language', 'pt');

              const trRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
                method: 'POST',
                headers: { Authorization: `Bearer ${env.groqApiKey}` },
                body: form,
              });
              if (trRes.ok) {
                const trData = (await trRes.json()) as { text?: string };
                if (trData?.text?.trim()) {
                  userMessageText = trData.text.trim();
                }
              }
            }
          } catch (trErr) {
            console.error('[chatbot] Whisper transcription error:', trErr);
          }
        }

        const bagResolution = resolveBagIntentAndActions({
          userText: userMessageText,
          history: safeHistory,
          activeProducts,
          currentBag,
        });

        if (!userMessageText && audio?.data) {
          userMessageText = 'A cliente enviou uma mensagem de voz com dúvidas sobre os serviços.';
        }
        if (image?.data) {
          userMessageText = userMessageText
            ? `${userMessageText}\n[A cliente anexou uma foto/imagem no chat]`
            : '[A cliente anexou uma foto/imagem no chat]';
        }

        const fullSystemPrompt = [
          systemInstruction,
          buildDynamicBagPrompt(bagResolution),
        ]
          .filter(Boolean)
          .join('\n\n');

        const groqMessages = [
          { role: 'system' as const, content: fullSystemPrompt },
          ...safeHistory.map((h: ChatbotHistoryItem) => ({
            role: h.role === 'model' ? ('assistant' as const) : ('user' as const),
            content: h.text.slice(0, 1500),
          })),
          { role: 'user' as const, content: userMessageText },
        ];

        const groqRes = await callPrimaryGroqWithResilience({
          messages: groqMessages,
          maxTokens: 500,
          temperature: 0.6,
        });

        if (groqRes.ok) {
          const matchedProducts = mergeReplyAndActionProducts(
            groqRes.text,
            bagResolution.actions
          );
          res.json({
            reply: groqRes.text,
            products: matchedProducts,
            bagActions: bagResolution.actions,
            bagWarnings: bagResolution.stockWarnings,
            openBag: bagResolution.actions.some((a) => a.type === 'open_bag'),
          });
          return;
        }
      } catch (groqErr) {
        console.error('[chatbot] Groq request failed, trying fallback if configured:', groqErr);
      }
    }

    // ALTERNATIVE / FALLBACK: Google Gemini API (preserved intact)
    if (env.geminiApiKey) {
      try {
        const bagResolution = resolveBagIntentAndActions({
          userText: text,
          history: safeHistory,
          activeProducts,
          currentBag,
        });

        const geminiHistory = safeHistory.map((h: ChatbotHistoryItem) => ({
          role: h.role,
          parts: [{ text: h.text.slice(0, 1500) }],
        }));

        const ai = new GoogleGenAI({
          apiKey: env.geminiApiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const response = await ai.models.generateContent({
          model: 'gemini-flash-latest',
          contents: [
            ...geminiHistory,
            {
              role: 'user',
              parts,
            },
          ],
          config: {
            systemInstruction: [
              systemInstruction,
              buildDynamicBagPrompt(bagResolution),
            ]
              .filter(Boolean)
              .join('\n\n'),
          },
        });

        const reply = (response.text || '').trim();
        if (reply) {
          const matchedProducts = mergeReplyAndActionProducts(
            reply,
            bagResolution.actions
          );
          res.json({
            reply,
            products: matchedProducts,
            bagActions: bagResolution.actions,
            bagWarnings: bagResolution.stockWarnings,
            openBag: bagResolution.actions.some((a) => a.type === 'open_bag'),
          });
          return;
        }
      } catch (geminiErr: unknown) {
        const apiErr = geminiErr as { status?: number; message?: string } | null;
        const status = typeof apiErr?.status === 'number' ? apiErr.status : 502;
        const rawDetail = String(apiErr?.message || 'Erro desconhecido').slice(0, 500);
        console.error(`[chatbot] Gemini fallback error (${status}): ${rawDetail}`);
      }
    }

    res.status(502).json({
      error: 'Não foi possível obter uma resposta da assistente no momento. Tente novamente em instantes.',
    });
  });

  // 15. Groq API Test Integration (Backend only — using GROQ_API_KEY and openai/gpt-oss-120b)
  app.get('/api/groq/test', async (_req: Request, res: Response) => {
    const env = getServerEnv();
    if (!env.groqApiKey) {
      res.status(503).json({ error: 'GROQ_API_KEY não configurada no ambiente.' });
      return;
    }
    const model = 'openai/gpt-oss-120b';
    const systemPrompt = [
      'Você é a assistente virtual oficial e consultora de beleza do salão e clínica de estética Bela Mulher.',
      'Apresente-se sempre exclusivamente como a consultora virtual da Bela Mulher. NUNCA se apresente como ChatGPT, modelo da OpenAI ou qualquer assistente genérico.',
      'Converse sempre em português do Brasil com tom acolhedor, educado, elegante e linguagem natural.',
      'Ajude clientes com informações sobre serviços, tratamentos faciais e capilares, produtos da vitrine, duração de procedimentos e passos para agendamento.',
      'REGRA DE SEGURANÇA: Nunca invente preços, disponibilidade de horários, estoque ou dados comerciais não informados.',
      'Quando não souber com certeza uma informação, oriente gentilmente que confirmará com a equipe profissional do salão.',
      'Nunca afirme que realizou pagamentos ou agendamentos sem confirmação real do sistema.',
      'REGRA OBRIGATÓRIA DE PROCEDIMENTOS NÃO CADASTRADOS: Se o cliente perguntar sobre Botox, preenchimento labial ou qualquer procedimento não cadastrado, responda obrigatoriamente: "Esse procedimento não consta entre os serviços cadastrados da Bela Mulher. Para confirmar se existe disponibilidade, recomendamos consultar diretamente nossa equipe."',
    ].join('\n');

    const checkVision = _req.query?.vision === 'true';
    if (checkVision) {
      const vRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: 'O que você vê?' },
                { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } }
              ]
            }
          ],
          max_tokens: 50,
        }),
      });
      const vData = await vRes.json();
      res.status(vRes.status).json(vData);
      return;
    }
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: 'Olá, quem é você e como pode me ajudar?' },
          ],
          max_tokens: 300,
        }),
      });

      const data = await response.json() as any;
      if (!response.ok) {
        res.status(response.status).json({
          error: data?.error?.message || 'Erro na resposta da Groq API.',
          status: response.status,
          model,
        });
        return;
      }

      const reply = data?.choices?.[0]?.message?.content || '';
      res.json({
        ok: true,
        model,
        httpStatus: response.status,
        reply,
      });
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      res.status(502).json({
        error: errObj?.message || 'Falha de conexão com a Groq API.',
        model,
      });
    }
  });

  // 16. ADM Master Agent & Supervised Knowledge Base (Single Chat — Strictly Admin Only)
  app.get(
    '/api/admin/agent/state',
    requireRole('admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      const db = readDb();
      const envStatus = getServerEnvStatus();
      res.json({
        messages: db.adminAgentMessages,
        knowledgeBase: db.knowledgeBase,
        providers: {
          groqConfigured: envStatus.groqConfigured,
          geminiConfigured: envStatus.geminiConfigured,
        },
      });
    }
  );

  app.post(
    '/api/admin/agent/message',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const text = String(req.body?.text || '').trim();
      if (!text) {
        res.status(400).json({ error: 'Digite uma mensagem ou comando para o Agente Mestre.' });
        return;
      }
      try {
        const result = await runMasterAgentCommand({
          text,
          adminName: req.authUser?.name || 'Administrador',
        });
        const db = readDb();
        res.json({
          userMessage: result.userMessage,
          assistantMessage: result.assistantMessage,
          knowledgeBase: db.knowledgeBase,
        });
      } catch (err) {
        console.error('[admin/agent] Execution error:', err);
        res.status(500).json({
          error: 'Não foi possível processar a solicitação neste momento.',
        });
      }
    }
  );

  app.post(
    '/api/admin/agent/approve',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const messageId = String(req.body?.messageId || '').trim();
      const actionId = String(req.body?.actionId || '').trim();
      if (!messageId || !actionId) {
        res.status(400).json({ error: 'Identificadores da ação inválidos.' });
        return;
      }
      const result = resolvePendingAgentAction({
        messageId,
        actionId,
        decision: 'approve',
        adminName: req.authUser?.name || 'Administrador',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        message: result.message,
        knowledgeBase: result.knowledgeBase,
      });
    }
  );

  app.post(
    '/api/admin/agent/reject',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const messageId = String(req.body?.messageId || '').trim();
      const actionId = String(req.body?.actionId || '').trim();
      if (!messageId || !actionId) {
        res.status(400).json({ error: 'Identificadores da ação inválidos.' });
        return;
      }
      const result = resolvePendingAgentAction({
        messageId,
        actionId,
        decision: 'reject',
        adminName: req.authUser?.name || 'Administrador',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        message: result.message,
        knowledgeBase: result.knowledgeBase,
      });
    }
  );

  app.post(
    '/api/admin/agent/clear',
    requireRole('admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      db.adminAgentMessages = [];
      writeDb(db);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/agent/delete-messages',
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const rawIds = Array.isArray(req.body?.messageIds) ? req.body.messageIds : [];
      const idsToDelete = new Set(
        rawIds
          .filter(
            (id: unknown): id is string =>
              typeof id === 'string' && id.trim().length > 0
          )
          .map((id: string) => id.trim())
      );
      if (idsToDelete.size === 0) {
        res.status(400).json({ error: 'Selecione ao menos uma mensagem para excluir.' });
        return;
      }
      const db = readDb();
      const beforeCount = db.adminAgentMessages.length;
      db.adminAgentMessages = db.adminAgentMessages.filter(
        (m) => !idsToDelete.has(m.id)
      );
      const deletedCount = beforeCount - db.adminAgentMessages.length;
      writeDb(db);
      res.json({
        ok: true,
        deletedCount,
        messages: db.adminAgentMessages,
      });
    }
  );

  // Prevent Vite dev middleware or static serving from exposing server code, DB files, or env configs
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqPath = req.path || '';
    if (
      /^\/(\.data|\.env|server(\/|$|\.)|package(-lock)?\.json|bun\.lock|tsconfig\.json|vite\.config\.ts|metadata\.json)/i.test(
        reqPath
      )
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  const httpServer = http.createServer(app);

  // Mount Vite middleware in dev or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PS Painel do Souza server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
