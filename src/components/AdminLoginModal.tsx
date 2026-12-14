import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types';
import { AdminLoginPayload, IpSecurityStatus } from '../lib/adminAuth';
import {
  ShieldCheck,
  Mail,
  Lock,
  LogIn,
  AlertCircle,
  CheckCircle2,
  X,
  KeyRound,
  Clock,
  RefreshCw,
  UserPlus,
  Ban,
} from 'lucide-react';

interface AdminLoginModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (payload: AdminLoginPayload) => void;
}

type AuthStep = 'loading' | 'bootstrap' | 'login';

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  lang,
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [step, setStep] = useState<AuthStep>('loading');
  const [email, setEmail] = useState('web@canaannewlife.org');
  const [name, setName] = useState('教會網站管理員');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Server status & IP security
  const [clientIp, setClientIp] = useState('');
  const [ipSecurity, setIpSecurity] = useState<IpSecurityStatus | null>(null);
  const [lockCountdownSec, setLockCountdownSec] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const requestJsonWithRetry = useCallback(
    async (
      url: string,
      options?: RequestInit,
      maxTransientRetries = 2
    ): Promise<{ res: Response | null; data: any; networkError?: string }> => {
      for (let attempt = 0; attempt <= maxTransientRetries; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);
        try {
          const res = await fetch(url, {
            ...options,
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          const rawText = await res.text();
          let parsed: any = null;
          if (rawText) {
            try {
              parsed = JSON.parse(rawText);
            } catch {
              parsed = null;
            }
          }

          const isTransientGateway =
            !parsed && (res.status === 502 || res.status === 503 || res.status === 504);

          if (isTransientGateway && attempt < maxTransientRetries) {
            await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
            continue;
          }

          if (!parsed) {
            return {
              res,
              data: null,
              networkError:
                lang === 'zh'
                  ? `伺服器暫時忙碌或正在重啟（HTTP ${res.status}），請稍候 2 秒再試。`
                  : `Server is restarting or temporarily unavailable (HTTP ${res.status}).`,
            };
          }

          return { res, data: parsed };
        } catch (err: any) {
          clearTimeout(timeoutId);
          const isAbort = err?.name === 'AbortError';
          if (!isAbort && attempt < maxTransientRetries) {
            await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
            continue;
          }
          return {
            res: null,
            data: null,
            networkError: isAbort
              ? lang === 'zh'
                ? '伺服器回應逾時，請稍後再試。'
                : 'Request timed out waiting for server response.'
              : lang === 'zh'
              ? '暫時無法連線至後端伺服器（服務可能正在重啟中），請稍候 2 秒再試。'
              : 'Could not reach server. Please retry in a moment.',
          };
        }
      }

      return {
        res: null,
        data: null,
        networkError:
          lang === 'zh' ? '無法連線至伺服器，請稍後再試。' : 'Could not reach server.',
      };
    },
    [lang]
  );

  const fetchAuthStatus = useCallback(async () => {
    const { res, data, networkError } = await requestJsonWithRetry('/api/admin/auth/status');
    if (!res || !data) {
      setStep('login');
      setErrorMsg(
        networkError ||
          (lang === 'zh'
            ? '無法連線至後端驗證伺服器，請確認服務正在運行。'
            : 'Could not reach authentication server.')
      );
      return;
    }

    setClientIp(data.clientIp || '');
    if (data.ipSecurity) {
      setIpSecurity(data.ipSecurity);
      setLockCountdownSec(data.ipSecurity.remainingSeconds || 0);
    }
    setStep(data.needsBootstrap ? 'bootstrap' : 'login');
  }, [lang, requestJsonWithRetry]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setStep('loading');
    fetchAuthStatus();
  }, [isOpen, fetchAuthStatus]);

  // Countdown for 15-min IP lock
  useEffect(() => {
    if (!isOpen || lockCountdownSec <= 0) return;
    const timer = setInterval(() => {
      setLockCountdownSec((prev) => {
        if (prev <= 1) {
          fetchAuthStatus();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, lockCountdownSec, fetchAuthStatus]);

  if (!isOpen) return null;

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const applyIpSecurityFromResponse = (sec?: IpSecurityStatus | null) => {
    if (!sec) return;
    setIpSecurity(sec);
    setLockCountdownSec(sec.remainingSeconds || 0);
  };

  const isIpBlockedOrLocked = Boolean(ipSecurity?.blacklisted || (ipSecurity?.locked && lockCountdownSec > 0));
  const activePolicy = ipSecurity?.policy || {
    enabled: true,
    maxFailsBeforeLock: 3,
    lockDurationMinutes: 15,
    maxLocksBeforeBlacklist: 3,
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (password.length < 8) {
      setErrorMsg(lang === 'zh' ? '密碼長度至少需 8 個字元。' : 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(lang === 'zh' ? '兩次輸入的密碼不一致。' : 'Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { res, data, networkError } = await requestJsonWithRetry('/api/admin/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          name: name.trim(),
          password,
        }),
      });

      if (!res || !data) {
        setErrorMsg(networkError || (lang === 'zh' ? '網路連線錯誤，請稍後再試。' : 'Network error.'));
        return;
      }

      applyIpSecurityFromResponse(data.ipSecurity);

      if (!res.ok || !data.success) {
        setErrorMsg(data.error || (lang === 'zh' ? '建立初始管理員失敗。' : 'Failed to initialize admin.'));
        if (data.code === 'BOOTSTRAP_ALREADY_COMPLETED') {
          setStep('login');
        }
        return;
      }

      setSuccessMsg(data.message || (lang === 'zh' ? '管理員設定完成並已登入！' : 'Admin initialized & signed in!'));
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        onLoginSuccess({
          token: data.token,
          admin: data.admin,
          expiresAt: data.expiresAt,
        });
        onClose();
      }, 500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg(lang === 'zh' ? '請輸入管理員 Email 與密碼。' : 'Please enter admin email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { res, data, networkError } = await requestJsonWithRetry('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      if (!res || !data) {
        setErrorMsg(networkError || (lang === 'zh' ? '無法連線至伺服器，請稍後再試。' : 'Network error.'));
        return;
      }

      applyIpSecurityFromResponse(data.ipSecurity);

      if (!res.ok || !data.success) {
        setErrorMsg(data.error || (lang === 'zh' ? '帳號或密碼驗證失敗。' : 'Authentication failed.'));
        return;
      }

      setSuccessMsg(data.message || (lang === 'zh' ? '驗證成功，正在登入管理後台！' : 'Signed in successfully!'));
      setPassword('');
      setTimeout(() => {
        onLoginSuccess({
          token: data.token,
          admin: data.admin,
          expiresAt: data.expiresAt,
        });
        onClose();
      }, 400);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-slate-900 text-white p-6 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-600 rounded-2xl text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold">
                {step === 'bootstrap'
                  ? lang === 'zh'
                    ? '首次管理員帳號初始化'
                    : 'First-Run Admin Setup'
                  : lang === 'zh'
                  ? '教會管理員安全登入'
                  : 'Admin Secure Login'}
              </h3>
              <p className="text-xs text-amber-300 font-mono">
                {clientIp ? `IP: ${clientIp}` : 'Email + Password'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setPassword('');
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Blacklist Banner */}
          {ipSecurity?.blacklisted && (
            <div className="p-4 bg-rose-950 text-rose-100 border border-rose-500 rounded-2xl text-xs space-y-2">
              <div className="flex items-center space-x-2 font-bold text-rose-300">
                <Ban className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'zh'
                    ? `此 IP (${clientIp}) 已被列入黑名單`
                    : `IP (${clientIp}) is Blacklisted`}
                </span>
              </div>
              <p className="leading-relaxed text-rose-200">
                {lang === 'zh'
                  ? '因曾連續鎖定 3 次後再次驗證失敗，系統已封鎖此 IP。請由其他未受封鎖的管理員帳號登入後，前往「管理員與安全中心」將此 IP 解除封鎖。'
                  : 'This IP has been blacklisted after repeated lockouts. Another verified administrator must sign in to unblock it.'}
              </p>
            </div>
          )}

          {/* 15-min Lock Banner */}
          {!ipSecurity?.blacklisted && ipSecurity?.locked && lockCountdownSec > 0 && (
            <div className="p-4 bg-amber-950 text-amber-100 border border-amber-500 rounded-2xl text-xs space-y-1.5">
              <div className="flex items-center justify-between font-bold text-amber-300">
                <span className="flex items-center space-x-1.5">
                  <Clock className="w-4 h-4" />
                  <span>
                    {lang === 'zh'
                      ? `IP 暫時鎖定中（第 ${ipSecurity.lockCount}/${activePolicy.maxLocksBeforeBlacklist} 次）`
                      : `IP Locked (${ipSecurity.lockCount}/${activePolicy.maxLocksBeforeBlacklist})`}
                  </span>
                </span>
                <span className="font-mono text-sm bg-amber-500/20 px-2 py-0.5 rounded-lg">
                  {formatDuration(lockCountdownSec)}
                </span>
              </div>
              <p className="text-amber-200/90 leading-relaxed">
                {lang === 'zh'
                  ? `連續 ${activePolicy.maxFailsBeforeLock} 次驗證失敗已觸發 ${activePolicy.lockDurationMinutes} 分鐘保護鎖定。若累計鎖定達 ${activePolicy.maxLocksBeforeBlacklist} 次後再失敗，將自動列入黑名單。`
                  : `${activePolicy.maxFailsBeforeLock} failed attempts trigger a ${activePolicy.lockDurationMinutes}-minute IP lock. Failing after ${activePolicy.maxLocksBeforeBlacklist} locks blacklists the IP.`}
              </p>
            </div>
          )}

          {step === 'loading' && (
            <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin text-amber-600" />
              <span>{lang === 'zh' ? '正在檢查安全驗證狀態...' : 'Checking security status...'}</span>
            </div>
          )}

          {/* First-Run Bootstrap Form */}
          {step === 'bootstrap' && !isIpBlockedOrLocked && (
            <form onSubmit={handleBootstrap} className="space-y-3.5 text-xs sm:text-sm">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 space-y-1">
                <div className="font-bold flex items-center space-x-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  <span>{lang === 'zh' ? '建立第一位最高管理員' : 'Claim Initial Super Admin'}</span>
                </div>
                <p>
                  {lang === 'zh'
                    ? '系統尚未建立任何管理員帳號。設定完成後即可進入後台管理教會資料與新增多位管理員。'
                    : 'No admin account exists yet. Create the first super admin to access settings and manage additional admins.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '管理員姓名 / 稱謂' : 'Admin Display Name'}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '管理員 Email' : 'Admin Email'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '設定管理員密碼（至少 8 碼）' : 'Password (min 8 chars)'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    required
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '確認密碼' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={8}
                    required
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 font-mono text-xs"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-2 text-rose-800 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-emerald-800 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 shadow-md transition-all"
              >
                <UserPlus className="w-4 h-4 text-amber-400" />
                <span>
                  {isSubmitting
                    ? lang === 'zh'
                      ? '建立中...'
                      : 'Creating...'
                    : lang === 'zh'
                    ? '建立初始管理員並登入'
                    : 'Create Admin & Sign In'}
                </span>
              </button>
            </form>
          )}

          {/* Direct Email + Password Login */}
          {step === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs sm:text-sm">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-700 space-y-1">
                <div className="font-bold flex items-center space-x-1.5 text-slate-900">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {activePolicy.enabled
                      ? lang === 'zh'
                        ? '管理員安全登入（IP 錯誤封鎖保護啟用中）'
                        : 'Admin Security & IP Protection Active'
                      : lang === 'zh'
                      ? '管理員安全登入'
                      : 'Admin Secure Login'}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  {activePolicy.enabled
                    ? lang === 'zh'
                      ? `請輸入管理員 Email 與密碼登入。連續失敗 ${activePolicy.maxFailsBeforeLock} 次將鎖定 IP ${activePolicy.lockDurationMinutes} 分鐘；被鎖定 ${activePolicy.maxLocksBeforeBlacklist} 次後再失敗將列入黑名單。`
                      : `Enter your admin email and password. ${activePolicy.maxFailsBeforeLock} failures lock the IP for ${activePolicy.lockDurationMinutes} min; failing after ${activePolicy.maxLocksBeforeBlacklist} locks blacklists the IP.`
                    : lang === 'zh'
                    ? '請輸入管理員 Email 與密碼登入。'
                    : 'Enter your admin email and password to sign in.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '管理員 Email 帳號' : 'Admin Email Address'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="web@canaannewlife.org"
                    disabled={isIpBlockedOrLocked}
                    required
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 font-mono text-xs disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'zh' ? '管理員密碼' : 'Admin Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={lang === 'zh' ? '請輸入管理員密碼' : 'Enter admin password'}
                    disabled={isIpBlockedOrLocked}
                    required
                    autoFocus
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 text-xs font-mono disabled:opacity-50"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start space-x-2 text-rose-800 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-emerald-800 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || isIpBlockedOrLocked}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 shadow-md transition-all"
              >
                <LogIn className="w-4 h-4 text-amber-400" />
                <span>
                  {isSubmitting
                    ? lang === 'zh'
                      ? '正在驗證登入...'
                      : 'Signing in...'
                    : lang === 'zh'
                    ? '立即登入管理後台'
                    : 'Log In to Admin'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
