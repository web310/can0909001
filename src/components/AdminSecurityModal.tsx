import React, { useState, useEffect, useCallback } from 'react';
import { Language } from '../types';
import {
  getAdminAuthHeaders,
  IpSecurityPolicy,
  IpSecurityRecordItem,
  ManagedAdminUser,
  AdminSessionUser,
} from '../lib/adminAuth';
import {
  ShieldCheck,
  Users,
  ShieldAlert,
  X,
  UserPlus,
  Trash2,
  KeyRound,
  Unlock,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Ban,
  Clock,
  Crown,
  Edit3,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface AdminSecurityModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  currentAdmin: AdminSessionUser | null;
}

export const AdminSecurityModal: React.FC<AdminSecurityModalProps> = ({
  lang,
  isOpen,
  onClose,
  currentAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<'admins' | 'security'>('admins');

  // Multi-admin state
  const [admins, setAdmins] = useState<ManagedAdminUser[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'super_admin'>('admin');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);

  // Edit existing admin
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'super_admin'>('admin');
  const [editPassword, setEditPassword] = useState('');

  // Change own password
  const [showChangeOwnPw, setShowChangeOwnPw] = useState(false);
  const [currentOwnPw, setCurrentOwnPw] = useState('');
  const [newOwnPw, setNewOwnPw] = useState('');

  // IP security state & configurable policy
  const [ipRecords, setIpRecords] = useState<IpSecurityRecordItem[]>([]);
  const [currentClientIp, setCurrentClientIp] = useState('');
  const [loadingIps, setLoadingIps] = useState(false);
  const [expandedIp, setExpandedIp] = useState<string | null>(null);
  const [ipPolicy, setIpPolicy] = useState<IpSecurityPolicy>({
    enabled: true,
    maxFailsBeforeLock: 3,
    lockDurationMinutes: 15,
    maxLocksBeforeBlacklist: 3,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [manualBlockIp, setManualBlockIp] = useState('');
  const [manualBlockReason, setManualBlockReason] = useState('');
  const [blockingIp, setBlockingIp] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { ...getAdminAuthHeaders() },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.users)) {
        setAdmins(data.users);
      } else {
        setFeedback({ type: 'error', message: data.error || '無法讀取管理員清單' });
      }
    } catch {
      setFeedback({ type: 'error', message: '連線失敗，無法讀取管理員清單' });
    } finally {
      setLoadingAdmins(false);
    }
  }, []);

  const loadIpSecurity = useCallback(async () => {
    setLoadingIps(true);
    try {
      const res = await fetch('/api/admin/security/ips', {
        headers: { ...getAdminAuthHeaders() },
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.records)) {
        setIpRecords(data.records);
        setCurrentClientIp(data.currentClientIp || '');
        if (data.policy) {
          setIpPolicy(data.policy);
        }
      } else {
        setFeedback({ type: 'error', message: data.error || '無法讀取 IP 封鎖紀錄' });
      }
    } catch {
      setFeedback({ type: 'error', message: '連線失敗，無法讀取 IP 安全紀錄' });
    } finally {
      setLoadingIps(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setConfirmDeleteEmail(null);
    setEditingEmail(null);
    loadAdmins();
    loadIpSecurity();
  }, [isOpen, loadAdmins, loadIpSecurity]);

  if (!isOpen) return null;

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setAddingAdmin(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '新增管理員失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('admin');
      await loadAdmins();
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法新增管理員' });
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleSaveEditAdmin = async (email: string) => {
    setFeedback(null);
    try {
      const payload: Record<string, string> = {
        name: editName.trim(),
        role: editRole,
      };
      if (editPassword.length > 0) {
        payload.password = editPassword;
      }
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '更新失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setEditingEmail(null);
      setEditPassword('');
      await loadAdmins();
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法更新管理員資料' });
    }
  };

  const handleDeleteAdmin = async (email: string) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers: { ...getAdminAuthHeaders() },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '刪除失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setConfirmDeleteEmail(null);
      await loadAdmins();
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法刪除管理員' });
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ currentPassword: currentOwnPw, newPassword: newOwnPw }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '密碼更新失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setCurrentOwnPw('');
      setNewOwnPw('');
      setShowChangeOwnPw(false);
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法更新密碼' });
    }
  };

  const handleUnblockIp = async (ip: string) => {
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/security/unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ ip }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '解除封鎖失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      await loadIpSecurity();
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法解除 IP 封鎖' });
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingPolicy(true);
    try {
      const res = await fetch('/api/admin/security/policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify(ipPolicy),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '儲存 IP 封鎖設定失敗' });
        return;
      }
      if (data.policy) setIpPolicy(data.policy);
      setFeedback({ type: 'success', message: data.message });
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法儲存 IP 封鎖設定' });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleManualBlockIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBlockIp.trim()) return;
    setFeedback(null);
    setBlockingIp(true);
    try {
      const res = await fetch('/api/admin/security/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
        body: JSON.stringify({ ip: manualBlockIp.trim(), reason: manualBlockReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || '封鎖 IP 失敗' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setManualBlockIp('');
      setManualBlockReason('');
      await loadIpSecurity();
    } catch {
      setFeedback({ type: 'error', message: '網路錯誤，無法封鎖該 IP' });
    } finally {
      setBlockingIp(false);
    }
  };

  const blacklistedCount = ipRecords.filter((r) => r.blacklisted).length;
  const lockedCount = ipRecords.filter((r) => r.isLocked).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-slate-900 text-white p-6 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-600 rounded-2xl text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold">
                {lang === 'zh' ? '多位管理員與 IP 安全中心' : 'Admins & IP Security Center'}
              </h3>
              <p className="text-xs text-amber-300">
                {currentAdmin
                  ? `${currentAdmin.name} (${currentAdmin.email})`
                  : 'Admin Control Panel'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3 space-x-2">
          <button
            onClick={() => setActiveTab('admins')}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center space-x-2 ${
              activeTab === 'admins'
                ? 'border-amber-600 text-amber-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>
              {lang === 'zh' ? `管理員帳號 (${admins.length})` : `Admins (${admins.length})`}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-colors flex items-center space-x-2 ${
              activeTab === 'security'
                ? 'border-amber-600 text-amber-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>
              {lang === 'zh' ? 'IP 鎖定與黑名單解除' : 'IP Lockouts & Blacklist'}
            </span>
            {(blacklistedCount > 0 || lockedCount > 0) && (
              <span className="px-1.5 py-0.5 text-[10px] rounded-md bg-rose-600 text-white font-mono">
                {blacklistedCount + lockedCount}
              </span>
            )}
          </button>
        </div>

        {/* Content */}
        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {feedback && (
            <div
              className={`p-3 rounded-xl flex items-center space-x-2 text-xs font-medium border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* TAB 1: MULTIPLE ADMINS */}
          {activeTab === 'admins' && (
            <div className="space-y-5">
              {/* Self Password Change Toggle */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowChangeOwnPw(!showChangeOwnPw)}
                  className="w-full flex items-center justify-between text-xs font-bold text-slate-800"
                >
                  <span className="flex items-center space-x-2">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    <span>{lang === 'zh' ? '變更我目前的登入密碼' : 'Change My Password'}</span>
                  </span>
                  {showChangeOwnPw ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showChangeOwnPw && (
                  <form onSubmit={handleChangeOwnPassword} className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {lang === 'zh' ? '目前密碼' : 'Current Password'}
                      </label>
                      <input
                        type="password"
                        value={currentOwnPw}
                        onChange={(e) => setCurrentOwnPw(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {lang === 'zh' ? '新密碼 (至少 8 碼)' : 'New Password (8+ chars)'}
                      </label>
                      <input
                        type="password"
                        value={newOwnPw}
                        onChange={(e) => setNewOwnPw(e.target.value)}
                        minLength={8}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors"
                    >
                      {lang === 'zh' ? '更新密碼' : 'Update Password'}
                    </button>
                  </form>
                )}
              </div>

              {/* Add New Admin Form */}
              <form onSubmit={handleAddAdmin} className="border border-amber-200 bg-amber-50/40 rounded-2xl p-4 space-y-3">
                <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                  <UserPlus className="w-4 h-4 text-amber-700" />
                  <span>{lang === 'zh' ? '新增管理員帳號' : 'Add New Administrator'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'zh' ? '姓名 / 稱謂' : 'Display Name'}
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={lang === 'zh' ? '例如：陳執事' : 'e.g. Elder Chen'}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'zh' ? '管理員 Email' : 'Admin Email'}
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="elder@canaannewlife.org"
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'zh' ? '初始密碼（至少 8 字元）' : 'Initial Password (8+ chars)'}
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={8}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'zh' ? '管理權限等級' : 'Role'}
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'admin' | 'super_admin')}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                    >
                      <option value="admin">{lang === 'zh' ? '一般管理員 (Admin)' : 'Admin'}</option>
                      <option value="super_admin">{lang === 'zh' ? '最高管理員 (Super Admin)' : 'Super Admin'}</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingAdmin}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-sm transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{addingAdmin ? (lang === 'zh' ? '新增中...' : 'Adding...') : lang === 'zh' ? '新增管理員' : 'Add Admin'}</span>
                  </button>
                </div>
              </form>

              {/* Admins List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {lang === 'zh' ? '現有管理員名單' : 'Registered Administrators'}
                  </h4>
                  <button
                    type="button"
                    onClick={loadAdmins}
                    className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} />
                    <span>{lang === 'zh' ? '重新整理' : 'Refresh'}</span>
                  </button>
                </div>

                {admins.map((u) => {
                  const isSelf = currentAdmin?.email.toLowerCase() === u.email.toLowerCase();
                  const isEditing = editingEmail === u.email;
                  return (
                    <div
                      key={u.email}
                      className="border border-slate-200 rounded-2xl p-3.5 bg-white space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-sm text-slate-900">{u.name}</span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center space-x-1 ${
                                u.role === 'super_admin'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {u.role === 'super_admin' && <Crown className="w-3 h-3" />}
                              <span>{u.role === 'super_admin' ? 'Super Admin' : 'Admin'}</span>
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                                {lang === 'zh' ? '目前登入' : 'You'}
                              </span>
                            )}
                            {u.isEnvManaged && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-100 text-indigo-800">
                                ENV
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-600">{u.email}</div>
                          {u.lastLoginAt && (
                            <div className="text-[11px] text-slate-400">
                              {lang === 'zh' ? '最近登入：' : 'Last login: '}
                              {new Date(u.lastLoginAt).toLocaleString('zh-TW')}
                            </div>
                          )}
                        </div>

                        {!u.isEnvManaged && (
                          <div className="flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingEmail(null);
                                } else {
                                  setEditingEmail(u.email);
                                  setEditName(u.name);
                                  setEditRole(u.role);
                                  setEditPassword('');
                                }
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center space-x-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{lang === 'zh' ? '編輯' : 'Edit'}</span>
                            </button>

                            {!isSelf && admins.length > 1 && (
                              confirmDeleteEmail === u.email ? (
                                <div className="flex items-center space-x-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAdmin(u.email)}
                                    className="px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700"
                                  >
                                    {lang === 'zh' ? '確認移除' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEmail(null)}
                                    className="px-2 py-1.5 text-xs bg-slate-100 text-slate-600 rounded-lg"
                                  >
                                    {lang === 'zh' ? '取消' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEmail(u.email)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                                  title={lang === 'zh' ? '移除管理員' : 'Remove Admin'}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {isEditing && (
                        <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {lang === 'zh' ? '姓名' : 'Name'}
                            </label>
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {lang === 'zh' ? '權限角色' : 'Role'}
                            </label>
                            <select
                              value={editRole}
                              onChange={(e) => setEditRole(e.target.value as 'admin' | 'super_admin')}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                            >
                              <option value="admin">Admin</option>
                              <option value="super_admin">Super Admin</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {lang === 'zh' ? '重設密碼（留空不改）' : 'New Password (optional)'}
                            </label>
                            <div className="flex space-x-1.5">
                              <input
                                type="password"
                                value={editPassword}
                                onChange={(e) => setEditPassword(e.target.value)}
                                placeholder="••••••"
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditAdmin(u.email)}
                                className="px-3 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-lg shrink-0"
                              >
                                {lang === 'zh' ? '儲存' : 'Save'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: IP LOCKOUTS & BLACKLIST */}
          {activeTab === 'security' && (
            <div className="space-y-4">
              <form onSubmit={handleSavePolicy} className="p-4 bg-slate-900 text-slate-100 rounded-2xl text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-400 flex items-center space-x-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>{lang === 'zh' ? '登入錯誤自動封鎖 IP 設定' : 'Login-Failure IP Blocking Settings'}</span>
                  </span>
                  {currentClientIp && (
                    <span className="font-mono text-[11px] bg-slate-800 px-2.5 py-1 rounded-lg text-slate-300">
                      {lang === 'zh' ? '您目前的 IP：' : 'Your IP: '}
                      {currentClientIp}
                    </span>
                  )}
                </div>

                <label className="flex items-center space-x-2.5 cursor-pointer select-none bg-slate-800/70 px-3 py-2 rounded-xl">
                  <input
                    type="checkbox"
                    checked={ipPolicy.enabled}
                    onChange={(e) => setIpPolicy({ ...ipPolicy, enabled: e.target.checked })}
                    className="rounded border-slate-500 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="font-semibold text-slate-100">
                    {lang === 'zh'
                      ? '啟用登入密碼錯誤自動鎖定與黑名單封鎖 IP 保護'
                      : 'Enable automatic IP lockout & blacklisting on failed logins'}
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-slate-800/80 p-2.5 rounded-xl space-y-1">
                    <label className="block text-[11px] text-slate-300">
                      {lang === 'zh' ? '連續錯誤幾次鎖定 IP' : 'Failures before lock'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={ipPolicy.maxFailsBeforeLock}
                      onChange={(e) => setIpPolicy({ ...ipPolicy, maxFailsBeforeLock: Number(e.target.value) || 3 })}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-white"
                    />
                  </div>
                  <div className="bg-slate-800/80 p-2.5 rounded-xl space-y-1">
                    <label className="block text-[11px] text-slate-300">
                      {lang === 'zh' ? '每次鎖定時間（分鐘）' : 'Lock duration (min)'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={ipPolicy.lockDurationMinutes}
                      onChange={(e) => setIpPolicy({ ...ipPolicy, lockDurationMinutes: Number(e.target.value) || 15 })}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-white"
                    />
                  </div>
                  <div className="bg-slate-800/80 p-2.5 rounded-xl space-y-1">
                    <label className="block text-[11px] text-slate-300">
                      {lang === 'zh' ? '累計鎖定幾次後列黑名單' : 'Locks before blacklist'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={ipPolicy.maxLocksBeforeBlacklist}
                      onChange={(e) => setIpPolicy({ ...ipPolicy, maxLocksBeforeBlacklist: Number(e.target.value) || 3 })}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">
                    {ipPolicy.enabled
                      ? lang === 'zh'
                        ? `目前規則：失敗 ${ipPolicy.maxFailsBeforeLock} 次鎖定 ${ipPolicy.lockDurationMinutes} 分鐘；鎖定 ${ipPolicy.maxLocksBeforeBlacklist} 次後再失敗將永久黑名單。`
                        : `Active rule: ${ipPolicy.maxFailsBeforeLock} fails → ${ipPolicy.lockDurationMinutes}m lock; fail after ${ipPolicy.maxLocksBeforeBlacklist} locks → blacklist.`
                      : lang === 'zh'
                      ? '目前自動 IP 鎖定已暫停（已列黑名單者仍維持封鎖）。'
                      : 'Automatic locking paused (existing blacklisted IPs remain blocked).'}
                  </span>
                  <button
                    type="submit"
                    disabled={savingPolicy}
                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs transition-colors"
                  >
                    {savingPolicy ? (lang === 'zh' ? '儲存中...' : 'Saving...') : lang === 'zh' ? '儲存封鎖規則' : 'Save Rules'}
                  </button>
                </div>
              </form>

              {/* Manual Block IP */}
              <form onSubmit={handleManualBlockIp} className="p-3.5 border border-rose-200 bg-rose-50/50 rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                    {lang === 'zh' ? '手動封鎖指定 IP 位址' : 'Manually Block IP Address'}
                  </label>
                  <input
                    type="text"
                    value={manualBlockIp}
                    onChange={(e) => setManualBlockIp(e.target.value)}
                    placeholder="203.0.113.10"
                    className="w-full px-3 py-1.5 bg-white border border-rose-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                    {lang === 'zh' ? '封鎖原因（選填）' : 'Reason (optional)'}
                  </label>
                  <input
                    type="text"
                    value={manualBlockReason}
                    onChange={(e) => setManualBlockReason(e.target.value)}
                    placeholder={lang === 'zh' ? '可疑登入嘗試' : 'Suspicious login attempts'}
                    className="w-full px-3 py-1.5 bg-white border border-rose-200 rounded-xl text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={blockingIp || !manualBlockIp.trim()}
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{blockingIp ? (lang === 'zh' ? '封鎖中...' : 'Blocking...') : lang === 'zh' ? '加入黑名單' : 'Block IP'}</span>
                </button>
              </form>

              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {lang === 'zh' ? `IP 安全監控紀錄 (${ipRecords.length})` : `Tracked IP Records (${ipRecords.length})`}
                </h4>
                <button
                  type="button"
                  onClick={loadIpSecurity}
                  className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingIps ? 'animate-spin' : ''}`} />
                  <span>{lang === 'zh' ? '重新整理' : 'Refresh'}</span>
                </button>
              </div>

              {ipRecords.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-2xl">
                  {lang === 'zh' ? '目前沒有任何鎖定或黑名單紀錄，系統安全正常。' : 'No locked or blacklisted IP addresses recorded.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {ipRecords.map((rec) => (
                    <div
                      key={rec.ip}
                      className={`border rounded-2xl p-4 space-y-2 ${
                        rec.blacklisted
                          ? 'bg-rose-50/70 border-rose-300'
                          : rec.isLocked
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-sm text-slate-900">{rec.ip}</span>
                            {rec.blacklisted ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white flex items-center space-x-1">
                                <Ban className="w-3 h-3" />
                                <span>{lang === 'zh' ? '永久黑名單' : 'BLACKLISTED'}</span>
                              </span>
                            ) : rec.isLocked ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-600 text-white flex items-center space-x-1">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {lang === 'zh'
                                    ? `鎖定中 (剩餘 ${Math.ceil(rec.remainingSeconds / 60)} 分)`
                                    : `LOCKED (${Math.ceil(rec.remainingSeconds / 60)}m left)`}
                                </span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200 text-slate-700">
                                {lang === 'zh' ? '正常 / 觀察中' : 'Clear'}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                            <span>
                              {lang === 'zh' ? '目前失敗次數：' : 'Failed: '}
                              <strong className="font-mono">{rec.failedAttempts}/{ipPolicy.maxFailsBeforeLock}</strong>
                            </span>
                            <span>
                              {lang === 'zh' ? '累計鎖定次數：' : 'Locks: '}
                              <strong className="font-mono">{rec.lockCount}/{ipPolicy.maxLocksBeforeBlacklist}</strong>
                            </span>
                            {rec.lastAttemptEmail && (
                              <span>
                                {lang === 'zh' ? '最後嘗試帳號：' : 'Last email: '}
                                <span className="font-mono">{rec.lastAttemptEmail}</span>
                              </span>
                            )}
                          </div>

                          {rec.blacklistReason && (
                            <p className="text-xs text-rose-800 font-medium">{rec.blacklistReason}</p>
                          )}
                        </div>

                        <div className="flex items-center space-x-2">
                          {(rec.blacklisted || rec.isLocked || rec.lockCount > 0 || rec.failedAttempts > 0) && (
                            <button
                              type="button"
                              onClick={() => handleUnblockIp(rec.ip)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-sm transition-colors"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>{lang === 'zh' ? '解除封鎖' : 'Unblock'}</span>
                            </button>
                          )}

                          {rec.history && rec.history.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedIp(expandedIp === rec.ip ? null : rec.ip)}
                              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50"
                            >
                              {expandedIp === rec.ip
                                ? lang === 'zh'
                                  ? '隱藏紀錄'
                                  : 'Hide Log'
                                : lang === 'zh'
                                ? '查看紀錄'
                                : 'Logs'}
                            </button>
                          )}
                        </div>
                      </div>

                      {expandedIp === rec.ip && rec.history && rec.history.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-200/80 space-y-1 max-h-40 overflow-y-auto">
                          {rec.history.map((h, i) => (
                            <div key={i} className="text-[11px] flex flex-wrap justify-between gap-2 text-slate-600">
                              <span>
                                <strong className="font-mono text-slate-800">{h.event}</strong>
                                {h.email ? ` (${h.email})` : ''} — {h.detail}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {new Date(h.at).toLocaleString('zh-TW')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
