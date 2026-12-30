/* ============================================
   COMMUNITY RUBBER PLANTATION WEB APP
   Application Logic — Supabase + Multi-Trip + Multi-User + Rounds
   ============================================ */

// ========== SUPABASE CONFIG ==========
var SUPABASE_URL = window.SUPABASE_URL || 'https://llukvrfabdnvlbimvepb.supabase.co';
var SUPABASE_KEY = window.SUPABASE_KEY || 'sb_publishable_TfYRzo9Gj85z7KByoPEZnA_RJvJCtw7';
var sb = window.sb || sb || null;

// ========== GLOBAL STATE ==========
var currentSection = window.currentSection || 'dashboard';
// currentUser is managed in window.currentUser by js/auth.js
// (Accessible globally as currentUser)
// State variables shared across modules (managed via window.*)
window.currentRound = window.currentRound || null;
window.currentActiveSeason = window.currentActiveSeason || {
  id: 1,
  name: 'ฤดูกาล 2569',
  is_active: 1
};
try {
  const cachedSeasonName = localStorage.getItem('active_season_name');
  const cachedSeasonId = localStorage.getItem('active_season_id');
  if (cachedSeasonName) {
    window.currentActiveSeason.name = cachedSeasonName;
    if (cachedSeasonId) window.currentActiveSeason.id = isNaN(Number(cachedSeasonId)) ? cachedSeasonId : Number(cachedSeasonId);
  }
} catch (e) {}
window.selectedMember = window.selectedMember || null;
window.trips = window.trips || [];
window.cachedSettings = window.cachedSettings || null;
window.editingTransaction = window.editingTransaction || null;

window.RUBBER_TYPES = window.RUBBER_TYPES || {
  cup: 'ยางก้อนถ้วย',
  overnight: 'ยางพักคืน',
  sheet: 'ยางแผ่นดิบ',
  latex: 'น้ำยางสด'
};
var RUBBER_TYPES = window.RUBBER_TYPES;

// showLoading, hideLoading, showToast, escapeHTML are provided by js/utils.js

// ========== CROSS-DEVICE FAILSAFE TRIP ENCODING HELPER (MOVED TO js/purchase.js) ==========
// encodeTripsIntoTruckNumber and decodeTripsFromTruckNumber are now in js/purchase.js

// ========== AUTH & USER SESSION (MOVED TO js/auth.js) ==========
// checkAuth, togglePasswordVisibility, handleLogin are now in js/auth.js

// ========== HISTORY PAGINATION & EXPAND CONTROLS (MOVED TO js/history.js) ==========
// renderHistoryRows, scrollHistoryToTop, setHistoryPage, toggleHistoryShowAll
// are now in js/history.js

// handleLogout() is now in js/auth.js

async function showApp() {
  document.getElementById('login-page').style.display = 'none';
  const mpPage = document.getElementById('member-portal-page');
  if (mpPage) mpPage.style.display = 'none';
  document.getElementById('app').classList.add('active');
  updateUserSidebarUI();
  if (typeof window.applyUserIconPack === 'function') window.applyUserIconPack();
  if (typeof window.recordAccessActivity === 'function' && window.currentUser) {
    window.recordAccessActivity(
      window.currentUser.role === 'admin' ? 'admin' : 'staff',
      window.currentUser.username,
      window.currentUser.display_name || window.currentUser.username,
      false
    ).catch(() => {});
  }
  await Promise.all([
    loadSettings(),
    typeof loadActiveSeason === 'function' ? loadActiveSeason() : Promise.resolve(),
    loadCurrentRound(),
    fetchAdminPendingBankRequestsCount()
  ]);
  initRealtimeSubscriptions();
  navigateTo('dashboard');

  if (isDesktopApp()) {
    // Defer background Cloud sync slightly so Dashboard renders and becomes interactive at 0ms
    setTimeout(async () => {
      if (window.isSyncingData) return;
      window.isSyncingData = true;
      window._inFullSync = true;
      try {
        if (typeof window.desktopDB.syncAll === 'function') {
          await window.desktopDB.syncAll();
        } else {
          await window.desktopDB.syncUpload();
          const pending = await window.desktopDB.syncStatus();
          if (!pending || pending === 0) {
            await window.desktopDB.syncDownload();
          }
        }
      } catch (e) {
        console.warn('Startup safe-sync error:', e);
      } finally {
        window._inFullSync = false;
        window.isSyncingData = false;
      }
      await loadSettings();
      if (typeof loadActiveSeason === 'function') await loadActiveSeason();
      await loadCurrentRound();
      if (currentSection === 'dashboard' && typeof renderDashboard === 'function') await renderDashboard(false);
      if (currentSection === 'history' && typeof renderHistory === 'function') await renderHistory(false);
      if (currentSection === 'rounds' && typeof renderRounds === 'function') await renderRounds();
    }, 1200);
  }
}

// ========== MEMBER PORTAL AUTH (MOVED TO js/auth.js) ==========
// checkMemberAuth, switchLoginRole, toggleMemberPasswordVisibility,
// handleMemberLogin, handleMemberLogout are now in js/auth.js
let currentMemberPortalPeriod = "all";
let currentMemberPortalTxList = [];
let currentMemberPortalRoundMap = {};
let currentMemberMobileTab = "home";
let currentMemberPortalFilteredCount = 0;

function updateMemberMobileHeader() {
  const hdr = document.getElementById('mp-mob-header');
  if (!hdr) return;
  const plantName = cachedSettings?.plantation_name || 'กยท.ท่าสะแก';
  const shortPlant = plantName.includes('กยท.ท่าสะแก') ? 'กยท.ท่าสะแก' : plantName;
  let formattedCode = String(currentMemberUser?.code || '');
  if (formattedCode && !formattedCode.startsWith('ก')) {
    formattedCode = 'ก' + formattedCode.padStart(5, '0');
  }

  if (currentMemberMobileTab === 'home') {
    hdr.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px; min-width:0;">
        <div class="mp-mob-logo-circle">
          <svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>
        </div>
        <div style="min-width:0; line-height:1.25;">
          <div style="font-size:0.9rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(currentMemberUser?.name || '-')}</div>
          <div style="font-size:0.72rem; color:var(--text-muted, #64748B); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(shortPlant)} · <span style="font-weight:600; font-variant-numeric:tabular-nums;">${escapeHTML(formattedCode || '-')}</span></div>
        </div>
      </div>
      <span style="font-size:0.72rem; font-weight:600; color:var(--text-muted, #64748B); flex-shrink:0;">สมาชิก</span>
    `;
  } else {
    const titles = {
      history: 'ประวัติการขายยาง',
      shares: 'หุ้นของฉัน',
      profile: 'ข้อมูลฉัน'
    };
    const rightMeta = currentMemberMobileTab === 'history'
      ? `<span style="font-size:0.75rem; color:var(--text-muted, #64748B); font-variant-numeric:tabular-nums;">${currentMemberPortalFilteredCount} รายการ</span>`
      : '';
    hdr.innerHTML = `<div style="font-size:1rem; font-weight:700;">${titles[currentMemberMobileTab] || ''}</div>${rightMeta}`;
  }
}

function switchMemberMobileTab(tab) {
  if (tab === 'shares' && typeof isFeatureEnabled === 'function' && !isFeatureEnabled('member_shares')) {
    tab = 'home';
  }
  currentMemberMobileTab = tab;
  ['home', 'history', 'shares', 'profile'].forEach(t => {
    const pane = document.getElementById('mp-mob-pane-' + t);
    const btn = document.getElementById('mp-mtab-' + t);
    if (pane) pane.classList.toggle('active', t === tab);
    if (btn) btn.classList.toggle('active', t === tab);
  });
  if (tab === 'shares') {
    if (typeof renderMemberPortalShares === 'function') renderMemberPortalShares();
    if (typeof refreshMemberPortalSharesLive === 'function') refreshMemberPortalSharesLive();
  }
  updateMemberMobileHeader();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function confirmMemberMobileLogout() {
  const modal = document.getElementById('confirm-modal');
  const msg = document.getElementById('confirm-message');
  const btn = document.getElementById('confirm-action-btn');
  if (modal && msg && btn) {
    msg.innerHTML = 'ต้องการออกจากระบบใช่หรือไม่?<br><small style="color:var(--text-muted);">ครั้งหน้าจะต้องกรอกรหัสสมาชิกและรหัสผ่านใหม่อีกครั้ง</small>';
    btn.textContent = 'ออกจากระบบ';
    btn.className = 'btn btn-danger';
    btn.onclick = () => {
      if (typeof closeConfirmModal === 'function') closeConfirmModal();
      else modal.classList.remove('show');
      if (typeof handleMemberLogout === 'function') handleMemberLogout();
    };
    modal.classList.add('show');
  } else if (typeof handleMemberLogout === 'function') {
    handleMemberLogout();
  }
}

function switchMemberDesktopTab(tab) {
  if (tab === 'shares' && typeof isFeatureEnabled === 'function' && !isFeatureEnabled('member_shares')) {
    tab = 'home';
  }
  ['home', 'history', 'shares', 'profile'].forEach(t => {
    const pane = document.getElementById('mp-dpane-' + t);
    const nav = document.getElementById('mp-dnav-' + t);
    if (pane) pane.classList.toggle('active', t === tab);
    if (nav) nav.classList.toggle('active', t === tab);
  });
  if (tab === 'shares') {
    if (typeof renderMemberPortalShares === 'function') renderMemberPortalShares();
    if (typeof refreshMemberPortalSharesLive === 'function') refreshMemberPortalSharesLive();
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

async function refreshMemberPortalSharesLive() {
  if (!currentMemberUser || !currentMemberUser.code) return;
  try {
    const mCode = currentMemberUser.code;
    const mNorm = normalizeMemberCodeStr(mCode);
    const escMCode = window.escapePostgrestVal ? window.escapePostgrestVal(mCode) : mCode;
    const escMNorm = window.escapePostgrestVal ? window.escapePostgrestVal(mNorm) : mNorm;
    if (sb && !isAppOffline()) {
      const [memRes, setRes] = await Promise.all([
        sb.from('members').select('share_count').or(`code.eq.${escMCode},code.eq.${escMNorm}`).limit(1),
        sb.from('settings').select('license_config').eq('id', 1).maybeSingle()
      ]);
      if (memRes && !memRes.error && memRes.data && memRes.data.length > 0 && memRes.data[0].share_count !== undefined && memRes.data[0].share_count !== null) {
        currentMemberUser.share_count = Number(memRes.data[0].share_count);
        sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser));
      }
      if (setRes && !setRes.error && setRes.data && setRes.data.license_config !== undefined) {
        if (!cachedSettings) cachedSettings = {};
        cachedSettings.license_config = setRes.data.license_config;
        try { localStorage.setItem('setting_license_config', setRes.data.license_config || ''); } catch (e) {}
        if (typeof applyFeatureFlagsUI === 'function') applyFeatureFlagsUI();
      }
    } else if (isDesktopApp()) {
      const localRows = await window.desktopDB.query(
        'SELECT share_count FROM members WHERE code = ? OR code = ? LIMIT 1',
        [mCode, mNorm]
      );
      if (localRows && localRows.length > 0 && localRows[0].share_count !== undefined && localRows[0].share_count !== null) {
        currentMemberUser.share_count = Number(localRows[0].share_count);
        sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser));
      }
    }
    renderMemberPortalShares();
  } catch (e) {
    // Silent fallback to cached value
  }
}
window.refreshMemberPortalSharesLive = refreshMemberPortalSharesLive;

function renderMemberPortalShares() {
  const cfg = typeof window.getShareConfig === 'function'
    ? window.getShareConfig()
    : { default_shares: 5, par_value: 100 };
  const member = window.currentMemberUser || currentMemberUser || null;
  const shareCount = typeof window.resolveMemberShareCount === 'function'
    ? window.resolveMemberShareCount(member)
    : ((member && member.share_count !== undefined && member.share_count !== null) ? Number(member.share_count) : cfg.default_shares);
  const parVal = Number(cfg.par_value) || 100;
  const totalVal = shareCount * parVal;
  const fmt = (n) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plantName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง';

  let formattedCode = String(member?.code || '-');
  if (formattedCode !== '-' && !formattedCode.startsWith('ก')) {
    formattedCode = 'ก' + formattedCode.padStart(5, '0');
  }

  // Desktop Member Portal Shares
  const dVal = document.getElementById('mp-desk-share-val');
  const dFormula = document.getElementById('mp-desk-share-formula');
  const dCount = document.getElementById('mp-desk-share-count');
  const dYard = document.getElementById('mp-desk-share-yard');
  if (dVal) dVal.textContent = fmt(totalVal);
  if (dFormula) dFormula.textContent = `คำนวณจาก ${shareCount.toLocaleString('th-TH')} หุ้น × ${fmt(parVal)} บาท`;
  if (dCount) dCount.textContent = shareCount.toLocaleString('th-TH');
  if (dYard) dYard.textContent = plantName;

  // Mobile Member Portal Shares
  const mPill = document.getElementById('mp-mob-share-pill');
  const mVal = document.getElementById('mp-mob-share-val');
  const mCount = document.getElementById('mp-mob-share-count');
  const mPar = document.getElementById('mp-mob-share-par');
  const mCode = document.getElementById('mp-mob-share-code');
  const mName = document.getElementById('mp-mob-share-name');
  const mType = document.getElementById('mp-mob-share-type');
  if (mPill) mPill.textContent = `ถือครอง ${shareCount.toLocaleString('th-TH')} หุ้น`;
  if (mVal) mVal.textContent = fmt(totalVal);
  if (mCount) mCount.textContent = shareCount.toLocaleString('th-TH');
  if (mPar) mPar.textContent = fmt(parVal);
  if (mCode) mCode.textContent = formattedCode;
  if (mName) mName.textContent = member?.name || '-';
  if (mType) mType.textContent = '-';
}
window.renderMemberPortalShares = renderMemberPortalShares;

function toggleMemberQuickTheme() {
  const isDark = document.body.getAttribute('data-theme') === 'industrial-dark';
  const next = isDark ? 'light' : 'industrial-dark';
  try { localStorage.setItem('member_theme_mode', next); } catch (e) {}
  if (typeof applyThemeMode === 'function') {
    applyThemeMode(next, false);
  } else {
    if (next === 'industrial-dark') {
      document.documentElement.setAttribute('data-theme', 'industrial-dark');
      document.body.setAttribute('data-theme', 'industrial-dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      document.body.removeAttribute('data-theme');
    }
  }
}

let currentMemberPortalRoundMetaMap = {};

function resetMemberPortalState() {
  currentMemberPortalPeriod = 'all';
  currentMemberPortalTxList = [];
  currentMemberPortalRoundMap = {};
  currentMemberPortalRoundMetaMap = {};
  currentMemberPortalFilteredCount = 0;

  // Clear chart state & DOM immediately to prevent cross-member financial data leaks on logout/login
  mpChartMonthlyData = [];
  mpChartPriceData = [];
  mpChartActiveIncIdx = 0;
  mpChartActivePrcIdx = 0;
  mpChartActiveMobTab = 'income';

  const mobCard = document.getElementById('mp-mob-charts-card');
  const deskGrid = document.getElementById('mp-desk-charts-grid');
  if (mobCard) mobCard.style.display = 'none';
  if (deskGrid) deskGrid.style.display = 'none';
  ['mp-mob-bar-chart', 'mp-desk-bar-chart', 'mp-mob-price-svg', 'mp-desk-price-svg'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
  ['mp-mob-inc-val', 'mp-desk-inc-val', 'mp-mob-prc-val', 'mp-desk-prc-val'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '0.00';
  });
  ['mp-mob-inc-label', 'mp-mob-inc-sub', 'mp-desk-inc-sub', 'mp-mob-prc-label', 'mp-mob-prc-sub', 'mp-desk-prc-sub',
   'mp-mob-prc-max', 'mp-mob-prc-avg', 'mp-mob-prc-min', 'mp-desk-prc-max', 'mp-desk-prc-avg', 'mp-desk-prc-min'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '-';
  });
  ['mp-mob-inc-delta', 'mp-desk-inc-delta', 'mp-mob-prc-delta', 'mp-desk-prc-delta'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.style.display = 'none'; el.textContent = ''; }
  });

  ['all', 'month', 'round'].forEach(p => {
    ['mp-btn-', 'mp-mhome-btn-', 'mp-mhist-btn-'].forEach(prefix => {
      const btn = document.getElementById(prefix + p);
      if (btn) btn.classList.toggle('active', p === 'all');
    });
  });
}

window.switchMemberDesktopTab = switchMemberDesktopTab;
window.toggleMemberQuickTheme = toggleMemberQuickTheme;
window.switchMemberMobileTab = switchMemberMobileTab;
window.confirmMemberMobileLogout = confirmMemberMobileLogout;
window.resetMemberPortalState = resetMemberPortalState;

async function showMemberPortalApp() {
  // Always clear stale member state & charts BEFORE revealing portal page
  resetMemberPortalState();

  // Pull latest settings (including feature flags & share_config) if online and not just fetched in init()
  const settingsFresh = cachedSettings && (Date.now() - (window._lastSettingsLoadTs || 0)) < 5000;
  if (sb && !isAppOffline() && !settingsFresh) {
    try {
      const { data: freshSet } = await sb.from('settings')
        .select('id, plantation_name, plantation_address, auction_buyer, price_cup, price_overnight, price_sheet, price_latex, yard_fee, license_config, theme_mode')
        .eq('id', 1)
        .maybeSingle();
      if (freshSet) {
        cachedSettings = { ...(cachedSettings || {}), ...freshSet };
        window._lastSettingsLoadTs = Date.now();
        if (freshSet.license_config !== undefined) {
          try { localStorage.setItem('setting_license_config', freshSet.license_config || ''); } catch (e) {}
        }
        if (typeof applyFeatureFlagsUI === 'function') applyFeatureFlagsUI();
      }
    } catch (e) {}
  }

  if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('member_portal')) {
    if (typeof handleMemberLogout === 'function') handleMemberLogout();
    if (typeof showToast === 'function') showToast('ระบบพอร์ทัลสมาชิกถูกปิดใช้งานโดยผู้ดูแลระบบ', 'warning');
    return;
  }

  document.getElementById('login-page').style.display = 'none';
  document.getElementById('app').classList.remove('active');
  const mpPage = document.getElementById('member-portal-page');
  if (mpPage) mpPage.style.display = 'block';

  const plantName = cachedSettings?.plantation_name || 'ลานยางพาราชุมชน';
  const titleEl = document.getElementById('mp-plantation-name');
  if (titleEl) titleEl.textContent = plantName;

  if (currentMemberUser && currentMemberUser.code) {
    // Refresh latest profile (bank account_no / phone / name / share_count) from DB so approved changes reflect immediately without re-login!
    try {
      const mCode = currentMemberUser.code;
      const mNorm = normalizeMemberCodeStr(mCode);
      const escMCode = window.escapePostgrestVal ? window.escapePostgrestVal(mCode) : mCode;
      const escMNorm = window.escapePostgrestVal ? window.escapePostgrestVal(mNorm) : mNorm;
      let freshMember = null;
      let cloudHadShareCount = false;
      if (sb && !isAppOffline()) {
        let freshRes = await sb.from('members')
          .select('code, name, phone, account_no, share_count')
          .or(`code.eq.${escMCode},code.eq.${escMNorm}`)
          .limit(1);
        if (freshRes && freshRes.error && freshRes.error.message && freshRes.error.message.includes('share_count')) {
          freshRes = await sb.from('members')
            .select('code, name, phone, account_no')
            .or(`code.eq.${escMCode},code.eq.${escMNorm}`)
            .limit(1);
        } else if (freshRes && !freshRes.error) {
          cloudHadShareCount = true;
        }
        const freshRows = freshRes?.data;
        if (freshRows && freshRows.length > 0) freshMember = freshRows[0];
        // Desktop online fallback: if Cloud lacked share_count column, preserve local SQLite share_count
        if (isDesktopApp() && freshMember && !cloudHadShareCount) {
          try {
            const localShareRows = await window.desktopDB.query(
              'SELECT share_count FROM members WHERE code = ? OR code = ? LIMIT 1',
              [mCode, mNorm]
            );
            if (localShareRows && localShareRows.length > 0 && localShareRows[0].share_count !== null && localShareRows[0].share_count !== undefined) {
              freshMember.share_count = localShareRows[0].share_count;
            }
          } catch (e) {}
        }
      } else if (isDesktopApp()) {
        const localRows = await window.desktopDB.query(
          'SELECT code, name, phone, account_no, share_count FROM members WHERE code = ? OR code = ? LIMIT 1',
          [mCode, mNorm]
        );
        if (localRows && localRows.length > 0) freshMember = localRows[0];
      }
      if (freshMember) {
        currentMemberUser.name = freshMember.name || currentMemberUser.name;
        currentMemberUser.phone = freshMember.phone || '';
        currentMemberUser.account_no = freshMember.account_no || '';
        if (freshMember.share_count !== undefined && freshMember.share_count !== null) {
          currentMemberUser.share_count = Number(freshMember.share_count);
        }
        sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser));
      }
    } catch (refreshErr) {
      console.warn('Refresh member profile skipped:', refreshErr);
    }
  }

  if (currentMemberUser) {
    let formattedCode = String(currentMemberUser.code || '');
    if (!formattedCode.startsWith('ก')) {
      formattedCode = 'ก' + formattedCode.padStart(5, '0');
    }

    const headerName = document.getElementById('mp-header-name');
    const headerCode = document.getElementById('mp-header-code');
    const fullName = document.getElementById('mp-full-name');
    const codeBadge = document.getElementById('mp-code-badge');
    const accountNo = document.getElementById('mp-account-no');
    const phoneNo = document.getElementById('mp-phone-no');
    const avatar = document.getElementById('mp-avatar');

    if (headerName) headerName.textContent = currentMemberUser.name;
    if (headerCode) headerCode.textContent = formattedCode;
    if (fullName) fullName.textContent = currentMemberUser.name;
    const greetName = document.getElementById('mp-home-greeting-name');
    if (greetName) greetName.textContent = currentMemberUser.name || '-';
    if (codeBadge) codeBadge.textContent = formattedCode;
    if (accountNo) accountNo.textContent = currentMemberUser.account_no || 'ยังไม่ได้ระบุ';
    if (phoneNo) phoneNo.textContent = currentMemberUser.phone || 'ยังไม่ได้ระบุ';
    if (avatar) avatar.textContent = (currentMemberUser.name || 'M')[0];

    // Sync Mobile Native Profile Fields
    const mAvatar = document.getElementById('mp-mob-avatar');
    const mName = document.getElementById('mp-mob-fullname');
    const mCode = document.getElementById('mp-mob-code');
    const mPhone = document.getElementById('mp-mob-phone');
    const mAcc = document.getElementById('mp-mob-account');
    if (mAvatar) mAvatar.textContent = (currentMemberUser.name || 'M')[0];
    if (mName) mName.textContent = currentMemberUser.name || '-';
    if (mCode) mCode.textContent = formattedCode;
    if (mPhone) mPhone.textContent = currentMemberUser.phone || 'ยังไม่ได้ระบุ';
    if (mAcc) mAcc.textContent = currentMemberUser.account_no || 'ยังไม่ได้ระบุ';
    if (typeof renderMemberPortalShares === 'function') renderMemberPortalShares();
  }

  try {
    const savedMemberTheme = localStorage.getItem('member_theme_mode');
    if (savedMemberTheme && typeof applyThemeMode === 'function') {
      applyThemeMode(savedMemberTheme, false);
    }
  } catch (e) {}

  switchMemberDesktopTab('home');
  switchMemberMobileTab('home');
  // Run independent Member Portal data fetches in parallel (cuts mobile login wait by 2x-3x!)
  await Promise.all([
    loadCurrentRound(),
    fetchMemberPortalTransactions(),
    fetchMemberBankRequestStatus()
  ]);
  if (typeof initMemberPortalRealtime === 'function') initMemberPortalRealtime();
  if (typeof window.recordAccessActivity === 'function' && currentMemberUser && currentMemberUser.code) {
    window.recordAccessActivity(
      'member',
      currentMemberUser.code,
      currentMemberUser.name || currentMemberUser.code,
      false
    ).catch(() => {});
  }
}

let memberPortalRealtimeChannel = null;
function initMemberPortalRealtime() {
  if (!sb || isAppOffline() || !currentMemberUser || !currentMemberUser.code) return;
  if (memberPortalRealtimeChannel) {
    try { sb.removeChannel(memberPortalRealtimeChannel); } catch (e) {}
    memberPortalRealtimeChannel = null;
  }
  const myCode = String(currentMemberUser.code).trim();
  const myNorm = normalizeMemberCodeStr(myCode);
  let mpRefreshTimer = null;
  const scheduleMpTxRefresh = () => {
    clearTimeout(mpRefreshTimer);
    mpRefreshTimer = setTimeout(() => {
      if (currentMemberUser && document.getElementById('member-portal-page')?.style.display !== 'none') {
        fetchMemberPortalTransactions();
      }
    }, 500);
  };

  memberPortalRealtimeChannel = sb.channel('member-portal-realtime')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'settings' }, (payload) => {
      if (!payload?.new) return;
      if (!cachedSettings) cachedSettings = {};
      if (payload.new.plantation_name) cachedSettings.plantation_name = payload.new.plantation_name;
      if (payload.new.license_config !== undefined) {
        cachedSettings.license_config = payload.new.license_config;
        try { localStorage.setItem('setting_license_config', payload.new.license_config || ''); } catch (e) {}
      }
      if (typeof applyFeatureFlagsUI === 'function') applyFeatureFlagsUI();
      if (typeof renderMemberPortalShares === 'function') renderMemberPortalShares();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'members' }, (payload) => {
      const m = payload?.new;
      if (!m || !currentMemberUser) return;
      const c = String(m.code || '').trim();
      if (c === myCode || normalizeMemberCodeStr(c) === myNorm) {
        if (m.name) currentMemberUser.name = m.name;
        if (m.phone !== undefined) currentMemberUser.phone = m.phone || '';
        if (m.account_no !== undefined) currentMemberUser.account_no = m.account_no || '';
        if (m.share_count !== undefined && m.share_count !== null) currentMemberUser.share_count = Number(m.share_count);
        sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser));
        if (typeof renderMemberPortalShares === 'function') renderMemberPortalShares();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, (payload) => {
      const row = payload?.new || payload?.old;
      if (!row || !currentMemberUser) return;
      const rc = String(row.member_code || '').trim();
      if (!rc || rc === myCode || normalizeMemberCodeStr(rc) === myNorm) {
        scheduleMpTxRefresh();
      }
    })
    .subscribe();
}

function cleanupMemberPortalRealtime() {
  if (memberPortalRealtimeChannel && sb) {
    try { sb.removeChannel(memberPortalRealtimeChannel); } catch (e) {}
    memberPortalRealtimeChannel = null;
  }
}
window.cleanupMemberPortalRealtime = cleanupMemberPortalRealtime;

async function fetchMemberPortalTransactions() {
  if (!currentMemberUser || !currentMemberUser.code) return;

  const code = currentMemberUser.code;
  const codeNorm = normalizeMemberCodeStr(code);
  const escCode = window.escapePostgrestVal ? window.escapePostgrestVal(code) : code;
  const escNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;

  showLoading();
  try {
    let txs = [];
    let rounds = [];
    // FIX H5: Support Desktop SQLite and offline mode
    if (isDesktopApp()) {
      txs = await window.desktopDB.query(
        'SELECT * FROM transactions WHERE member_code = ? OR member_code = ? ORDER BY date DESC',
        [code, codeNorm]
      ) || [];
      rounds = await window.desktopDB.query('SELECT id, title, start_date, supabase_id FROM purchase_rounds') || [];
      // Also try cloud if online to get latest
      if (sb && !isAppOffline()) {
        try {
          const txFetcher = () => sb.from('transactions')
            .select('*')
            .or(`member_code.eq.${escCode},member_code.eq.${escNorm}`)
            .order('date', { ascending: false });
          const { data: cloudTxs } = typeof fetchAllSupabaseRows === 'function'
            ? await fetchAllSupabaseRows(txFetcher)
            : await txFetcher();
          if (cloudTxs && cloudTxs.length > 0) {
            // Merge cloud transactions with dirty local Desktop bills (unsynced inserts OR offline edits) so local pending changes win over stale cloud rows!
            const dirtyLocal = (txs || []).filter(lt => !lt.supabase_id || lt.synced === 0);
            const dirtySupaIds = new Set(dirtyLocal.map(lt => lt.supabase_id).filter(Boolean).map(String));
            const filteredCloud = cloudTxs.filter(ct => !dirtySupaIds.has(String(ct.id)));
            txs = [...dirtyLocal, ...filteredCloud].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
          }

          const roundsFetcher = () => sb.from('purchase_rounds').select('id, title, start_date');
          const { data: cloudRounds } = typeof fetchAllSupabaseRows === 'function'
            ? await fetchAllSupabaseRows(roundsFetcher)
            : await roundsFetcher();
          if (cloudRounds && cloudRounds.length > 0) {
            cloudRounds.forEach(cr => {
              const exLocal = rounds.find(r => String(r.supabase_id) === String(cr.id) || String(r.id) === String(cr.id));
              if (exLocal) {
                if (cr.title) exLocal.title = cr.title;
                if (cr.start_date) exLocal.start_date = cr.start_date;
              } else {
                rounds.push(cr);
              }
            });
          }
        } catch (e) { /* fallback to local data */ }
      }
    } else if (sb && !isAppOffline()) {
      const txFetcher = () => sb.from('transactions')
        .select('*')
        .or(`member_code.eq.${escCode},member_code.eq.${escNorm}`)
        .order('date', { ascending: false });
      const { data, error } = typeof fetchAllSupabaseRows === 'function'
        ? await fetchAllSupabaseRows(txFetcher)
        : await txFetcher();
      if (error) throw error;
      txs = data || [];

      try {
        const roundsFetcher = () => sb.from('purchase_rounds').select('id, title, start_date');
        const { data: rData } = typeof fetchAllSupabaseRows === 'function'
          ? await fetchAllSupabaseRows(roundsFetcher)
          : await roundsFetcher();
        rounds = rData || [];
      } catch (e) { /* ignore */ }
    }

    currentMemberPortalRoundMap = {};
    currentMemberPortalRoundMetaMap = {};
    (rounds || []).forEach(r => {
      const canonicalId = String(r.supabase_id || r.id || '');
      const meta = { canonicalId, title: r.title || '', start_date: r.start_date || '' };
      if (r.id) {
        currentMemberPortalRoundMap[String(r.id)] = r.title;
        currentMemberPortalRoundMetaMap[String(r.id)] = meta;
      }
      if (r.supabase_id) {
        currentMemberPortalRoundMap[String(r.supabase_id)] = r.title;
        currentMemberPortalRoundMetaMap[String(r.supabase_id)] = meta;
      }
    });

    currentMemberPortalTxList = txs;
    renderMemberPortalTable();
  } catch (err) {
    showToast('ไม่สามารถโหลดประวัติการขายยางได้: ' + err.message, 'error');
  }
  hideLoading();
}

function setMemberPortalPeriod(period) {
  currentMemberPortalPeriod = period;
  ['all', 'month', 'round'].forEach(p => {
    ['mp-btn-', 'mp-mhome-btn-', 'mp-mhist-btn-'].forEach(prefix => {
      const btn = document.getElementById(prefix + p);
      if (btn) btn.classList.toggle('active', p === period);
    });
  });
  renderMemberPortalTable(true);
}

function renderMemberPortalTable(skipCharts = false) {
  let filtered = [...currentMemberPortalTxList];

  // ใช้เวลาไทย UTC+7 เพื่อไม่ให้บิลช่วง 00:00-06:59 น. วันที่ 1 หลุดเดือน
  const thaiNow = new Date(Date.now() + 7 * 3600 * 1000);
  const currentMonthYearStr = thaiNow.toISOString().slice(0, 7);

  if (currentMemberPortalPeriod === 'month') {
    filtered = filtered.filter(t => {
      if (!t.date) return false;
      const d = new Date(t.date);
      if (isNaN(d.getTime())) return String(t.date).startsWith(currentMonthYearStr);
      const thaiYm = new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 7);
      return thaiYm === currentMonthYearStr;
    });
  } else if (currentMemberPortalPeriod === 'round') {
    if (currentRound && currentRound.id) {
      const targetRoundIds = [String(currentRound.id)];
      if (currentRound.supabase_id) targetRoundIds.push(String(currentRound.supabase_id));
      filtered = filtered.filter(t => targetRoundIds.includes(String(t.round_id || '')));
    } else {
      // If no active round, filter to empty list
      filtered = [];
    }
  }

  let totalWeight = 0;
  let totalAmount = 0;
  let totalTrips = filtered.length;

  filtered.forEach(t => {
    totalWeight += Number(t.final_weight || t.net_weight || 0);
    totalAmount += Number(t.total_price || 0);
  });

  const wEl = document.getElementById('mp-total-weight');
  const aEl = document.getElementById('mp-total-amount');
  const tEl = document.getElementById('mp-total-trips');

  if (wEl) wEl.innerHTML = `${formatNumber(totalWeight)} <span class="unit">กก.</span>`;
  if (aEl) aEl.innerHTML = `${formatNumber(totalAmount)} <span class="unit">บาท</span>`;
  if (tEl) tEl.innerHTML = `${totalTrips} <span class="unit">ครั้ง</span>`;

  // Sync Pro Native Mobile Ledger Metrics
  currentMemberPortalFilteredCount = filtered.length;
  const mMoney = document.getElementById('mp-mob-hero-money');
  const mKg = document.getElementById('mp-mob-hero-kg');
  const mCnt = document.getElementById('mp-mob-hero-cnt');
  if (mMoney) mMoney.textContent = formatNumber(totalAmount);
  if (mKg) mKg.innerHTML = `${formatNumber(totalWeight)} <span style="font-size:0.75rem; font-weight:400; color:var(--text-muted, #64748B);">กก.</span>`;
  if (mCnt) mCnt.innerHTML = `${totalTrips} <span style="font-size:0.75rem; font-weight:400; color:var(--text-muted, #64748B);">ครั้ง</span>`;
  updateMemberMobileHeader();

  const tbody = document.getElementById('mp-history-table-body');
  const homeRecentBody = document.getElementById('mp-home-recent-body');
  const homeRecentEmpty = document.getElementById('mp-home-recent-empty');
  const emptyState = document.getElementById('mp-history-empty');
  const mpCardsEl = document.getElementById('mp-mobile-cards');
  const mHomeList = document.getElementById('mp-mob-home-list');
  const mHomeHint = document.getElementById('mp-mob-home-hint');
  const mFullList = document.getElementById('mp-mob-full-list');
  const mEmpty = document.getElementById('mp-mob-empty');

  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    if (homeRecentBody) homeRecentBody.innerHTML = '';
    if (homeRecentEmpty) homeRecentEmpty.style.display = 'block';
    if (homeRecentBody && homeRecentBody.closest('.table-container')) homeRecentBody.closest('.table-container').style.display = 'none';
    if (mpCardsEl) mpCardsEl.innerHTML = '';
    const emptyText = (currentMemberPortalPeriod === 'round' && !currentRound)
      ? 'ขณะนี้ยังไม่มีรอบการรับซื้อที่เปิดอยู่ (กด "ทั้งหมด" เพื่อดูประวัติ)'
      : 'ยังไม่มีประวัติการขายยางในตัวกรองนี้';
    if (mHomeList) mHomeList.innerHTML = `<div style="padding:28px 16px; text-align:center; font-size:0.84rem; color:var(--text-muted, #64748B);">${emptyText}</div>`;
    if (mHomeHint) mHomeHint.style.display = 'none';
    if (mFullList) mFullList.innerHTML = '';
    if (mEmpty) { mEmpty.textContent = emptyText; mEmpty.style.display = 'block'; }
    if (emptyState) {
      emptyState.style.display = 'block';
      const emptyMsg = emptyState.querySelector('p');
      if (emptyMsg) {
        if (currentMemberPortalPeriod === 'round' && !currentRound) {
          emptyMsg.textContent = 'ขณะนี้ยังไม่มีรอบการรับซื้อที่เปิดอยู่ (กดปุ่ม "ทั้งหมด" เพื่อดูประวัติการขาย)';
        } else {
          emptyMsg.textContent = 'ยังไม่มีประวัติการขายยางในตัวกรองนี้';
        }
      }
    }
    if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'none';
  } else {
    if (emptyState) emptyState.style.display = 'none';
    if (homeRecentEmpty) homeRecentEmpty.style.display = 'none';
    if (homeRecentBody && homeRecentBody.closest('.table-container')) homeRecentBody.closest('.table-container').style.display = 'block';
    if (mEmpty) mEmpty.style.display = 'none';
    if (mHomeHint) mHomeHint.style.display = 'block';
    if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'block';

    const isMobMp = window.innerWidth <= 768;
    window._lastMpRenderIsMobile = isMobMp;

    // Resolve round titles once cleanly
    filtered.forEach(t => {
      if (!t.round_title) {
        const rt = (t.round_id && currentMemberPortalRoundMap[String(t.round_id)])
          || (currentRound && (String(currentRound.id) === String(t.round_id) || String(currentRound.supabase_id) === String(t.round_id)) ? currentRound.title : null);
        if (rt) t.round_title = rt;
      }
    });

    if (!isMobMp) {
      const buildDesktopRow = (t, includeTrips) => {
        const roundTitle = t.round_title || '';
        const buyerLabel = String(t.auction_buyer || t.buyer_name || '').trim() || '-';
        const safeId = String(t.id || '').replace(/'/g, "\\'");
        return `
        <tr>
          <td>${formatDateTime(t.date)}</td>
          <td><span class="badge ${roundTitle ? 'badge-green' : 'badge-gray'}">${escapeHTML(roundTitle || 'นอกรอบ')}</span></td>
          <td>${escapeHTML(buyerLabel)}</td>
          <td>${getRubberTypeBadge(t.rubber_type)}</td>
          ${includeTrips ? `<td>${t.trip_count || 1}</td>` : ''}
          <td>${formatNumber(t.final_weight || t.net_weight)} กก.</td>
          <td>${formatNumber(t.price_per_kg)}</td>
          <td style="font-weight:700; color:var(--accent);">${formatNumber(t.total_price)} ฿</td>
          <td>
            <button type="button" class="btn btn-secondary btn-sm" onclick="showReceiptFromMemberPortal('${safeId}')" title="ดูใบเสร็จ" style="white-space:nowrap;">${window.uiIcon('receipt', 'lucide-sm')} ใบเสร็จ</button>
          </td>
        </tr>
        `;
      };
      tbody.innerHTML = filtered.map(t => buildDesktopRow(t, true)).join('');
      if (homeRecentBody) homeRecentBody.innerHTML = filtered.slice(0, 5).map(t => buildDesktopRow(t, false)).join('');
      if (mHomeList) mHomeList.innerHTML = '';
      if (mFullList) mFullList.innerHTML = '';
    } else {
      tbody.innerHTML = '';
      if (homeRecentBody) homeRecentBody.innerHTML = '';
      const buildMobileStmtRow = (t) => {
        const roundTitle = t.round_title || 'นอกรอบ';
        const safeId = String(t.id || '').replace(/'/g, "\\'");
        const wtStr = formatNumber(t.final_weight || t.net_weight);
        const totalStr = formatNumber(t.total_price);
        const typeLabel = (typeof RUBBER_TYPES !== 'undefined' && RUBBER_TYPES[t.rubber_type])
          ? RUBBER_TYPES[t.rubber_type]
          : (t.rubber_type === 'overnight' ? 'ยางพักคืน' : 'ยางก้อนถ้วย');
        return `
          <button type="button" class="mp-mob-stmt-row" onclick="showReceiptFromMemberPortal('${safeId}')">
            <div style="min-width:0; flex:1;">
              <div style="font-size:0.88rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${escapeHTML(roundTitle)} <span style="font-size:0.75rem; font-weight:400; color:var(--text-muted, #64748B);">· ${typeLabel}</span>
              </div>
              <div style="font-size:0.75rem; color:var(--text-muted, #64748B); font-variant-numeric:tabular-nums; margin-top:2px;">
                ${formatDateTime(t.date)} · ${wtStr} กก.
              </div>
            </div>
            <div style="text-align:right; flex-shrink:0; font-variant-numeric:tabular-nums;">
              <div style="font-size:0.92rem; font-weight:700;">${totalStr} ฿</div>
              <div style="font-size:0.72rem; font-weight:700; color:#059669; margin-top:2px;">ใบเสร็จ &rsaquo;</div>
            </div>
          </button>
        `;
      };
      if (mHomeList) mHomeList.innerHTML = filtered.slice(0, 4).map(buildMobileStmtRow).join('');
      if (mFullList) mFullList.innerHTML = filtered.map(buildMobileStmtRow).join('');
    }
    if (mpCardsEl) mpCardsEl.innerHTML = '';
  }

  // Render Feature #7 Charts only when data changed (skip redundant repaint on period filter clicks!)
  if (!skipCharts && typeof renderMemberPortalCharts === 'function') {
    renderMemberPortalCharts(currentMemberPortalTxList, currentMemberPortalRoundMap);
  }
}

let _mpResizeTimer = null;
window.addEventListener('resize', () => {
  const nowMob = window.innerWidth <= 768;
  if (typeof window._lastMpRenderIsMobile === 'boolean' && window._lastMpRenderIsMobile !== nowMob) {
    clearTimeout(_mpResizeTimer);
    _mpResizeTimer = setTimeout(() => {
      const mpPage = document.getElementById('member-portal-page');
      if (mpPage && mpPage.style.display !== 'none' && Array.isArray(currentMemberPortalTxList)) {
        renderMemberPortalTable(true);
      }
    }, 150);
  }
});

// ========== FEATURE #7: MEMBER PORTAL CHARTS (INCOME & PRICE TREND) ==========
let mpChartMonthlyData = [];
let mpChartPriceData = [];
let mpChartActiveIncIdx = 0;
let mpChartActivePrcIdx = 0;
let mpChartActiveMobTab = 'income';

function formatShortCompactBaht(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 999950) return `${sign}${(abs / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${Math.round(abs)}`;
}

function parseThaiRoundTitleDate(title) {
  if (!title || typeof title !== 'string') return null;
  const monthMap = {
    'ม.ค.': 0, 'มกราคม': 0,
    'ก.พ.': 1, 'กุมภาพันธ์': 1,
    'มี.ค.': 2, 'มีนาคม': 2,
    'เม.ย.': 3, 'เมษายน': 3,
    'พ.ค.': 4, 'พฤษภาคม': 4,
    'มิ.ย.': 5, 'มิถุนายน': 5,
    'ก.ค.': 6, 'กรกฎาคม': 6,
    'ส.ค.': 7, 'สิงหาคม': 7,
    'ก.ย.': 8, 'กันยายน': 8,
    'ต.ค.': 9, 'ตุลาคม': 9,
    'พ.ย.': 10, 'พฤศจิกายน': 10,
    'ธ.ค.': 11, 'ธันวาคม': 11
  };
  const m = title.match(/(\d{1,2})\s*(ม\.ค\.|มกราคม|ก\.พ\.|กุมภาพันธ์|มี\.ค\.|มีนาคม|เม\.ย\.|เมษายน|พ\.ค\.|พฤษภาคม|มิ\.ย\.|มิถุนายน|ก\.ค\.|กรกฎาคม|ส\.ค\.|สิงหาคม|ก\.ย\.|กันยายน|ต\.ค\.|ตุลาคม|พ\.ย\.|พฤศจิกายน|ธ\.ค\.|ธันวาคม)\.?\s*(\d{2}|\d{4})(?!\d)/);
  if (!m) return null;
  const dd = parseInt(m[1], 10);
  const mm = monthMap[m[2]];
  let yNum = parseInt(m[3], 10);
  if (isNaN(dd) || mm === undefined || isNaN(yNum) || dd < 1 || dd > 31) return null;
  if (yNum < 100) yNum = 2500 + yNum - 543;
  else if (yNum >= 2400) yNum = yNum - 543;
  const maxDay = new Date(Date.UTC(yNum, mm + 1, 0)).getUTCDate();
  if (dd > maxDay) return null;
  return { yyyy: yNum, mm, dd, ts: Date.UTC(yNum, mm, dd, 5, 0, 0) };
}

function parseUtcSafeDate(dateVal) {
  if (!dateVal) return null;
  let str = String(dateVal).trim();
  // Normalize SQLite datetime('now') format ("YYYY-MM-DD HH:MM:SS") without timezone to UTC
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    str = str.replace(' ', 'T') + 'Z';
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function resolveTxChartDate(t, rMap) {
  const roundMeta = t.round_id && currentMemberPortalRoundMetaMap[String(t.round_id)] ? currentMemberPortalRoundMetaMap[String(t.round_id)] : null;
  const roundTitle = (roundMeta && roundMeta.title)
    || (t.round_id && rMap[String(t.round_id)])
    || (currentRound && (String(currentRound.id) === String(t.round_id) || String(currentRound.supabase_id) === String(t.round_id)) ? currentRound.title : null)
    || t.round_title
    || '';
  const fromRound = parseThaiRoundTitleDate(roundTitle);
  if (fromRound) {
    return { ...fromRound, roundTitle };
  }
  const roundStartDate = (roundMeta && roundMeta.start_date)
    || (currentRound && (String(currentRound.id) === String(t.round_id) || String(currentRound.supabase_id) === String(t.round_id)) ? currentRound.start_date : null);
  const d = parseUtcSafeDate(roundStartDate) || parseUtcSafeDate(t.date);
  if (!d) return null;
  const thaiD = new Date(d.getTime() + 7 * 3600 * 1000);
  return {
    yyyy: thaiD.getUTCFullYear(),
    mm: thaiD.getUTCMonth(),
    dd: thaiD.getUTCDate(),
    ts: d.getTime(),
    roundTitle
  };
}

function renderMemberPortalCharts(txList, roundMap) {
  const mobCard = document.getElementById('mp-mob-charts-card');
  const deskGrid = document.getElementById('mp-desk-charts-grid');
  if (!mobCard && !deskGrid) return;

  const chartsEnabled = typeof isFeatureEnabled === 'function' ? isFeatureEnabled('member_charts') : true;
  const list = Array.isArray(txList) ? txList : [];

  if (!chartsEnabled || list.length === 0) {
    if (mobCard) mobCard.style.display = 'none';
    if (deskGrid) deskGrid.style.display = 'none';
    return;
  }

  const thaiMonthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const rMap = roundMap || {};

  // 1. Aggregate Monthly Income using actual Round date when available (prevents backfilled rounds from piling into entry month!)
  const monthBuckets = new Map();
  list.forEach(t => {
    const eff = resolveTxChartDate(t, rMap);
    if (!eff) return;
    const { yyyy, mm } = eff;
    const key = `${yyyy}-${String(mm + 1).padStart(2, '0')}`;
    if (!monthBuckets.has(key)) {
      monthBuckets.set(key, {
        key,
        shortMonth: thaiMonthsShort[mm],
        fullLabel: `${thaiMonthsShort[mm]} ${yyyy + 543}`,
        totalPrice: 0,
        totalWeight: 0,
        count: 0
      });
    }
    const b = monthBuckets.get(key);
    const txAmt = Number(t.total_price);
    const txWt = Number(t.final_weight || t.net_weight);
    b.totalPrice = Math.round((b.totalPrice + (Number.isFinite(txAmt) ? txAmt : 0)) * 100) / 100;
    b.totalWeight = Math.round((b.totalWeight + (Number.isFinite(txWt) ? txWt : 0)) * 100) / 100;
    b.count += 1;
  });

  const sortedMonths = Array.from(monthBuckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-6);

  mpChartMonthlyData = sortedMonths.map((item, idx) => {
    let deltaText = '';
    let deltaDir = 'flat';
    if (idx > 0 && sortedMonths[idx - 1].totalPrice > 0) {
      const prev = sortedMonths[idx - 1].totalPrice;
      const pct = ((item.totalPrice - prev) / prev) * 100;
      if (Math.abs(pct) >= 0.1) {
        deltaDir = pct > 0 ? 'up' : 'down';
        deltaText = `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
      } else {
        deltaText = '0.0%';
      }
    }
    return { ...item, deltaText, deltaDir };
  });

  // 2. Aggregate Rubber Net Price Trend (last 6 distinct rounds/dates, ordered by actual round date)
  const roundBuckets = new Map();
  list.forEach(t => {
    const pKg = Number(t.price_per_kg);
    if (!Number.isFinite(pKg) || pKg <= 0) return;
    const eff = resolveTxChartDate(t, rMap);
    if (!eff) return;
    const ts = eff.ts;
    const dateShort = `${String(eff.dd).padStart(2, '0')} ${thaiMonthsShort[eff.mm]}`;
    const canonicalRoundId = t.round_id
      ? (currentMemberPortalRoundMetaMap[String(t.round_id)]?.canonicalId || String(t.round_id))
      : '';
    const rKey = canonicalRoundId ? `r_${canonicalRoundId}` : `d_${eff.yyyy}-${eff.mm}-${eff.dd}`;
    const rTitle = eff.roundTitle || `วันที่ ${dateShort}`;
    const rawWt = Number(t.final_weight || t.net_weight);
    const wt = (Number.isFinite(rawWt) && rawWt > 0) ? Math.max(0.01, rawWt) : 1;
    const buyer = String(t.auction_buyer || t.buyer_name || '').trim();
    const typeLabel = t.rubber_type === 'sheet' ? 'ยางแผ่น'
      : t.rubber_type === 'latex' ? 'น้ำยางสด'
      : t.rubber_type === 'overnight' ? 'ยางพักคืน'
      : 'ยางก้อนถ้วย';

    if (!roundBuckets.has(rKey)) {
      roundBuckets.set(rKey, {
        key: rKey,
        ts,
        axisLabel: dateShort,
        roundTitle: rTitle,
        buyer: buyer || '-',
        typeLabel,
        typeSet: new Set([typeLabel]),
        weightedPriceSum: 0,
        weightSum: 0
      });
    }
    const rb = roundBuckets.get(rKey);
    rb.typeSet.add(typeLabel);
    if (rb.typeSet.size > 1) rb.typeLabel = 'หลายประเภท';
    if (ts > rb.ts) {
      rb.ts = ts;
      rb.axisLabel = dateShort;
    }
    if (buyer && rb.buyer === '-') rb.buyer = buyer;
    rb.weightedPriceSum += pKg * wt;
    rb.weightSum += wt;
  });

  const sortedRounds = Array.from(roundBuckets.values())
    .sort((a, b) => a.ts - b.ts)
    .slice(-6)
    .map(rb => ({
      ...rb,
      price: Math.round((rb.weightedPriceSum / rb.weightSum) * 100) / 100
    }));

  mpChartPriceData = sortedRounds.map((item, idx) => {
    let deltaText = '';
    let deltaDir = 'flat';
    if (idx > 0) {
      const diff = Math.round((item.price - sortedRounds[idx - 1].price) * 100) / 100;
      if (Math.abs(diff) >= 0.01) {
        deltaDir = diff > 0 ? 'up' : 'down';
        deltaText = `${diff > 0 ? '+' : ''}${diff.toFixed(2)} บ.`;
      } else {
        deltaText = 'คงที่';
      }
    }
    return { ...item, deltaText, deltaDir };
  });

  if (mpChartMonthlyData.length === 0 && mpChartPriceData.length === 0) {
    if (mobCard) mobCard.style.display = 'none';
    if (deskGrid) deskGrid.style.display = 'none';
    return;
  }

  mpChartActiveIncIdx = Math.max(0, mpChartMonthlyData.length - 1);
  mpChartActivePrcIdx = Math.max(0, mpChartPriceData.length - 1);

  if (mobCard) mobCard.style.display = '';
  if (deskGrid) deskGrid.style.display = '';

  paintMemberIncomeCharts();
  paintMemberPriceCharts();
  switchMemberChartTab(mpChartActiveMobTab);
}

function paintMemberIncomeCharts() {
  const data = mpChartMonthlyData;
  const mobWrap = document.getElementById('mp-mob-bar-chart');
  const deskWrap = document.getElementById('mp-desk-bar-chart');
  if (!data || data.length === 0) {
    if (mobWrap) mobWrap.innerHTML = '<div class="mp-chart-empty">ยังไม่มีข้อมูลรายเดือน</div>';
    if (deskWrap) deskWrap.innerHTML = '<div class="mp-chart-empty">ยังไม่มีข้อมูลรายเดือน</div>';
    const setT = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setT('mp-mob-inc-label', 'รายได้รายเดือน');
    setT('mp-mob-inc-val', '0.00');
    setT('mp-mob-inc-sub', '-');
    setT('mp-desk-inc-val', '0.00');
    setT('mp-desk-inc-sub', '-');
    ['mp-mob-inc-delta', 'mp-desk-inc-delta'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'none'; el.textContent = ''; }
    });
    return;
  }

  const maxVal = Math.max(...data.map(d => (Number.isFinite(d.totalPrice) ? d.totalPrice : 0)), 1);
  const colsStyle = `grid-template-columns: repeat(${data.length}, minmax(0, 1fr));`;
  const barsHtml = data.map((d, i) => {
    const safePrice = Number.isFinite(d.totalPrice) ? d.totalPrice : 0;
    const hPct = safePrice <= 0 ? 0 : Math.max(8, Math.round((safePrice / maxVal) * 100));
    const isAct = i === mpChartActiveIncIdx;
    return `
      <button type="button" class="mp-bar-col ${isAct ? 'active' : ''}" onclick="selectMemberIncomeBar(${i})">
        <span class="mp-bar-val tnum">${formatShortCompactBaht(safePrice)}</span>
        <span class="mp-bar-track"><span class="mp-bar-fill" style="height:${hPct}%;"></span></span>
        <span class="mp-bar-lbl">${escapeHTML(d.shortMonth)}</span>
      </button>
    `;
  }).join('');

  if (mobWrap) { mobWrap.setAttribute('style', colsStyle); mobWrap.innerHTML = barsHtml; }
  if (deskWrap) { deskWrap.setAttribute('style', colsStyle); deskWrap.innerHTML = barsHtml; }

  const cur = data[mpChartActiveIncIdx] || data[data.length - 1];
  const mobLbl = document.getElementById('mp-mob-inc-label');
  const mobVal = document.getElementById('mp-mob-inc-val');
  const mobSub = document.getElementById('mp-mob-inc-sub');
  const mobDel = document.getElementById('mp-mob-inc-delta');
  if (mobLbl) mobLbl.textContent = `รายได้เดือน ${cur.fullLabel}`;
  if (mobVal) mobVal.textContent = formatNumber(cur.totalPrice);
  if (mobSub) mobSub.textContent = `${formatNumber(cur.totalWeight)} กก. · ขาย ${cur.count} ครั้ง`;
  if (mobDel) {
    if (cur.deltaText) {
      mobDel.style.display = 'inline-flex';
      mobDel.textContent = cur.deltaText;
      mobDel.className = `mp-delta-pill tnum is-${cur.deltaDir}`;
    } else {
      mobDel.style.display = 'none';
    }
  }

  const deskVal = document.getElementById('mp-desk-inc-val');
  const deskSub = document.getElementById('mp-desk-inc-sub');
  const deskDel = document.getElementById('mp-desk-inc-delta');
  if (deskVal) deskVal.textContent = formatNumber(cur.totalPrice);
  if (deskSub) deskSub.textContent = `· ${cur.fullLabel} (${formatNumber(cur.totalWeight)} กก.)`;
  if (deskDel) {
    if (cur.deltaText) {
      deskDel.style.display = 'inline-flex';
      deskDel.textContent = cur.deltaText;
      deskDel.className = `mp-delta-pill tnum is-${cur.deltaDir}`;
    } else {
      deskDel.style.display = 'none';
    }
  }
}

function renderMemberPriceSvg(svgEl, W, H, data, activeIdx) {
  if (!svgEl) return;
  if (!data || data.length === 0) {
    svgEl.innerHTML = '';
    return;
  }
  const padL = 24, padR = 24, padT = 22, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const rawMin = Math.min(...data.map(d => d.price));
  const rawMax = Math.max(...data.map(d => d.price));
  const span = rawMax - rawMin;
  const minP = span < 0.2 ? rawMin - 1 : rawMin - span * 0.2;
  const maxP = span < 0.2 ? rawMax + 1 : rawMax + span * 0.2;

  const pts = data.map((d, i) => {
    const x = data.length === 1 ? W / 2 : padL + (i / (data.length - 1)) * plotW;
    const y = padT + (1 - (d.price - minP) / Math.max(0.01, maxP - minP)) * plotH;
    return { ...d, x, y, i };
  });

  const gradId = `${svgEl.id}-grad`;
  const gridYs = [padT, padT + plotH * 0.5, padT + plotH];
  let pathHtml = '';
  if (pts.length >= 2) {
    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(H - padB).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(H - padB).toFixed(1)} Z`;
    pathHtml = `
      <path d="${areaD}" fill="url(#${gradId})"/>
      <path d="${lineD}" fill="none" stroke="var(--mp-price-line, #0369A1)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  }

  let html = `
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0284C7" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#0284C7" stop-opacity="0.01"/>
      </linearGradient>
    </defs>
    ${gridYs.map(y => `<line x1="${padL - 8}" y1="${y}" x2="${W - padR + 8}" y2="${y}" stroke="var(--border, #E2E8F0)" stroke-dasharray="3 3" stroke-width="1"/>`).join('')}
    ${pathHtml}
  `;

  pts.forEach(p => {
    const isAct = p.i === activeIdx;
    html += `
      <g onclick="selectMemberPricePoint(${p.i})" style="cursor:pointer;">
        <circle cx="${p.x}" cy="${p.y}" r="14" fill="transparent"/>
        <text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-size="${isAct ? '10.5' : '9.5'}" font-weight="${isAct ? '700' : '600'}" fill="${isAct ? 'var(--mp-price-line, #0369A1)' : 'var(--text-muted, #64748B)'}" font-family="Inter, sans-serif">${p.price.toFixed(2)}</text>
        <circle cx="${p.x}" cy="${p.y}" r="${isAct ? 5 : 3.5}" fill="${isAct ? 'var(--mp-price-line, #0369A1)' : 'var(--bg-card, #FFFFFF)'}" stroke="var(--mp-price-line, #0369A1)" stroke-width="2"/>
        <text x="${p.x}" y="${H - 5}" text-anchor="middle" font-size="9.5" font-weight="${isAct ? '700' : '500'}" fill="${isAct ? 'var(--text-primary, #0F172A)' : 'var(--text-muted, #64748B)'}" font-family="'IBM Plex Sans Thai', sans-serif">${escapeHTML(p.axisLabel)}</text>
      </g>
    `;
  });

  svgEl.innerHTML = html;
}

function paintMemberPriceCharts() {
  const data = mpChartPriceData;
  const mobSvg = document.getElementById('mp-mob-price-svg');
  const deskSvg = document.getElementById('mp-desk-price-svg');
  const setT = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  if (!data || data.length === 0) {
    if (mobSvg) mobSvg.innerHTML = '<text x="165" y="62" text-anchor="middle" font-size="11" fill="var(--text-muted, #64748B)">ยังไม่มีข้อมูลราคายางย้อนหลัง</text>';
    if (deskSvg) deskSvg.innerHTML = '<text x="215" y="58" text-anchor="middle" font-size="11" fill="var(--text-muted, #64748B)">ยังไม่มีข้อมูลราคายางย้อนหลัง</text>';
    setT('mp-mob-prc-label', 'แนวโน้มราคายางสุทธิ');
    setT('mp-mob-prc-val', '0.00');
    setT('mp-mob-prc-sub', '-');
    setT('mp-mob-prc-max', '-');
    setT('mp-mob-prc-avg', '-');
    setT('mp-mob-prc-min', '-');
    setT('mp-desk-prc-val', '0.00');
    setT('mp-desk-prc-sub', '-');
    setT('mp-desk-prc-max', '-');
    setT('mp-desk-prc-avg', '-');
    setT('mp-desk-prc-min', '-');
    ['mp-mob-prc-delta', 'mp-desk-prc-delta'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'none'; el.textContent = ''; }
    });
    return;
  }

  renderMemberPriceSvg(mobSvg, 330, 116, data, mpChartActivePrcIdx);
  renderMemberPriceSvg(deskSvg, 430, 108, data, mpChartActivePrcIdx);

  const prices = data.map(d => d.price);
  const maxP = Math.max(...prices);
  const minP = Math.min(...prices);
  const avgP = prices.reduce((s, v) => s + v, 0) / prices.length;
  const cur = data[mpChartActivePrcIdx] || data[data.length - 1];
  setT('mp-mob-prc-label', `${cur.typeLabel} · ${cur.roundTitle}`);
  setT('mp-mob-prc-val', cur.price.toFixed(2));
  setT('mp-mob-prc-sub', cur.buyer && cur.buyer !== '-' ? `ผู้ประมูล: ${cur.buyer}` : 'ราคาสุทธิหลังหักค่าบริหารจัดการ');
  setT('mp-mob-prc-max', `${maxP.toFixed(2)} ฿`);
  setT('mp-mob-prc-avg', `${avgP.toFixed(2)} ฿`);
  setT('mp-mob-prc-min', `${minP.toFixed(2)} ฿`);

  setT('mp-desk-prc-val', cur.price.toFixed(2));
  setT('mp-desk-prc-sub', `· ${cur.roundTitle}${cur.buyer && cur.buyer !== '-' ? ` (${cur.buyer})` : ''}`);
  setT('mp-desk-prc-max', `${maxP.toFixed(2)} ฿`);
  setT('mp-desk-prc-avg', `${avgP.toFixed(2)} ฿`);
  setT('mp-desk-prc-min', `${minP.toFixed(2)} ฿`);

  ['mp-mob-prc-delta', 'mp-desk-prc-delta'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (cur.deltaText) {
      el.style.display = 'inline-flex';
      el.textContent = cur.deltaText;
      el.className = `mp-delta-pill tnum is-${cur.deltaDir}`;
    } else {
      el.style.display = 'none';
    }
  });
}

function selectMemberIncomeBar(idx) {
  if (idx < 0 || idx >= mpChartMonthlyData.length) return;
  mpChartActiveIncIdx = idx;
  paintMemberIncomeCharts();
}

function selectMemberPricePoint(idx) {
  if (idx < 0 || idx >= mpChartPriceData.length) return;
  mpChartActivePrcIdx = idx;
  paintMemberPriceCharts();
}

function switchMemberChartTab(tab) {
  mpChartActiveMobTab = tab === 'price' ? 'price' : 'income';
  const btnInc = document.getElementById('mp-mob-seg-income');
  const btnPrc = document.getElementById('mp-mob-seg-price');
  const paneInc = document.getElementById('mp-mob-chart-pane-income');
  const panePrc = document.getElementById('mp-mob-chart-pane-price');
  if (btnInc) btnInc.classList.toggle('active', mpChartActiveMobTab === 'income');
  if (btnPrc) btnPrc.classList.toggle('active', mpChartActiveMobTab === 'price');
  if (paneInc) paneInc.style.display = mpChartActiveMobTab === 'income' ? '' : 'none';
  if (panePrc) panePrc.style.display = mpChartActiveMobTab === 'price' ? '' : 'none';
}

window.renderMemberPortalCharts = renderMemberPortalCharts;
window.selectMemberIncomeBar = selectMemberIncomeBar;
window.selectMemberPricePoint = selectMemberPricePoint;
window.switchMemberChartTab = switchMemberChartTab;

function scrollToMemberHistory() {
  const target = document.getElementById('mp-sales-history-card') || document.getElementById('mp-mobile-cards') || document.getElementById('mp-history-table-body');
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
window.scrollToMemberHistory = scrollToMemberHistory;

function showReceiptFromMemberPortal(txId) {
  const tx = currentMemberPortalTxList.find(t => String(t.id) === String(txId));
  if (tx) {
    showReceipt(tx, 'member-portal');
  }
}

// ========== MEMBER PORTAL PROFILE EDIT & BANK APPROVAL SYSTEM ==========

// 1. Edit Phone (Low Risk - Instant Self-Service)
function openMemberEditPhoneModal() {
  if (!currentMemberUser) return;
  const modal = document.getElementById('mp-edit-phone-modal');
  const input = document.getElementById('mp-new-phone');
  if (input) input.value = currentMemberUser.phone || '';
  if (modal) modal.classList.add('show');
}

function closeMemberEditPhoneModal() {
  const modal = document.getElementById('mp-edit-phone-modal');
  if (modal) modal.classList.remove('show');
}

async function saveMemberPhone() {
  if (typeof checkLicenseWriteAllowed === 'function' && !checkLicenseWriteAllowed()) return;
  if (!currentMemberUser || !currentMemberUser.code) return;
  const input = document.getElementById('mp-new-phone');
  const newPhone = input ? input.value.trim() : '';

  if (!newPhone) {
    showToast('กรุณากรอกเบอร์โทรศัพท์', 'error');
    return;
  }

  showLoading();
  try {
    const code = currentMemberUser.code;
    const codeNorm = normalizeMemberCodeStr(code);
    const escCode = window.escapePostgrestVal ? window.escapePostgrestVal(code) : code;
    const escNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;
    const isDesktop = isDesktopApp();
    const isOnline = Boolean(sb && !isAppOffline());

    if (!isDesktop && !isOnline) {
      showToast('ไม่สามารถอัปเดตเบอร์โทรขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต', 'error');
      hideLoading();
      return;
    }

    let cloudUpdated = false;
    if (isOnline) {
      const { error } = await sb.from('members')
        .update({ phone: newPhone })
        .or(`code.eq.${escCode},code.eq.${escNorm}`);
      if (error) {
        if (!isDesktop) throw error;
        console.warn('[saveMemberPhone] Cloud update failed, will queue:', error);
      } else {
        cloudUpdated = true;
      }
    }

    if (isDesktop) {
      await window.desktopDB.run('UPDATE members SET phone = ? WHERE code = ? OR code = ?', [newPhone, code, codeNorm]);
      if (!cloudUpdated) {
        const localRows = await window.desktopDB.query('SELECT id FROM members WHERE code = ? OR code = ? LIMIT 1', [code, codeNorm]);
        const localId = localRows && localRows[0] ? localRows[0].id : null;
        await window.desktopDB.insert('sync_queue', {
          table_name: 'members',
          action: 'UPDATE',
          row_data: JSON.stringify({ code: codeNorm || code, phone: newPhone }),
          local_id: localId
        });
      }
    }

    // Update in session state
    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('members');
    currentMemberUser.phone = newPhone;
    sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser));

    const phoneNoEl = document.getElementById('mp-phone-no');
    if (phoneNoEl) phoneNoEl.textContent = newPhone;
    const mobPhoneEl = document.getElementById('mp-mob-phone');
    if (mobPhoneEl) mobPhoneEl.textContent = newPhone;

    closeMemberEditPhoneModal();
    showToast(cloudUpdated ? 'อัปเดตเบอร์โทรศัพท์เรียบร้อยแล้ว!' : 'บันทึกเบอร์โทรในเครื่องแล้ว (จะซิงค์ขึ้นเซิร์ฟเวอร์อัตโนมัติเมื่อออนไลน์)');
  } catch (err) {
    showToast('อัปเดตเบอร์โทรไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

// 2. Request Bank Account Change (High Risk - Requires Admin Approval)
function openMemberRequestBankModal() {
  if (!currentMemberUser) return;
  const modal = document.getElementById('mp-request-bank-modal');
  const input = document.getElementById('mp-new-account-no');
  if (input) input.value = '';
  if (modal) modal.classList.add('show');
}

function closeMemberRequestBankModal() {
  const modal = document.getElementById('mp-request-bank-modal');
  if (modal) modal.classList.remove('show');
}

async function submitBankChangeRequest() {
  if (typeof checkLicenseWriteAllowed === 'function' && !checkLicenseWriteAllowed()) return;
  if (!currentMemberUser || !currentMemberUser.code) return;

  const bankName = document.getElementById('mp-bank-name')?.value || 'ธกส.';
  const newAccNo = document.getElementById('mp-new-account-no')?.value.trim();

  if (!newAccNo) {
    showToast('กรุณากรอกเลขที่บัญชีธนาคารใหม่', 'error');
    return;
  }

  showLoading();
  try {
    const code = currentMemberUser.code;
    const isDesktop = isDesktopApp();
    const isOnline = Boolean(sb && !isAppOffline());

    if (!isDesktop && !isOnline) {
      throw new Error('ไม่สามารถส่งคำขอเปลี่ยนเลขบัญชีขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    const reqPayload = {
      member_code: code,
      member_name: currentMemberUser.name,
      old_account_no: currentMemberUser.account_no || 'ยังไม่ได้ระบุ',
      new_account_no: newAccNo,
      bank_name: bankName,
      status: 'pending',
      created_at: new Date().toISOString()
    };

    let data = null;
    let cloudSaved = false;
    if (isOnline) {
      let res = await sb.from('account_update_requests').insert(reqPayload).select().single();
      if (res.error && (res.error.message.includes('relation') || res.error.message.includes('table'))) {
        // Fallback: local storage cache if table missing in Supabase
        const reqsKey = 'bank_reqs_cache_v1';
        let existingReqs = [];
        try { existingReqs = JSON.parse(localStorage.getItem(reqsKey) || '[]'); } catch (e) {}
        const fallbackReq = { id: 'req_' + Date.now(), ...reqPayload };
        existingReqs.unshift(fallbackReq);
        localStorage.setItem(reqsKey, JSON.stringify(existingReqs));
        data = fallbackReq;
      } else if (res.error) {
        if (!isDesktop) throw res.error;
        console.warn('[submitBankChangeRequest] Cloud insert failed, will queue:', res.error);
      } else {
        data = res.data;
        cloudSaved = true;
      }
    }

    if (isDesktop) {
      const localIns = await window.desktopDB.insert('account_update_requests', {
        ...reqPayload,
        supabase_id: data && data.id ? String(data.id) : ''
      });
      if (!cloudSaved && localIns && localIns.id) {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'account_update_requests',
          action: 'INSERT',
          row_data: JSON.stringify(reqPayload),
          local_id: localIns.id
        });
      }
    }

    closeMemberRequestBankModal();
    showToast(cloudSaved ? 'ส่งคำขอแก้ไขเลขที่บัญชีแล้ว! แอดมินจะทำการตรวจสอบและอนุมัติในระบบ' : 'บันทึกคำขอในเครื่องแล้ว (จะส่งขึ้นเซิร์ฟเวอร์อัตโนมัติเมื่อออนไลน์)');
    await fetchMemberBankRequestStatus();
  } catch (err) {
    showToast('ส่งคำขอไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

async function fetchMemberBankRequestStatus() {
  if (!currentMemberUser || !currentMemberUser.code) return;

  const statusBox = document.getElementById('mp-bank-request-status-box');
  if (!statusBox) return;

  const code = currentMemberUser.code;
  const codeNorm = normalizeMemberCodeStr(code);
  const escCode = window.escapePostgrestVal ? window.escapePostgrestVal(code) : code;
  const escNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;

  try {
    let latestReq = null;
    if (sb && !isAppOffline()) {
      const { data: reqs, error } = await sb.from('account_update_requests')
        .select('*')
        .or(`member_code.eq.${escCode},member_code.eq.${escNorm}`)
        .order('created_at', { ascending: false })
        .limit(1);

      if (!error && reqs && reqs.length > 0) {
        latestReq = reqs[0];
      }
    }
    if (!latestReq && isDesktopApp()) {
      try {
        const localSql = await window.desktopDB.query(
          'SELECT * FROM account_update_requests WHERE member_code = ? OR member_code = ? ORDER BY created_at DESC LIMIT 1',
          [code, codeNorm]
        );
        if (localSql && localSql.length > 0) latestReq = localSql[0];
      } catch (e) {}
    }
    if (!latestReq) {
      // Fallback check localStorage
      try {
        const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
        latestReq = localReqs.find(r => r.member_code === code || r.member_code === codeNorm);
      } catch (e) {}
    }

    if (latestReq) {
      statusBox.style.display = 'block';
      if (latestReq.status === 'pending') {
        statusBox.innerHTML = `
          <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.4); padding: 8px 12px; border-radius: var(--radius-md); font-size: 0.82rem; color: #f59e0b; display: flex; align-items: center; gap: 8px;">
            <span><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#F59E0B" stroke="none"/></svg></span>
            <div>
              <strong>อยู่ระหว่างรอแอดมินตรวจสอบคำขอเปลี่ยนเลขบัญชี:</strong><br>
              ${escapeHTML(latestReq.bank_name)} เลขบัญชี: <span style="font-family:monospace; font-weight:bold;">${escapeHTML(latestReq.new_account_no)}</span>
            </div>
          </div>
        `;
      } else if (latestReq.status === 'approved') {
        if (latestReq.new_account_no && currentMemberUser && currentMemberUser.account_no !== latestReq.new_account_no) {
          currentMemberUser.account_no = latestReq.new_account_no;
          try { sessionStorage.setItem('rb_member_user', JSON.stringify(currentMemberUser)); } catch (e) {}
          const accEl = document.getElementById('mp-account-no');
          if (accEl) accEl.textContent = latestReq.new_account_no;
          const mobAccEl = document.getElementById('mp-mob-account');
          if (mobAccEl) mobAccEl.textContent = latestReq.new_account_no;
        }
        statusBox.innerHTML = `
          <div style="background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.4); padding: 8px 12px; border-radius: var(--radius-md); font-size: 0.82rem; color: #10b981; display: flex; align-items: center; gap: 8px;">
            <span><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></span>
            <div><strong>อนุมัติการเปลี่ยนเลขบัญชีเรียบร้อยแล้ว</strong></div>
          </div>
        `;
      } else if (latestReq.status === 'rejected') {
        statusBox.innerHTML = `
          <div style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.4); padding: 8px 12px; border-radius: var(--radius-md); font-size: 0.82rem; color: #ef4444; display: flex; align-items: center; gap: 8px;">
            <span><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg></span>
            <div>
              <strong>คำขอเปลี่ยนเลขบัญชีถูกปฏิเสธ:</strong> ${escapeHTML(latestReq.rejection_note || 'ข้อมูลไม่ถูกต้อง')}
            </div>
          </div>
        `;
      }
    } else {
      statusBox.style.display = 'none';
    }
    const mobStatusBox = document.getElementById('mp-mob-bank-status');
    if (mobStatusBox) {
      mobStatusBox.style.display = statusBox.style.display;
      mobStatusBox.innerHTML = statusBox.innerHTML;
    }
  } catch (e) {
    statusBox.style.display = 'none';
    const mobStatusBox = document.getElementById('mp-mob-bank-status');
    if (mobStatusBox) mobStatusBox.style.display = 'none';
  }
}

// 3. Admin Bank Account Change Requests Approval Workflow
let currentAdminBankFilter = 'pending';

async function fetchAdminPendingBankRequestsCount() {
  const badgeEl = document.getElementById('admin-pending-bank-count');
  if (!badgeEl) return;

  try {
    if (sb && !isAppOffline()) {
      const { count, error } = await sb.from('account_update_requests')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending');

      if (!error) {
        badgeEl.textContent = count || 0;
        return;
      }
    }
    if (isDesktopApp()) {
      try {
        const rows = await window.desktopDB.query("SELECT COUNT(*) as cnt FROM account_update_requests WHERE status = 'pending'");
        badgeEl.textContent = (rows && rows[0] ? rows[0].cnt : 0) || 0;
        return;
      } catch (e) {}
    }
    const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
    const pendingCount = localReqs.filter(r => r.status === 'pending').length;
    badgeEl.textContent = pendingCount;
  } catch (e) {
    badgeEl.textContent = '0';
  }
}

let lastRenderedAdminBankRequests = [];

function openAdminBankRequestsModal() {
  if (currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถอนุมัติคำขอเปลี่ยนเลขบัญชีได้', 'error');
    return;
  }
  const modal = document.getElementById('admin-bank-requests-modal');
  if (modal) modal.classList.add('show');
  setAdminBankRequestFilter('pending');
}

function closeAdminBankRequestsModal() {
  const modal = document.getElementById('admin-bank-requests-modal');
  if (modal) modal.classList.remove('show');
}

function setAdminBankRequestFilter(filter) {
  currentAdminBankFilter = filter;
  ['pending', 'approved', 'rejected'].forEach(f => {
    const btn = document.getElementById('abr-filter-' + f);
    if (btn) {
      if (f === filter) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });
  renderAdminBankRequests();
}

async function renderAdminBankRequests() {
  if (window.currentUser?.role !== 'admin') return;
  const tbody = document.getElementById('admin-bank-requests-tbody');
  const emptyState = document.getElementById('admin-bank-requests-empty');
  if (!tbody) return;

  showLoading();
  try {
    let requests = [];
    let loadedFromCloud = false;
    if (sb && !isAppOffline()) {
      const { data: sbReqs, error } = await sb.from('account_update_requests')
        .select('*')
        .eq('status', currentAdminBankFilter)
        .order('created_at', { ascending: false });

      if (!error) {
        requests = (sbReqs || []).map(r => ({ ...r, _source: 'cloud' }));
        loadedFromCloud = true;
      }
    }
    if (!loadedFromCloud && isDesktopApp()) {
      try {
        const localSqlReqs = await window.desktopDB.query(
          'SELECT * FROM account_update_requests WHERE status = ? ORDER BY created_at DESC',
          [currentAdminBankFilter]
        ) || [];
        requests = localSqlReqs.map(r => ({ ...r, _source: 'sqlite' }));
      } catch (e) {}
    }
    if (!loadedFromCloud && requests.length === 0) {
      const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
      requests = localReqs.filter(r => r.status === currentAdminBankFilter).map(r => ({ ...r, _source: 'cache' }));
    }
    lastRenderedAdminBankRequests = requests;

    if (requests.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
      if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'none';
    } else {
      if (emptyState) emptyState.style.display = 'none';
      if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'block';

      tbody.innerHTML = requests.map(r => `
        <tr>
          <td>${formatDateTime(r.created_at)}</td>
          <td>
            <span class="badge badge-green">${escapeHTML(r.member_code)}</span>
            <strong>${escapeHTML(r.member_name)}</strong>
          </td>
          <td>${escapeHTML(r.bank_name)}</td>
          <td style="font-family:monospace; color:var(--text-muted);">${escapeHTML(r.old_account_no || '-')}</td>
          <td style="font-family:monospace; font-weight:bold; color:var(--gold);">${escapeHTML(r.new_account_no)}</td>
          <td>
            ${r.status === 'pending' ? '<span class="badge badge-warning"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#F59E0B" stroke="none"/></svg> รออนุมัติ</span>' :
              r.status === 'approved' ? '<span class="badge badge-green"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg> อนุมัติแล้ว</span>' :
              '<span class="badge badge-danger"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg> ปฏิเสธแล้ว</span>'}
          </td>
          <td>
            ${r.status === 'pending' ? `
              <button class="btn btn-primary btn-sm" onclick="approveBankChangeRequest('${r.id}')"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg> อนุมัติ</button>
              <button class="btn btn-danger btn-sm" onclick="rejectBankChangeRequest('${r.id}')" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg> ปฏิเสธ</button>
            ` : `
              <small style="color:var(--text-muted);">${r.reviewed_by_name ? 'โดย ' + escapeHTML(r.reviewed_by_name) : '-'}</small>
            `}
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    showToast('โหลดรายการคำขอไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

async function approveBankChangeRequest(reqId) {
  if (currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถอนุมัติคำขอเปลี่ยนเลขบัญชีได้', 'error');
    return;
  }
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  showLoading();
  try {
    const isDesktop = isDesktopApp();
    const isOnline = Boolean(sb && !isAppOffline());
    if (!isDesktop && !isOnline) {
      throw new Error('ไม่สามารถอนุมัติคำขอขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    const clickedRow = (lastRenderedAdminBankRequests || []).find(r => String(r.id) === String(reqId)) || null;
    const reqSource = clickedRow?._source || (isOnline ? 'cloud' : (isDesktop ? 'sqlite' : 'cache'));

    let targetReq = clickedRow ? { ...clickedRow } : null;
    let localRowId = null;
    let cloudTargetId = null;

    if (reqSource === 'sqlite' && isDesktop) {
      const localSql = await window.desktopDB.query('SELECT * FROM account_update_requests WHERE id = ? LIMIT 1', [reqId]);
      if (localSql && localSql.length > 0) {
        targetReq = localSql[0];
        localRowId = localSql[0].id;
        if (localSql[0].supabase_id) cloudTargetId = String(localSql[0].supabase_id);
      }
    } else if (reqSource === 'cloud') {
      cloudTargetId = String(reqId);
      if (isOnline && !targetReq) {
        const { data: sbReq } = await sb.from('account_update_requests').select('*').eq('id', reqId).maybeSingle();
        if (sbReq) targetReq = sbReq;
      }
      if (isDesktop) {
        const localMatch = await window.desktopDB.query('SELECT * FROM account_update_requests WHERE supabase_id = ? LIMIT 1', [cloudTargetId]);
        if (localMatch && localMatch.length > 0) {
          localRowId = localMatch[0].id;
          if (!targetReq) targetReq = localMatch[0];
        }
      }
    } else if (!targetReq) {
      const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
      targetReq = localReqs.find(r => String(r.id) === String(reqId));
      if (targetReq && targetReq.supabase_id) cloudTargetId = String(targetReq.supabase_id);
    }

    if (!targetReq) throw new Error('ไม่พบข้อมูลคำขอ');

    const memberCode = targetReq.member_code;
    const codeNorm = normalizeMemberCodeStr(memberCode);
    const escMemberCode = window.escapePostgrestVal ? window.escapePostgrestVal(memberCode) : memberCode;
    const escCodeNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;
    const newAccNo = targetReq.new_account_no;
    const adminName = currentUser?.display_name || 'ผู้ดูแลระบบ';
    const reviewedAt = new Date().toISOString();

    // 1. Update member account_no (Cloud + SQLite + offline queue if needed)
    let memCloudOk = false;
    if (isOnline) {
      const { error: memErr } = await sb.from('members')
        .update({ account_no: newAccNo })
        .or(`code.eq.${escMemberCode},code.eq.${escCodeNorm}`);
      if (memErr) {
        if (!isDesktop) throw memErr;
        console.warn('Cloud member account_no update failed, will queue:', memErr);
      } else {
        memCloudOk = true;
      }
    }

    if (isDesktop) {
      try {
        await window.desktopDB.run('UPDATE members SET account_no = ? WHERE code = ? OR code = ?', [newAccNo, memberCode, codeNorm]);
        if (!memCloudOk) {
          const mRows = await window.desktopDB.query('SELECT id, code FROM members WHERE code = ? OR code = ? LIMIT 1', [memberCode, codeNorm]);
          const exactCode = (mRows && mRows[0] && mRows[0].code) || memberCode || codeNorm;
          await window.desktopDB.insert('sync_queue', {
            table_name: 'members',
            action: 'UPDATE',
            row_data: JSON.stringify({ code: exactCode, account_no: newAccNo }),
            local_id: mRows && mRows[0] ? mRows[0].id : null
          });
        }
      } catch (e) { console.warn('SQLite member account_no update failed:', e); }
    }

    // 2. Update request status to 'approved' (Cloud + SQLite + offline queue if needed)
    let reqCloudOk = false;
    if (isOnline && cloudTargetId) {
      const { error: reqErr } = await sb.from('account_update_requests')
        .update({
          status: 'approved',
          reviewed_at: reviewedAt,
          reviewed_by_name: adminName
        })
        .eq('id', cloudTargetId);
      if (reqErr) {
        if (!isDesktop) throw reqErr;
        console.warn('Cloud account_update_requests approve failed, will queue:', reqErr);
      } else {
        reqCloudOk = true;
      }
    }

    if (isDesktop) {
      try {
        if (localRowId !== null) {
          await window.desktopDB.run(
            'UPDATE account_update_requests SET status = ?, reviewed_at = ?, reviewed_by_name = ? WHERE id = ?',
            ['approved', reviewedAt, adminName, localRowId]
          );
        }
        if (!reqCloudOk) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'account_update_requests',
            action: 'UPDATE',
            row_data: JSON.stringify({
              supabase_id: cloudTargetId || '',
              status: 'approved',
              reviewed_at: reviewedAt,
              reviewed_by_name: adminName
            }),
            local_id: localRowId
          });
        }
      } catch (e) { console.warn('SQLite account_update_requests approve failed:', e); }
    }

    if (!reqCloudOk) {
      // Local storage fallback update
      const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
      const item = localReqs.find(r => String(r.id) === String(reqId));
      if (item) {
        item.status = 'approved';
        item.reviewed_at = reviewedAt;
        item.reviewed_by_name = adminName;
        localStorage.setItem('bank_reqs_cache_v1', JSON.stringify(localReqs));
      }
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('members');
    showToast(`อนุมัติการเปลี่ยนเลขบัญชีของ ${targetReq.member_name} (${newAccNo}) เรียบร้อยแล้ว!`);
    await renderAdminBankRequests();
    await fetchAdminPendingBankRequestsCount();
    if (typeof renderMembers === 'function') await renderMembers();
  } catch (err) {
    showToast('อนุมัติไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

async function rejectBankChangeRequest(reqId) {
  if (currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถปฏิเสธคำขอเปลี่ยนเลขบัญชีได้', 'error');
    return;
  }
  // ใช้ HTML Modal แทน window.prompt() ซึ่งถูกบล็อกใน Electron
  const modal = document.getElementById('confirm-modal');
  const msg = document.getElementById('confirm-message');
  const btn = document.getElementById('confirm-action-btn');

  if (!modal || !msg || !btn) return;

  msg.innerHTML = `
    <div style="text-align:left;">
      <div style="font-weight:700; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
        ${window.uiIcon('alert', 'lucide-sm')} ปฏิเสธคำขอเปลี่ยนเลขบัญชี
      </div>
      <label class="form-label" for="confirm-reject-bank-note" style="display:block; margin-bottom:6px; font-size:0.85rem;">เหตุผลการปฏิเสธ (ไม่บังคับ):</label>
      <input type="text" id="confirm-reject-bank-note" class="form-input" value="ข้อมูลเลขบัญชีไม่ถูกต้อง" placeholder="ระบุเหตุผลการปฏิเสธ..." style="width:100%;">
    </div>
  `;

  btn.onclick = async () => {
    const noteEl = document.getElementById('confirm-reject-bank-note');
    const note = noteEl ? noteEl.value.trim() : 'ข้อมูลไม่ถูกต้อง';
    closeConfirmModal();
    await executeRejectBankChangeRequest(reqId, note);
  };
  modal.classList.add('show');
  setTimeout(() => {
    const noteEl = document.getElementById('confirm-reject-bank-note');
    if (noteEl) { noteEl.focus(); noteEl.select(); }
  }, 100);
}

async function executeRejectBankChangeRequest(reqId, note) {
  if (currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถปฏิเสธคำขอเปลี่ยนเลขบัญชีได้', 'error');
    return;
  }
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  showLoading();
  try {
    const isDesktop = isDesktopApp();
    const isOnline = Boolean(sb && !isAppOffline());
    if (!isDesktop && !isOnline) {
      throw new Error('ไม่สามารถปฏิเสธคำขอขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    const adminName = currentUser?.display_name || 'ผู้ดูแลระบบ';
    const reviewedAt = new Date().toISOString();
    const clickedRow = (lastRenderedAdminBankRequests || []).find(r => String(r.id) === String(reqId)) || null;
    const reqSource = clickedRow?._source || (isOnline ? 'cloud' : (isDesktop ? 'sqlite' : 'cache'));

    let reqCloudOk = false;
    let targetSupaId = null;
    let localRowId = null;

    if (reqSource === 'sqlite' && isDesktop) {
      try {
        const localRow = await window.desktopDB.query('SELECT id, supabase_id FROM account_update_requests WHERE id = ? LIMIT 1', [reqId]);
        if (localRow && localRow[0]) {
          localRowId = localRow[0].id;
          if (localRow[0].supabase_id) targetSupaId = String(localRow[0].supabase_id);
        }
      } catch (e) {}
    } else if (reqSource === 'cloud') {
      targetSupaId = String(reqId);
      if (isDesktop) {
        try {
          const localRow = await window.desktopDB.query('SELECT id, supabase_id FROM account_update_requests WHERE supabase_id = ? LIMIT 1', [targetSupaId]);
          if (localRow && localRow[0]) localRowId = localRow[0].id;
        } catch (e) {}
      }
    } else if (clickedRow && clickedRow.supabase_id) {
      targetSupaId = String(clickedRow.supabase_id);
    }

    if (isOnline && targetSupaId) {
      const { error } = await sb.from('account_update_requests')
        .update({
          status: 'rejected',
          rejection_note: note || 'ข้อมูลไม่ถูกต้อง',
          reviewed_at: reviewedAt,
          reviewed_by_name: adminName
        })
        .eq('id', targetSupaId);
      if (error) {
        if (!isDesktop) throw error;
        console.warn('Cloud account_update_requests reject failed, will queue:', error);
      } else {
        reqCloudOk = true;
      }
    }

    if (isDesktop) {
      try {
        if (localRowId !== null) {
          await window.desktopDB.run(
            'UPDATE account_update_requests SET status = ?, rejection_note = ?, reviewed_at = ?, reviewed_by_name = ? WHERE id = ?',
            ['rejected', note || 'ข้อมูลไม่ถูกต้อง', reviewedAt, adminName, localRowId]
          );
        }
        if (!reqCloudOk) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'account_update_requests',
            action: 'UPDATE',
            row_data: JSON.stringify({
              supabase_id: targetSupaId || '',
              status: 'rejected',
              rejection_note: note || 'ข้อมูลไม่ถูกต้อง',
              reviewed_at: reviewedAt,
              reviewed_by_name: adminName
            }),
            local_id: localRowId
          });
        }
      } catch (e) {}
    }

    if (!reqCloudOk) {
      // Local storage fallback
      const localReqs = JSON.parse(localStorage.getItem('bank_reqs_cache_v1') || '[]');
      const item = localReqs.find(r => String(r.id) === String(reqId));
      if (item) {
        item.status = 'rejected';
        item.rejection_note = note || 'ข้อมูลไม่ถูกต้อง';
        item.reviewed_at = reviewedAt;
        item.reviewed_by_name = adminName;
        localStorage.setItem('bank_reqs_cache_v1', JSON.stringify(localReqs));
      }
    }

    showToast('ปฏิเสธคำขอเปลี่ยนเลขบัญชีเรียบร้อยแล้ว');
    await renderAdminBankRequests();
    await fetchAdminPendingBankRequestsCount();
  } catch (err) {
    showToast('ปฏิเสธไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

// ========== MEMBER PASSWORD CHANGE & ADMIN RESET (MOVED TO js/auth.js) ==========
// getStoredMemberPassword, setStoredMemberPassword, openMemberChangePasswordModal,
// closeMemberChangePasswordModal, saveMemberNewPassword, openAdminResetMemberPasswordModal,
// closeAdminResetMemberPasswordModal, confirmAdminResetMemberPassword are now in js/auth.js

// ========== REALTIME SUBSCRIPTIONS & AUTO RECONNECT ==========
let realtimeChannel = null;

function cleanupRealtimeSubscriptions() {
  if (sb && realtimeChannel) {
    try {
      sb.removeChannel(realtimeChannel);
    } catch (e) {
      console.warn('Realtime channel remove error:', e);
    }
    realtimeChannel = null;
  }
}

function initRealtimeSubscriptions() {
  if (!sb) return;
  if (realtimeChannel) {
    cleanupRealtimeSubscriptions();
  }

  const badgeEl = document.getElementById('realtime-status-badge');

  let historyFilterTimeout = null;
  function debounceHistoryFilter() {
    if (historyFilterTimeout) clearTimeout(historyFilterTimeout);
    historyFilterTimeout = setTimeout(() => {
      if (currentSection === 'history' && !window.isSyncingData && typeof filterHistory === 'function') {
        filterHistory(true);
      }
    }, 400);
  }

  let dashboardRefreshTimeout = null;
  let pendingDashboardNewTx = null;
  function debounceDashboardRefresh(newTx = null) {
    if (newTx) pendingDashboardNewTx = newTx;
    if (dashboardRefreshTimeout) clearTimeout(dashboardRefreshTimeout);
    dashboardRefreshTimeout = setTimeout(() => {
      const txToFlash = pendingDashboardNewTx;
      pendingDashboardNewTx = null;
      if (currentSection === 'dashboard' && !window.isSyncingData && typeof renderDashboard === 'function') {
        renderDashboard(false, txToFlash);
      }
    }, 450);
  }

  let membersRefreshTimeout = null;
  function debounceMembersRefresh() {
    if (membersRefreshTimeout) clearTimeout(membersRefreshTimeout);
    membersRefreshTimeout = setTimeout(() => {
      if (!window.isSyncingData) {
        if (currentSection === 'members' && typeof renderMembers === 'function') {
          const curQ = document.getElementById('member-search')?.value || '';
          renderMembers(curQ);
        }
        if (currentSection === 'dashboard') {
          debounceDashboardRefresh();
        }
      }
    }, 450);
  }

  let deleteToastTimeout = null;
  let pendingDeleteToastCount = 0;
  function debounceTxDeleteToast() {
    pendingDeleteToastCount++;
    if (deleteToastTimeout) clearTimeout(deleteToastTimeout);
    deleteToastTimeout = setTimeout(() => {
      const cnt = pendingDeleteToastCount;
      pendingDeleteToastCount = 0;
      if (!window.isSyncingData && cnt > 0) {
        showToast(cnt > 1 ? `มีการลบรายการรับซื้อในระบบ (${cnt} รายการ)` : 'มีการลบรายการรับซื้อในระบบ', 'info');
      }
    }, 500);
  }

  realtimeChannel = sb.channel('dashboard-realtime-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'transactions' },
      async (payload) => {
        console.log('Realtime transaction change detected:', payload);
        if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
        if (payload.eventType === 'INSERT') {
          const t = payload.new;
          let isNewLocally = true;
          if (isDesktopApp()) {
            try {
              // Resolve mapped local round_id first so matching & inserting both use accurate round scope
              let mappedRoundId = t.round_id;
              if (t.round_id) {
                const r = await window.desktopDB.query(
                  'SELECT id FROM purchase_rounds WHERE supabase_id = ? OR id = ? LIMIT 1',
                  [String(t.round_id), String(t.round_id)]
                );
                if (r && r.length > 0) mappedRoundId = r[0].id;
              }

              // 1. Check if transaction with this supabase_id already exists in SQLite
              let existing = await window.desktopDB.query(
                'SELECT id, synced, supabase_id FROM transactions WHERE supabase_id = ? LIMIT 1',
                [String(t.id)]
              );

              // 2. If not found by supabase_id, match unsynced local transaction by member_code + round_id + timestamp (or sync_queue orig_date)
              //    so edited-weight bills NEVER fail to match and re-insert as a duplicate!
              if (!existing || existing.length === 0) {
                const txDatePrefix = t.date ? String(t.date).slice(0, 19) : '';
                const txTimeMs = t.date ? new Date(t.date).getTime() : NaN;
                const localUnsynced = (mappedRoundId === null || mappedRoundId === undefined || mappedRoundId === '')
                  ? (await window.desktopDB.query(
                      'SELECT id, synced, supabase_id, date, final_weight FROM transactions WHERE (supabase_id IS NULL OR supabase_id = "") AND member_code = ? AND (round_id IS NULL OR round_id = "")',
                      [t.member_code]
                    ) || [])
                  : (await window.desktopDB.query(
                      'SELECT id, synced, supabase_id, date, final_weight FROM transactions WHERE (supabase_id IS NULL OR supabase_id = "") AND member_code = ? AND (round_id = ? OR round_id = ?)',
                      [t.member_code, mappedRoundId, String(t.round_id || '')]
                    ) || []);

                let matchedLocal = null;
                if (txDatePrefix && localUnsynced.length > 0) {
                  matchedLocal = localUnsynced.find(row => {
                    if (!row.date) return false;
                    if (String(row.date).slice(0, 19) === txDatePrefix) return true;
                    const rMs = new Date(row.date).getTime();
                    return !isNaN(txTimeMs) && !isNaN(rMs) && Math.abs(rMs - txTimeMs) <= 10000;
                  });
                }

                // Check sync_queue orig_date in case local date/weight was edited while waiting to sync
                if (!matchedLocal && txDatePrefix && localUnsynced.length > 0) {
                  try {
                    const qRows = await window.desktopDB.query(
                      "SELECT local_id, row_data FROM sync_queue WHERE table_name = 'transactions' AND action IN ('INSERT', 'UPDATE')"
                    ) || [];
                    for (const qr of qRows) {
                      try {
                        const rd = JSON.parse(qr.row_data || '{}');
                        const qDate = String(rd.orig_date || rd.date || '').slice(0, 19);
                        const qCode = rd.orig_member_code || rd.member_code;
                        if (qDate === txDatePrefix && String(qCode) === String(t.member_code)) {
                          const found = localUnsynced.find(row => String(row.id) === String(qr.local_id));
                          if (found) { matchedLocal = found; break; }
                        }
                      } catch (pe) {}
                    }
                  } catch (qe) {}
                }

                // Final fallback ONLY for legacy rows missing timestamps (NEVER match distinct timed bills by weight alone!)
                if (!matchedLocal && localUnsynced.length > 0) {
                  const targetWt = Number(t.final_weight || t.net_weight || 0);
                  matchedLocal = localUnsynced.find(row => {
                    if (Math.abs(Number(row.final_weight || 0) - targetWt) >= 0.01) return false;
                    if (!row.date || isNaN(txTimeMs)) return true;
                    const rMs = new Date(row.date).getTime();
                    return !isNaN(rMs) && Math.abs(rMs - txTimeMs) <= 5000;
                  });
                }

                if (matchedLocal) {
                  existing = [matchedLocal];
                  // Check if there is a pending local UPDATE waiting to upload; preserve synced=0 if so
                  const pendingUpd = await window.desktopDB.query(
                    "SELECT id FROM sync_queue WHERE table_name = 'transactions' AND action = 'UPDATE' AND local_id = ? LIMIT 1",
                    [matchedLocal.id]
                  );
                  const hasPendingUpdate = pendingUpd && pendingUpd.length > 0;
                  await window.desktopDB.run(
                    'UPDATE transactions SET supabase_id = ?, synced = ? WHERE id = ?',
                    [String(t.id), hasPendingUpdate ? 0 : 1, matchedLocal.id]
                  );
                  // Clear any pending INSERT queue entry for this local_id so SyncEngine never re-inserts a duplicate!
                  await window.desktopDB.run(
                    "DELETE FROM sync_queue WHERE table_name = 'transactions' AND action = 'INSERT' AND local_id = ?",
                    [matchedLocal.id]
                  );
                  isNewLocally = false;
                }
              } else {
                isNewLocally = false;
              }

              if (!existing || existing.length === 0) {
                const normTrips = typeof t.trips === 'string' ? t.trips : JSON.stringify(t.trips || []);
                const localTx = {
                  round_id: mappedRoundId || null,
                  member_code: t.member_code || '',
                  member_name: t.member_name || '',
                  member_account_no: t.member_account_no || '',
                  rubber_type: t.rubber_type || 'cup',
                  gross_weight: t.gross_weight || 0,
                  cart_weight: t.cart_weight || 0,
                  net_weight: t.net_weight || 0,
                  deduction_percent: t.deduction_percent || 0,
                  final_weight: t.final_weight || t.net_weight || 0,
                  auction_price: t.auction_price || 0,
                  yard_fee: t.yard_fee !== undefined && t.yard_fee !== null ? t.yard_fee : 0.50,
                  price_per_kg: t.price_per_kg || 0,
                  total_price: t.total_price || 0,
                  trip_count: t.trip_count || 1,
                  trips: normTrips,
                  trips_detail: typeof t.trips_detail === 'string' ? t.trips_detail : normTrips,
                  truck_number: t.truck_number || '',
                  trailer_type: t.trailer_type || 'head',
                  sequence_no: t.sequence_no || 0,
                  created_by_name: t.created_by_name || '',
                  created_by_display_name: t.created_by_display_name || t.created_by_name || '',
                  confirmed_by_display_name: t.confirmed_by_display_name || '',
                  auction_buyer: t.auction_buyer || t.buyer_name || '',
                  date: t.date || t.created_at || new Date().toISOString(),
                  created_at: t.created_at || t.date || new Date().toISOString(),
                  supabase_id: String(t.id),
                  synced: 1
                };
                await window.desktopDB.insert('transactions', localTx);
              }
            } catch (e) {
              console.warn('Realtime SQLite insert error (duplicate prevented):', e);
            }
          }
          if (!window.isSyncingData && isNewLocally) {
            const weightStr = formatNumber(t.final_weight || t.net_weight);
            const amountStr = formatNumber(t.total_price);
            showToast(`มีรายการใหม่! รหัส ${t.member_code} (${t.member_name}) — ${weightStr} กก. [${amountStr} ฿]`, 'info');
          }
        } else if (payload.eventType === 'UPDATE' && payload.new) {
          const t = payload.new;
          if (isDesktopApp() && t.id) {
            try {
              const existing = await window.desktopDB.query(
                'SELECT id, synced, auction_buyer, buyer_name FROM transactions WHERE supabase_id = ? LIMIT 1',
                [String(t.id)]
              );
              if (existing && existing.length > 0) {
                const localId = existing[0].id;
                const inQueue = await window.desktopDB.query(
                  "SELECT id FROM sync_queue WHERE table_name = 'transactions' AND local_id = ? LIMIT 1",
                  [localId]
                );
                // Only apply remote update if this machine has no pending unsynced edit for this bill
                if (existing[0].synced !== 0 && (!inQueue || inQueue.length === 0)) {
                  let mappedRoundId = t.round_id;
                  if (t.round_id) {
                    const r = await window.desktopDB.query(
                      'SELECT id FROM purchase_rounds WHERE supabase_id = ? OR id = ? LIMIT 1',
                      [String(t.round_id), String(t.round_id)]
                    );
                    if (r && r.length > 0) mappedRoundId = r[0].id;
                  }
                  const normalizedTrips = typeof t.trips === 'string' ? t.trips : JSON.stringify(t.trips || []);
                  const resolvedYardFee = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : 0.50;
                  const preservedBuyer = String(t.auction_buyer || t.buyer_name || existing[0].auction_buyer || existing[0].buyer_name || '').trim();
                  await window.desktopDB.update('transactions', {
                    round_id: mappedRoundId,
                    member_code: t.member_code,
                    member_name: t.member_name,
                    member_account_no: t.member_account_no || '',
                    rubber_type: t.rubber_type || 'cup',
                    gross_weight: t.gross_weight || 0,
                    cart_weight: t.cart_weight || 0,
                    net_weight: t.net_weight || 0,
                    deduction_percent: t.deduction_percent || 0,
                    final_weight: t.final_weight || 0,
                    auction_price: t.auction_price || 0,
                    yard_fee: resolvedYardFee,
                    price_per_kg: t.price_per_kg || 0,
                    total_price: t.total_price || 0,
                    trip_count: t.trip_count || 1,
                    trips: normalizedTrips,
                    trips_detail: normalizedTrips,
                    truck_number: t.truck_number || '',
                    trailer_type: t.trailer_type || '',
                    confirmed_by_display_name: t.confirmed_by_display_name || '',
                    buyer_name: preservedBuyer,
                    auction_buyer: preservedBuyer,
                    synced: 1
                  }, { id: localId });
                }
              }
            } catch (updErr) {
              console.warn('Realtime SQLite update error:', updErr);
            }
          }
        } else if (payload.eventType === 'DELETE') {
          if (isDesktopApp() && payload.old && payload.old.id) {
            try {
              await window.desktopDB.delete('transactions', { supabase_id: payload.old.id });
            } catch (e) {}
          }
          if (!window.isSyncingData) {
            debounceTxDeleteToast();
          }
        }

        // Live update dashboard metrics silently without screen flicker (only when not syncing, debounced for bulk safety)
        if (!window.isSyncingData) {
          if (currentSection === 'dashboard') {
            debounceDashboardRefresh(payload.eventType === 'INSERT' ? payload.new : null);
          }
          if (currentSection === 'history') {
            debounceHistoryFilter();
          }
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'members' },
      async (payload) => {
        if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('members');
        if (isDesktopApp() && payload) {
          try {
            const pendingMem = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'members' LIMIT 1");
            if (!pendingMem || pendingMem.length === 0) {
              if (payload.eventType === 'DELETE' && payload.old && payload.old.code) {
                await window.desktopDB.delete('members', { code: payload.old.code });
              } else if (payload.new && payload.new.code) {
                const cm = payload.new;
                const existing = await window.desktopDB.select('members', ['id'], { code: cm.code });
                if (existing && existing.length > 0) {
                  const updateFields = {
                    name: cm.name,
                    phone: cm.phone || '',
                    account_no: cm.account_no || '',
                    created_at: cm.created_at || new Date().toISOString()
                  };
                  if (Object.prototype.hasOwnProperty.call(cm, 'password')) {
                    updateFields.password = cm.password || '';
                  }
                  if (Object.prototype.hasOwnProperty.call(cm, 'share_count') && cm.share_count !== null && cm.share_count !== undefined) {
                    updateFields.share_count = Number(cm.share_count);
                  }
                  await window.desktopDB.update('members', updateFields, { code: cm.code });
                } else {
                  await window.desktopDB.insert('members', {
                    code: cm.code,
                    name: cm.name,
                    phone: cm.phone || '',
                    account_no: cm.account_no || '',
                    password: cm.password || '',
                    share_count: (Object.prototype.hasOwnProperty.call(cm, 'share_count') && cm.share_count !== null && cm.share_count !== undefined) ? Number(cm.share_count) : 5,
                    created_at: cm.created_at || new Date().toISOString()
                  });
                }
              }
            }
          } catch (mRtErr) {
            console.warn('Realtime members SQLite sync error:', mRtErr);
          }
        }
        debounceMembersRefresh();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'purchase_rounds' },
      async (payload) => {
        if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache(['rounds', 'transactions']);
        let syncedLocally = false;
        if (isDesktopApp() && payload) {
          try {
            const pendingRound = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'purchase_rounds' LIMIT 1");
            if (!pendingRound || pendingRound.length === 0) {
              if (payload.eventType === 'DELETE' && payload.old && payload.old.id) {
                await window.desktopDB.run('DELETE FROM purchase_rounds WHERE supabase_id = ?', [String(payload.old.id)]);
                syncedLocally = true;
              } else if (payload.new && payload.new.id) {
                const cr = payload.new;
                const existing = await window.desktopDB.query(
                  "SELECT id, season_id FROM purchase_rounds WHERE supabase_id = ? OR ((supabase_id IS NULL OR supabase_id = '') AND title = ? AND title != '')",
                  [String(cr.id), cr.title || '']
                );
                let mappedSeasonId = (existing && existing[0] && existing[0].season_id) ? existing[0].season_id : 1;
                if (cr.season_id) {
                  try {
                    const sRow = await window.desktopDB.query('SELECT id FROM seasons WHERE supabase_id = ? OR id = ? LIMIT 1', [String(cr.season_id), cr.season_id]);
                    if (sRow && sRow[0]) mappedSeasonId = sRow[0].id;
                    else if (/^\d+$/.test(String(cr.season_id))) mappedSeasonId = Number(cr.season_id);
                  } catch (se) {}
                }
                if (existing && existing.length > 0) {
                  await window.desktopDB.update('purchase_rounds', {
                    title: cr.title || '',
                    status: cr.status,
                    start_date: cr.start_date,
                    closed_at: cr.closed_at || cr.end_date || null,
                    end_date: cr.closed_at || cr.end_date || null,
                    closed_by_name: cr.closed_by_name || '',
                    season_id: mappedSeasonId,
                    supabase_id: String(cr.id)
                  }, { id: existing[0].id });
                } else {
                  await window.desktopDB.insert('purchase_rounds', {
                    title: cr.title || '',
                    status: cr.status || 'open',
                    start_date: cr.start_date || new Date().toISOString(),
                    closed_at: cr.closed_at || cr.end_date || null,
                    end_date: cr.closed_at || cr.end_date || null,
                    closed_by_name: cr.closed_by_name || '',
                    season_id: mappedSeasonId,
                    supabase_id: String(cr.id)
                  });
                }
                if (cr.status === 'open') {
                  await window.desktopDB.run(
                    "UPDATE purchase_rounds SET status = 'closed' WHERE status = 'open' AND (supabase_id IS NULL OR supabase_id != ?)",
                    [String(cr.id)]
                  );
                }
                syncedLocally = true;
              }
            }
          } catch (rRtErr) {
            console.warn('Realtime purchase_rounds SQLite sync error:', rRtErr);
          }
        }
        await loadCurrentRound(!syncedLocally);
        if (currentSection === 'dashboard') renderDashboard(false);
        if (currentSection === 'rounds') renderRounds();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_users' },
      async (payload) => {
        if (isDesktopApp() && payload) {
          try {
            const pendingUsers = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'app_users' LIMIT 1");
            if (!pendingUsers || pendingUsers.length === 0) {
              if (payload.eventType === 'DELETE' && payload.old && payload.old.username) {
                await window.desktopDB.run('DELETE FROM app_users WHERE LOWER(username) = LOWER(?)', [payload.old.username]);
              } else if (payload.new && payload.new.username) {
                const u = payload.new;
                const existing = await window.desktopDB.query('SELECT id FROM app_users WHERE LOWER(username) = LOWER(?)', [u.username]);
                if (existing && existing.length > 0) {
                  await window.desktopDB.update('app_users', {
                    display_name: u.display_name || '',
                    position: u.position || '',
                    role: u.role || 'user',
                    password: u.password
                  }, { id: existing[0].id });
                } else {
                  await window.desktopDB.insert('app_users', {
                    username: u.username,
                    password: u.password,
                    display_name: u.display_name || '',
                    position: u.position || '',
                    role: u.role || 'user'
                  });
                }
              }
            }
          } catch (uRtErr) {
            console.warn('Realtime app_users SQLite sync error:', uRtErr);
          }
        }
        if (currentSection === 'users' && typeof renderUsers === 'function') renderUsers();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settings' },
      async (payload) => {
        console.log('Realtime settings change detected:', payload);
        if (isDesktopApp() && payload && payload.new) {
          try {
            const pendingSet = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'settings' LIMIT 1");
            if (!pendingSet || pendingSet.length === 0) {
              const WHITELIST = [
                'plantation_name', 'plantation_address', 'plantation_logo',
                'auction_buyer', 'price_cup', 'price_overnight', 'price_sheet', 'price_latex',
                'yard_fee', 'owner_fee', 'committee_fee', 'worker_fee', 'fund_fee',
                'default_cart_weight', 'deduction_percent', 'dual_station_mode',
                'show_payer_name', 'theme_mode', 'license_config'
              ];
              const upd = {};
              for (const k of WHITELIST) {
                if (Object.prototype.hasOwnProperty.call(payload.new, k) && payload.new[k] !== undefined) {
                  upd[k] = payload.new[k];
                }
              }
              if (Object.keys(upd).length > 0) {
                await window.desktopDB.update('settings', upd, { id: 1 });
              }
            }
          } catch (e) {
            console.warn('Realtime settings SQLite write error:', e);
          }
        }
        await loadSettings();
        renderSettings();
        if (currentSection === 'members' && typeof renderMemberSharesTable === 'function') {
          const sharesPane = document.getElementById('members-pane-shares');
          if (sharesPane && sharesPane.classList.contains('active')) {
            renderMemberSharesTable(document.getElementById('member-shares-search')?.value || '');
          }
        }
        if (payload.eventType === 'UPDATE') {
          showToast('มีการอัปเดตตั้งค่าลานยาง/ชื่อผู้ประมูลจากเครื่องอื่นแล้ว!', 'info');
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'store_products' },
      async (payload) => {
        console.log('Realtime store_products change detected:', payload);
        const p = payload.new;
        if (payload.eventType === 'INSERT' && p) {
          if (isDesktopApp()) {
            try {
              const pNameTrim = (p.name || '').trim().toLowerCase();
              const existing = await window.desktopDB.query(
                'SELECT id FROM store_products WHERE supabase_id = ? OR TRIM(LOWER(name)) = ? LIMIT 1',
                [String(p.id), pNameTrim]
              );
              if (!existing || existing.length === 0) {
                await window.desktopDB.insert('store_products', {
                  name: p.name,
                  unit: p.unit || 'ชิ้น',
                  cost_price: p.cost_price || 0,
                  price: p.price || 0,
                  stock_quantity: p.stock_quantity || 0,
                  is_active: p.is_active ? 1 : 0,
                  synced: 1,
                  supabase_id: String(p.id)
                });
              } else {
                const qCheck = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'store_products' AND local_id = ? LIMIT 1", [existing[0].id]);
                if (!qCheck || qCheck.length === 0) {
                  await window.desktopDB.run(
                    'UPDATE store_products SET name = ?, unit = ?, cost_price = ?, price = ?, stock_quantity = ?, is_active = ?, supabase_id = ? WHERE id = ?',
                    [p.name, p.unit || 'ชิ้น', p.cost_price || 0, p.price || 0, p.stock_quantity || 0, p.is_active ? 1 : 0, String(p.id), existing[0].id]
                  );
                }
              }
            } catch (e) {
              console.warn('Realtime store_products SQLite insert error:', e);
            }
          }
          const storeEnabled = typeof isFeatureEnabled === 'function' ? isFeatureEnabled('store_pos') : true;
          if (storeEnabled && !window._isSubmittingPosSale) {
            if (typeof renderStoreProducts === 'function') await renderStoreProducts(true);
            const invQ = document.getElementById('store-search-input')?.value || '';
            if (invQ.trim() && typeof filterStoreProducts === 'function') filterStoreProducts(invQ);
            const posQ = document.getElementById('pos-product-search')?.value || '';
            if (posQ.trim() && typeof filterPosProducts === 'function') filterPosProducts(posQ);
            else if (typeof renderPosProducts === 'function') renderPosProducts();
          }
          if (storeEnabled) {
            showToast(`มีสินค้าใหม่เพิ่มจากเครื่องอื่น: ${p.name}!`, 'info');
          }
        } else if (payload.eventType === 'UPDATE' && p) {
          if (isDesktopApp()) {
            try {
              const pNameTrim = (p.name || '').trim().toLowerCase();
              const targetRows = await window.desktopDB.query(
                'SELECT id FROM store_products WHERE supabase_id = ? OR TRIM(LOWER(name)) = ? LIMIT 1',
                [String(p.id), pNameTrim]
              );
              if (targetRows && targetRows.length > 0) {
                const qCheck = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'store_products' AND local_id = ? LIMIT 1", [targetRows[0].id]);
                if (!qCheck || qCheck.length === 0) {
                  await window.desktopDB.run(
                    'UPDATE store_products SET name = ?, unit = ?, cost_price = ?, price = ?, stock_quantity = ?, is_active = ?, supabase_id = ? WHERE id = ?',
                    [p.name, p.unit || 'ชิ้น', p.cost_price || 0, p.price || 0, p.stock_quantity || 0, p.is_active ? 1 : 0, String(p.id), targetRows[0].id]
                  );
                }
              }
            } catch (e) {
              console.warn('Realtime store_products SQLite update error:', e);
            }
          }
          if (!window._isSubmittingPosSale) {
            if (typeof renderStoreProducts === 'function') await renderStoreProducts(true);
            const invQ = document.getElementById('store-search-input')?.value || '';
            if (invQ.trim() && typeof filterStoreProducts === 'function') filterStoreProducts(invQ);
            const posQ = document.getElementById('pos-product-search')?.value || '';
            if (posQ.trim() && typeof filterPosProducts === 'function') filterPosProducts(posQ);
            else if (typeof renderPosProducts === 'function') renderPosProducts();
          }
        } else if (payload.eventType === 'DELETE') {
          const oldP = payload.old;
          if (isDesktopApp() && oldP && oldP.id) {
            try {
              await window.desktopDB.run('DELETE FROM store_products WHERE supabase_id = ?', [String(oldP.id)]);
            } catch (e) {}
          }
          if (!window._isSubmittingPosSale) {
            if (typeof renderStoreProducts === 'function') await renderStoreProducts(true);
            const invQ = document.getElementById('store-search-input')?.value || '';
            if (invQ.trim() && typeof filterStoreProducts === 'function') filterStoreProducts(invQ);
            const posQ = document.getElementById('pos-product-search')?.value || '';
            if (posQ.trim() && typeof filterPosProducts === 'function') filterPosProducts(posQ);
            else if (typeof renderPosProducts === 'function') renderPosProducts();
          }
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'account_update_requests' },
      async (payload) => {
        console.log('Realtime account_update_requests change detected:', payload);
        if (isDesktopApp() && payload && payload.eventType === 'DELETE' && payload.old && payload.old.id) {
          try {
            const exDel = await window.desktopDB.query('SELECT id FROM account_update_requests WHERE supabase_id = ? LIMIT 1', [String(payload.old.id)]);
            if (exDel && exDel.length > 0) {
              const pendingDel = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'account_update_requests' AND local_id = ? LIMIT 1", [exDel[0].id]);
              if (!pendingDel || pendingDel.length === 0) {
                await window.desktopDB.run('DELETE FROM account_update_requests WHERE id = ?', [exDel[0].id]);
              }
            }
          } catch (e) {}
        } else if (isDesktopApp() && payload && payload.new && payload.new.id) {
          try {
            const req = payload.new;
            const ex = await window.desktopDB.query('SELECT id FROM account_update_requests WHERE supabase_id = ? LIMIT 1', [String(req.id)]);
            const rowObj = {
              member_code: req.member_code || '',
              member_name: req.member_name || '',
              bank_name: req.bank_name || '',
              old_account_no: req.old_account_no || '',
              new_account_no: req.new_account_no || '',
              status: req.status || 'pending',
              rejection_note: req.rejection_note || '',
              reviewed_at: req.reviewed_at || '',
              reviewed_by_name: req.reviewed_by_name || '',
              created_at: req.created_at || new Date().toISOString(),
              synced: 1,
              supabase_id: String(req.id)
            };
            if (ex && ex.length > 0) {
              const pendingReq = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'account_update_requests' AND local_id = ? LIMIT 1", [ex[0].id]);
              if (!pendingReq || pendingReq.length === 0) {
                await window.desktopDB.update('account_update_requests', rowObj, { id: ex[0].id });
              }
            } else {
              await window.desktopDB.insert('account_update_requests', rowObj);
            }
          } catch (e) {}
        }
        await fetchAdminPendingBankRequestsCount();
        const bankModal = document.getElementById('admin-bank-requests-modal');
        if (bankModal && bankModal.classList.contains('show')) {
          await renderAdminBankRequests();
        }
        if (window.currentMemberUser) {
          await fetchMemberBankRequestStatus();
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'store_transactions' },
      async (payload) => {
        console.log('Realtime store_transactions change detected:', payload);
        const st = payload.new;
        if (payload.eventType === 'INSERT' && st) {
          if (isDesktopApp()) {
            try {
              // Skip if this cloud bill is pending local DELETE
              const pendingDel = await window.desktopDB.query(
                "SELECT row_data FROM sync_queue WHERE table_name = 'store_transactions' AND action = 'DELETE'"
              ) || [];
              const isQueuedDel = pendingDel.some(r => {
                try {
                  const o = JSON.parse(r.row_data || '{}');
                  return String(o.supabase_id || '') === String(st.id) || String(o.id || '') === String(st.id);
                } catch (e) { return false; }
              });
              if (!isQueuedDel) {
                let existing = await window.desktopDB.query(
                  'SELECT id FROM store_transactions WHERE supabase_id = ? LIMIT 1',
                  [String(st.id)]
                );
                if ((!existing || existing.length === 0) && st.receipt_no) {
                  existing = await window.desktopDB.query(
                    "SELECT id FROM store_transactions WHERE (supabase_id IS NULL OR supabase_id = '') AND receipt_no = ? AND ABS(total_amount - ?) < 0.01 AND customer_name = ? LIMIT 1",
                    [st.receipt_no, Number(st.total_amount || 0), st.customer_name || '']
                  );
                }
                if (!existing || existing.length === 0) {
                  const itemsStr = typeof st.items === 'string' ? st.items : JSON.stringify(st.items || []);
                  await window.desktopDB.insert('store_transactions', {
                    receipt_no: st.receipt_no || '',
                    member_code: st.member_code || '',
                    customer_name: st.customer_name || '',
                    total_amount: st.total_amount || 0,
                    cash_received: st.cash_received || 0,
                    change_amount: st.change_amount || 0,
                    items: itemsStr,
                    payment_method: st.payment_method || 'cash',
                    created_by_name: st.created_by_name || '',
                    created_at: st.created_at || new Date().toISOString(),
                    synced: 1,
                    supabase_id: String(st.id)
                  });
                }
              }
            } catch (e) {
              console.warn('Realtime store_transactions SQLite insert error:', e);
            }
          }
          const storeEnabled = typeof isFeatureEnabled === 'function' ? isFeatureEnabled('store_pos') : true;
          if (storeEnabled && currentSection === 'store-inventory' && typeof renderStoreSalesHistory === 'function') await renderStoreSalesHistory(true);
          if (storeEnabled) {
            showToast(`มีบิลขายสินค้าใหม่จากเครื่องอื่น: ${st.receipt_no || ''} (${formatNumber(st.total_amount)} ฿)`, 'info');
          }
        } else if (payload.eventType === 'DELETE') {
          const oldSt = payload.old;
          if (isDesktopApp() && oldSt && oldSt.id) {
            try {
              await window.desktopDB.run('DELETE FROM store_transactions WHERE supabase_id = ?', [String(oldSt.id)]);
            } catch (e) {}
          }
          if (currentSection === 'store-inventory' && typeof renderStoreSalesHistory === 'function') await renderStoreSalesHistory(true);
        }
      }
    )
    .subscribe((status) => {
      if (badgeEl) {
        if (status === 'SUBSCRIBED') {
          badgeEl.className = 'realtime-status-badge';
          badgeEl.innerHTML = `<span class="live-dot"></span> <span class="live-text">Realtime เชื่อมต่อแล้ว</span>`;
          badgeEl.title = 'ระบบเชื่อมต่อ Realtime เรียบร้อยแล้ว ข้อมูลจะอัปเดตอัตโนมัติ';
        } else if (status === 'CHANNEL_ERROR' || status === 'CLOSED') {
          badgeEl.className = 'realtime-status-badge connecting';
          badgeEl.innerHTML = `<span class="live-dot yellow"></span> <span class="live-text">Realtime กำลังเชื่อมต่อใหม่...</span>`;
          badgeEl.title = 'กำลังพยายามเชื่อมต่อระบบ Realtime ใหม่อีกครั้ง';
        }
      }
    });

  window.removeEventListener('online', handleNetworkReconnect);
  window.removeEventListener('offline', handleNetworkOffline);
  window.addEventListener('online', handleNetworkReconnect);
  window.addEventListener('offline', handleNetworkOffline);
}

function handleNetworkOffline() {
  const badgeEl = document.getElementById('realtime-status-badge');
  if (badgeEl) {
    badgeEl.className = 'realtime-status-badge offline';
    badgeEl.innerHTML = `<span class="live-dot red"></span> <span class="live-text">ไม่มีสัญญาณอินเทอร์เน็ต</span>`;
    badgeEl.title = 'ขาดการเชื่อมต่ออินเทอร์เน็ต ระบบจะเชื่อมต่อใหม่อัตโนมัติเมื่ออินเทอร์เน็ตกลับมา';
  }
}

async function handleNetworkReconnect() {
  showToast('เชื่อมต่ออินเทอร์เน็ตอีกครั้ง กำลังซิงค์ข้อมูลล่าสุด...', 'info');
  if (isDesktopApp() && typeof syncOfflineData === 'function') {
    await syncOfflineData();
  } else if (currentSection === 'dashboard') {
    await renderDashboard(false);
  }

  if (realtimeChannel) {
    try { sb.removeChannel(realtimeChannel); } catch (e) { /* ignore */ }
    realtimeChannel = null;
  }
  initRealtimeSubscriptions();
}

function updateUserSidebarUI() {
  if (!currentUser) return;

  const avatarEl = document.getElementById('sidebar-user-avatar');
  const nameEl = document.getElementById('sidebar-user-name');
  const roleEl = document.getElementById('sidebar-user-role');
  const navUsersLink = document.getElementById('nav-users');

  if (avatarEl) avatarEl.textContent = (currentUser.display_name || '?').charAt(0).toUpperCase();
  if (nameEl) nameEl.textContent = currentUser.display_name || currentUser.username;
  
  const isAdmin = currentUser.role === 'admin';
  if (roleEl) {
    roleEl.textContent = isAdmin ? 'แอดมิน (Admin)' : 'พนักงาน (User)';
    roleEl.className = isAdmin ? 'badge badge-admin' : 'badge badge-user';
  }

  // Only Admin can see and access User Management & Bank Approval button
  if (navUsersLink) {
    navUsersLink.style.display = isAdmin ? 'flex' : 'none';
  }
  const bankReqBtn = document.getElementById('btn-admin-bank-requests');
  if (bankReqBtn) {
    bankReqBtn.style.display = isAdmin ? 'inline-flex' : 'none';
  }
  if (typeof renderLicenseStatusUI === 'function') {
    renderLicenseStatusUI();
  }
  if (typeof window.applyUserIconPack === 'function') {
    window.applyUserIconPack();
  }
}

function applyThemeMode(theme, persistStaffSetting = true) {
  // Normalize legacy themes strictly into 2 clean modes: 'light' (Clean Light Ledger) or 'industrial-dark' (Matte Dark)
  const targetTheme = (theme === 'industrial-dark' || theme === 'dark') ? 'industrial-dark' : 'light';

  if (targetTheme === 'industrial-dark') {
    document.body.setAttribute('data-theme', 'industrial-dark');
    document.documentElement.setAttribute('data-theme', 'industrial-dark');
  } else {
    document.body.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme');
  }

  if (persistStaffSetting) {
    try {
      localStorage.setItem('setting_theme_mode', targetTheme);
    } catch (e) {}
  }

  let metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (!metaThemeColor) {
    metaThemeColor = document.createElement('meta');
    metaThemeColor.name = 'theme-color';
    document.head.appendChild(metaThemeColor);
  }
  metaThemeColor.content = targetTheme === 'industrial-dark' ? '#121316' : '#F3F4F6';

  // Sync radio buttons
  const radioEls = document.querySelectorAll('input[name="setting-theme-mode"]');
  radioEls.forEach(r => {
    r.checked = (r.value === targetTheme);
  });

  // Sync visual card highlights
  const cards = document.querySelectorAll('.theme-card-option');
  cards.forEach(c => {
    c.style.borderColor = 'var(--border)';
    c.style.boxShadow = 'none';
  });
  const activeCard = document.getElementById(`theme-card-${targetTheme}`);
  if (activeCard) {
    activeCard.style.borderColor = 'var(--accent)';
    activeCard.style.boxShadow = '0 0 0 2px var(--accent-light)';
  }

  // Update theme badge
  const badge = document.getElementById('current-theme-badge');
  if (badge) {
    const iconHtml = typeof window.uiIcon === 'function'
      ? window.uiIcon(targetTheme === 'industrial-dark' ? 'moon' : 'sun', 'lucide-sm')
      : '';
    badge.innerHTML = `${iconHtml} ${targetTheme === 'industrial-dark' ? 'โหมดมืด' : 'โหมดสว่าง'}`;
  }
}

async function loadSettings() {
  try {
    let data = null;
    if (isDesktopApp()) {
      const res = await window.desktopDB.select('settings', ['*'], { id: 1 });
      if (res && res.length > 0) data = res[0];
    } else if (sb && navigator.onLine) {
      try {
        const res = await sb.from('settings').select('*').eq('id', 1).single();
        if (!res.error && res.data) data = res.data;
      } catch (e) { /* ignore */ }
    }

    if (data) {
      window._lastSettingsLoadTs = Date.now();
      // Database values are the SINGLE SOURCE OF TRUTH when online
      const rawOvernight = (data.price_overnight !== undefined && data.price_overnight !== null && !isNaN(Number(data.price_overnight)))
        ? Number(data.price_overnight)
        : (localStorage.getItem('setting_price_overnight') !== null && !isNaN(Number(localStorage.getItem('setting_price_overnight')))
            ? Number(localStorage.getItem('setting_price_overnight'))
            : Number(data.price_cup ?? 35));
      const rawYardFee = (data.yard_fee !== undefined && data.yard_fee !== null && !isNaN(Number(data.yard_fee)) && Number(data.yard_fee) >= 0)
        ? Number(data.yard_fee)
        : 0.50;

      cachedSettings = {
        plantation_name: data.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก',
        plantation_address: data.plantation_address || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก',
        auction_buyer: data.auction_buyer || 'เฮียต้อม ยางพารา',
        plantation_logo: data.plantation_logo || '',
        price_cup: Number(data.price_cup ?? 35),
        price_overnight: rawOvernight,
        price_sheet: Number(data.price_sheet ?? 45),
        price_latex: Number(data.price_latex ?? 50),
        yard_fee: rawYardFee,
        default_cart_weight: Number(data.default_cart_weight ?? 5),
        deduction_percent: Number(data.deduction_percent ?? 0),
        show_payer_name: (data.show_payer_name === undefined || data.show_payer_name === null) ? true : Number(data.show_payer_name) !== 0,
        theme_mode: data.theme_mode || localStorage.getItem('setting_theme_mode') || 'original',
        license_config: (data.license_config && String(data.license_config).trim())
          ? String(data.license_config)
          : (localStorage.getItem('setting_license_config') || '')
      };

      // Sync fetched database settings into local cache backup
      try {
        localStorage.setItem('setting_auction_buyer', cachedSettings.auction_buyer);
        localStorage.setItem('setting_plantation_address', cachedSettings.plantation_address);
        localStorage.setItem('setting_yard_fee', String(cachedSettings.yard_fee));
        localStorage.setItem('setting_show_payer_name', String(cachedSettings.show_payer_name));
        localStorage.setItem('setting_theme_mode', cachedSettings.theme_mode);
        if (cachedSettings.license_config) {
          localStorage.setItem('setting_license_config', cachedSettings.license_config);
        }
        if (cachedSettings.price_overnight !== undefined && cachedSettings.price_overnight !== null && !isNaN(cachedSettings.price_overnight)) {
          localStorage.setItem('setting_price_overnight', String(cachedSettings.price_overnight));
        }
        if (cachedSettings.plantation_logo) {
          localStorage.setItem('setting_plantation_logo', cachedSettings.plantation_logo);
        } else {
          localStorage.removeItem('setting_plantation_logo');
        }
      } catch (e) {}
    } else {
      // Offline fallback: read from local backup
      const localShowPayer = localStorage.getItem('setting_show_payer_name');
      const localYardFee = localStorage.getItem('setting_yard_fee');
      const localAddr = localStorage.getItem('setting_plantation_address');
      const localBuyer = localStorage.getItem('setting_auction_buyer');
      const localLogo = localStorage.getItem('setting_plantation_logo');
      const localTheme = localStorage.getItem('setting_theme_mode');

      cachedSettings = {
        plantation_name: 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก',
        plantation_address: localAddr || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก',
        auction_buyer: localBuyer || 'เฮียต้อม ยางพารา',
        plantation_logo: localLogo || '',
        price_cup: 35, price_overnight: Number(localStorage.getItem('setting_price_overnight') || 35), price_sheet: 45, price_latex: 50,
        default_cart_weight: 5, deduction_percent: 0,
        show_payer_name: localShowPayer !== null ? localShowPayer === 'true' : true,
        yard_fee: localYardFee !== null ? parseFloat(localYardFee) : 0.50,
        theme_mode: localTheme || 'original',
        license_config: localStorage.getItem('setting_license_config') || ''
      };
    }

    const memberThemeOverride = (window.currentMemberUser && localStorage.getItem('member_theme_mode')) || null;
    applyThemeMode(memberThemeOverride || cachedSettings.theme_mode, !memberThemeOverride);
    updatePlantationName();
    if (typeof renderLicenseStatusUI === 'function') renderLicenseStatusUI();
    return cachedSettings;
  } catch (err) {
    console.error('Failed to load settings:', err);
    return cachedSettings;
  }
}

let currentCustomLogoBase64 = null;

function updatePlantationLogo() {
  const logoUrl = currentCustomLogoBase64 !== null ? currentCustomLogoBase64 : (cachedSettings?.plantation_logo || localStorage.getItem('setting_plantation_logo'));
  
  const loginLogoEl = document.getElementById('login-logo-icon');
  const sidebarLogoEl = document.getElementById('sidebar-logo-icon');
  const previewLogoEl = document.getElementById('setting-logo-preview');

  if (logoUrl) {
    const imgHtml = `<img src="${logoUrl}" alt="Logo" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;">`;
    if (loginLogoEl) loginLogoEl.innerHTML = imgHtml;
    if (sidebarLogoEl) sidebarLogoEl.innerHTML = imgHtml;
    if (previewLogoEl) previewLogoEl.innerHTML = imgHtml;
  } else {
    const leafSvg = '<svg class="lucide lucide-lg" viewBox="0 0 24 24"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';
    if (loginLogoEl) loginLogoEl.innerHTML = leafSvg;
    if (sidebarLogoEl) sidebarLogoEl.innerHTML = leafSvg;
    if (previewLogoEl) previewLogoEl.innerHTML = leafSvg;
  }
}

function handleLogoFileSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (file.size > 3 * 1024 * 1024) {
    showToast('ขนาดไฟล์รูปภาพใหญ่เกินไป (กรุณาใช้ไฟล์ภาพขนาดไม่เกิน 3MB)', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    currentCustomLogoBase64 = e.target.result;
    updatePlantationLogo();
    showToast('อัปโหลดรูปโลโก้เรียบร้อยแล้ว! (อย่าลืมกดปุ่ม "บันทึกการตั้งค่า" ด้านล่าง)', 'info');
  };
  reader.readAsDataURL(file);
}

async function removeCustomLogo() {
  if (typeof checkLicenseWriteAllowed === 'function' && !checkLicenseWriteAllowed()) return;
  currentCustomLogoBase64 = '';
  localStorage.removeItem('setting_plantation_logo');
  if (cachedSettings) cachedSettings.plantation_logo = '';
  if (isDesktopApp()) {
    try {
      await window.desktopDB.update('settings', { plantation_logo: '' }, { id: 1 });
    } catch (e) {}
  }
  if (sb && !isAppOffline()) {
    try {
      await sb.from('settings').update({ plantation_logo: '' }).eq('id', 1);
    } catch (e) {}
  }
  updatePlantationLogo();
  showToast('คืนค่าโลโก้เป็นแบบเริ่มต้น () เรียบร้อยแล้ว!');
}

function updatePlantationName() {
  const name = cachedSettings?.plantation_name || 'ลานยางพาราชุมชน';
  document.getElementById('sidebar-plantation-name').textContent = name;
  document.getElementById('login-plantation-name').textContent = name;
  updatePlantationLogo();
}

// ========== PURCHASE ROUNDS MANAGEMENT (MOVED TO js/rounds.js) ==========
// loadCurrentRound, updateRoundBanner, openStartRoundModal, closeStartRoundModal,
// saveStartNewRound, confirmCloseRound, closeRound, renderRounds, showRoundReport,
// switchRoundReportView, renderRoundReportContent,
// closeRoundReportModal, exportRoundToExcel, printRoundReport, confirmDeleteRound,
// deleteRound are now in js/rounds.js

// ========== MEMBER SALES HISTORY (MOVED TO js/members.js) ==========
// showMemberSalesHistory, closeMemberSalesModal, onMemberSummaryFormatChange,
// printMemberSalesSummary are now in js/members.js

// ========== NAVIGATION ==========
function navigateTo(section) {
  // Check admin security for users section
  if (section === 'users' && currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถเข้าถึงหน้านี้ได้', 'error');
    return;
  }

  // Check Super Admin Feature Flag for Store POS section
  if (section === 'store-inventory' && typeof isFeatureEnabled === 'function' && !isFeatureEnabled('store_pos')) {
    showToast('โมดูลร้านค้า/เคมีภัณฑ์ ยังไม่เปิดใช้งานในแพ็กเกจนี้', 'info');
    return;
  }

  // ล้างสถานะการแก้ไขบิลค้างไว้เมื่อเปลี่ยนไปหน้าอื่น
  if (currentSection === 'purchase' && section !== 'purchase' && typeof window.resetPurchaseStateOnLeave === 'function') {
    window.resetPurchaseStateOnLeave();
  }

  currentSection = section;
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`section-${section}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
  const link = document.getElementById(`nav-${section}`);
  if (link) link.classList.add('active');

  // Sync Clean Ledger Mobile Top Title & Bottom Tab Bar
  const mobileTitleMap = {
    'dashboard': 'แดชบอร์ด',
    'purchase': 'รับซื้อยาง',
    'rounds': 'รอบส่งมอบยาง',
    'truck-weights': 'น้ำหนักรถพ่วง',
    'history': 'ประวัติธุรกรรม',
    'members': 'สมาชิกสวนยาง',
    'store-inventory': 'ร้านค้า/เคมีภัณฑ์',
    'profile': 'โปรไฟล์ส่วนตัว',
    'users': 'จัดการผู้ใช้งาน',
    'settings': 'ตั้งค่าลานยาง'
  };
  const mobileTitleEl = document.getElementById('mobile-top-title');
  if (mobileTitleEl) mobileTitleEl.textContent = mobileTitleMap[section] || 'ลานยางพาราชุมชน';
  document.querySelectorAll('#mobile-bottom-nav .mobile-tab-item').forEach(b => b.classList.remove('active'));
  const mTab = document.getElementById(`mnav-${section}`) || document.getElementById('mnav-more');
  if (mTab) mTab.classList.add('active');

  // Show full Active Round Banner on mobile ONLY on Dashboard & Rounds to avoid duplicating mobile top bar or accidental close-round taps
  const roundBannerEl = document.getElementById('active-round-banner');
  if (roundBannerEl) {
    roundBannerEl.classList.toggle('mobile-show-round-banner', section === 'dashboard' || section === 'rounds');
  }

  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('show');
  if (window.innerWidth <= 900) window.scrollTo({ top: 0, behavior: 'instant' });

  switch (section) {
    case 'dashboard': renderDashboard(); break;
    case 'members': renderMembers(); break;
    case 'store-inventory': if (typeof initStoreSection === 'function') { initStoreSection(); } else { renderStoreProducts(); } break;
    case 'purchase': initPurchase(); break;
    case 'rounds': renderRounds(); break;
    case 'truck-weights': renderTruckWeights(); break;
    case 'history': renderHistory(); break;
    case 'profile': renderProfile(); break;
    case 'users': renderUsers(); break;
    case 'settings': renderSettings(); break;
  }
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebar-overlay').classList.toggle('show');
}

// ========== FORMATTING HELPERS (MOVED TO js/utils.js) ==========
// formatNumber, formatDate, formatTime, formatDateTime, getRubberTypeBadge are provided by js/utils.js

// ========== DASHBOARD & LEADERBOARD (MOVED TO js/dashboard.js) ==========
// renderDashboard, switchDashboardView, populateDashboardScopeFilter,
// renderDashboardLeaderboard are now in js/dashboard.js

// ========== MEMBERS CRUD (MOVED TO js/members.js) ==========
// renderMembers, searchMembers, openMemberModal, closeMemberModal,
// saveMember, confirmDeleteMember, deleteMember are now in js/members.js

function closeConfirmModal() {
  const modal = document.getElementById('confirm-modal');
  if (modal) modal.classList.remove('show');
  const btn = document.getElementById('confirm-action-btn');
  if (btn) {
    btn.textContent = 'ยืนยัน';
    btn.className = 'btn btn-danger';
    btn.onclick = null;
  }
}

// ========== PURCHASE & RECEIPT MANAGEMENT (MOVED TO js/purchase.js) ==========
// initPurchase, updatePurchaseTruckIndicator, openAddTruckModal, closeAddTruckModal,
// confirmAddTruck, onPurchaseTruckSelect, addTrip, removeTrip, onTripGrossKeydown,
// renderTrips, onTripInput, executeSearchPurchaseMember, searchPurchaseMember,
// handlePurchaseMemberKeydown, updateMemberKeyboardFocus, selectPurchaseMember,
// clearSelectedMember, onRubberTypeChange, calculatePrice, saveTransaction,
// openWeightWarningModal, closeWeightWarningModal, buildReceiptCopyHTML, showReceipt,
// renderReceiptContent, closeReceiptModal, printReceipt are now in js/purchase.js

// ========== TRANSACTION HISTORY, TRUCK WEIGHTS & DELETION (MOVED TO js/history.js) ==========
// renderHistory, filterHistory, toggleSelectAllHistory, deselectAllHistory,
// getSelectedHistoryIds, updateHistoryBatchDeleteUI, confirmDeleteSelectedHistory,
// deleteSelectedHistory, confirmDeleteAllFilteredHistory, deleteAllFilteredHistory,
// renderTruckWeights, showTruckMembersModal, closeTruckMembersModal,
// closeEditTruckDeliveryModal, saveEditTruckDelivery, closeTruckDetailModal,
// printTruckWeightsReport, toggleHistoryOnlyUnassignedTruck, goToHistoryForUnassignedTruck,
// clearHistoryFilter, openQuickAssignTruckModal, closeQuickAssignTruckModal,
// confirmQuickAssignTruck, confirmDeleteTransaction, deleteTransaction are now in js/history.js

// ========== PROFILE MANAGEMENT ==========
function renderProfile() {
  if (!currentUser) return;
  document.getElementById('profile-username').value = currentUser.username;
  document.getElementById('profile-role').value = currentUser.role === 'admin' ? 'แอดมิน (Admin)' : 'ผู้ใช้งานทั่วไป (User)';
  document.getElementById('profile-display-name').value = currentUser.display_name || '';

  document.getElementById('profile-old-password').value = '';
  document.getElementById('profile-new-password').value = '';
  document.getElementById('profile-confirm-password').value = '';
  if (typeof window.renderIconPackPickerUI === 'function') window.renderIconPackPickerUI();
}

// ========== PROFILE & USER MANAGEMENT (MOVED TO js/auth.js) ==========
// saveProfileName, changeMyPassword, renderUsers, openUserModal,
// closeUserModal, saveUser, confirmDeleteUser, deleteUser are now in js/auth.js

// ========== SETTINGS TAB NAVIGATION & SYNC QUEUE ==========
function switchSettingsTab(tabId) {
  const tabs = ['purchase', 'display', 'sync', 'system'];
  tabs.forEach(t => {
    const btn = document.getElementById('tab-btn-' + t);
    const content = document.getElementById('settings-tab-' + t);
    if (btn) {
      if (t === tabId) btn.classList.add('active');
      else btn.classList.remove('active');
    }
    if (content) {
      content.style.display = (t === tabId) ? 'block' : 'none';
    }
  });
  if (tabId === 'system' && isCurrentUserSuperAdmin() && typeof window.loadSuperAdminAccessActivity === 'function') {
    window.loadSuperAdminAccessActivity(false);
  }

  if (tabId === 'sync') {
    updateSyncQueueCounts();
  }
}

async function updateSyncQueueCounts(showToastFeedback = false) {
  let txQueueCount = 0;
  let memberQueueCount = 0;
  let storeQueueCount = 0;

  try {
    if (typeof window !== 'undefined' && window.desktopDB && typeof window.desktopDB.query === 'function') {
      const txRows = await window.desktopDB.query("SELECT count(*) as cnt FROM sync_queue WHERE table_name = 'transactions'");
      if (txRows && txRows[0]) {
        txQueueCount = txRows[0].cnt ?? txRows[0].count ?? 0;
      }
      const memRows = await window.desktopDB.query("SELECT count(*) as cnt FROM sync_queue WHERE table_name = 'members'");
      if (memRows && memRows[0]) {
        memberQueueCount = memRows[0].cnt ?? memRows[0].count ?? 0;
      }
      const storeRows = await window.desktopDB.query("SELECT count(*) as cnt FROM sync_queue WHERE table_name = 'store_transactions'");
      if (storeRows && storeRows[0]) {
        storeQueueCount = storeRows[0].cnt ?? storeRows[0].count ?? 0;
      }
    }
  } catch (err) {
    console.warn('Error querying sync_queue counts:', err);
  }

  const txEl = document.getElementById('sync-queue-transactions-count');
  if (txEl) {
    txEl.textContent = `รับซื้อยางรอซิงค์: ${txQueueCount} รายการ`;
  }

  const storeEl = document.getElementById('sync-queue-store-count');
  if (storeEl) {
    storeEl.textContent = `บิลขายรอซิงค์: ${storeQueueCount} บิล`;
  }

  const memEl = document.getElementById('sync-queue-members-count');
  if (memEl) {
    memEl.textContent = `ข้อมูลสมาชิกรอซิงค์: ${memberQueueCount} รายการ`;
  }

  if (showToastFeedback && typeof showToast === 'function') {
    const totalPending = txQueueCount + memberQueueCount + storeQueueCount;
    if (totalPending === 0) {
      showToast('คิวว่างเปล่า: ไม่มีข้อมูลค้างรอซิงค์ ข้อมูลตรงกับเซิร์ฟเวอร์เรียบร้อย', 'success');
    } else {
      showToast(`อัปเดตสถานะคิวแล้ว: มียาง ${txQueueCount} รายการ, บิลขาย ${storeQueueCount} บิล, สมาชิก ${memberQueueCount} รายการ รอซิงค์`, 'info');
    }
  }
}

// ========== SYNC PROGRESS MODAL & SHIELD CONTROLS ==========
window.isSyncingData = false;
window.isManualSync = false;
let syncAutoCloseTimer = null;

function showSyncProgressModal(totalCount = 0) {
  const modal = document.getElementById('sync-progress-modal');
  if (!modal) return;

  if (syncAutoCloseTimer) {
    clearTimeout(syncAutoCloseTimer);
    syncAutoCloseTimer = null;
  }

  const spinner = document.getElementById('sync-modal-spinner');
  const successIcon = document.getElementById('sync-modal-success-icon');
  const title = document.getElementById('sync-modal-title');
  const subtitle = document.getElementById('sync-modal-subtitle');
  const progressBar = document.getElementById('sync-modal-progress-bar');
  const totalEl = document.getElementById('sync-modal-total-count');
  const countsEl = document.getElementById('sync-modal-counts');
  const percentEl = document.getElementById('sync-modal-percent');
  const currentItemEl = document.getElementById('sync-modal-current-item');
  const closeBtn = document.getElementById('sync-modal-close-btn');

  if (spinner) spinner.style.display = 'inline-flex';
  if (successIcon) successIcon.style.display = 'none';
  if (title) title.innerText = 'กำลังซิงค์ข้อมูลขึ้นคลาวด์...';
  if (subtitle) subtitle.innerText = 'กรุณาอย่าเพิ่งปิดโปรแกรม ข้อมูลทุกบิลถูกบันทึกในเครื่องปลอดภัย 100%';
  if (progressBar) progressBar.style.width = '0%';
  if (totalEl) totalEl.innerText = totalCount || 0;
  if (countsEl) countsEl.innerHTML = `บิลทั้งหมดที่จะซิงค์: <strong id="sync-modal-total-count" style="color:var(--gold);">${totalCount || 0}</strong> รายการ`;
  if (percentEl) percentEl.innerText = '0%';
  if (currentItemEl) currentItemEl.innerText = totalCount > 0 ? `พบข้อมูลรอส่ง ${totalCount} รายการ กำลังเริ่มการซิงค์...` : 'กำลังตรวจสอบและเตรียมความพร้อมของข้อมูล...';
  if (closeBtn) closeBtn.style.display = 'none';

  modal.classList.add('show');
}

function updateSyncProgressModal(current, total, detailText, type = 'upload_progress') {
  const modal = document.getElementById('sync-progress-modal');
  if (!modal || !modal.classList.contains('show')) return;

  const progressBar = document.getElementById('sync-modal-progress-bar');
  const countsEl = document.getElementById('sync-modal-counts');
  const percentEl = document.getElementById('sync-modal-percent');
  const currentItemEl = document.getElementById('sync-modal-current-item');

  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  if (progressBar) progressBar.style.width = pct + '%';
  if (percentEl) percentEl.innerText = pct + '%';

  if (countsEl) {
    countsEl.innerHTML = `กำลังส่งรายการที่: <strong style="color:var(--gold);">${current}</strong> / ${total} รายการ`;
  }

  if (currentItemEl && detailText) {
    currentItemEl.innerText = detailText;
  }
}

function finishSyncProgressModal(successCount, total, isError = false, errorMsg = '') {
  const modal = document.getElementById('sync-progress-modal');
  if (!modal) return;

  const spinner = document.getElementById('sync-modal-spinner');
  const successIcon = document.getElementById('sync-modal-success-icon');
  const title = document.getElementById('sync-modal-title');
  const subtitle = document.getElementById('sync-modal-subtitle');
  const progressBar = document.getElementById('sync-modal-progress-bar');
  const countsEl = document.getElementById('sync-modal-counts');
  const percentEl = document.getElementById('sync-modal-percent');
  const currentItemEl = document.getElementById('sync-modal-current-item');
  const closeBtn = document.getElementById('sync-modal-close-btn');

  if (spinner) spinner.style.display = 'none';
  if (successIcon) {
    successIcon.style.display = 'inline-flex';
    successIcon.innerHTML = window.uiIcon(isError ? 'alert' : 'check', 'lucide-lg');
    successIcon.style.borderColor = isError ? 'rgba(245,158,11,0.5)' : 'rgba(16,185,129,0.5)';
    successIcon.style.color = isError ? '#f59e0b' : '#10b981';
    successIcon.style.background = isError ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)';
  }

  if (isError) {
    if (title) title.innerText = 'การซิงค์ข้อมูลบางส่วนติดขัด';
    if (subtitle) subtitle.innerText = errorMsg || 'ระบบจะส่งรายการที่เหลือใหม่อัตโนมัติเมื่อเชื่อมต่อได้ — ข้อมูลในเครื่องยังคงปลอดภัย 100%';
    if (countsEl) countsEl.innerHTML = `ส่งสำเร็จ <strong style="color:#10b981;">${successCount}</strong> จาก ${total} รายการ`;
    if (currentItemEl) currentItemEl.innerText = `มีบางรายการรอดำเนินการส่งซ้ำในรอบถัดไป`;
  } else {
    if (title) title.innerText = 'ซิงค์ข้อมูลขึ้นคลาวด์สำเร็จครบถ้วน!';
    if (subtitle) subtitle.innerText = `ส่งข้อมูลสมบูรณ์ ${successCount || total} รายการ ไม่มีข้อมูลสูญหาย`;
    if (progressBar) progressBar.style.width = '100%';
    if (percentEl) percentEl.innerText = '100%';
    if (countsEl) countsEl.innerHTML = `ซิงค์สำเร็จครบถ้วน: <strong style="color:#10b981;">${successCount || total}</strong> รายการ`;
    if (currentItemEl) currentItemEl.innerText = 'ข้อมูลบนคลาวด์ตรงกับในเครื่อง 100% เรียบร้อยแล้ว';
  }

  if (closeBtn) {
    closeBtn.style.display = 'inline-block';
    closeBtn.focus();
  }

  // If fully successful, auto-close gracefully after 2.5 seconds
  if (!isError) {
    syncAutoCloseTimer = setTimeout(() => {
      closeSyncProgressModal();
    }, 2500);
  }
}

function closeSyncProgressModal() {
  if (syncAutoCloseTimer) {
    clearTimeout(syncAutoCloseTimer);
    syncAutoCloseTimer = null;
  }
  const modal = document.getElementById('sync-progress-modal');
  if (modal) modal.classList.remove('show');
}

async function forceSyncData() {
  if (window.isSyncingData) {
    showToast('ระบบกำลังซิงค์ข้อมูลอยู่แล้ว กรุณารอสักครู่...', 'info');
    return;
  }
  const btn = document.getElementById('btn-force-sync');
  const originalText = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `${window.uiIcon('clock', 'lucide-sm')} กำลังซิงค์ข้อมูลขึ้นเซิร์ฟเวอร์...`;
  }

  window.isSyncingData = true;
  window.isManualSync = true;
  window._inFullSync = true;

  try {
    let pendingCount = 0;
    if (typeof window !== 'undefined' && window.desktopDB && typeof window.desktopDB.syncStatus === 'function') {
      pendingCount = await window.desktopDB.syncStatus();
    }
    showSyncProgressModal(pendingCount);

    if (typeof window !== 'undefined' && window.desktopDB && typeof window.desktopDB.syncAll === 'function') {
      const syncRes = await window.desktopDB.syncAll({ forceRetry: true });
      const syncedCnt = syncRes?.uploadedCount ?? syncRes?.count ?? 0;
      if (syncRes && syncRes.success) {
        finishSyncProgressModal(syncedCnt || pendingCount, pendingCount, false);
      } else {
        finishSyncProgressModal(syncedCnt, pendingCount, true, syncRes?.error);
      }
    } else if (typeof window !== 'undefined' && window.desktopDB && typeof window.desktopDB.syncUpload === 'function') {
      const upRes = await window.desktopDB.syncUpload();
      const pending = await window.desktopDB.syncStatus();
      if (upRes && upRes.success && (!pending || pending === 0)) {
        if (typeof window.desktopDB.syncDownload === 'function') {
          await window.desktopDB.syncDownload();
        }
        finishSyncProgressModal(upRes.count || pendingCount, pendingCount, false);
      } else if (upRes && !upRes.success) {
        finishSyncProgressModal(0, pendingCount, true, upRes.error);
      } else if (pending > 0) {
        finishSyncProgressModal(upRes?.count || 0, pendingCount, true, 'ยังมีข้อมูลค้างส่งในคิวอีก ' + pending + ' รายการ');
      }
    } else if (typeof syncOfflineData === 'function') {
      await syncOfflineData(true);
      finishSyncProgressModal(1, 1, false);
    } else {
      finishSyncProgressModal(0, 0, false);
    }
  } catch (err) {
    console.error('forceSyncData error:', err);
    finishSyncProgressModal(0, 0, true, 'เกิดข้อผิดพลาดในการซิงค์: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
    window._inFullSync = false;
    window.isSyncingData = false;
    window.isManualSync = false;
    await updateSyncQueueCounts();
    await loadSettings();

    // Silently and smoothly refresh current view ONCE
    setTimeout(async () => {
      try {
        if (currentSection === 'history' && typeof filterHistory === 'function') {
          await filterHistory(true);
        } else if (currentSection === 'dashboard' && typeof renderDashboard === 'function') {
          await renderDashboard(false);
        } else if (currentSection === 'rounds' && typeof renderRounds === 'function') {
          await renderRounds();
        } else if (currentSection === 'settings' && typeof renderSettings === 'function') {
          await renderSettings();
        }
      } catch (e) {
        console.warn('Post-sync UI refresh error:', e);
      }
    }, 600);
  }
}

// ========== SETTINGS ==========
async function renderSettings() {
  if (!cachedSettings) await loadSettings();
  const s = cachedSettings;

  const plantNameEl = document.getElementById('setting-plantation-name');
  if (plantNameEl) plantNameEl.value = s?.plantation_name || '';

  const plantAddrEl = document.getElementById('setting-plantation-address');
  if (plantAddrEl) plantAddrEl.value = s?.plantation_address || localStorage.getItem('setting_plantation_address') || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก';

  const buyerEl = document.getElementById('setting-auction-buyer');
  if (buyerEl) buyerEl.value = s?.auction_buyer || localStorage.getItem('setting_auction_buyer') || 'เฮียต้อม ยางพารา';

  const priceCupEl = document.getElementById('setting-price-cup');
  if (priceCupEl) priceCupEl.value = (s?.price_cup !== undefined && s?.price_cup !== null) ? s.price_cup : '';

  const priceOvernightEl = document.getElementById('setting-price-overnight');
  if (priceOvernightEl) {
    const savedOvernight = (s?.price_overnight !== undefined && s?.price_overnight !== null && !isNaN(Number(s.price_overnight)))
      ? s.price_overnight
      : (localStorage.getItem('setting_price_overnight') ?? '');
    priceOvernightEl.value = savedOvernight;
  }

  const yardFeeEl = document.getElementById('setting-yard-fee');
  if (yardFeeEl) yardFeeEl.value = (s?.yard_fee !== undefined && s?.yard_fee !== null && !isNaN(Number(s.yard_fee))) ? s.yard_fee : '0.50';

  const cartWeightEl = document.getElementById('setting-cart-weight');
  if (cartWeightEl) cartWeightEl.value = s?.default_cart_weight || '';

  const deductPctEl = document.getElementById('setting-deduction-percent');
  if (deductPctEl) deductPctEl.value = s?.deduction_percent || '';

  const showPayerEl = document.getElementById('setting-show-payer-name');
  if (showPayerEl) showPayerEl.checked = s?.show_payer_name !== false;

  const themeMode = s?.theme_mode || localStorage.getItem('setting_theme_mode') || 'original';
  applyThemeMode(themeMode);
  updatePlantationLogo();
  initAutoUpdater();
  updateSyncQueueCounts();
  renderActiveSeasonUI();
  renderLicenseStatusUI();
  if (typeof window.renderIconPackPickerUI === 'function') window.renderIconPackPickerUI();
}

// ========== LICENSE, MAINTENANCE RENEWAL & SUPER ADMIN CONTROL ==========
const DEFAULT_FEATURE_FLAGS = {
  store_pos: true,
  member_portal: true,
  member_shares: true,
  member_charts: true
};

const FEATURE_FLAG_KEYS = ['store_pos', 'member_portal', 'member_shares', 'member_charts'];

const SUPER_ADMIN_FEATURE_PRESETS = {
  starter: {
    plan_name: 'แพ็กเกจเริ่มต้น (รับซื้อยางหน้าลาน)',
    features: { store_pos: false, member_portal: false, member_shares: false, member_charts: false }
  },
  standard: {
    plan_name: 'แพ็กเกจมาตรฐาน + ร้านค้า POS',
    features: { store_pos: true, member_portal: true, member_shares: true, member_charts: false }
  },
  pro: {
    plan_name: 'แพ็กเกจครบชุด Pro (เปิดทุกฟีเจอร์)',
    features: { store_pos: true, member_portal: true, member_shares: true, member_charts: true }
  }
};

const DEFAULT_LICENSE_CONFIG = {
  status: 'active', // 'active' | 'warn' | 'readonly_lock'
  plan_name: 'สิทธิ์ใช้งานจริง (ฟรีค่าดูแลปีแรก)',
  maintenance_fee: 2000,
  expires_at: '2028-01-31',
  warn_days: 30,
  support_name: 'ผู้ดูแลระบบ',
  support_phone: '',
  note: 'ค่าดูแลระบบและสำรองข้อมูลรายปี รอบถัดไป มกราคม 2571',
  features: { ...DEFAULT_FEATURE_FLAGS }
};

let licenseBannerDismissed = false;

function isCurrentUserSuperAdmin() {
  const uname = String(window.currentUser?.username || '').trim().toLowerCase();
  return ['admin', 'sansuang'].includes(uname);
}

function getLicenseConfig() {
  let parsed = {};
  try {
    const raw = cachedSettings?.license_config || localStorage.getItem('setting_license_config') || '';
    if (raw && typeof raw === 'string') {
      parsed = JSON.parse(raw);
    } else if (raw && typeof raw === 'object') {
      parsed = raw;
    }
  } catch (e) {
    parsed = {};
  }
  const safeParsed = (parsed && typeof parsed === 'object') ? parsed : {};
  const mergedFeatures = {
    ...DEFAULT_FEATURE_FLAGS,
    ...(safeParsed.features && typeof safeParsed.features === 'object' ? safeParsed.features : {})
  };
  return {
    ...DEFAULT_LICENSE_CONFIG,
    ...safeParsed,
    features: mergedFeatures
  };
}

function isFeatureEnabled(key) {
  const cfg = getLicenseConfig();
  if (!cfg.features || typeof cfg.features !== 'object') return true;
  return cfg.features[key] !== false;
}

function updateFeatureFlagsCounterUI(activePresetName = null) {
  let enabledCount = 0;
  FEATURE_FLAG_KEYS.forEach(k => {
    const cb = document.getElementById(`ff-toggle-${k}`);
    if (cb && cb.checked) enabledCount++;
  });
  const total = FEATURE_FLAG_KEYS.length;
  const grpCount = document.getElementById('ff-group-count');
  const footPill = document.getElementById('ff-enabled-count-pill');
  if (grpCount) grpCount.textContent = `${enabledCount} / ${total} เปิดอยู่`;
  if (footPill) footPill.textContent = `เปิดใช้งาน ${enabledCount} / ${total} ฟีเจอร์`;

  ['starter', 'standard', 'pro'].forEach(pName => {
    const btn = document.getElementById(`ff-preset-${pName}`);
    if (!btn) return;
    if (activePresetName) {
      btn.classList.toggle('active', pName === activePresetName);
    } else {
      const presetFlags = SUPER_ADMIN_FEATURE_PRESETS[pName].features;
      const matches = FEATURE_FLAG_KEYS.every(k => {
        const cb = document.getElementById(`ff-toggle-${k}`);
        return cb ? Boolean(cb.checked) === Boolean(presetFlags[k]) : true;
      });
      btn.classList.toggle('active', matches);
    }
  });
}

function onFeatureFlagToggleChange() {
  updateFeatureFlagsCounterUI(null);
}

function applySuperAdminFeaturePreset(presetName) {
  const preset = SUPER_ADMIN_FEATURE_PRESETS[presetName];
  if (!preset) return;
  const fPlan = document.getElementById('lic-edit-plan');
  if (fPlan) fPlan.value = preset.plan_name;
  FEATURE_FLAG_KEYS.forEach(k => {
    const cb = document.getElementById(`ff-toggle-${k}`);
    if (cb) cb.checked = Boolean(preset.features[k]);
  });
  updateFeatureFlagsCounterUI(presetName);
}

function applyFeatureFlagsUI() {
  const storeOn = isFeatureEnabled('store_pos');
  const memberPortalOn = isFeatureEnabled('member_portal');
  const sharesOn = isFeatureEnabled('member_shares');
  const chartsOn = isFeatureEnabled('member_charts');

  // 1. Store POS navigation visibility & active-section guard
  const navStore = document.getElementById('nav-store-inventory');
  const mnavStore = document.getElementById('mnav-store-inventory');
  if (navStore) navStore.style.display = storeOn ? '' : 'none';
  if (mnavStore) mnavStore.style.display = storeOn ? '' : 'none';
  if (!storeOn && currentSection === 'store-inventory' && typeof navigateTo === 'function') {
    navigateTo('dashboard');
  }

  // 2. Member Portal login switcher visibility & active member session guard
  const roleBtnMember = document.getElementById('role-btn-member');
  if (roleBtnMember) roleBtnMember.style.display = memberPortalOn ? '' : 'none';
  if (!memberPortalOn) {
    const mForm = document.getElementById('member-login-form');
    if (mForm && mForm.style.display !== 'none' && typeof switchLoginRole === 'function') {
      switchLoginRole('staff');
    }
    const mpPage = document.getElementById('member-portal-page');
    if (currentMemberUser && mpPage && mpPage.style.display !== 'none' && typeof handleMemberLogout === 'function') {
      handleMemberLogout();
      if (typeof showToast === 'function') showToast('ระบบพอร์ทัลสมาชิกถูกปิดใช้งานโดยผู้ดูแลระบบ', 'warning');
    }
  }

  // 3. Member Portal "หุ้นของฉัน" & Committee "ข้อมูลหุ้นสมาชิก" tab + column visibility
  const dnavShares = document.getElementById('mp-dnav-shares');
  const mtabShares = document.getElementById('mp-mtab-shares');
  const mobNav = document.getElementById('mp-mobile-bottom-nav');
  const memSharesSubBtn = document.getElementById('members-subtab-btn-shares');
  const memSharesTh = document.getElementById('members-table-th-shares');
  if (dnavShares) dnavShares.style.display = sharesOn ? '' : 'none';
  if (mtabShares) mtabShares.style.display = sharesOn ? '' : 'none';
  if (memSharesSubBtn) memSharesSubBtn.style.display = sharesOn ? '' : 'none';
  if (memSharesTh) memSharesTh.style.display = sharesOn ? '' : 'none';
  document.querySelectorAll('.members-share-col').forEach(td => {
    td.style.display = sharesOn ? '' : 'none';
  });
  if (mobNav) mobNav.classList.toggle('mp-mob-nav-3cols', !sharesOn);
  if (!sharesOn) {
    const dPaneShares = document.getElementById('mp-dpane-shares');
    const mPaneShares = document.getElementById('mp-mob-pane-shares');
    const cPaneShares = document.getElementById('members-pane-shares');
    if (dPaneShares && dPaneShares.classList.contains('active') && typeof switchMemberDesktopTab === 'function') {
      switchMemberDesktopTab('home');
    }
    if (mPaneShares && mPaneShares.classList.contains('active') && typeof switchMemberMobileTab === 'function') {
      switchMemberMobileTab('home');
    }
    if (cPaneShares && cPaneShares.classList.contains('active') && typeof switchMembersSubTab === 'function') {
      switchMembersSubTab('list');
    }
  }

  // 4. Feature #7 Member Charts visibility
  const mobCharts = document.getElementById('mp-mob-charts-card');
  const deskCharts = document.getElementById('mp-desk-charts-grid');
  if (!chartsOn) {
    if (mobCharts) mobCharts.style.display = 'none';
    if (deskCharts) deskCharts.style.display = 'none';
  } else if (typeof renderMemberPortalCharts === 'function' && Array.isArray(currentMemberPortalTxList) && currentMemberPortalTxList.length > 0) {
    renderMemberPortalCharts(currentMemberPortalTxList, currentMemberPortalRoundMap);
  }
}

function formatThaiLicenseDate(isoDate) {
  if (!isoDate) return '-';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const thaiMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  if (!y || !m || !d || !thaiMonths[m]) return isoDate;
  return `${d} ${thaiMonths[m]} ${y + 543}`;
}

function evaluateLicenseState() {
  const cfg = getLicenseConfig();
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let daysLeft = null;
  if (cfg.expires_at) {
    const parts = String(cfg.expires_at).split('-');
    if (parts.length === 3) {
      const expTime = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime();
      daysLeft = Math.ceil((expTime - todayMidnight) / 86400000);
    }
  }
  const warnDays = Math.max(0, Number(cfg.warn_days ?? 30));
  const isLocked = cfg.status === 'readonly_lock';
  const isManualWarn = cfg.status === 'warn';
  const isExpiredSoft = daysLeft !== null && daysLeft < 0;
  const isUpcomingWarn = daysLeft !== null && daysLeft >= 0 && daysLeft <= warnDays;
  return { cfg, daysLeft, isLocked, isManualWarn, isExpiredSoft, isUpcomingWarn };
}

function dismissLicenseBanner() {
  licenseBannerDismissed = true;
  const banner = document.getElementById('license-renewal-banner');
  if (banner) banner.style.display = 'none';
}

function renderLicenseStatusUI() {
  const { cfg, daysLeft, isLocked, isManualWarn, isExpiredSoft, isUpcomingWarn } = evaluateLicenseState();
  const feeFmt = Number(cfg.maintenance_fee || 0).toLocaleString('en-US');
  const expThai = formatThaiLicenseDate(cfg.expires_at);
  const contactText = [cfg.support_name, cfg.support_phone].filter(Boolean).join(' โทร. ');

  // 1. Update System Info License Card (visible to all Admins/Staff in Settings -> ข้อมูลระบบ)
  const statusBadge = document.getElementById('lic-status-badge');
  const planEl = document.getElementById('lic-plan-text');
  const expiryEl = document.getElementById('lic-expiry-text');
  const feeEl = document.getElementById('lic-fee-text');
  const supportEl = document.getElementById('lic-support-text');
  const noteEl = document.getElementById('lic-note-text');

  if (statusBadge) {
    if (isLocked) {
      statusBadge.className = 'badge badge-danger';
      statusBadge.textContent = 'ระงับการบันทึกชั่วคราว (ดูย้อนหลังได้)';
    } else if (isManualWarn || isExpiredSoft) {
      statusBadge.className = 'badge badge-gold';
      statusBadge.textContent = 'ครบกำหนดต่ออายุค่าดูแลระบบ';
    } else if (isUpcomingWarn) {
      statusBadge.className = 'badge badge-gold';
      statusBadge.textContent = `ใกล้ครบกำหนด (อีก ${daysLeft} วัน)`;
    } else {
      statusBadge.className = 'badge badge-green';
      statusBadge.textContent = 'สิทธิ์ใช้งานปกติ (Active)';
    }
  }
  if (planEl) planEl.textContent = cfg.plan_name || '-';
  if (expiryEl) {
    const suffix = daysLeft === null ? '' : (daysLeft < 0 ? ` (เลยกำหนด ${Math.abs(daysLeft)} วัน)` : ` (เหลือ ${daysLeft} วัน)`);
    expiryEl.textContent = `${expThai}${suffix}`;
  }
  if (feeEl) feeEl.textContent = `${feeFmt} บาท / ปี`;
  if (supportEl) supportEl.textContent = contactText || 'ผู้ดูแลระบบ';
  if (noteEl) noteEl.textContent = cfg.note || '-';

  // 2. Populate Super Admin Control Card (ONLY visible for admin / SANSUANG)
  const superBox = document.getElementById('super-admin-license-card');
  if (superBox) {
    const isSuper = isCurrentUserSuperAdmin();
    superBox.style.display = isSuper ? 'block' : 'none';
    if (isSuper) {
      const fStatus = document.getElementById('lic-edit-status');
      const fPlan = document.getElementById('lic-edit-plan');
      const fExpiry = document.getElementById('lic-edit-expiry');
      const fFee = document.getElementById('lic-edit-fee');
      const fWarn = document.getElementById('lic-edit-warn-days');
      const fSupName = document.getElementById('lic-edit-support-name');
      const fSupPhone = document.getElementById('lic-edit-support-phone');
      const fNote = document.getElementById('lic-edit-note');
      if (fStatus) fStatus.value = cfg.status || 'active';
      if (fPlan) fPlan.value = cfg.plan_name || '';
      if (fExpiry) fExpiry.value = cfg.expires_at || '';
      if (fFee) fFee.value = cfg.maintenance_fee ?? 2000;
      if (fWarn) fWarn.value = cfg.warn_days ?? 30;
      if (fSupName) fSupName.value = cfg.support_name || '';
      if (fSupPhone) fSupPhone.value = cfg.support_phone || '';
      if (fNote) fNote.value = cfg.note || '';
      FEATURE_FLAG_KEYS.forEach(k => {
        const cb = document.getElementById(`ff-toggle-${k}`);
        if (cb) cb.checked = cfg.features?.[k] !== false;
      });
      updateFeatureFlagsCounterUI(null);
    }
  }

  // Always sync live Feature Flags visibility across the entire app (Admin + Member Portal + Login)
  applyFeatureFlagsUI();

  // 3. Polite Global Top Banner (Admin/Staff workspace ONLY — never on Member Portal)
  const banner = document.getElementById('license-renewal-banner');
  const bannerTitle = document.getElementById('license-banner-title');
  const bannerSub = document.getElementById('license-banner-sub');
  const dismissBtn = document.getElementById('license-banner-dismiss');
  if (!banner) return;

  const isAdmin = window.currentUser?.role === 'admin';
  const showLocked = isLocked;
  const showSoftWarn = !isLocked && isAdmin && !licenseBannerDismissed && (isManualWarn || isExpiredSoft || isUpcomingWarn);

  if (!showLocked && !showSoftWarn) {
    banner.style.display = 'none';
    return;
  }

  banner.style.display = 'flex';
  banner.classList.toggle('is-locked', showLocked);
  banner.classList.toggle('is-warn', !showLocked);

  if (showLocked) {
    if (bannerTitle) bannerTitle.textContent = 'ระบบอยู่ในโหมดดูข้อมูลย้อนหลังชั่วคราว (ระงับการบันทึกรายการใหม่)';
    if (bannerSub) bannerSub.textContent = `กรุณาติดต่อ ${contactText || 'ผู้ดูแลระบบ'} เพื่อต่ออายุค่าดูแลระบบ (${feeFmt} บาท/ปี) — ข้อมูลเดิมทั้งหมดยังคงปลอดภัยครบถ้วน`;
    if (dismissBtn) dismissBtn.style.display = 'none';
  } else {
    const dueMsg = isExpiredSoft
      ? `ค่าดูแลระบบประจำปี (${feeFmt} บาท) ครบกำหนดเมื่อ ${expThai} แล้ว`
      : (isManualWarn
        ? `แจ้งเตือนชำระค่าดูแลระบบประจำปี (${feeFmt} บาท · รอบ ${expThai})`
        : `ค่าดูแลระบบประจำปี (${feeFmt} บาท) จะครบกำหนดในอีก ${daysLeft} วัน (${expThai})`);
    if (bannerTitle) bannerTitle.textContent = dueMsg;
    if (bannerSub) bannerSub.textContent = `ติดต่อ ${contactText || 'ผู้ดูแลระบบ'} เพื่อต่ออายุ (ระบบยังคงใช้งานรับซื้อยางและร้านค้าได้ตามปกติ)`;
    if (dismissBtn) dismissBtn.style.display = 'inline-flex';
  }
}

function checkLicenseWriteAllowed() {
  const { cfg, isLocked } = evaluateLicenseState();
  if (!isLocked) return true;
  const contactText = [cfg.support_name, cfg.support_phone].filter(Boolean).join(' โทร. ');
  if (typeof showToast === 'function') {
    showToast(`ระบบอยู่ในโหมดดูข้อมูลย้อนหลังชั่วคราว ไม่สามารถบันทึกรายการใหม่ได้ กรุณาติดต่อ ${contactText || 'ผู้ดูแลระบบ'}`, 'error');
  }
  return false;
}

async function saveLicenseConfig() {
  if (!isCurrentUserSuperAdmin()) {
    if (typeof showToast === 'function') showToast('เฉพาะผู้ดูแลระบบหลัก (Super Admin) เท่านั้นที่แก้ไขสิทธิ์ระบบได้', 'error');
    return;
  }
  const featuresObj = {};
  FEATURE_FLAG_KEYS.forEach(k => {
    const cb = document.getElementById(`ff-toggle-${k}`);
    featuresObj[k] = cb ? Boolean(cb.checked) : true;
  });

  // Preserve existing share_config (and any other nested settings inside license_config) so toggling flags NEVER wipes custom share rules!
  const existingLicCfg = getLicenseConfig();
  const newCfg = {
    ...(existingLicCfg && existingLicCfg.share_config ? { share_config: existingLicCfg.share_config } : {}),
    status: document.getElementById('lic-edit-status')?.value || 'active',
    plan_name: document.getElementById('lic-edit-plan')?.value?.trim() || DEFAULT_LICENSE_CONFIG.plan_name,
    expires_at: document.getElementById('lic-edit-expiry')?.value || DEFAULT_LICENSE_CONFIG.expires_at,
    maintenance_fee: Math.max(0, parseFloat(document.getElementById('lic-edit-fee')?.value) || 0),
    warn_days: Math.max(0, parseInt(document.getElementById('lic-edit-warn-days')?.value, 10) || 0),
    support_name: document.getElementById('lic-edit-support-name')?.value?.trim() || '',
    support_phone: document.getElementById('lic-edit-support-phone')?.value?.trim() || '',
    note: document.getElementById('lic-edit-note')?.value?.trim() || '',
    features: featuresObj
  };
  const jsonStr = JSON.stringify(newCfg);
  licenseBannerDismissed = false;

  showLoading();
  try {
    let cloudColMissing = false;
    if (isDesktopApp()) {
      await window.desktopDB.update('settings', { license_config: jsonStr }, { id: 1 });
      // Remove superseded offline settings queue rows so stale flags/lock NEVER replay over newer config!
      await window.desktopDB.run("DELETE FROM sync_queue WHERE table_name = 'settings'");
      if (sb && !isAppOffline()) {
        try {
          const { error } = await sb.from('settings').update({ license_config: jsonStr }).eq('id', 1);
          if (error) {
            if (error.message && error.message.includes('license_config')) cloudColMissing = true;
            else throw error;
          }
        } catch (cloudErr) {
          console.warn('[License] Cloud update error:', cloudErr);
          await window.desktopDB.insert('sync_queue', {
            table_name: 'settings',
            action: 'UPDATE',
            row_data: JSON.stringify({ id: 1, license_config: jsonStr }),
            local_id: 1
          });
        }
      } else {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'settings',
          action: 'UPDATE',
          row_data: JSON.stringify({ id: 1, license_config: jsonStr }),
          local_id: 1
        });
      }
    } else if (sb && !isAppOffline()) {
      const { error } = await sb.from('settings').update({ license_config: jsonStr }).eq('id', 1);
      if (error) {
        if (error.message && error.message.includes('license_config')) cloudColMissing = true;
        else throw error;
      }
    } else {
      throw new Error('ไม่สามารถบันทึกสถานะสิทธิ์ขณะออฟไลน์บนเว็บแอพได้');
    }

    if (!cachedSettings) cachedSettings = {};
    cachedSettings.license_config = jsonStr;
    try { localStorage.setItem('setting_license_config', jsonStr); } catch (e) {}

    renderLicenseStatusUI();
    if (cloudColMissing) {
      showToast('บันทึกในเครื่องแล้ว (กรุณารัน SQL เพิ่มคอลัมน์ license_config ในตาราง settings บน Supabase เพื่อซิงค์ข้ามเครื่อง)', 'warning');
    } else {
      showToast('บันทึกสถานะสิทธิ์และการแจ้งเตือนรอบดูแลระบบเรียบร้อยแล้ว!', 'success');
    }
  } catch (err) {
    showToast('บันทึกสิทธิ์ระบบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

window.isCurrentUserSuperAdmin = isCurrentUserSuperAdmin;
window.checkLicenseWriteAllowed = checkLicenseWriteAllowed;
window.renderLicenseStatusUI = renderLicenseStatusUI;
window.dismissLicenseBanner = dismissLicenseBanner;
window.saveLicenseConfig = saveLicenseConfig;
window.isFeatureEnabled = isFeatureEnabled;
window.applyFeatureFlagsUI = applyFeatureFlagsUI;
window.applySuperAdminFeaturePreset = applySuperAdminFeaturePreset;
window.onFeatureFlagToggleChange = onFeatureFlagToggleChange;

async function saveSettings() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  const plantationName = document.getElementById('setting-plantation-name')?.value?.trim() || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
  const plantationAddress = document.getElementById('setting-plantation-address')?.value?.trim() || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก';
  const auctionBuyer = document.getElementById('setting-auction-buyer')?.value?.trim() || 'เฮียต้อม ยางพารา';

  const priceCup = parseFloat(document.getElementById('setting-price-cup')?.value) || 0;
  const priceOvernight = parseFloat(document.getElementById('setting-price-overnight')?.value) || 0;
  const parsedYardFee = parseFloat(document.getElementById('setting-yard-fee')?.value);
  const yardFeeVal = (!isNaN(parsedYardFee) && parsedYardFee >= 0) ? Math.round(parsedYardFee * 100) / 100 : 0.50;
  const cartWeightVal = parseFloat(document.getElementById('setting-cart-weight')?.value) || 0;
  const deductionPercentVal = parseFloat(document.getElementById('setting-deduction-percent')?.value) || 0;
  const showPayerName = document.getElementById('setting-show-payer-name')?.checked !== false;
  const themeMode = document.querySelector('input[name="setting-theme-mode"]:checked')?.value || 'original';

  const logoVal = currentCustomLogoBase64 !== null ? currentCustomLogoBase64 : (cachedSettings?.plantation_logo || localStorage.getItem('setting_plantation_logo') || '');

  // 1. Update in-memory cache & local backup FIRST
  localStorage.setItem('setting_show_payer_name', String(showPayerName));
  localStorage.setItem('setting_yard_fee', String(yardFeeVal));
  localStorage.setItem('setting_plantation_address', plantationAddress);
  localStorage.setItem('setting_auction_buyer', auctionBuyer);
  localStorage.setItem('setting_theme_mode', themeMode);
  localStorage.setItem('setting_price_overnight', String(priceOvernight));
  if (logoVal) {
    localStorage.setItem('setting_plantation_logo', logoVal);
  } else {
    localStorage.removeItem('setting_plantation_logo');
  }

  cachedSettings = {
    ...(cachedSettings || {}),
    plantation_name: plantationName,
    plantation_address: plantationAddress,
    auction_buyer: auctionBuyer,
    plantation_logo: logoVal,
    price_cup: priceCup,
    price_overnight: priceOvernight,
    price_sheet: priceCup,
    price_latex: priceCup,
    yard_fee: yardFeeVal,
    default_cart_weight: cartWeightVal,
    deduction_percent: deductionPercentVal,
    show_payer_name: showPayerName,
    theme_mode: themeMode
  };

  const updateData = {
    id: 1,
    plantation_name: plantationName,
    plantation_address: plantationAddress,
    auction_buyer: auctionBuyer,
    plantation_logo: logoVal,
    price_cup: priceCup,
    price_overnight: priceOvernight,
    price_sheet: priceCup,
    price_latex: priceCup,
    yard_fee: yardFeeVal,
    default_cart_weight: cartWeightVal,
    deduction_percent: deductionPercentVal,
    dual_station_mode: false,
    show_payer_name: showPayerName,
    theme_mode: themeMode,
    ...(cachedSettings?.license_config ? { license_config: cachedSettings.license_config } : {})
  };

  applyThemeMode(themeMode);

  const upsertSettingsCloudWithRetry = async (payloadObj) => {
    const cleanPayload = { ...payloadObj, id: 1 };
    let res = await sb.from('settings').upsert(cleanPayload).select();
    while (res && res.error && res.error.message && res.error.message.includes('column')) {
      const match = res.error.message.match(/Could not find the '([^']+)' column/);
      if (match && match[1] && cleanPayload[match[1]] !== undefined) {
        delete cleanPayload[match[1]];
        res = await sb.from('settings').upsert(cleanPayload).select();
      } else {
        break;
      }
    }
    return res;
  };

  showLoading();
  try {
    if (isDesktopApp()) {
      await window.desktopDB.update('settings', updateData, { id: 1 });
      await window.desktopDB.run("DELETE FROM sync_queue WHERE table_name = 'settings'");
      let cloudSynced = false;
      if (sb && !isAppOffline()) {
        try {
          const res = await upsertSettingsCloudWithRetry(updateData);
          if (!res.error) cloudSynced = true;
          else console.warn('Direct cloud update settings error:', res.error);
        } catch (cloudErr) {
          console.warn('Direct cloud update settings error:', cloudErr);
        }
      }
      if (!cloudSynced) {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'settings',
          action: 'UPDATE',
          row_data: JSON.stringify(updateData),
          local_id: 1
        });
      }
      showToast('บันทึกการตั้งค่าลานยางสำเร็จ!');
    } else if (sb && navigator.onLine) {
      const res = await upsertSettingsCloudWithRetry(updateData);
      if (res.error) {
        console.warn('Supabase settings upsert warning:', res.error.message);
      }
      showToast('บันทึกการตั้งค่าลานยางลงเซิร์ฟเวอร์เรียบร้อย!');
    } else {
      showToast('บันทึกการตั้งค่าในเครื่องเรียบร้อย!');
    }

    updatePlantationName();
    updatePlantationLogo();
    renderSettings();
  } catch (err) {
    console.error('saveSettings error:', err);
    showToast('บันทึกการตั้งค่าในเครื่องเรียบร้อย!');
    updatePlantationName();
    updatePlantationLogo();
    renderSettings();
  }
  hideLoading();
}

// ========== KEYBOARD SHORTCUTS ==========
document.addEventListener('keydown', (e) => {
  const loginPage = document.getElementById('login-page');
  if (e.key === 'Enter' && loginPage && loginPage.style.display !== 'none') {
    if (e.target && e.target.tagName === 'BUTTON') return;
    const memberForm = document.getElementById('member-login-form');
    if (memberForm && memberForm.style.display !== 'none') {
      e.preventDefault();
      if (typeof handleMemberLogin === 'function') handleMemberLogin();
    } else {
      e.preventDefault();
      if (typeof handleLogin === 'function') handleLogin();
    }
    return;
  }
  if (e.key === 'Escape') {
    // FIX M2: Close only the topmost active modal in priority order
    const modalClosers = [
      ['confirm-modal', () => closeConfirmModal()],
      ['add-truck-modal', () => closeAddTruckModal()],
      ['weight-warning-modal', (el) => el.classList.remove('show')],
      ['quick-assign-truck-modal', () => typeof closeQuickAssignTruckModal === 'function' ? closeQuickAssignTruckModal() : null],
      ['edit-truck-delivery-modal', () => typeof closeEditTruckDeliveryModal === 'function' ? closeEditTruckDeliveryModal() : null],
      ['truck-detail-modal', () => typeof closeTruckDetailModal === 'function' ? closeTruckDetailModal() : null],
      ['receipt-modal', () => closeReceiptModal()],
      ['store-receipt-modal', () => typeof closeStoreReceiptModal === 'function' ? closeStoreReceiptModal() : null],
      ['market-delivery-modal', () => typeof closeMarketDeliveryModal === 'function' ? closeMarketDeliveryModal() : null],
      ['member-weight-sheet-modal', () => typeof closeMemberWeightSheetModal === 'function' ? closeMemberWeightSheetModal() : null],
      ['round-report-modal', () => closeRoundReportModal()],
      ['truck-members-modal', (el) => el.classList.remove('show')],
      ['member-sales-modal', () => closeMemberSalesModal()],
      ['share-rule-modal', () => typeof closeShareRuleModal === 'function' ? closeShareRuleModal() : null],
      ['member-share-edit-modal', () => typeof closeMemberShareEditModal === 'function' ? closeMemberShareEditModal() : null],
      ['start-round-modal', () => closeStartRoundModal()],
      ['member-modal', () => closeMemberModal()],
      ['user-modal', () => closeUserModal()],
      ['product-modal', () => typeof closeProductModal === 'function' ? closeProductModal() : null],
      ['mp-edit-phone-modal', () => closeMemberEditPhoneModal()],
      ['mp-request-bank-modal', () => closeMemberRequestBankModal()],
      ['mp-change-password-modal', () => typeof closeMemberChangePasswordModal === 'function' ? closeMemberChangePasswordModal() : null],
      ['admin-bank-requests-modal', () => closeAdminBankRequestsModal()],
      ['admin-reset-member-pwd-modal', () => typeof closeAdminResetMemberPasswordModal === 'function' ? closeAdminResetMemberPasswordModal() : null],
      ['create-season-modal', () => closeCreateSeasonModal()],
      ['season-summary-modal', () => closeSeasonSummaryModal()]
    ];
    for (const [id, fn] of modalClosers) {
      const el = document.getElementById(id);
      if (el && el.classList.contains('show')) {
        if (fn(el) === null) el.classList.remove('show');
        return;
      }
    }
  }
});

const SEED_MEMBERS = [
  { code: '001', name: 'นางเลิง สีกุม' },
  { code: '002', name: 'นางอารี เพียอินตา' },
  { code: '003', name: 'นางทองบุตร สุปะมา' },
  { code: '004', name: 'สมยศ จันทะคุณ' },
  { code: '005', name: 'นางบัวรมภ์ จันทะกาว' },
  { code: '006', name: 'นายไกรสร มาพันนะ' },
  { code: '007', name: 'นายรัฐมนูญ บุญผาง' },
  { code: '008', name: 'นายชิตร์ ม่วงเงิน' },
  { code: '009', name: 'นางนารี สีกุม' },
  { code: '010', name: 'นายวิเชียร ทาสีดา' },
  { code: '011', name: 'นางสุธาทิพย์ บัวลา' },
  { code: '012', name: 'นางศรีไพร พาสุวัน' },
  { code: '013', name: 'นางรัสดา จันทร์หอม' },
  { code: '014', name: 'นางจรรยาลักษณ์ คำมีถา' },
  { code: '015', name: 'นางนำ จันทะคุณ' },
  { code: '016', name: 'น.ส.วิไลลักษณ์ สีหะวงษ์' },
  { code: '017', name: 'น.ส.ประภัสสร โสภา' },
  { code: '018', name: 'นายสีนวล สีไพร' },
  { code: '019', name: 'นายบุญมี จันทะคุณ' },
  { code: '020', name: 'นางนึง ผาเดา' },
  { code: '021', name: 'นางคุณ หล่ออินทร์' },
  { code: '022', name: 'นางสฤษดิ์ จันทะคุณ' },
  { code: '023', name: 'นายสมชาย จันทะคุณ' },
  { code: '024', name: 'นางสด สีหะวงษ์' },
  { code: '025', name: 'นายบุญเลิศ อยู่ทิม' },
  { code: '026', name: 'นางผด สุดาสุด' },
  { code: '027', name: 'นางวันดี ไมลา' },
  { code: '028', name: 'นางนิภาพร ม่วงทิม' },
  { code: '029', name: 'นายอาทร เพียอินตา' },
  { code: '030', name: 'นางหลัน บุญผาง' },
  { code: '031', name: 'นางหยาด พิมพ์ดี' },
  { code: '032', name: 'นางม้วน แสงจันทร์' },
  { code: '033', name: 'นายเสวียน จันทะกาว' },
  { code: '034', name: 'นางบุญเวียง เพียอินตา' },
  { code: '035', name: 'นางวันดี มาคงทอง' },
  { code: '036', name: 'นางนรินทร์ทร ขำดี' },
  { code: '037', name: 'นางดรุณี ทองเพ็ง' },
  { code: '038', name: 'นายบุญเลิศ เอี่ยมพงดี' },
  { code: '039', name: 'น.ส.ไพลิน พุทธรักษ์' },
  { code: '040', name: 'นายบุญชัย ผาเดา' },
  { code: '041', name: 'นายตะวัน นันตะวงษ์' },
  { code: '042', name: 'นายไวพจน์ มาคงทอง' },
  { code: '043', name: 'น.ส.พรชนก คงสมบูรณ์' },
  { code: '044', name: 'นางต่วน เพียอินตา' },
  { code: '045', name: 'นางประทุมทอง คำพัน' },
  { code: '046', name: 'น.ส.พรรณิกา พลจอย' },
  { code: '047', name: 'นายสอาด ขาวผ่อง' },
  { code: '048', name: 'น.ส.หทัยรัตน์ ผะสม' },
  { code: '049', name: 'นางคำแพง โสพรม' },
  { code: '050', name: 'นางสังเวียน มั่นคง' },
  { code: '051', name: 'นาง เต็ม ภูสิตตา' },
  { code: '052', name: 'นางชญานุช ลิ่มมั่น' },
  { code: '053', name: 'นายฟ้อน ปู่อินทร์' },
  { code: '054', name: 'นางเตือนใจ ศิริ' },
  { code: '055', name: 'นายชัยนาท ขำนาพึง' },
  { code: '056', name: 'นางรถชรินทร์ จันทะคุณ' },
  { code: '057', name: 'นางสาวโสภา ตาสุรินทร์' },
  { code: '058', name: 'นายสิงห์ ตาสุรินทร์' },
  { code: '059', name: 'นายสมคิด สุขขุน' },
  { code: '060', name: 'นายชาตรี สิงห์สอน' },
  { code: '061', name: 'นายขาว บุญผาง' },
  { code: '062', name: 'นายสุพจน์ นิจจอหอ' },
  { code: '063', name: 'น.ส.สุจิตรา จันทะกาว' },
  { code: '064', name: 'นายดนุนันท์ จันทะคุณ' },
  { code: '065', name: 'นายสมชาย นุ่มเวร' },
  { code: '066', name: 'นางรุ้งทิพย์ โสภา' },
  { code: '067', name: 'นายพัฒนพงษ์ จันทะคุณ' },
  { code: '068', name: 'นางสมัคร ปู่อินทร์' },
  { code: '069', name: 'นางคำเหมือน ขาวผ่อง' },
  { code: '070', name: 'นายเสวียน จันทะกาว' },
  { code: '071', name: 'น.ส.กันหา จันทะคุณ' },
  { code: '072', name: 'น.ส.ประกายกุล จันทะคุณ' },
  { code: '073', name: 'นางไทย วงพิมเสน' },
  { code: '074', name: 'นายพอน แสนคำ' },
  { code: '075', name: 'นางนภาพร สีสัน' },
  { code: '076', name: 'นางสายหยุด จันทะคุณ' },
  { code: '077', name: 'นายเส็ง ตาสุรินทร์' },
  { code: '078', name: 'นางออรัชฎา ดวงอุปะ' },
  { code: '079', name: 'นางบุญมี ชุ่มวงศ์' },
  { code: '080', name: 'นายทะวีป เดชเทศ' },
  { code: '081', name: 'น.ส.รัตน์ดาวัลย์ ปูจิปา' },
  { code: '082', name: 'นายจั่น เที่ยงคำ' },
  { code: '083', name: 'นางสาวรินรดา เทพวงค์' },
  { code: '084', name: 'นางสาวณัฏฐณิชา ทองคง' },
  { code: '085', name: 'นางนงค์ราม คุ้มวันดี' },
  { code: '086', name: 'นางสาวสำรวย โคตะมี' },
  { code: '087', name: 'นายเซนวิทย์ ม่วงทิม' },
  { code: '088', name: 'นางศิริภูษา นิจจอหอ' },
  { code: '089', name: 'นางสาวทิพวรรณ นิจจอหอ' },
  { code: '090', name: 'นางรำพรรณ เขตา' },
  { code: '091', name: 'ศิริยากร' },
  { code: '092', name: 'บุญทัน คำยวง' },
  { code: '093', name: 'สมศักดิ์ หล่ออินทร์' },
  { code: '094', name: 'วิโรจน์ สีไพร' },
  { code: '095', name: 'บุญส่ง เพียอินตา' },
  { code: '096', name: 'นางทองเหลา มาคงทอง' },
  { code: '097', name: 'นาย วิสุทธิ์ ลินำ' },
  { code: '098', name: 'นาง เปลี่ยน คุ้มวันดี' },
  { code: '100', name: 'นายอุดม ดวงอุปะ' },
  { code: '102', name: 'นางพาด มาพันนะ' },
  { code: '103', name: 'พงษ์เพชร โคกน้อย' },
  { code: '104', name: 'สมปอง จันทะคุณ' },
  { code: '105', name: 'นายอ๊อด กันล้อม' },
  { code: '106', name: 'นางสาวมาริสา โสภา' },
  { code: '107', name: 'นางสาววารินทร์ จันทะกาว' },
  { code: '108', name: 'นายศรี พรมขัน' },
  { code: '109', name: 'นางพักดี จันทะคุณ' },
  { code: '110', name: 'นางบุญร่วม คุ้มวันดี' },
  { code: '111', name: 'นายกิตติภณ ปานแก้ว' },
  { code: '112', name: 'นาง ศรีลา ดวงอุปะ' },
  { code: '113', name: 'นาย เตือนใหม่ อ่อนนามือง' },
  { code: '114', name: 'นาง สุธิกานต์ เกตุสุธรรม' },
  { code: '115', name: 'นาย ชาติ ดวงอุปะ' },
  { code: '116', name: 'นาย เดชา ดวงอุปะ' },
  { code: '117', name: 'นายสุภาพ แจ่มเพ็ง' },
  { code: '118', name: 'นายพิษชัย ทองเพ็ง' },
  { code: '119', name: 'นางสาวน้ำฝน เงินยิ่ง' },
  { code: '120', name: 'นาย สมร วงษ์แก้วมูล' },
  { code: '121', name: 'นาง แสงมณี แสงสิงห์' },
  { code: '122', name: 'นาง ขันที คีลาวงษ์' },
  { code: '123', name: 'นาง ปรานี จันทะคุณ' },
  { code: '124', name: 'นาง พรรรณิภา วัฒนธรรม' },
  { code: '125', name: 'นางนเรศ มั่งอ่อน' },
  { code: '126', name: 'นายบุญมี แตงอ่อน' },
  { code: '127', name: 'นาง บังอร แสงคำ' },
  { code: '128', name: 'นางวุ่น ศรียศ' },
  { code: '129', name: 'นาย พันธิ์ ม่วงทิม' },
  { code: '130', name: 'ทัศนีย์ มณีศรี' },
  { code: '131', name: 'ฤทธิพร จันทะคุณ' },
  { code: '132', name: 'สันทัศน์ สีสุราช' },
  { code: '133', name: 'กรกช เกตุสุธรรม' },
  { code: '134', name: 'นางลำดวน ฟองจางวาง' },
  { code: '135', name: 'ฮัก เสนานุช' },
  { code: '136', name: 'นางสมเผื่อน จันทร์แสง' },
  { code: '137', name: 'นายพยุง เม่นขาว' },
  { code: '138', name: 'นางบุญหลาย โทจำปา' },
  { code: '139', name: 'นางขวัญเรือน มหาการเกตุ' },
  { code: '140', name: 'นางวิลาวัลย์ จันทะคุณ' },
  { code: '141', name: 'ประดับ จันทะคุณ' },
  { code: '142', name: 'ยลดา ป้องคูหลวง' },
  { code: '143', name: 'ไกรสร เขียวใจยา' },
  { code: '144', name: 'ชำรุด มาคงทอง' },
  { code: '145', name: 'ฟอง อินปัน' },
  { code: '146', name: 'เสี่ยน คำพัน' },
  { code: '147', name: 'สมนึก อุ้ยสละ' },
  { code: '148', name: 'อารี จันทะวงษ์' },
  { code: '149', name: 'ภัทรวุฒิ สีฟอง' },
  { code: '150', name: 'ดุจดาว เนตรแสงสี' },
  { code: '151', name: 'ศุภร จันทะคุณ' },
  { code: '152', name: 'สุนันทา จันทะคุณ' },
  { code: '153', name: 'ลอด สิริมาตร' },
  { code: '154', name: 'วัชรินทร์ สีไพร' },
  { code: '155', name: 'ประฐม บัวองค์' },
  { code: '156', name: 'นาย หมู่ จันทะคุณ' },
  { code: '157', name: 'นาง ไหว ยั่งยืน' },
  { code: '158', name: 'นาย จีรศักดิ์ มาคงทอง' },
  { code: '159', name: 'นาง เต็ม ภูสิตตา' },
  { code: '160', name: 'ประทุมทิพ บุญผาง' }
];
window.SEED_MEMBERS = SEED_MEMBERS;

async function seedInitialMembers() {
  try {
    if (isDesktopApp()) {
      const count = await window.desktopDB.count('members');
      if (count < 100 && typeof SEED_MEMBERS !== 'undefined' && SEED_MEMBERS.length > 0) {
        console.log('Seeding SQLite with members...');
        for (const m of SEED_MEMBERS) {
          const exists = await window.desktopDB.select('members', ['id'], { code: m.code });
          if (!exists || exists.length === 0) {
            await window.desktopDB.insert('members', m);
          }
        }
      }
    }
    if (sb && !isAppOffline()) {
      const { count } = await sb.from('members').select('*', { count: 'exact', head: true });
      if (!count || count < 100) {
        await sb.from('members').upsert(SEED_MEMBERS, { onConflict: 'code' });
      }
    }
  } catch (err) {
    console.error('Auto seed members error:', err);
  }
}

// ========== DESKTOP APP & CLOUD SYNC SYSTEM ==========
// isDesktopApp and isAppOffline are provided by js/db.js

async function getOfflineMembers(query) {
  if (isDesktopApp()) {
    try {
      const results = await window.desktopDB.search('members', query, ['code', 'name']);
      return results || [];
    } catch (e) {
      console.error('getOfflineMembers SQLite error:', e);
      return [];
    }
  }
  return [];
}

async function saveOfflineTransaction(payload) {
  if (isDesktopApp()) {
    const localPayload = { ...payload };
    delete localPayload.id;
    
    // SQLite insert
    const inserted = await window.desktopDB.insert('transactions', {
      ...localPayload,
      trips: typeof payload.trips === 'string' ? payload.trips : JSON.stringify(payload.trips || []),
      trips_detail: typeof payload.trips_detail === 'string' ? payload.trips_detail : JSON.stringify(payload.trips_detail || []),
      synced: 0
    });

    // Add to sync queue
    await window.desktopDB.insert('sync_queue', {
      table_name: 'transactions',
      action: 'INSERT',
      row_data: JSON.stringify({
        ...payload,
        trips: typeof payload.trips === 'string' ? payload.trips : JSON.stringify(payload.trips || []),
        trips_detail: typeof payload.trips_detail === 'string' ? payload.trips_detail : JSON.stringify(payload.trips_detail || [])
      }),
      local_id: inserted.id
    });

    return { ...payload, id: inserted.id };
  }
  return payload;
}

window.isSyncingData = window.isSyncingData || false;

async function syncOfflineData(bypassBusyFlag = false) {
  if (!bypassBusyFlag && window.isSyncingData) return;
  if (isAppOffline()) {
    showToast('ไม่สามารถซิงค์ได้เนื่องจากไม่มีอินเทอร์เน็ต', 'warning');
    return;
  }

  const ownSyncFlag = !bypassBusyFlag;
  if (ownSyncFlag) window.isSyncingData = true;
  if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache();
  showToast('กำลังซิงค์ข้อมูลกับคลาวด์...', 'info');

  try {
    if (isDesktopApp()) {
      window._inFullSync = true;
      if (typeof window.desktopDB.syncAll === 'function') {
        const syncRes = await window.desktopDB.syncAll();
        if (syncRes && syncRes.success) {
          showToast('ซิงค์ข้อมูลกับคลาวด์สมบูรณ์แล้ว (' + (syncRes.uploadedCount || 0) + ' รายการ)', 'success');
        } else {
          showToast(syncRes?.error || 'การซิงค์บางส่วนติดขัด (ข้อมูลในเครื่องปลอดภัย 100%)', 'warning');
        }
      } else {
        const uploadRes = await window.desktopDB.syncUpload();
        const pending = await window.desktopDB.syncStatus();
        if (uploadRes && uploadRes.success && (!pending || pending === 0)) {
          showToast('ซิงค์ข้อมูลขึ้นคลาวด์สำเร็จ ' + (uploadRes.count || 0) + ' รายการ!', 'success');
          try {
            await window.desktopDB.syncDownload();
          } catch (e) {}
        } else if (uploadRes && !uploadRes.success) {
          showToast(uploadRes.error || 'ยังไม่สามารถเชื่อมต่อเซิร์ฟเวอร์คลาวด์ได้', 'warning');
        } else if (pending > 0) {
          showToast('ยังมีข้อมูลค้างส่ง ' + pending + ' รายการ — ระงับการดาวน์โหลดทับเพื่อความปลอดภัย', 'warning');
        }
      }

      await loadSettings();
      if (typeof loadActiveSeason === 'function') await loadActiveSeason();
      if (typeof loadCurrentRound === 'function') await loadCurrentRound();
      // Refresh current UI section
      if (currentSection === 'dashboard' && typeof renderDashboard === 'function') await renderDashboard();
      if (currentSection === 'history' && typeof renderHistory === 'function') await renderHistory();
      if (currentSection === 'rounds' && typeof renderRounds === 'function') await renderRounds();
    } else {
      // On Web App
      await loadSettings();
      if (typeof loadActiveSeason === 'function') await loadActiveSeason();
      if (typeof loadCurrentRound === 'function') await loadCurrentRound();
      if (currentSection === 'dashboard' && typeof renderDashboard === 'function') await renderDashboard();
      if (currentSection === 'history' && typeof renderHistory === 'function') await renderHistory();
      if (currentSection === 'rounds' && typeof renderRounds === 'function') await renderRounds();
      showToast('ข้อมูลบนเว็บเชื่อมต่อกับเซิร์ฟเวอร์คลาวด์เรียบร้อยแล้ว', 'success');
    }
  } catch (err) {
    console.error('syncOfflineData error:', err);
    showToast('ไม่สามารถเชื่อมต่อคลาวด์ได้ในขณะนี้ (ข้อมูลในเครื่องปลอดภัย 100%)', 'warning');
  } finally {
    if (ownSyncFlag) {
      window._inFullSync = false;
      window.isSyncingData = false;
    }
  }
}

// saveOfflineRound has moved to js/rounds.js

// Hook Desktop DB Event Listeners (Sync Progress Modal & Zero Data Loss Shield)
if (typeof window !== 'undefined' && window.desktopDB) {
  if (typeof window.desktopDB.onSyncEvent === 'function') {
    window.desktopDB.onSyncEvent((data) => {
      if (!data) return;
      console.log('[SyncEvent]', data.type, data.message);
      if (data.type === 'upload_start') {
        window.isSyncingData = true;
        if (window.isManualSync) {
          showSyncProgressModal(data.total);
        }
      } else if (data.type === 'upload_progress') {
        window.isSyncingData = true;
        if (window.isManualSync) {
          updateSyncProgressModal(data.progress, data.total, data.detail || data.message, data.type);
        }
      } else if (data.type === 'upload_complete') {
        if (!window.isManualSync && !window._inFullSync) {
          window.isSyncingData = false;
        } else if (window.isManualSync) {
          const itemEl = document.getElementById('sync-modal-current-item');
          if (data.failedCount && data.failedCount > 0) {
            if (itemEl) itemEl.innerText = `ส่งสำเร็จ ${data.successCount} รายการ ติดขัด ${data.failedCount} รายการ`;
          } else {
            if (itemEl) itemEl.innerText = `อัปโหลดเสร็จสิ้น (${data.successCount || 0} รายการ) กำลังดาวน์โหลดข้อมูลล่าสุดจากคลาวด์...`;
          }
        }
      } else if (data.type === 'download_start') {
        window.isSyncingData = true;
        if (window.isManualSync) {
          const itemEl = document.getElementById('sync-modal-current-item');
          if (itemEl) itemEl.innerText = data.message || 'กำลังอัปเดตข้อมูลล่าสุดจากคลาวด์...';
        }
      } else if (data.type === 'download_complete') {
        if (!window.isManualSync && !window._inFullSync) {
          window.isSyncingData = false;
        } else if (window.isManualSync) {
          const itemEl = document.getElementById('sync-modal-current-item');
          if (itemEl) itemEl.innerText = data.message || 'อัปเดตข้อมูลจากคลาวด์เรียบร้อยแล้ว';
        }
      } else if (data.type === 'upload_error' || data.type === 'download_error') {
        if (!window.isManualSync && !window._inFullSync) {
          window.isSyncingData = false;
        } else if (window.isManualSync) {
          const itemEl = document.getElementById('sync-modal-current-item');
          if (itemEl) itemEl.innerText = data.message || 'เกิดข้อผิดพลาดในการซิงค์';
        }
      }
    });
  }
}

// ========== AUTO-UPDATE SYSTEM (electron-updater + GitHub) ==========
let isManualUpdateCheck = false;

async function initAutoUpdater() {
  if (typeof window.desktopUpdater === 'undefined') {
    const verEl = document.getElementById('app-current-version-text');
    if (verEl) {
      verEl.textContent = 'เวอร์ชันปัจจุบัน: v1.3.33 (เว็บแอพ)';
    }
    return;
  }

  try {
    const version = await window.desktopUpdater.getVersion();
    const verEl = document.getElementById('app-current-version-text');
    if (verEl && version) {
      verEl.textContent = `เวอร์ชันปัจจุบัน: v${version}`;
    }
  } catch (e) {
    console.warn('Error fetching app version:', e);
  }

  if (window._desktopUpdaterStatusBound) return;
  window._desktopUpdaterStatusBound = true;

  window.desktopUpdater.onStatus((data) => {
    console.log('[Updater UI Status]', data);
    const banner = document.getElementById('auto-updater-banner');
    const titleEl = document.getElementById('updater-title');
    const descEl = document.getElementById('updater-desc');
    const progressContainer = document.getElementById('updater-progress-container');
    const progressBar = document.getElementById('updater-progress-bar');
    const restartBtn = document.getElementById('updater-restart-btn');
    const statusDetail = document.getElementById('app-update-status-detail');

    if (!banner) return;

    if (data.status === 'checking') {
      if (statusDetail) statusDetail.textContent = 'กำลังตรวจสอบการอัปเดตจาก GitHub Releases...';
    } else if (data.status === 'available') {
      banner.style.display = 'block';
      if (titleEl) titleEl.textContent = `พบเวอร์ชันใหม่ (v${data.version})`;
      if (descEl) descEl.textContent = 'กำลังดาวน์โหลดไฟล์อัปเดตในเบื้องหลัง...';
      if (progressContainer) progressContainer.style.display = 'block';
      if (progressBar) progressBar.style.width = '5%';
      if (restartBtn) restartBtn.style.display = 'none';
      if (statusDetail) statusDetail.textContent = `พบเวอร์ชันใหม่ v${data.version} กำลังดาวน์โหลด...`;
    } else if (data.status === 'downloading') {
      banner.style.display = 'block';
      if (progressContainer) progressContainer.style.display = 'block';
      if (progressBar) progressBar.style.width = `${data.percent}%`;
      if (descEl) descEl.textContent = `กำลังดาวน์โหลดอัปเดต: ${data.percent}%`;
    } else if (data.status === 'downloaded') {
      banner.style.display = 'block';
      if (titleEl) titleEl.textContent = `ดาวน์โหลดเวอร์ชัน v${data.version} สำเร็จ!`;
      if (descEl) descEl.textContent = 'พร้อมติดตั้งแล้ว กดปุ่มด้านขวาเพื่อรีสตาร์ทและอัปเดตทันที';
      if (progressContainer) progressContainer.style.display = 'none';
      if (restartBtn) restartBtn.style.display = 'inline-flex';
      if (statusDetail) statusDetail.textContent = `ดาวน์โหลด v${data.version} เรียบร้อยแล้ว พร้อมติดตั้ง`;
      showToast(`ดาวน์โหลดอัปเดต v${data.version} เสร็จแล้ว! คลิกแถบแจ้งเตือนเพื่อติดตั้ง`);
    } else if (data.status === 'not-available') {
      if (statusDetail) statusDetail.textContent = `โปรแกรมเป็นเวอร์ชันล่าสุดแล้ว (v${data.version || ''})`;
      if (isManualUpdateCheck) {
        showToast('โปรแกรมเป็นเวอร์ชันล่าสุดแล้ว ไม่พบการอัปเดต');
        isManualUpdateCheck = false;
      }
    } else if (data.status === 'error') {
      if (statusDetail) statusDetail.textContent = 'ไม่สามารถตรวจสอบการอัปเดตได้ (ออฟไลน์หรือยังไม่มี Release)';
      if (isManualUpdateCheck) {
        showToast('ไม่สามารถตรวจสอบอัปเดตได้: ' + (data.message || ''), 'error');
        isManualUpdateCheck = false;
      }
    }
  });
}

async function manualCheckForUpdate() {
  if (typeof window.desktopUpdater === 'undefined') {
    showToast('ฟังก์ชันนี้ใช้ได้เฉพาะบนโปรแกรม Desktop เท่านั้น', 'warning');
    return;
  }
  isManualUpdateCheck = true;
  showToast('กำลังตรวจสอบการอัปเดตจาก GitHub Releases...', 'info');
  try {
    const res = await window.desktopUpdater.check();
    if (res && res.success === false) {
      showToast(res.message || 'ไม่สามารถตรวจสอบอัปเดตได้ในขณะนี้', 'warning');
      isManualUpdateCheck = false;
    }
  } catch (err) {
    showToast('ตรวจสอบไม่สำเร็จ: ' + err.message, 'error');
    isManualUpdateCheck = false;
  }
}

function applyAppUpdate() {
  if (typeof window.desktopUpdater === 'undefined') return;
  showToast('กำลังรีสตาร์ทโปรแกรมเพื่อติดตั้งอัปเดต...', 'info');
  setTimeout(() => {
    window.desktopUpdater.install();
  }, 1000);
}

function dismissUpdaterBanner() {
  const banner = document.getElementById('auto-updater-banner');
  if (banner) banner.style.display = 'none';
}

// ========== INITIALIZATION ==========
// loadRememberedCredentials is provided by js/auth.js

async function init() {
  updatePlantationLogo();
  initAutoUpdater();

  // Supabase init (reuse shared singleton client from js/db.js to avoid duplicate createClient)
  try {
    if (!sb && typeof initSupabaseClient === 'function') {
      sb = initSupabaseClient();
    } else if (!sb && typeof window.supabase !== 'undefined') {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      window.sb = sb;
    }
  } catch (err) {
    console.warn('Supabase client init error:', err);
  }

  // If in desktop app, initialize seeds and check SQLite
  if (isDesktopApp()) {
    try {
      const count = await window.desktopDB.count('members');
      if (count === 0 && typeof SEED_MEMBERS !== 'undefined' && SEED_MEMBERS.length > 0) {
        for (const m of SEED_MEMBERS) {
          await window.desktopDB.insert('members', m);
        }
      }

      // Only pull lightweight app_users sync during init() when on login screen & queue empty.
      // (Avoids 165+ redundant unbatched SQLite fsync writes on every Desktop startup; showApp() runs batched syncAll()!)
      let initPendingQueue = 0;
      try {
        if (typeof window.desktopDB.syncStatus === 'function') {
          initPendingQueue = await window.desktopDB.syncStatus();
        }
      } catch (e) {}

      const hasActiveAuthSession = (typeof checkAuth === 'function') && checkAuth();

      // Sync app_users from Supabase into SQLite when on Login screen so all staff can log in offline
      if (!hasActiveAuthSession && sb && !isAppOffline() && initPendingQueue === 0) {
        try {
          const { data: cloudUsers } = await sb.from('app_users').select('*');
          if (cloudUsers && cloudUsers.length > 0) {
            for (const u of cloudUsers) {
              const existing = await window.desktopDB.query('SELECT id FROM app_users WHERE LOWER(username) = LOWER(?)', [u.username]);
              const normRole = u.role === 'admin' ? 'admin' : 'user';
              if (existing && existing.length > 0) {
                await window.desktopDB.update('app_users', {
                  display_name: u.display_name || '',
                  position: u.position || '',
                  role: normRole,
                  password: u.password
                }, { id: existing[0].id });
              } else {
                await window.desktopDB.insert('app_users', {
                  username: u.username,
                  password: u.password,
                  display_name: u.display_name || '',
                  position: u.position || '',
                  role: normRole
                });
              }
            }
          }
        } catch (uErr) {
          console.warn('Desktop sync users on init error:', uErr);
        }
      }

      // Auto-heal: normalize UUID round_ids to integer IDs & remove duplicate transactions
      try {
        const rounds = await window.desktopDB.query('SELECT id, supabase_id FROM purchase_rounds') || [];
        for (const r of rounds) {
          if (r.supabase_id) {
            await window.desktopDB.run('UPDATE transactions SET round_id = ? WHERE round_id = ?', [r.id, String(r.supabase_id)]);
          }
        }
        const dupes = await window.desktopDB.query(`
          SELECT member_code, round_id, final_weight, COUNT(*) as cnt, GROUP_CONCAT(id) as ids
          FROM transactions
          GROUP BY member_code, round_id, final_weight
          HAVING COUNT(*) > 1
        `) || [];
        for (const d of dupes) {
          if (!d.ids) continue;
          const ids = String(d.ids).split(',').map(Number).filter(n => !isNaN(n));
          if (ids.length < 2) continue;
          const placeholders = ids.map(() => '?').join(',');
          const rows = await window.desktopDB.query(
            `SELECT id, supabase_id, date, created_at, rubber_type, gross_weight, total_price, trip_count, trips FROM transactions WHERE id IN (${placeholders}) ORDER BY id ASC`,
            ids
          ) || [];

          // Safe duplicate check: NEVER delete distinct bills (different supabase_ids, rubber_type, gross_weight, total_price, trips, or >5s apart)!
          const removedSet = new Set();
          for (let i = 0; i < rows.length; i++) {
            if (removedSet.has(rows[i].id)) continue;
            const r1 = rows[i];
            const sid1 = (r1.supabase_id && r1.supabase_id !== 'null' && r1.supabase_id !== 'undefined') ? String(r1.supabase_id).trim() : '';
            const t1 = new Date(r1.date || r1.created_at || 0).getTime();

            for (let j = i + 1; j < rows.length; j++) {
              if (removedSet.has(rows[j].id)) continue;
              const r2 = rows[j];
              const sid2 = (r2.supabase_id && r2.supabase_id !== 'null' && r2.supabase_id !== 'undefined') ? String(r2.supabase_id).trim() : '';
              const t2 = new Date(r2.date || r2.created_at || 0).getTime();

              // Different valid cloud IDs = definitely two legitimate distinct transactions!
              if (sid1 && sid2 && sid1 !== sid2) continue;

              // Must match rubber_type, gross_weight, total_price, and trip_count (prevents deleting distinct equal-weight bills!)
              if (String(r1.rubber_type || 'cup') !== String(r2.rubber_type || 'cup')) continue;
              if (Math.abs(Number(r1.gross_weight || 0) - Number(r2.gross_weight || 0)) >= 0.01) continue;
              if (Math.abs(Number(r1.total_price || 0) - Number(r2.total_price || 0)) >= 0.01) continue;
              if (Number(r1.trip_count || 1) !== Number(r2.trip_count || 1)) continue;

              // Only treat as accidental duplicate/cloud-echo if timestamps are within 5 seconds (or <= 2s when both are unsynced offline bills)
              const timeDiffMs = (!isNaN(t1) && !isNaN(t2)) ? Math.abs(t1 - t2) : Infinity;
              const maxWindowMs = (!sid1 && !sid2) ? 2000 : 5000;
              if (timeDiffMs > maxWindowMs) continue;

              // Keep the row that has a supabase_id (or the earlier ID if both match)
              const remId = (!sid1 && sid2) ? r1.id : r2.id;
              removedSet.add(remId);
              await window.desktopDB.run('DELETE FROM transactions WHERE id = ?', [remId]);
              await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND local_id = ?', [remId]);
              if (remId === r1.id) break;
            }
          }
        }

        // Auto-heal: Detect and remove duplicate transactions with the same supabase_id
        const dupSupabase = await window.desktopDB.query(`
          SELECT supabase_id, COUNT(*) as cnt, GROUP_CONCAT(id) as ids
          FROM transactions
          WHERE supabase_id IS NOT NULL AND supabase_id != ''
          GROUP BY supabase_id
          HAVING cnt > 1
        `) || [];

        for (const d of dupSupabase) {
          if (!d.ids) continue;
          const ids = String(d.ids).split(',').map(Number);
          // Keep the first ID, remove the rest
          const keepId = ids[0];
          const removeIds = ids.slice(1);
          for (const remId of removeIds) {
            await window.desktopDB.run('DELETE FROM transactions WHERE id = ?', [remId]);
            await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND local_id = ?', [remId]);
          }
        }

        // Unique index idx_transactions_supabase_id is already guaranteed by database/schema.js on DB init
      } catch (healErr) {
        console.warn('Auto-heal error:', healErr);
      }
    } catch (e) {
      console.warn('Desktop seed check error:', e);
    }
  }

  let isAuth = checkAuth();
  if (!isAuth && isAppOffline()) {
    const storedUser = localStorage.getItem('rb_user') || sessionStorage.getItem('rb_user');
    if (storedUser) {
      try {
        currentUser = JSON.parse(storedUser);
        isAuth = true;
      } catch (e) {}
    }
  }

  if (isAuth) {
    showLoading();
    if (!isDesktopApp() && sb && !isAppOffline()) {
      await seedInitialMembers();
    }
    await showApp();
    hideLoading();
  } else if (checkMemberAuth()) {
    showLoading();
    try { await loadSettings(); } catch (e) { /* ignore */ }
    if (typeof isFeatureEnabled === 'function' && !isFeatureEnabled('member_portal')) {
      if (typeof handleMemberLogout === 'function') handleMemberLogout();
      if (typeof showToast === 'function') showToast('ระบบพอร์ทัลสมาชิกถูกปิดใช้งานโดยผู้ดูแลระบบ', 'warning');
    } else {
      await showMemberPortalApp();
    }
    hideLoading();
  } else {
    document.getElementById('login-page').style.display = 'flex';
    document.getElementById('app').classList.remove('active');
    const mpPage = document.getElementById('member-portal-page');
    if (mpPage) mpPage.style.display = 'none';
    if (typeof loadRememberedCredentials === 'function') {
      try { loadRememberedCredentials(); } catch (e) {}
    }
    try { await loadSettings(); } catch (e) { /* ignore */ }
  }
}

document.addEventListener('DOMContentLoaded', init);

// Global shortcut: Ctrl + Enter to save transaction on Purchase page
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    if (typeof currentSection !== 'undefined' && currentSection === 'purchase') {
      e.preventDefault();
      saveTransaction();
    }
  }
});

// Cleanup realtime channel on window close / navigation
window.addEventListener('beforeunload', () => {
  cleanupRealtimeSubscriptions();
});


// ========================================================
// 🌿 ระบบจัดการฤดูกาล (Season Management System)
// ========================================================

/**
 * โหลดข้อมูลฤดูกาลที่กำลัง Active อยู่ในปัจจุบัน
 */
async function loadActiveSeason() {
  try {
    let activeSeason = null;

    if (isDesktopApp()) {
      // 1. ซิงค์กับ Cloud Supabase เข้า SQLite ก่อน (เฉพาะเมื่อไม่มีคิว seasons ค้างส่ง) เพื่อคง local integer ID + supabase_id ไว้เสมอ
      if (sb && !isAppOffline()) {
        try {
          const pendingSeasons = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'seasons' LIMIT 1");
          if (!pendingSeasons || pendingSeasons.length === 0) {
            const { data: cloudSeasons, error: csErr } = await sb.from('seasons').select('*').order('id', { ascending: true });
            if (!csErr && Array.isArray(cloudSeasons) && cloudSeasons.length > 0) {
              for (const cs of cloudSeasons) {
                const ex = await window.desktopDB.query(
                  'SELECT id, name, is_active, supabase_id FROM seasons WHERE supabase_id = ? OR name = ? LIMIT 1',
                  [String(cs.id), cs.name || '']
                );
                const isAct = (cs.is_active === true || cs.is_active === 1) ? 1 : 0;
                if (ex && ex.length > 0) {
                  const row = ex[0];
                  // Skip redundant SQLite disk write if local season already matches Cloud
                  if (row.name !== (cs.name || 'ฤดูกาล 2569') || Number(row.is_active) !== isAct || String(row.supabase_id || '') !== String(cs.id)) {
                    await window.desktopDB.update('seasons', {
                      name: cs.name || 'ฤดูกาล 2569',
                      is_active: isAct,
                      supabase_id: String(cs.id),
                      synced: 1
                    }, { id: row.id });
                  }
                } else {
                  await window.desktopDB.insert('seasons', {
                    name: cs.name || 'ฤดูกาล 2569',
                    is_active: isAct,
                    created_at: cs.created_at || new Date().toISOString(),
                    supabase_id: String(cs.id),
                    synced: 1
                  });
                }
              }
            }
          }
        } catch (e) { /* fallback ใช้ข้อมูล local */ }
      }

      // 2. อ่านแถวจาก SQLite เสมอ เพื่อให้ currentActiveSeason.id เป็น Local ID และมี supabase_id ครบ
      const activeList = await window.desktopDB.query(
        'SELECT * FROM seasons WHERE is_active = 1 ORDER BY id DESC LIMIT 1'
      );
      if (activeList && activeList.length > 0) {
        activeSeason = activeList[0];
      } else {
        const closedList = await window.desktopDB.query(
          'SELECT * FROM seasons ORDER BY id DESC LIMIT 1'
        );
        if (closedList && closedList.length > 0) {
          activeSeason = closedList[0]; // คงสถานะปิดฤดูกาลจริง (is_active = 0)
        }
      }
    } else if (sb && !isAppOffline()) {
      // 2. ดึงจาก Supabase (Web App)
      try {
        const { data, error } = await sb.from('seasons')
          .select('*')
          .eq('is_active', true)
          .order('id', { ascending: false })
          .limit(1);
        if (!error && data && data.length > 0) {
          activeSeason = data[0];
        } else if (!error) {
          const { data: lastClosed } = await sb.from('seasons').select('*').order('id', { ascending: false }).limit(1);
          if (lastClosed && lastClosed.length > 0) {
            activeSeason = lastClosed[0];
          }
        }
      } catch (e) { /* table might not exist yet */ }
    }

    // Default fallback to 'ฤดูกาล 2569' เฉพาะกรณีฐานข้อมูลยังไม่มีฤดูกาลเลย
    if (!activeSeason) {
      activeSeason = {
        id: 1,
        name: localStorage.getItem('active_season_name') || 'ฤดูกาล 2569',
        is_active: 1
      };
    }

    currentActiveSeason = activeSeason;
    try {
      localStorage.setItem('active_season_name', activeSeason.name);
      localStorage.setItem('active_season_id', String(activeSeason.id));
    } catch (e) {}

    renderActiveSeasonUI();
    return currentActiveSeason;
  } catch (err) {
    console.error('loadActiveSeason error:', err);
    if (!currentActiveSeason) {
      currentActiveSeason = { id: 1, name: 'ฤดูกาล 2569', is_active: 1 };
    }
    renderActiveSeasonUI();
    return currentActiveSeason;
  }
}

function renderActiveSeasonUI() {
  const badgeEl = document.getElementById('active-season-badge');
  if (!badgeEl) return;

  const isSeasonOpen = Boolean(currentActiveSeason && (currentActiveSeason.is_active === 1 || currentActiveSeason.is_active === true));
  if (currentActiveSeason && currentActiveSeason.name && isSeasonOpen) {
    badgeEl.textContent = currentActiveSeason.name;
    badgeEl.className = 'badge badge-green';
    badgeEl.style.background = '';
    badgeEl.style.color = '';
  } else if (currentActiveSeason && currentActiveSeason.name) {
    badgeEl.textContent = `${currentActiveSeason.name} (ปิดฤดูกาลแล้ว)`;
    badgeEl.className = 'badge badge-gray';
    badgeEl.style.background = '';
    badgeEl.style.color = '';
  } else {
    badgeEl.textContent = 'ยังไม่ได้เปิดฤดูกาล';
    badgeEl.className = 'badge badge-gray';
    badgeEl.style.background = '';
    badgeEl.style.color = '';
  }
}

/**
 * เปิด Modal กรอกชื่อฤดูกาลใหม่
 */
function openCreateSeasonModal() {
  const modal = document.getElementById('create-season-modal');
  const input = document.getElementById('new-season-name-input');
  if (!modal) return;

  const currentThaiYear = new Date().getFullYear() + 543;
  if (input) {
    input.value = 'ฤดูกาล ' + currentThaiYear;
  }

  modal.classList.add('show');
  setTimeout(() => { if (input) { input.focus(); input.select(); } }, 150);
}

/**
 * ปิด Modal กรอกชื่อฤดูกาลใหม่
 */
function closeCreateSeasonModal() {
  const modal = document.getElementById('create-season-modal');
  if (modal) modal.classList.remove('show');
}

/**
 * บันทึกเปิดฤดูกาลใหม่:
 * 1. ปิดฤดูกาลเดิมทั้งหมด (is_active = false)
 * 2. สร้างฤดูกาลใหม่ (is_active = true)
 */
async function saveNewSeason() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  const input = document.getElementById('new-season-name-input');
  const seasonName = input ? input.value.trim() : '';

  if (!seasonName) {
    showToast('กรุณากรอกชื่อฤดูกาล', 'error');
    if (input) input.focus();
    return;
  }

  showLoading();
  try {
    const nowIso = new Date().toISOString();

    // 1. กรณีเป็น Desktop SQLite
    if (isDesktopApp()) {
      // 1.1 เก็บรายการฤดูกาลเดิมที่ยังเปิดอยู่ เพื่อคิวปิดบน Cloud หากออฟไลน์
      const prevActiveSeasons = await window.desktopDB.query('SELECT id, name, supabase_id FROM seasons WHERE is_active = 1') || [];
      await window.desktopDB.run('UPDATE seasons SET is_active = 0, closed_at = ? WHERE is_active = 1', [nowIso]);
      
      // 1.2 เพิ่มฤดูกาลใหม่
      const newSeason = await window.desktopDB.insert('seasons', {
        name: seasonName,
        is_active: 1,
        created_at: nowIso
      });

      // 1.3 ซิงค์ขึ้น Supabase ถ้าออนไลน์ (หรือเข้าคิวทั้งการปิดฤดูกาลเดิม + สร้างฤดูกาลใหม่หากออฟไลน์)
      let cloudClosedPrev = false;
      let cloudSynced = false;
      if (sb && !isAppOffline()) {
        try {
          let { error: closePrevErr } = await sb.from('seasons').update({ is_active: false, closed_at: nowIso }).eq('is_active', true);
          if (closePrevErr && closePrevErr.message && closePrevErr.message.includes('closed_at')) {
            ({ error: closePrevErr } = await sb.from('seasons').update({ is_active: false }).eq('is_active', true));
          }
          if (!closePrevErr) cloudClosedPrev = true;
          const { data, error: cErr } = await sb.from('seasons').insert({
            name: seasonName,
            is_active: true,
            created_at: nowIso
          }).select().single();

          if (!cErr && data && newSeason && newSeason.id) {
            await window.desktopDB.update('seasons', { supabase_id: String(data.id), synced: 1 }, { id: newSeason.id });
            newSeason.supabase_id = String(data.id);
            cloudSynced = true;
          }
        } catch (syncErr) {
          console.warn('Sync new season to cloud failed:', syncErr);
        }
      }
      if (!cloudClosedPrev) {
        for (const oldS of prevActiveSeasons) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'seasons',
            action: 'UPDATE',
            row_data: JSON.stringify({ supabase_id: oldS.supabase_id || null, name: oldS.name, is_active: false, closed_at: nowIso }),
            local_id: oldS.id
          });
        }
      }
      if (!cloudSynced && newSeason && newSeason.id) {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'seasons',
          action: 'INSERT',
          row_data: JSON.stringify({ name: seasonName, is_active: true, created_at: nowIso }),
          local_id: newSeason.id
        });
      }
      currentActiveSeason = newSeason || { name: seasonName, is_active: 1 };
    } 
    // 2. กรณีเป็น Web App (Supabase)
    else if (sb && !isAppOffline()) {
      // 2.1 ปิดฤดูกาลเดิม
      let { error: closePrevErr } = await sb.from('seasons').update({ is_active: false, closed_at: nowIso }).eq('is_active', true);
      if (closePrevErr && closePrevErr.message && closePrevErr.message.includes('closed_at')) {
        ({ error: closePrevErr } = await sb.from('seasons').update({ is_active: false }).eq('is_active', true));
      }
      if (closePrevErr) throw closePrevErr;

      // 2.2 เพิ่มฤดูกาลใหม่
      const { data, error } = await sb.from('seasons').insert({
        name: seasonName,
        is_active: true,
        created_at: nowIso
      }).select().single();

      if (error) throw error;
      currentActiveSeason = data;
    } else {
      throw new Error('ไม่สามารถเปิดฤดูกาลใหม่ขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    try {
      localStorage.setItem('active_season_name', currentActiveSeason?.name || seasonName);
      if (currentActiveSeason?.id !== undefined && currentActiveSeason?.id !== null) {
        localStorage.setItem('active_season_id', String(currentActiveSeason.id));
      }
    } catch (e) {}

    renderActiveSeasonUI();
    closeCreateSeasonModal();
    showToast('เปิด "' + seasonName + '" สำเร็จเรียบร้อย!', 'success');
  } catch (err) {
    showToast('เกิดข้อผิดพลาดในการเปิดฤดูกาล: ' + err.message, 'error');
  }
  hideLoading();
}


// ========== SEASON SUMMARY & REPORTING ==========
let cachedSeasonSummaryMembers = [];

/**
 * เปิด Modal สรุปข้อมูลประจำฤดูกาล
 */
async function openSeasonSummaryModal() {
  const modal = document.getElementById('season-summary-modal');
  if (!modal) return;

  if (!currentActiveSeason) {
    await loadActiveSeason();
  }

  const seasonName = currentActiveSeason ? currentActiveSeason.name : 'ฤดูกาล 2569';
  const titleEl = document.getElementById('season-summary-title');
  if (titleEl) {
    titleEl.textContent = seasonName + (currentActiveSeason?.is_active ? ' (กำลังเปิดใช้งาน)' : ' (ปิดฤดูกาลแล้ว)');
  }

  modal.classList.add('show');
  await loadAndRenderSeasonSummary();
}

/**
 * ปิด Modal สรุปข้อมูลประจำฤดูกาล
 */
function closeSeasonSummaryModal() {
  const modal = document.getElementById('season-summary-modal');
  if (modal) modal.classList.remove('show');
}

/**
 * ดึงข้อมูลและคำนวณสถิติทั้งฤดูกาล
 */
async function loadAndRenderSeasonSummary() {
  showLoading();
  try {
    let rounds = [];
    let transactions = [];

    const activeSeasonId = currentActiveSeason ? currentActiveSeason.id : 1;
    const activeSeasonSupabaseId = currentActiveSeason && currentActiveSeason.supabase_id ? currentActiveSeason.supabase_id : null;

    if (isDesktopApp()) {
      // 1. ดึงเฉพาะ rounds ของฤดูกาลนี้ (ไม่ดึง season_id IS NULL จากฤดูกาลอื่นมาปน)
      if (activeSeasonSupabaseId) {
        rounds = await window.desktopDB.query(
          'SELECT id, supabase_id, title FROM purchase_rounds WHERE season_id = ? OR season_id = ?',
          [activeSeasonId, activeSeasonSupabaseId]
        ) || [];
      } else {
        rounds = await window.desktopDB.query(
          'SELECT id, supabase_id, title FROM purchase_rounds WHERE season_id = ?',
          [activeSeasonId]
        ) || [];
      }

      // รวบรวม ID ทั้งหมดของรอบในฤดูกาล (ทั้ง int และ UUID)
      const roundIds = [];
      rounds.forEach(r => {
        if (r.id) roundIds.push(String(r.id));
        if (r.supabase_id) roundIds.push(String(r.supabase_id));
      });

      if (roundIds.length > 0) {
        const placeholders = roundIds.map(() => '?').join(',');
        transactions = await window.desktopDB.query(
          `SELECT * FROM transactions WHERE round_id IN (${placeholders}) ORDER BY date ASC`,
          roundIds
        ) || [];
      }
    } else if (sb && !isAppOffline()) {
      // Web App Supabase
      try {
        let rData = [];
        const res = await sb.from('purchase_rounds').select('id, title').eq('season_id', activeSeasonId);
        if (!res.error) {
          rData = res.data || [];
        } else if (res.error.message && res.error.message.includes('season_id')) {
          // ตาราง purchase_rounds บน Cloud ยังไม่มีคอลัมน์ season_id
          const { data } = await sb.from('purchase_rounds').select('id, title');
          rData = data || [];
        }
        rounds = rData;
        const roundIds = rounds.map(r => r.id);
        if (roundIds.length > 0) {
          const { data: tData } = await fetchAllSupabaseRows(() =>
            sb.from('transactions').select('*').in('round_id', roundIds).order('date', { ascending: true })
          );
          transactions = tData || [];
        } else {
          // ฤดูกาลใหม่ที่ยังไม่มีรอบรับซื้อ ต้องแสดง 0 รอบ / 0 บิล (ไม่ดึงทั้งฐานข้อมูลมาปน)
          transactions = [];
        }
      } catch (e) {
        console.warn('Supabase season summary query failed:', e);
      }
    }

    // คำนวณยอดรวมทั้งสิ้น (Grand Totals)
    let totalWeight = 0;
    let totalAmount = 0;
    let totalYardFee = 0;
    const memberMap = {};

    transactions.forEach(t => {
      const w = Number(t.final_weight || t.net_weight || 0);
      const a = Number(t.total_price || 0);
      const defaultFee = (cachedSettings && cachedSettings.yard_fee !== undefined && cachedSettings.yard_fee !== null && !isNaN(Number(cachedSettings.yard_fee))) ? Number(cachedSettings.yard_fee) : 0.50;
      const feeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : defaultFee;

      totalWeight += w;
      totalAmount += a;
      totalYardFee += (w * feeRate);

      const code = normalizeMemberCodeStr(t.member_code || '000');
      if (!memberMap[code]) {
        memberMap[code] = {
          code: t.member_code || '-',
          name: t.member_name || '-',
          trips: 0,
          weight: 0,
          amount: 0
        };
      }
      memberMap[code].trips += (Number(t.trip_count) || 1);
      memberMap[code].weight += w;
      memberMap[code].amount += a;
    });

    // ปัดเศษให้แม่นยำ
    totalWeight = Math.round(totalWeight * 100) / 100;
    totalAmount = Math.round(totalAmount * 100) / 100;
    totalYardFee = Math.round(totalYardFee * 100) / 100;

    // อัปเดตการ์ดสถิติ
    const wEl = document.getElementById('season-summary-weight');
    const aEl = document.getElementById('season-summary-amount');
    const fEl = document.getElementById('season-summary-fee');
    const rEl = document.getElementById('season-summary-rounds');

    if (wEl) wEl.innerHTML = `${formatNumber(totalWeight)} <span style="font-size:0.85rem; font-weight:normal; color:var(--text-muted);">กก.</span>`;
    if (aEl) aEl.innerHTML = `${formatNumber(totalAmount)} <span style="font-size:0.85rem; font-weight:normal; color:var(--text-muted);">บาท</span>`;
    if (fEl) fEl.innerHTML = `${formatNumber(totalYardFee)} <span style="font-size:0.85rem; font-weight:normal; color:var(--text-muted);">บาท</span>`;
    if (rEl) rEl.innerHTML = `${rounds.length} รอบ <span style="font-size:0.85rem; font-weight:normal; color:var(--text-muted);">(${transactions.length} บิล)</span>`;

    // เรียงลำดับสมาชิกตามรหัส
    cachedSeasonSummaryMembers = Object.values(memberMap).sort((a, b) => {
      const codeA = parseInt(a.code.replace(/\D/g, '')) || 0;
      const codeB = parseInt(b.code.replace(/\D/g, '')) || 0;
      return codeA - codeB;
    });

    renderSeasonMemberSummaryTable(cachedSeasonSummaryMembers);
  } catch (err) {
    showToast('เกิดข้อผิดพลาดในการคำนวณสรุปฤดูกาล: ' + err.message, 'error');
  }
  hideLoading();
}

/**
 * เรนเดอร์ตารางสรุปรายสมาชิกในฤดูกาล
 */
function renderSeasonMemberSummaryTable(membersList) {
  const tbody = document.getElementById('season-summary-table-body');
  if (!tbody) return;

  if (!membersList || membersList.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--text-muted);">ไม่พบรายการขายในฤดูกาลนี้</td></tr>';
    return;
  }

  tbody.innerHTML = membersList.map((m, idx) => {
    let formattedCode = String(m.code || '');
    if (!formattedCode.startsWith('ก')) {
      formattedCode = 'ก' + formattedCode.padStart(5, '0');
    }

    return `
      <tr>
        <td style="text-align: center; color: var(--text-muted);">${idx + 1}</td>
        <td style="text-align: center;"><span class="badge badge-gray">${escapeHTML(formattedCode)}</span></td>
        <td style="font-weight: 600;">${escapeHTML(m.name)}</td>
        <td style="text-align: center;">${m.trips} เที่ยว</td>
        <td style="text-align: right; font-weight: 600;">${formatNumber(m.weight)} กก.</td>
        <td style="text-align: right; font-weight: 700; color: var(--gold);">${formatNumber(m.amount)} ฿</td>
      </tr>
    `;
  }).join('');
}

/**
 * ฟิลเตอร์ค้นหาสมาชิกในตารางสรุป
 */
let _seasonSearchTimer = null;
function filterSeasonMemberSummary(keyword) {
  clearTimeout(_seasonSearchTimer);
  const run = () => {
    const q = (keyword || '').trim().toLowerCase();
    if (!q) {
      renderSeasonMemberSummaryTable(cachedSeasonSummaryMembers);
      return;
    }

    const filtered = cachedSeasonSummaryMembers.filter(m => 
      (m.code && m.code.toLowerCase().includes(q)) ||
      (m.name && m.name.toLowerCase().includes(q))
    );
    renderSeasonMemberSummaryTable(filtered);
  };
  if (!keyword || !String(keyword).trim()) run();
  else _seasonSearchTimer = setTimeout(run, 180);
}

/**
 * ส่งออกรายงานสรุปประจำฤดูกาลเป็นไฟล์ Excel
 */
async function exportSeasonToExcel() {
  if (!cachedSeasonSummaryMembers || cachedSeasonSummaryMembers.length === 0) {
    showToast('ไม่มีข้อมูลสำหรับส่งออก Excel', 'warning');
    return;
  }

  try {
    if (typeof XLSX === 'undefined' && typeof window.ensureXlsxLoaded === 'function') {
      await window.ensureXlsxLoaded();
    }
    if (typeof XLSX === 'undefined') {
      showToast('ไม่พบไลบรารี XLSX สำหรับส่งออกไฟล์', 'error');
      return;
    }

    const seasonName = currentActiveSeason ? currentActiveSeason.name : 'ฤดูกาล 2569';
    const excelData = cachedSeasonSummaryMembers.map((m, idx) => ({
      'ลำดับ': idx + 1,
      'รหัสสมาชิก': m.code,
      'ชื่อ-นามสกุล': m.name,
      'จำนวนเที่ยว': m.trips,
      'น้ำหนักรวม (กก.)': Number(m.weight.toFixed(2)),
      'ยอดเงินรวม (บาท)': Number(m.amount.toFixed(2))
    }));

    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'สรุปรายสมาชิก');

    const fileName = 'รายงานสรุป_' + seasonName.replace(/\s+/g, '_') + '.xlsx';
    XLSX.writeFile(wb, fileName);
    showToast('ดาวน์โหลดไฟล์ ' + fileName + ' สำเร็จแล้ว!', 'success');
  } catch (err) {
    showToast('ส่งออก Excel ไม่สำเร็จ: ' + err.message, 'error');
  }
}

/**
 * สั่งพิมพ์รายงานสรุปประจำฤดูกาล
 */
function printSeasonSummary() {
  if (!cachedSeasonSummaryMembers || cachedSeasonSummaryMembers.length === 0) {
    showToast('ไม่มีข้อมูลสำหรับพิมพ์รายงาน', 'warning');
    return;
  }

  const seasonName = escapeHTML(currentActiveSeason ? currentActiveSeason.name : 'ฤดูกาล 2569');
  const plantName = escapeHTML(cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก');
  const yardFeeRate = (cachedSettings && cachedSettings.yard_fee !== undefined && cachedSettings.yard_fee !== null && !isNaN(Number(cachedSettings.yard_fee))) ? Number(cachedSettings.yard_fee) : 0.50;
  const wText = escapeHTML(document.getElementById('season-summary-weight')?.innerText || '0.00 กก.');
  const aText = escapeHTML(document.getElementById('season-summary-amount')?.innerText || '0.00 บาท');
  const fText = escapeHTML(document.getElementById('season-summary-fee')?.innerText || '0.00 บาท');
  const rText = escapeHTML(document.getElementById('season-summary-rounds')?.innerText || '0 รอบ');

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    showToast('เบราว์เซอร์บล็อกป็อปอัป กรุณาอนุญาตป็อปอัปเพื่อพิมพ์รายงาน', 'warning');
    return;
  }

  let tableRows = cachedSeasonSummaryMembers.map((m, idx) => `
    <tr>
      <td style="border:1px solid #333; padding:6px; text-align:center;">${idx + 1}</td>
      <td style="border:1px solid #333; padding:6px; text-align:center;">${escapeHTML(m.code)}</td>
      <td style="border:1px solid #333; padding:6px;">${escapeHTML(m.name)}</td>
      <td style="border:1px solid #333; padding:6px; text-align:center;">${m.trips}</td>
      <td style="border:1px solid #333; padding:6px; text-align:right;">${formatNumber(m.weight)}</td>
      <td style="border:1px solid #333; padding:6px; text-align:right;">${formatNumber(m.amount)}</td>
    </tr>
  `).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>รายงานสรุป ${seasonName} - ${plantName}</title>
      <style>
        body { font-family: 'Sarabun', sans-serif; padding: 20px; color: #000; }
        h2, h3 { margin: 4px 0; text-align: center; }
        .stats-box { display: flex; justify-content: space-around; border: 1px solid #000; padding: 10px; margin: 15px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
        th { background: #f0f0f0; border: 1px solid #333; padding: 6px; }
        .lucide { width: 14px; height: 14px; stroke: currentColor; stroke-width: 1.85; fill: none; display: inline-block; vertical-align: -2px; }
        @media print { button { display: none; } }
      </style>
    </head>
    <body>
      <h2>${plantName}</h2>
      <h3>รายงานสรุปยอดการรับซื้อ ${seasonName}</h3>
      <div style="text-align:center; font-size:12px; color:#555;">พิมพ์ ณ วันที่ ${new Date().toLocaleDateString('th-TH')} ${new Date().toLocaleTimeString('th-TH')}</div>
      <div class="stats-box">
        <div><strong>น้ำหนักยางรวม:</strong> ${wText}</div>
        <div><strong>ยอดเงินจ่ายสมาชิก:</strong> ${aText}</div>
        <div><strong>เงินกองทุนลาน (${yardFeeRate.toFixed(2)}฿):</strong> ${fText}</div>
        <div><strong>จำนวนรอบ/บิล:</strong> ${rText}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th>ลำดับ</th>
            <th>รหัส</th>
            <th>ชื่อ-นามสกุล</th>
            <th>เที่ยว</th>
            <th>น้ำหนักรวม (กก.)</th>
            <th>ยอดเงินรวม (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
      <script>
        window.onload = function() { window.print(); }
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * ยืนยันปิดฤดูกาล (สิ้นสุดหน้ายาง)
 */
async function confirmCloseSeason() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  const seasonName = currentActiveSeason ? currentActiveSeason.name : 'ฤดูกาล 2569';
  if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการปิด ' + seasonName + ' (สิ้นสุดหน้ายาง)?\n\nเมื่อปิดแล้ว ข้อมูลประวัติทั้งฤดูกาลจะถูกเก็บไว้อย่างปลอดภัย และสามารถเปิดฤดูกาลใหม่ได้')) {
    return;
  }

  showLoading();
  try {
    const activeId = currentActiveSeason ? currentActiveSeason.id : 1;
    const nowIso = new Date().toISOString();

    if (isDesktopApp()) {
      await window.desktopDB.run('UPDATE seasons SET is_active = 0, closed_at = ? WHERE id = ?', [nowIso, activeId]);
      const cloudSeasonId = currentActiveSeason?.supabase_id || null;
      let cloudClosed = false;
      if (sb && !isAppOffline()) {
        try {
          if (cloudSeasonId) {
            let { error: cErr } = await sb.from('seasons').update({ is_active: false, closed_at: nowIso }).eq('id', cloudSeasonId);
            if (cErr && cErr.message && cErr.message.includes('closed_at')) {
              ({ error: cErr } = await sb.from('seasons').update({ is_active: false }).eq('id', cloudSeasonId));
            }
            if (!cErr) cloudClosed = true;
          } else {
            let { error: cErr } = await sb.from('seasons').update({ is_active: false, closed_at: nowIso }).eq('name', seasonName).eq('is_active', true);
            if (cErr && cErr.message && cErr.message.includes('closed_at')) {
              ({ error: cErr } = await sb.from('seasons').update({ is_active: false }).eq('name', seasonName).eq('is_active', true));
            }
            if (!cErr) cloudClosed = true;
          }
        } catch (e) {}
      }
      if (!cloudClosed) {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'seasons',
          action: 'UPDATE',
          row_data: JSON.stringify({ supabase_id: cloudSeasonId, name: seasonName, is_active: false, closed_at: nowIso }),
          local_id: activeId
        });
      }
    } else if (sb && !isAppOffline()) {
      let { error: closeErr } = await sb.from('seasons').update({ is_active: false, closed_at: nowIso }).eq('id', activeId);
      if (closeErr && closeErr.message && closeErr.message.includes('closed_at')) {
        ({ error: closeErr } = await sb.from('seasons').update({ is_active: false }).eq('id', activeId));
      }
      if (closeErr) throw closeErr;
    } else {
      throw new Error('ไม่สามารถปิดฤดูกาลขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (currentActiveSeason) {
      currentActiveSeason.is_active = 0;
      currentActiveSeason.closed_at = nowIso;
    }
    try {
      localStorage.setItem('active_season_name', seasonName);
      localStorage.setItem('active_season_id', String(activeId));
    } catch (e) {}
    renderActiveSeasonUI();
    closeSeasonSummaryModal();
    showToast('ปิด ' + seasonName + ' สำเร็จเรียบร้อย!', 'success');
  } catch (err) {
    showToast('ปิดฤดูกาลไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}
