import React, { useState, useEffect } from 'react';
import { Language } from './types';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { NextServiceBanner } from './components/NextServiceBanner';
import { WeeklyBulletinHighlight } from './components/WeeklyBulletinHighlight';
import { AboutSection } from './components/AboutSection';
import { SermonArchive } from './components/SermonArchive';
import { MinistriesSection } from './components/MinistriesSection';
import { EventsCalendar } from './components/EventsCalendar';
import { PhotoGallerySection } from './components/PhotoGallerySection';
import { GivingSection } from './components/GivingSection';
import { PrayerWall } from './components/PrayerWall';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { PastoralAIAssistant } from './components/PastoralAIAssistant';
import { BulletinAdminModal } from './components/BulletinAdminModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminSecurityModal } from './components/AdminSecurityModal';
import { GlobalGitHubSyncModal } from './components/GlobalGitHubSyncModal';
import { EmailJSConfigModal } from './components/EmailJSConfigModal';
import { SMTPConfigModal } from './components/SMTPConfigModal';
import { ChristmasBackdrop } from './components/ChristmasBackdrop';
import {
  AdminLoginPayload,
  AdminSessionUser,
  setInMemoryAdminToken,
  getAdminAuthHeaders,
} from './lib/adminAuth';
import { Github, FileText, ShieldCheck, Server, Users } from 'lucide-react';

export default function App() {
  const [lang, setLang] = useState<Language>('zh'); // Default to Traditional Chinese as naturally appropriate for Formosan/Chinese-American church!
  const [isGivingModalOpen, setIsGivingModalOpen] = useState(false);
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [isBulletinAdminOpen, setIsBulletinAdminOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isAdminSecurityOpen, setIsAdminSecurityOpen] = useState(false);
  const [isGlobalGitHubSyncOpen, setIsGlobalGitHubSyncOpen] = useState(false);
  const [isEmailJSConfigOpen, setIsEmailJSConfigOpen] = useState(false);
  const [isSMTPConfigOpen, setIsSMTPConfigOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminSessionUser | null>(null);

  const adminEmail = adminUser?.email || null;

  useEffect(() => {
    try {
      localStorage.removeItem('canaan_admin_email');
    } catch {
      // Ignore storage access errors
    }
    return () => {
      setInMemoryAdminToken(null);
    };
  }, []);

  const handleLoginSuccess = (payload: AdminLoginPayload) => {
    setInMemoryAdminToken(payload.token);
    setAdminUser(payload.admin);
  };

  const handleLogout = async () => {
    const headers = getAdminAuthHeaders();
    setInMemoryAdminToken(null);
    setAdminUser(null);
    setIsAdminSecurityOpen(false);
    if (headers.Authorization) {
      fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers,
      }).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] text-slate-800 font-sans antialiased flex flex-col relative">
      <ChristmasBackdrop />
      {/* Sticky Header Navigation */}
      <Navbar
        lang={lang}
        setLang={setLang}
        onOpenGiving={() => setIsGivingModalOpen(true)}
        onOpenAI={() => setIsAIModalOpen(true)}
        adminEmail={adminEmail}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onLogoutAdmin={handleLogout}
        onOpenBulletinAdmin={() => setIsBulletinAdminOpen(true)}
        onOpenGlobalGitHubSync={() => setIsGlobalGitHubSyncOpen(true)}
        onOpenEmailJSConfig={() => setIsEmailJSConfigOpen(true)}
        onOpenSMTPConfig={() => setIsSMTPConfigOpen(true)}
        onOpenAdminSecurity={() => setIsAdminSecurityOpen(true)}
      />

      <main className="flex-1">
        {/* Hero Banner */}
        <Hero
          lang={lang}
          onOpenGiving={() => setIsGivingModalOpen(true)}
          onOpenAI={() => setIsAIModalOpen(true)}
        />

        {/* Live Countdown & Weekly Gathering Schedule */}
        <NextServiceBanner lang={lang} />

        {/* Weekly Bulletin Highlights: Memory Verse, Bible Reading Plan & Member Care */}
        <WeeklyBulletinHighlight lang={lang} />

        {/* About Church & Pastor Rev. Chen Jiachang */}
        <AboutSection lang={lang} />

        {/* Sermon Audio & Video Archive */}
        <SermonArchive 
          lang={lang} 
          adminEmail={adminEmail} 
          onOpenGlobalSync={() => setIsGlobalGitHubSyncOpen(true)}
        />

        {/* Church Ministries & Groups */}
        <MinistriesSection 
          lang={lang} 
          adminEmail={adminEmail}
          onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        />

        {/* Events & Calendar */}
        <EventsCalendar 
          lang={lang} 
          adminEmail={adminEmail}
          onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
          onOpenGlobalSync={() => setIsGlobalGitHubSyncOpen(true)}
        />

        {/* Photo Gallery & Google Photos Albums */}
        <PhotoGallerySection 
          lang={lang} 
          adminEmail={adminEmail} 
          onOpenGlobalSync={() => setIsGlobalGitHubSyncOpen(true)}
        />

        {/* Online Giving & Zelle Section */}
        <GivingSection lang={lang} />

        {/* Intercessory Prayer Wall */}
        <PrayerWall 
          lang={lang} 
          onOpenAI={() => setIsAIModalOpen(true)} 
          adminEmail={adminEmail}
          onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        />

        {/* Contact, Directions & Ride Request */}
        <ContactSection 
          lang={lang} 
          adminEmail={adminEmail}
          onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        />
      </main>

      {/* Floating Admin Quick Bar when Logged In */}
      {adminEmail && (
        <aside 
          aria-label={lang === 'zh' ? "管理員快速控制列" : "Admin Quick Bar"}
          className="fixed bottom-5 right-5 z-40 bg-slate-900/95 text-white border-2 border-amber-500/60 shadow-2xl rounded-2xl p-2.5 flex items-center space-x-2.5 backdrop-blur-md animate-in slide-in-from-bottom-5 duration-300"
        >
          <div className="flex items-center space-x-1.5 px-2 py-1 bg-amber-500/20 rounded-lg border border-amber-500/30 text-amber-300 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{lang === 'zh' ? '管理員已登入' : 'Admin Logged In'}</span>
          </div>

          <button
            onClick={() => setIsGlobalGitHubSyncOpen(true)}
            className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-lg hover:shadow-amber-500/30 transition-all transform hover:scale-105"
            title={lang === 'zh' ? "一鍵將主日講道、相簿走廊、週報讀經等全站資料同步至 GitHub 並觸發 Cloudflare 自動建置" : "Sync all sermons, gallery, bulletins to GitHub"}
          >
            <Github className="w-4 h-4 text-slate-950" />
            <span>{lang === 'zh' ? '🚀 一鍵和 GitHub 同步' : '🚀 Sync All to GitHub'}</span>
          </button>

          <button
            onClick={() => setIsBulletinAdminOpen(true)}
            className="hidden md:flex items-center space-x-1 bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white px-2.5 py-2 rounded-xl text-xs font-medium border border-slate-700 transition-colors"
            title={lang === 'zh' ? "週報檔案 (PDF/Word/TXT) 上傳與 Email 自動更新" : "Bulletin Upload & Sync"}
          >
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'zh' ? '週報' : 'Bulletin'}</span>
          </button>

          <button
            onClick={() => setIsSMTPConfigOpen(true)}
            className="flex items-center space-x-1 bg-amber-600/90 hover:bg-amber-600 text-white px-2.5 py-2 rounded-xl text-xs font-semibold border border-amber-400 shadow-sm transition-colors"
            title={lang === 'zh' ? "SMTP 郵件伺服器寄信設定 (主機、連接埠、帳號、密碼、TLS)" : "SMTP Server Mail Settings"}
          >
            <Server className="w-3.5 h-3.5 text-amber-200" />
            <span>{lang === 'zh' ? 'SMTP 寄信' : 'SMTP Mail'}</span>
          </button>

          <button
            onClick={() => setIsAdminSecurityOpen(true)}
            className="flex items-center space-x-1 bg-emerald-700/90 hover:bg-emerald-600 text-white px-2.5 py-2 rounded-xl text-xs font-semibold border border-emerald-400/60 shadow-sm transition-colors"
            title={lang === 'zh' ? "管理多位管理員與解除 IP 封鎖/黑名單" : "Manage Admins & Unblock IPs"}
          >
            <Users className="w-3.5 h-3.5 text-emerald-200" />
            <span>{lang === 'zh' ? '管理員 / IP' : 'Admins / IP'}</span>
          </button>
        </aside>
      )}

      {/* Footer */}
      <Footer
        lang={lang}
        onOpenGiving={() => setIsGivingModalOpen(true)}
        onOpenAI={() => setIsAIModalOpen(true)}
      />

      {/* Floating Giving Modal */}
      {isGivingModalOpen && (
        <GivingSection
          lang={lang}
          isOpenModal={true}
          onCloseModal={() => setIsGivingModalOpen(false)}
        />
      )}

      {/* AI Pastoral & Bible Companion Modal */}
      <PastoralAIAssistant
        lang={lang}
        isOpen={isAIModalOpen}
        onClose={() => setIsAIModalOpen(false)}
      />

      {/* Weekly Bulletin PDF Admin / Email Update Modal */}
      <BulletinAdminModal
        lang={lang}
        isOpen={isBulletinAdminOpen}
        onClose={() => setIsBulletinAdminOpen(false)}
      />

      {/* Admin Login Modal for web@canaannewlife.org */}
      <AdminLoginModal
        lang={lang}
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Unified Master GitHub Sync Modal for ALL Church Data */}
      <GlobalGitHubSyncModal
        lang={lang}
        isOpen={isGlobalGitHubSyncOpen}
        onClose={() => setIsGlobalGitHubSyncOpen(false)}
      />

      {/* Admin-only SMTP Mail Server Configuration Modal */}
      <SMTPConfigModal
        isOpen={isSMTPConfigOpen}
        onClose={() => setIsSMTPConfigOpen(false)}
        lang={lang}
        adminEmail={adminEmail}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
      />

      {/* Admin-only Multi-Admin & IP Security Management Modal */}
      <AdminSecurityModal
        lang={lang}
        isOpen={isAdminSecurityOpen}
        onClose={() => setIsAdminSecurityOpen(false)}
        currentAdmin={adminUser}
      />

      {/* Admin-only EmailJS Config Modal (Fallback) */}
      <EmailJSConfigModal
        isOpen={isEmailJSConfigOpen}
        onClose={() => setIsEmailJSConfigOpen(false)}
        lang={lang}
        adminEmail={adminEmail}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
      />
    </div>
  );
}
