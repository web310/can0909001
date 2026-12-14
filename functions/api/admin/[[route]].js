// Cloudflare Pages Function: /api/admin/*
// Handles admin authentication, configurable IP failure lockout/blacklist protection,
// and multi-admin management for Cloudflare Pages deployments.

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const DEFAULT_POLICY = {
  enabled: true,
  maxFailsBeforeLock: 3,
  lockDurationMinutes: 15,
  maxLocksBeforeBlacklist: 3,
};

const memoryStore = new Map();
const revokedTokenIds = new Set();
let ephemeralSessionSecret = null;

function getStoreAdapter(env) {
  const kv = env?.ADMIN_KV || env?.KV || null;
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;

  return {
    async getJson(key, fallbackValue) {
      if (memoryStore.has(key)) {
        return structuredClone(memoryStore.get(key));
      }
      if (kv && typeof kv.get === "function") {
        try {
          const val = await kv.get(key, { type: "json" });
          if (val !== null && val !== undefined) {
            memoryStore.set(key, val);
            return structuredClone(val);
          }
        } catch {}
      }
      if (cache) {
        try {
          const req = new Request(`https://canaan-admin-state.internal/${encodeURIComponent(key)}`);
          const res = await cache.match(req);
          if (res) {
            const val = await res.json();
            memoryStore.set(key, val);
            return structuredClone(val);
          }
        } catch {}
      }
      return structuredClone(fallbackValue);
    },

    async putJson(key, value) {
      memoryStore.set(key, structuredClone(value));
      if (kv && typeof kv.put === "function") {
        try {
          await kv.put(key, JSON.stringify(value));
        } catch {}
      }
      if (cache) {
        try {
          const req = new Request(`https://canaan-admin-state.internal/${encodeURIComponent(key)}`);
          const res = new Response(JSON.stringify(value), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=2592000",
            },
          });
          await cache.put(req, res);
        } catch {}
      }
    },
  };
}

function getSessionSecret(env) {
  const configured = typeof env?.ADMIN_SESSION_SECRET === "string" ? env.ADMIN_SESSION_SECRET.trim() : "";
  if (configured) return configured;
  if (!ephemeralSessionSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralSessionSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return ephemeralSessionSecret;
}

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Bytes(text) {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return new Uint8Array(buf);
}

async function verifySecretConstantTime(input, secret) {
  const [a, b] = await Promise.all([sha256Bytes(input), sha256Bytes(secret)]);
  return constantTimeEqualBytes(a, b);
}

async function hashPassword(password) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = toHex(saltBytes);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return { salt, passwordHash: toHex(new Uint8Array(bits)) };
}

async function verifyPasswordHash(password, salt, expectedHex) {
  if (!salt || !expectedHex) return false;
  try {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      256
    );
    const derivedHex = toHex(new Uint8Array(bits));
    const a = enc.encode(derivedHex);
    const b = enc.encode(expectedHex);
    return constantTimeEqualBytes(a, b);
  } catch {
    return false;
  }
}

async function signSessionToken(payload, secret) {
  const enc = new TextEncoder();
  const headerB64 = toBase64Url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const bodyB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${bodyB64}`;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySessionToken(token, secret) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  const enc = new TextEncoder();
  try {
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const expectedSig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${headerB64}.${bodyB64}`)));
    const actualSig = fromBase64Url(sigB64);
    if (!constantTimeEqualBytes(expectedSig, actualSig)) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(bodyB64)));
    if (!payload || typeof payload.exp !== "number" || Date.now() > payload.exp) return null;
    if (payload.jti && revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function isInternalProxyIp(ip) {
  if (!ip || ip === "unknown") return true;
  const clean = ip.replace(/^::ffff:/i, "").trim();
  if (clean === "127.0.0.1" || clean === "::1") return true;
  if (clean.startsWith("169.254.") || clean.startsWith("10.") || clean.startsWith("192.168.")) return true;
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^fe80:/i.test(clean) || /^fc00:/i.test(clean) || /^fd[0-9a-f]{2}:/i.test(clean)) return true;
  return false;
}

function getClientIp(request) {
  const cfIp = (request.headers.get("cf-connecting-ip") || "").trim().replace(/^::ffff:/i, "");
  if (cfIp && !isInternalProxyIp(cfIp)) return cfIp;

  const xff = request.headers.get("x-forwarded-for") || "";
  if (xff.trim()) {
    const candidates = xff.split(",").map((s) => s.trim().replace(/^::ffff:/i, "")).filter(Boolean);
    for (let i = candidates.length - 1; i >= 0; i--) {
      if (!isInternalProxyIp(candidates[i])) return candidates[i];
    }
  }

  const realIp = (request.headers.get("x-real-ip") || "").trim().replace(/^::ffff:/i, "");
  if (realIp && !isInternalProxyIp(realIp)) return realIp;

  return cfIp || realIp || "unknown";
}

function sanitizePolicy(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const clamp = (val, min, max, def) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  return {
    enabled: typeof src.enabled === "boolean" ? src.enabled : DEFAULT_POLICY.enabled,
    maxFailsBeforeLock: clamp(src.maxFailsBeforeLock, 1, 20, DEFAULT_POLICY.maxFailsBeforeLock),
    lockDurationMinutes: clamp(src.lockDurationMinutes, 1, 1440, DEFAULT_POLICY.lockDurationMinutes),
    maxLocksBeforeBlacklist: clamp(src.maxLocksBeforeBlacklist, 1, 20, DEFAULT_POLICY.maxLocksBeforeBlacklist),
  };
}

function createEmptyIpRecord(ip) {
  return {
    ip,
    failedAttempts: 0,
    lockCount: 0,
    lockedUntil: null,
    blacklisted: false,
    blacklistedAt: null,
    blacklistReason: null,
    lastFailedAt: null,
    lastAttemptEmail: null,
    history: [],
  };
}

function appendIpHistory(rec, entry) {
  rec.history = [entry, ...(rec.history || [])].slice(0, 15);
}

function evaluateIpRecord(rec, policy) {
  if (!rec) {
    return {
      allowed: true,
      blacklisted: false,
      locked: false,
      lockedUntil: null,
      remainingSeconds: 0,
      lockCount: 0,
      failedAttempts: 0,
      blacklistReason: null,
      policy,
    };
  }
  if (rec.blacklisted) {
    return {
      allowed: false,
      blacklisted: true,
      locked: false,
      lockedUntil: null,
      remainingSeconds: 0,
      lockCount: rec.lockCount,
      failedAttempts: rec.failedAttempts,
      blacklistReason: rec.blacklistReason,
      policy,
    };
  }
  const now = Date.now();
  if (policy.enabled && rec.lockedUntil && rec.lockedUntil > now) {
    return {
      allowed: false,
      blacklisted: false,
      locked: true,
      lockedUntil: rec.lockedUntil,
      remainingSeconds: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
      lockCount: rec.lockCount,
      failedAttempts: rec.failedAttempts,
      blacklistReason: null,
      policy,
    };
  }
  return {
    allowed: true,
    blacklisted: false,
    locked: false,
    lockedUntil: null,
    remainingSeconds: 0,
    lockCount: rec.lockCount,
    failedAttempts: rec.failedAttempts,
    blacklistReason: null,
    policy,
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

function getEnvAdminConfig(env) {
  return {
    email: String(env?.ADMIN_INITIAL_EMAIL || "web@canaannewlife.org").trim().toLowerCase(),
    password: String(env?.ADMIN_INITIAL_PASSWORD || env?.ADMIN_PASSWORD || "").trim(),
  };
}

async function authenticateRequest(request, env) {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  return verifySessionToken(token, getSessionSecret(env));
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const subPath = url.pathname.replace(/^\/api\/admin\/?/, "").replace(/\/+$/, "");
  const method = request.method.toUpperCase();
  const store = getStoreAdapter(env);
  const ip = getClientIp(request);

  const policy = sanitizePolicy(await store.getJson("policy", DEFAULT_POLICY));
  const users = await store.getJson("users", []);
  const ipMap = await store.getJson("ip_security", {});
  const envAdmin = getEnvAdminConfig(env);
  const needsBootstrap = envAdmin.password.length === 0 && users.length === 0;

  // 1. GET /api/admin/auth/status
  if (method === "GET" && subPath === "auth/status") {
    const rec = ipMap[ip];
    if (rec && rec.lockedUntil && rec.lockedUntil <= Date.now()) {
      rec.lockedUntil = null;
      ipMap[ip] = rec;
      await store.putJson("ip_security", ipMap);
    }
    return jsonResponse({
      needsBootstrap,
      clientIp: ip,
      ipSecurity: evaluateIpRecord(rec, policy),
    });
  }

  // 2. POST /api/admin/auth/bootstrap
  if (method === "POST" && subPath === "auth/bootstrap") {
    const ipSec = evaluateIpRecord(ipMap[ip], policy);
    if (!ipSec.allowed) {
      return jsonResponse(
        {
          success: false,
          code: ipSec.blacklisted ? "IP_BLACKLISTED" : "IP_LOCKED",
          error: ipSec.blacklisted
            ? "此 IP 位址已被列入黑名單，請由其他未受封鎖的管理員登入後解除封鎖。"
            : `此 IP 位址已暫時鎖定，請於 ${Math.ceil(ipSec.remainingSeconds / 60)} 分鐘後再試。`,
          ipSecurity: ipSec,
        },
        ipSec.blacklisted ? 403 : 423
      );
    }
    if (!needsBootstrap) {
      return jsonResponse(
        {
          success: false,
          code: "BOOTSTRAP_ALREADY_COMPLETED",
          error: "系統已完成管理員初始化，請直接透過帳號密碼登入。",
        },
        409
      );
    }

    const body = await request.json().catch(() => ({}));
    const emailRaw = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const nameRaw = typeof body.name === "string" ? body.name.trim() : "教會網站管理員";
    const passwordRaw = typeof body.password === "string" ? body.password : "";

    if (!EMAIL_FORMAT_RE.test(emailRaw)) {
      return jsonResponse({ success: false, error: "請輸入有效的管理員 Email 地址。" }, 400);
    }
    if (passwordRaw.length < 8) {
      return jsonResponse({ success: false, error: "管理員密碼長度至少需 8 個字元。" }, 400);
    }

    const { salt, passwordHash } = await hashPassword(passwordRaw);
    const nowIso = new Date().toISOString();
    const initialAdmin = {
      email: emailRaw,
      name: nameRaw || "教會網站管理員",
      role: "super_admin",
      passwordHash,
      salt,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };
    await store.putJson("users", [initialAdmin]);

    const exp = Date.now() + SESSION_TTL_MS;
    const jti = crypto.randomUUID();
    const token = await signSessionToken(
      { jti, email: initialAdmin.email, name: initialAdmin.name, role: initialAdmin.role, exp },
      getSessionSecret(env)
    );

    return jsonResponse({
      success: true,
      message: "初始管理員帳號已建立並完成登入！",
      token,
      expiresAt: exp,
      admin: { email: initialAdmin.email, name: initialAdmin.name, role: initialAdmin.role },
    });
  }

  // 3. POST /api/admin/auth/login
  if (method === "POST" && subPath === "auth/login") {
    const ipSec = evaluateIpRecord(ipMap[ip], policy);
    if (!ipSec.allowed) {
      return jsonResponse(
        {
          success: false,
          code: ipSec.blacklisted ? "IP_BLACKLISTED" : "IP_LOCKED",
          error: ipSec.blacklisted
            ? "此 IP 位址已被列入黑名單，無法嘗試登入。請由其他管理員登入「管理員與安全中心」解除封鎖。"
            : `嘗試失敗次數過多，此 IP 位址已鎖定 ${policy.lockDurationMinutes} 分鐘（剩餘約 ${Math.ceil(ipSec.remainingSeconds / 60)} 分鐘）。`,
          ipSecurity: ipSec,
        },
        ipSec.blacklisted ? 403 : 423
      );
    }

    const body = await request.json().catch(() => ({}));
    const emailRaw = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const passwordRaw = typeof body.password === "string" ? body.password : "";

    if (!EMAIL_FORMAT_RE.test(emailRaw) || !passwordRaw) {
      return jsonResponse({ success: false, error: "請輸入管理員 Email 與密碼。" }, 400);
    }

    let validAdmin = null;
    const stored = users.find((u) => u.email.toLowerCase() === emailRaw);
    if (envAdmin.password.length > 0 && emailRaw === envAdmin.email) {
      const ok = await verifySecretConstantTime(passwordRaw, envAdmin.password);
      if (ok) {
        validAdmin = {
          email: envAdmin.email,
          name: stored?.name || "教會主管理員",
          role: "super_admin",
        };
      }
    } else if (stored) {
      const ok = await verifyPasswordHash(passwordRaw, stored.salt, stored.passwordHash);
      if (ok) {
        validAdmin = {
          email: stored.email.toLowerCase(),
          name: stored.name,
          role: stored.role,
        };
      }
    }

    if (!validAdmin) {
      if (!policy.enabled) {
        return jsonResponse(
          {
            success: false,
            code: "INVALID_CREDENTIALS",
            error: "管理員帳號或密碼錯誤。",
            ipSecurity: evaluateIpRecord(ipMap[ip], policy),
          },
          401
        );
      }

      const rec = ipMap[ip] ? { ...ipMap[ip] } : createEmptyIpRecord(ip);
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      if (rec.lockedUntil && rec.lockedUntil <= now) rec.lockedUntil = null;
      rec.lastFailedAt = nowIso;
      rec.lastAttemptEmail = emailRaw;

      if (rec.lockCount >= policy.maxLocksBeforeBlacklist) {
        rec.blacklisted = true;
        rec.blacklistedAt = nowIso;
        rec.blacklistReason = `已被鎖定 ${policy.maxLocksBeforeBlacklist} 次後再次失敗 (管理員帳號或密碼錯誤)`;
        rec.lockedUntil = null;
        rec.failedAttempts += 1;
        appendIpHistory(rec, { at: nowIso, event: "BLACKLISTED", email: emailRaw, detail: rec.blacklistReason });
      } else {
        rec.failedAttempts += 1;
        if (rec.failedAttempts >= policy.maxFailsBeforeLock) {
          rec.lockCount += 1;
          rec.failedAttempts = 0;
          rec.lockedUntil = now + policy.lockDurationMinutes * 60 * 1000;
          appendIpHistory(rec, {
            at: nowIso,
            event: `IP_LOCKED_${rec.lockCount}_OF_${policy.maxLocksBeforeBlacklist}`,
            email: emailRaw,
            detail: `連續失敗 ${policy.maxFailsBeforeLock} 次，鎖定 ${policy.lockDurationMinutes} 分鐘`,
          });
        } else {
          appendIpHistory(rec, {
            at: nowIso,
            event: `AUTH_FAIL_${rec.failedAttempts}_OF_${policy.maxFailsBeforeLock}`,
            email: emailRaw,
            detail: "管理員帳號或密碼錯誤",
          });
        }
      }

      ipMap[ip] = rec;
      await store.putJson("ip_security", ipMap);
      const postSec = evaluateIpRecord(rec, policy);

      if (rec.blacklisted) {
        return jsonResponse(
          {
            success: false,
            code: "IP_BLACKLISTED",
            error: `此 IP 已被鎖定 ${policy.maxLocksBeforeBlacklist} 次且再次登入失敗，現已自動列入黑名單！需要有效管理員登入後方可解除封鎖。`,
            ipSecurity: postSec,
          },
          403
        );
      }

      if (rec.lockedUntil && rec.lockedUntil > now) {
        return jsonResponse(
          {
            success: false,
            code: "IP_LOCKED",
            error: `連續失敗 ${policy.maxFailsBeforeLock} 次，此 IP 位址已鎖定 ${policy.lockDurationMinutes} 分鐘（累計鎖定第 ${rec.lockCount} / ${policy.maxLocksBeforeBlacklist} 次；若鎖定 ${policy.maxLocksBeforeBlacklist} 次後再失敗將列入黑名單）。`,
            ipSecurity: postSec,
          },
          423
        );
      }

      const remaining = Math.max(0, policy.maxFailsBeforeLock - rec.failedAttempts);
      const lockWarning =
        rec.lockCount >= policy.maxLocksBeforeBlacklist
          ? `此 IP 已曾被鎖定 ${policy.maxLocksBeforeBlacklist} 次，若再次失敗將立即列入黑名單！`
          : `再失敗 ${remaining} 次將鎖定此 IP 位址 ${policy.lockDurationMinutes} 分鐘（目前累計鎖定 ${rec.lockCount}/${policy.maxLocksBeforeBlacklist} 次）。`;

      return jsonResponse(
        {
          success: false,
          code: "INVALID_CREDENTIALS",
          error: `管理員帳號或密碼錯誤。${lockWarning}`,
          ipSecurity: postSec,
        },
        401
      );
    }

    // Success: reset failure counters
    if (ipMap[ip]) {
      const rec = { ...ipMap[ip] };
      rec.failedAttempts = 0;
      rec.lockCount = 0;
      rec.lockedUntil = null;
      appendIpHistory(rec, {
        at: new Date().toISOString(),
        event: "LOGIN_SUCCESS",
        email: validAdmin.email,
        detail: "管理員驗證登入成功，已重設計數",
      });
      ipMap[ip] = rec;
      await store.putJson("ip_security", ipMap);
    }

    const idx = users.findIndex((u) => u.email.toLowerCase() === validAdmin.email);
    if (idx >= 0) {
      users[idx].lastLoginAt = new Date().toISOString();
      await store.putJson("users", users);
    }

    const exp = Date.now() + SESSION_TTL_MS;
    const jti = crypto.randomUUID();
    const token = await signSessionToken(
      { jti, email: validAdmin.email, name: validAdmin.name, role: validAdmin.role, exp },
      getSessionSecret(env)
    );

    return jsonResponse({
      success: true,
      message: "管理員驗證通過，登入成功！",
      token,
      expiresAt: exp,
      admin: validAdmin,
    });
  }

  // Protected routes below require Bearer token
  const session = await authenticateRequest(request, env);
  if (!session) {
    return jsonResponse({ success: false, error: "未授權存取，請先登入管理員帳號。" }, 401);
  }

  // 4. GET /api/admin/auth/session
  if (method === "GET" && subPath === "auth/session") {
    return jsonResponse({
      success: true,
      admin: { email: session.email, name: session.name, role: session.role },
      expiresAt: session.exp,
    });
  }

  // 5. POST /api/admin/auth/logout
  if (method === "POST" && subPath === "auth/logout") {
    if (session.jti) revokedTokenIds.add(session.jti);
    return jsonResponse({ success: true, message: "已安全登出。" });
  }

  // 6. POST /api/admin/auth/change-password
  if (method === "POST" && subPath === "auth/change-password") {
    const body = await request.json().catch(() => ({}));
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (!currentPassword || newPassword.length < 8) {
      return jsonResponse({ success: false, error: "請輸入目前密碼與至少 8 字元的新密碼。" }, 400);
    }
    if (envAdmin.password.length > 0 && session.email === envAdmin.email) {
      return jsonResponse(
        {
          success: false,
          error: "主管理員目前由環境密鑰 ADMIN_INITIAL_PASSWORD 控制，請至部署平台環境變數更新該密鑰。",
        },
        400
      );
    }
    const idx = users.findIndex((u) => u.email.toLowerCase() === session.email.toLowerCase());
    if (idx < 0 || !(await verifyPasswordHash(currentPassword, users[idx].salt, users[idx].passwordHash))) {
      return jsonResponse({ success: false, error: "目前密碼驗證錯誤。" }, 401);
    }
    const { salt, passwordHash } = await hashPassword(newPassword);
    users[idx].salt = salt;
    users[idx].passwordHash = passwordHash;
    users[idx].updatedAt = new Date().toISOString();
    await store.putJson("users", users);
    return jsonResponse({ success: true, message: "管理員密碼已更新。" });
  }

  // 7. GET/POST/PATCH/DELETE /api/admin/users
  if (method === "GET" && subPath === "users") {
    const list = users.map((u) => ({
      email: u.email,
      name: u.name,
      role: u.role,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      lastLoginAt: u.lastLoginAt || null,
    }));
    if (envAdmin.password.length > 0 && !list.some((u) => u.email.toLowerCase() === envAdmin.email)) {
      list.unshift({
        email: envAdmin.email,
        name: "教會主管理員 (ENV)",
        role: "super_admin",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLoginAt: null,
        isEnvManaged: true,
      });
    }
    return jsonResponse({ success: true, users: list });
  }

  if (method === "POST" && subPath === "users") {
    const body = await request.json().catch(() => ({}));
    const emailRaw = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const nameRaw = typeof body.name === "string" ? body.name.trim() : "";
    const passwordRaw = typeof body.password === "string" ? body.password : "";
    const roleRaw = body.role === "super_admin" ? "super_admin" : "admin";

    if (!EMAIL_FORMAT_RE.test(emailRaw) || !nameRaw || passwordRaw.length < 8) {
      return jsonResponse({ success: false, error: "請提供有效的姓名、Email 與至少 8 字元的密碼。" }, 400);
    }
    if (users.some((u) => u.email.toLowerCase() === emailRaw) || (envAdmin.password && emailRaw === envAdmin.email)) {
      return jsonResponse({ success: false, error: "此 Email 已存在於管理員名單中。" }, 409);
    }
    const { salt, passwordHash } = await hashPassword(passwordRaw);
    const nowIso = new Date().toISOString();
    users.push({ email: emailRaw, name: nameRaw, role: roleRaw, passwordHash, salt, createdAt: nowIso, updatedAt: nowIso });
    await store.putJson("users", users);
    return jsonResponse({ success: true, message: `已新增管理員：${nameRaw} (${emailRaw})` });
  }

  if (method === "PATCH" && subPath.startsWith("users/")) {
    const targetEmail = decodeURIComponent(subPath.slice("users/".length)).trim().toLowerCase();
    const idx = users.findIndex((u) => u.email.toLowerCase() === targetEmail);
    if (idx < 0) {
      return jsonResponse({ success: false, error: "找不到指定管理員（或該帳號由環境變數管理）。" }, 404);
    }
    const body = await request.json().catch(() => ({}));
    if (typeof body.name === "string" && body.name.trim()) users[idx].name = body.name.trim();
    if (body.role === "admin" || body.role === "super_admin") users[idx].role = body.role;
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 8) return jsonResponse({ success: false, error: "新密碼長度至少需 8 個字元。" }, 400);
      const { salt, passwordHash } = await hashPassword(body.password);
      users[idx].salt = salt;
      users[idx].passwordHash = passwordHash;
    }
    users[idx].updatedAt = new Date().toISOString();
    await store.putJson("users", users);
    return jsonResponse({ success: true, message: `已更新管理員 ${users[idx].email} 的資料。` });
  }

  if (method === "DELETE" && subPath.startsWith("users/")) {
    const targetEmail = decodeURIComponent(subPath.slice("users/".length)).trim().toLowerCase();
    if (targetEmail === session.email.toLowerCase()) {
      return jsonResponse({ success: false, error: "無法刪除目前正在登入中的管理員帳號。" }, 400);
    }
    const idx = users.findIndex((u) => u.email.toLowerCase() === targetEmail);
    if (idx < 0) return jsonResponse({ success: false, error: "找不到該管理員帳號。" }, 404);
    if (users.length <= 1 && envAdmin.password.length === 0) {
      return jsonResponse({ success: false, error: "系統至少須保留一位管理員帳號。" }, 400);
    }
    const [removed] = users.splice(idx, 1);
    await store.putJson("users", users);
    return jsonResponse({ success: true, message: `已移除管理員帳號：${removed.email}` });
  }

  // 8. GET /api/admin/security/ips
  if (method === "GET" && subPath === "security/ips") {
    const now = Date.now();
    let changed = false;
    const records = Object.values(ipMap).map((rec) => {
      if (rec.lockedUntil && rec.lockedUntil <= now) {
        rec.lockedUntil = null;
        changed = true;
      }
      const isLocked = Boolean(policy.enabled && rec.lockedUntil && rec.lockedUntil > now);
      return {
        ...rec,
        isLocked,
        remainingSeconds: isLocked && rec.lockedUntil ? Math.ceil((rec.lockedUntil - now) / 1000) : 0,
      };
    });
    if (changed) await store.putJson("ip_security", ipMap);
    records.sort((a, b) => {
      if (a.blacklisted !== b.blacklisted) return a.blacklisted ? -1 : 1;
      if (a.isLocked !== b.isLocked) return a.isLocked ? -1 : 1;
      return String(b.lastFailedAt || "").localeCompare(String(a.lastFailedAt || ""));
    });
    return jsonResponse({ success: true, currentClientIp: ip, policy, records });
  }

  // 9. POST /api/admin/security/policy
  if (method === "POST" && subPath === "security/policy") {
    const body = await request.json().catch(() => ({}));
    const updated = sanitizePolicy(body);
    await store.putJson("policy", updated);
    return jsonResponse({
      success: true,
      message: updated.enabled
        ? `已更新 IP 封鎖設定：連續失敗 ${updated.maxFailsBeforeLock} 次鎖定 ${updated.lockDurationMinutes} 分鐘，累計鎖定 ${updated.maxLocksBeforeBlacklist} 次後列黑名單。`
        : "已暫停自動 IP 錯誤鎖定防護。",
      policy: updated,
    });
  }

  // 10. POST /api/admin/security/block
  if (method === "POST" && subPath === "security/block") {
    const body = await request.json().catch(() => ({}));
    const targetIp = typeof body.ip === "string" ? body.ip.trim().replace(/^::ffff:/i, "") : "";
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "由管理員手動封鎖";
    if (!targetIp || targetIp.length > 64) {
      return jsonResponse({ success: false, error: "請輸入有效的 IP 位址。" }, 400);
    }
    if (targetIp === ip) {
      return jsonResponse({ success: false, error: "無法封鎖您目前正在使用的 IP 位址。" }, 400);
    }
    const nowIso = new Date().toISOString();
    const rec = ipMap[targetIp] ? { ...ipMap[targetIp] } : createEmptyIpRecord(targetIp);
    rec.blacklisted = true;
    rec.blacklistedAt = nowIso;
    rec.blacklistReason = reason;
    rec.lockedUntil = null;
    appendIpHistory(rec, { at: nowIso, event: "BLOCKED_BY_ADMIN", email: session.email, detail: reason });
    ipMap[targetIp] = rec;
    await store.putJson("ip_security", ipMap);
    return jsonResponse({ success: true, message: `已將 IP ${targetIp} 加入黑名單封鎖。`, record: rec });
  }

  // 11. POST /api/admin/security/unblock
  if (method === "POST" && subPath === "security/unblock") {
    const body = await request.json().catch(() => ({}));
    const targetIp = typeof body.ip === "string" ? body.ip.trim().replace(/^::ffff:/i, "") : "";
    if (!targetIp) return jsonResponse({ success: false, error: "請指定要解除封鎖的 IP 位址。" }, 400);
    const rec = ipMap[targetIp];
    if (!rec) return jsonResponse({ success: false, error: `找不到 IP ${targetIp} 的封鎖或異常紀錄。` }, 404);
    rec.blacklisted = false;
    rec.blacklistedAt = null;
    rec.blacklistReason = null;
    rec.lockedUntil = null;
    rec.failedAttempts = 0;
    rec.lockCount = 0;
    appendIpHistory(rec, {
      at: new Date().toISOString(),
      event: "UNBLOCKED_BY_ADMIN",
      email: session.email,
      detail: `由管理員 ${session.email} 解除封鎖與黑名單`,
    });
    ipMap[targetIp] = rec;
    await store.putJson("ip_security", ipMap);
    return jsonResponse({ success: true, message: `已解除 IP ${targetIp} 的鎖定與黑名單封鎖！`, record: rec });
  }

  return jsonResponse({ success: false, error: "找不到此管理員 API 端點。" }, 404);
}
