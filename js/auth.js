/**
 * js/auth.js - Authentication & User Management Layer
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * Version: 2.0 (Phase 2 Refactoring)
 */

(function (window) {
  'use strict';

  // ========== 1. GLOBAL STATE & SESSION GETTERS ==========
  // แชร์ State ผ่าน window เพื่อให้ทุกโมดูลและ index.html เข้าถึงข้อมูลชุดเดียวกัน
  window.currentUser = window.currentUser || null;
  window.currentMemberUser = window.currentMemberUser || null;

  /**
   * ตรวจสอบ Session การล็อกอินของเจ้าหน้าที่ (Staff / Admin)
   */
  function checkAuth() {
    const isLogged = sessionStorage.getItem('rb_session') === 'logged_in';
    const storedUser = sessionStorage.getItem('rb_user');
    if (isLogged && storedUser) {
      try {
        window.currentUser = JSON.parse(storedUser);
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  /**
   * ตรวจสอบ Session การล็อกอินของสมาชิก (Member Portal)
   */
  function checkMemberAuth() {
    const isMemberLogged = sessionStorage.getItem('rb_member_session') === 'logged_in';
    const storedMember = sessionStorage.getItem('rb_member_user');
    if (isMemberLogged && storedMember) {
      try {
        window.currentMemberUser = JSON.parse(storedMember);
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  /**
   * สลับแท็บฟอร์มล็อกอินระหว่าง เจ้าหน้าที่ <-> สมาชิก
   */
  function switchLoginRole(role) {
    const staffBtn = document.getElementById('role-btn-staff');
    const memberBtn = document.getElementById('role-btn-member');
    const staffForm = document.getElementById('login-form');
    const memberForm = document.getElementById('member-login-form');
    const errorEl = document.getElementById('login-error');

    if (errorEl) errorEl.classList.remove('show');

    if (role === 'member') {
      if (staffBtn) staffBtn.classList.remove('active');
      if (memberBtn) memberBtn.classList.add('active');
      if (staffForm) staffForm.style.display = 'none';
      if (memberForm) memberForm.style.display = 'block';
    } else {
      if (memberBtn) memberBtn.classList.remove('active');
      if (staffBtn) staffBtn.classList.add('active');
      if (memberForm) memberForm.style.display = 'none';
      if (staffForm) staffForm.style.display = 'block';
    }
  }

  /**
   * ซ่อน/แสดงรหัสผ่านฟอร์มเจ้าหน้าที่
   */
  function togglePasswordVisibility() {
    const pwdInput = document.getElementById('login-password');
    const openEye = document.getElementById('eye-icon-open');
    const closedEye = document.getElementById('eye-icon-closed');
    if (!pwdInput) return;
    if (pwdInput.type === 'password') {
      pwdInput.type = 'text';
      if (openEye) openEye.style.display = 'none';
      if (closedEye) closedEye.style.display = 'block';
    } else {
      pwdInput.type = 'password';
      if (openEye) openEye.style.display = 'block';
      if (closedEye) closedEye.style.display = 'none';
    }
  }

  /**
   * ซ่อน/แสดงรหัสผ่านแบบทั่วไปพร้อมสลับไอคอนตาเปิด/ตาปิด (ใช้ได้ทุกช่องทั้งมือถือ/เว็บ/Desktop)
   */
  function togglePasswordField(inputId, btnEl) {
    const pwdInput = document.getElementById(inputId);
    if (!pwdInput) return;
    const isHidden = pwdInput.type === 'password';
    pwdInput.type = isHidden ? 'text' : 'password';
    if (btnEl) {
      const openIcon = btnEl.querySelector('.pwd-eye-open');
      const closedIcon = btnEl.querySelector('.pwd-eye-closed');
      if (openIcon && closedIcon) {
        openIcon.style.display = isHidden ? 'none' : 'block';
        closedIcon.style.display = isHidden ? 'block' : 'none';
      }
      btnEl.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
    }
  }

  /**
   * ซ่อน/แสดงรหัสผ่านฟอร์มสมาชิก
   */
  function toggleMemberPasswordVisibility(btnEl) {
    const targetBtn = btnEl || document.getElementById('toggle-member-password-btn');
    togglePasswordField('member-login-password', targetBtn);
  }

  /**
   * โหลด Username เจ้าหน้าที่ที่บันทึกไว้ในจำรหัสผ่าน
   */
  function loadRememberedCredentials() {
    try {
      const savedUser = localStorage.getItem('rb_remember_user');
      if (savedUser) {
        const userEl = document.getElementById('login-username');
        if (userEl) userEl.value = savedUser;
      }
    } catch (e) {}
  }

  // ========== 2. STAFF / ADMIN LOGIN & LOGOUT ==========

  /**
   * จัดการการล็อกอินของเจ้าหน้าที่ (Desktop SQLite / Supabase Cloud / Fallback)
   * ใช้ Progressive Password Migration ผ่าน window.verifyPassword()
   */
  async function handleLogin() {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');

    if (!username || !password) {
      if (errorEl) {
        errorEl.textContent = 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน';
        errorEl.classList.add('show');
      }
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading('กำลังเข้าสู่ระบบ...');
    try {
      let loggedUser = null;
      let needsRehash = false;
      let newHash = null;

      // 1. Desktop SQLite Authentication (Instant offline 100%)
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        try {
          const users = await window.desktopDB.query('SELECT * FROM app_users WHERE LOWER(username) = LOWER(?)', [username]);
          if (users && users.length > 0) {
            for (const u of users) {
              const verifyRes = await window.verifyPassword(password, u.password, u.username);
              if (verifyRes.isValid) {
                loggedUser = u;
                if (verifyRes.needsRehash && verifyRes.newHash) {
                  needsRehash = true;
                  newHash = verifyRes.newHash;
                  await window.desktopDB.update('app_users', { password: newHash }, { id: u.id });
                }
                break;
              }
            }
          }
        } catch (e) {
          console.warn('[auth.js] Desktop login SQLite error:', e);
        }

        // If not found in SQLite, try Supabase cloud lookup (if online) and cache into SQLite!
        if (!loggedUser && window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
          try {
            const safeLikeUser = String(username || '').trim().replace(/[\\%_*]/g, '\\$&');
            const { data: rawCloudUsers } = await window.sb.from('app_users').select('*').ilike('username', safeLikeUser);
            const cloudUsers = (rawCloudUsers || []).filter(u => String(u.username || '').trim().toLowerCase() === String(username || '').trim().toLowerCase());
            if (cloudUsers.length > 0) {
              for (const u of cloudUsers) {
                const verifyRes = await window.verifyPassword(password, u.password, u.username);
                if (verifyRes.isValid) {
                  loggedUser = u;
                  if (verifyRes.needsRehash && verifyRes.newHash) {
                    needsRehash = true;
                    newHash = verifyRes.newHash;
                    await window.sb.from('app_users').update({ password: newHash }).eq('id', u.id);
                  }
                  const existing = await window.desktopDB.query('SELECT id FROM app_users WHERE LOWER(username) = LOWER(?)', [u.username]);
                  if (existing && existing.length > 0) {
                    await window.desktopDB.update('app_users', {
                      display_name: u.display_name || '',
                      position: u.position || '',
                      role: u.role === 'admin' ? 'admin' : 'user',
                      password: newHash || u.password
                    }, { id: existing[0].id });
                  } else {
                    await window.desktopDB.insert('app_users', {
                      username: u.username,
                      password: newHash || u.password,
                      display_name: u.display_name || '',
                      position: u.position || '',
                      role: u.role === 'admin' ? 'admin' : 'user'
                    });
                  }
                  break;
                }
              }
            }
          } catch (cloudErr) {
            console.warn('[auth.js] Desktop cloud fallback login error:', cloudErr);
          }
        }

        // Default Admin User fallback ONLY when app_users table is completely empty (prevents backdoor after real users exist!)
        if (!loggedUser) {
          let existingUserCount = 0;
          try { existingUserCount = await window.desktopDB.count('app_users'); } catch (e) {}
          if (existingUserCount === 0) {
            const isDefaultAdmin = (username.toUpperCase() === 'SANSUANG' || username.toLowerCase() === 'admin');
            if (isDefaultAdmin && (password === 'admin' || password === 'SANSUANG')) {
              loggedUser = {
                id: 'desktop-admin',
                username: username,
                display_name: 'ผู้ดูแลระบบ (Admin)',
                role: 'admin'
              };
            }
          }
        }
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        // 2. Web Mode: Try Supabase authentication
        try {
          const safeLikeUser = String(username || '').trim().replace(/[\\%_*]/g, '\\$&');
          const { data: rawUsers, error } = await window.sb.from('app_users')
            .select('*')
            .ilike('username', safeLikeUser);
          const users = (rawUsers || []).filter(u => String(u.username || '').trim().toLowerCase() === String(username || '').trim().toLowerCase());

          if (!error && users.length > 0) {
            for (const u of users) {
              const verifyRes = await window.verifyPassword(password, u.password, u.username);
              if (verifyRes.isValid) {
                loggedUser = u;
                if (verifyRes.needsRehash && verifyRes.newHash) {
                  await window.sb.from('app_users').update({ password: verifyRes.newHash }).eq('id', u.id);
                }
                // Cache hashed user locally for Web App offline login
                try {
                  const cachedList = JSON.parse(localStorage.getItem('cached_app_users') || '[]');
                  const userSnap = {
                    id: u.id,
                    username: u.username,
                    password: verifyRes.newHash || u.password,
                    display_name: u.display_name || u.username,
                    role: u.role === 'admin' ? 'admin' : 'user'
                  };
                  const idx = cachedList.findIndex(x => String(x.username || '').toLowerCase() === String(u.username || '').toLowerCase());
                  if (idx >= 0) cachedList[idx] = userSnap;
                  else cachedList.push(userSnap);
                  localStorage.setItem('cached_app_users', JSON.stringify(cachedList));
                } catch (ce) {}
                break;
              }
            }
          }
        } catch (e) {
          console.warn('[auth.js] app_users online check error:', e);
        }

        // Fallback: Check settings table if app_users query didn't find user
        if (!loggedUser) {
          try {
            const { data: setArr } = await window.sb.from('settings').select('admin_username, admin_password').eq('id', 1);
            const setData = setArr && setArr[0];
            if (setData && username.toLowerCase() === (setData.admin_username || '').toLowerCase()) {
              const verifyRes = await window.verifyPassword(password, setData.admin_password, username);
              if (verifyRes.isValid) {
                const finalHash = verifyRes.newHash || (await window.hashPassword(password, username));
                try {
                  const { data: newUser } = await window.sb.from('app_users').insert({
                    username: setData.admin_username,
                    password: finalHash,
                    display_name: 'ผู้ดูแลระบบ',
                    role: 'admin'
                  }).select().maybeSingle();
                  if (newUser) loggedUser = newUser;
                } catch (e) { /* ignore */ }

                if (!loggedUser) {
                  loggedUser = {
                    id: 'admin-fallback',
                    username: setData.admin_username,
                    display_name: 'ผู้ดูแลระบบ',
                    role: 'admin'
                  };
                }
              }
            }
          } catch (e) {}
        }
      }

      // 3. Offline Authentication Fallback (Web App ONLY — Desktop already checked SQLite app_users above!)
      const isDesktopMode = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
      if (!loggedUser && !isDesktopMode) {
        try {
          const cachedUsers = JSON.parse(localStorage.getItem('cached_app_users') || '[]');
          for (const u of cachedUsers) {
            if (u.username?.toLowerCase() === username.toLowerCase()) {
              const verifyRes = await window.verifyPassword(password, u.password, u.username);
              if (verifyRes.isValid) {
                loggedUser = u;
                break;
              }
            }
          }
        } catch (e) {}

        if (!loggedUser) {
          let cachedUsersCount = 0;
          try { cachedUsersCount = JSON.parse(localStorage.getItem('cached_app_users') || '[]').length; } catch (e) {}
          if (cachedUsersCount === 0 && typeof window.isAppOffline === 'function' && window.isAppOffline()) {
            const isDefaultAdminUser = (username.toUpperCase() === 'SANSUANG' || username.toLowerCase() === 'admin');
            if (isDefaultAdminUser && (password === 'admin' || password === 'SANSUANG')) {
              loggedUser = {
                id: 'offline-admin',
                username: username,
                display_name: 'ผู้ดูแลระบบ (Admin)',
                role: 'admin'
              };
            }
          }
        }
      }

      if (loggedUser) {
        window.currentUser = {
          id: loggedUser.id,
          username: loggedUser.username,
          display_name: loggedUser.display_name || loggedUser.username,
          role: loggedUser.role === 'admin' ? 'admin' : 'user'
        };
        sessionStorage.setItem('rb_session', 'logged_in');
        sessionStorage.setItem('rb_user', JSON.stringify(window.currentUser));
        localStorage.setItem('rb_user', JSON.stringify(window.currentUser));
        if (errorEl) errorEl.classList.remove('show');

        // Dismiss mobile keyboard & reset viewport scroll cleanly (prevents iOS stuck zoom)
        try {
          if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
          }
          window.scrollTo(0, 0);
          setTimeout(() => window.scrollTo(0, 0), 60);
        } catch (e) {}

        // Record login access cleanly (max 2s wait so login stays snappy even on weak 4G)
        if (typeof window.recordAccessActivity === 'function' && window.currentUser) {
          try {
            await Promise.race([
              window.recordAccessActivity(
                window.currentUser.role === 'admin' ? 'admin' : 'staff',
                window.currentUser.username,
                window.currentUser.display_name || window.currentUser.username,
                true
              ),
              new Promise(r => setTimeout(r, 2000))
            ]);
          } catch (e) {}
        }
        // Show App UI
        if (typeof window.showApp === 'function') {
          await window.showApp();
        }
        if (typeof window.showToast === 'function') {
          window.showToast(`ยินดีต้อนรับ คุณ${window.currentUser.display_name}!`, 'success');
        }
      } else {
        if (errorEl) {
          errorEl.textContent = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
          errorEl.classList.add('show');
        }
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = 'เกิดข้อผิดพลาด: ' + (err.message || err);
        errorEl.classList.add('show');
      }
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * จัดการการออกจากระบบของเจ้าหน้าที่
   */
  function handleLogout() {
    if (typeof window.cleanupRealtimeSubscriptions === 'function') {
      window.cleanupRealtimeSubscriptions();
    }
    if (typeof window.invalidateWebCache === 'function') {
      window.invalidateWebCache();
    }
    sessionStorage.removeItem('rb_session');
    sessionStorage.removeItem('rb_user');
    localStorage.removeItem('rb_user');
    window.currentUser = null;
    if (typeof window.applyUserIconPack === 'function') window.applyUserIconPack('pro');
    if (typeof window.resetSuperAdminAccessActivityState === 'function') window.resetSuperAdminAccessActivityState();
    if (typeof window.currentSection !== 'undefined') window.currentSection = 'dashboard';

    const appEl = document.getElementById('app');
    if (appEl) appEl.classList.remove('active');

    const mpPage = document.getElementById('member-portal-page');
    if (mpPage) mpPage.style.display = 'none';

    const loginPage = document.getElementById('login-page');
    if (loginPage) loginPage.style.display = 'flex';

    const userIn = document.getElementById('login-username');
    const passIn = document.getElementById('login-password');
    if (userIn) userIn.value = '';
    if (passIn) {
      passIn.value = '';
      passIn.type = 'password';
    }

    const errorEl = document.getElementById('login-error');
    if (errorEl) errorEl.classList.remove('show');
  }

  // ========== 3. MEMBER LOGIN & LOGOUT ==========

  /**
   * ดึงรหัสผ่านสมาชิกที่เก็บไว้ใน LocalStorage Cache
   */
  function getStoredMemberPassword(code) {
    if (!code) return null;
    try {
      const pwdMap = JSON.parse(localStorage.getItem('member_passwords_cache_v1') || '{}');
      const norm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(code) : code;
      return pwdMap[code] || pwdMap[norm] || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * บันทึกรหัสผ่านสมาชิกลงใน LocalStorage Cache
   */
  function setStoredMemberPassword(code, hashedPwd) {
    if (!code) return;
    try {
      const pwdMap = JSON.parse(localStorage.getItem('member_passwords_cache_v1') || '{}');
      const norm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(code) : code;
      pwdMap[code] = hashedPwd;
      pwdMap[norm] = hashedPwd;
      localStorage.setItem('member_passwords_cache_v1', JSON.stringify(pwdMap));
    } catch (e) {}
  }

  /**
   * ลบรหัสผ่านสมาชิกที่ค้างอยู่ใน LocalStorage Cache (ป้องกันรหัสเก่าค้างเครื่อง)
   */
  function clearStoredMemberPassword(code) {
    if (!code) return;
    try {
      const pwdMap = JSON.parse(localStorage.getItem('member_passwords_cache_v1') || '{}');
      const norm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(code) : code;
      delete pwdMap[code];
      delete pwdMap[norm];
      localStorage.setItem('member_passwords_cache_v1', JSON.stringify(pwdMap));
    } catch (e) {}
  }

  /**
   * จัดการการล็อกอินของสมาชิก (Member Portal)
   * ใช้รหัสผ่านจากฐานข้อมูล (Supabase/SQLite) เป็นแหล่งข้อมูลหลักเพียงแหล่งเดียว
   * เพื่อไม่ให้รหัสผ่านเก่าจาก Cache เครื่องอื่นใช้งานได้หลังเปลี่ยนรหัส
   */
  let _isMemberLoggingIn = false;

  async function handleMemberLogin() {
    if (_isMemberLoggingIn) return;
    if (typeof window.isFeatureEnabled === 'function' && !window.isFeatureEnabled('member_portal')) {
      const errEl = document.getElementById('login-error');
      if (errEl) {
        errEl.textContent = 'ระบบพอร์ทัลสมาชิกยังไม่เปิดใช้งานสำหรับกลุ่มนี้';
        errEl.classList.add('show');
      }
      return;
    }
    const rawCode = document.getElementById('member-login-code').value.trim();
    const rawPassword = document.getElementById('member-login-password').value.trim();
    const errorEl = document.getElementById('login-error');

    if (!rawCode || !rawPassword) {
      if (errorEl) {
        errorEl.textContent = 'กรุณากรอกรหัสสมาชิกและรหัสผ่าน';
        errorEl.classList.add('show');
      }
      return;
    }

    _isMemberLoggingIn = true;
    if (typeof window.showLoading === 'function') window.showLoading('กำลังเข้าสู่ระบบสมาชิก...');
    try {
      const codeNormalized = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(rawCode) : rawCode;
      const escNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNormalized) : codeNormalized;
      const escRaw = window.escapePostgrestVal ? window.escapePostgrestVal(rawCode) : rawCode;
      const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());

      // ค้นหาข้อมูลสมาชิกจาก Supabase (เมื่อออนไลน์) / Desktop SQLite / Offline Cache
      let memberMatch = null;
      let loadedFromDB = false;

      // 1. หากออนไลน์ ให้ดึงข้อมูลล่าสุดจาก Supabase ก่อนเสมอ (ทั้งฝั่งเว็บและ Desktop) เพื่อให้รหัสผ่านที่เปลี่ยนจากมือถือมีผลทันทีทุกเครื่อง
      if (isOnline) {
        try {
          const { data: cloudMembers, error } = await window.sb.from('members')
            .select('*')
            .or(`code.eq.${escNorm},code.eq.${escRaw}`);

          if (!error && cloudMembers && cloudMembers.length > 0) {
            memberMatch = cloudMembers[0];
            loadedFromDB = true;

            // ซิงค์ข้อมูลล่าสุด (รวมถึงรหัสผ่านใหม่จาก Cloud) ลง SQLite ใน Desktop ด้วย
            if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
              try {
                const localRows = await window.desktopDB.query('SELECT id, password FROM members WHERE code = ? OR code = ?', [memberMatch.code, codeNormalized]);
                const syncFields = {
                  name: memberMatch.name,
                  phone: memberMatch.phone || '',
                  account_no: memberMatch.account_no || ''
                };
                if (Object.prototype.hasOwnProperty.call(memberMatch, 'password')) {
                  syncFields.password = memberMatch.password || '';
                }
                if (Object.prototype.hasOwnProperty.call(memberMatch, 'share_count') && memberMatch.share_count !== null && memberMatch.share_count !== undefined) {
                  syncFields.share_count = Number(memberMatch.share_count);
                }
                if (localRows && localRows.length > 0) {
                  await window.desktopDB.update('members', syncFields, { id: localRows[0].id });
                  // หาก Cloud ยังไม่มีคอลัมน์ password ให้คงค่าจาก SQLite ไว้ตรวจ
                  if (!Object.prototype.hasOwnProperty.call(memberMatch, 'password') && localRows[0].password) {
                    memberMatch.password = localRows[0].password;
                  }
                }
              } catch (syncErr) {
                console.warn('[auth.js] Sync cloud member to SQLite error:', syncErr);
              }
            }
          }
        } catch (e) {
          console.warn('[auth.js] Members table cloud query error:', e);
        }
      }

      // 2. Fallback: อ่านจาก Desktop SQLite (กรณีออฟไลน์หรือ Cloud ตอบไม่ทัน)
      if (!memberMatch && typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        try {
          const members = await window.desktopDB.query('SELECT * FROM members WHERE code = ? OR code = ?', [codeNormalized, rawCode]);
          if (members && members.length > 0) {
            memberMatch = members[0];
            loadedFromDB = true;
          }
        } catch (e) {}
      }

      // 3. Fallback: เว็บออฟไลน์
      if (!memberMatch && typeof window.isAppOffline === 'function' && window.isAppOffline()) {
        try {
          if (typeof window.getOfflineMembers === 'function') {
            const offlineMembers = await window.getOfflineMembers(rawCode);
            if (offlineMembers && offlineMembers.length > 0) {
              memberMatch = offlineMembers.find(m => (window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(m.code) : m.code) === codeNormalized || m.code === rawCode) || offlineMembers[0];
            }
          }
        } catch (e) {}
      }

      // 4. Fallback: SEED_MEMBERS array
      if (!memberMatch && typeof window.SEED_MEMBERS !== 'undefined') {
        const seedFound = window.SEED_MEMBERS.find(m => (window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(m.code) : m.code) === codeNormalized || m.code === rawCode);
        if (seedFound) {
          memberMatch = { ...seedFound, phone: '', account_no: '', password: '' };
        }
      }

      if (!memberMatch) {
        if (errorEl) {
          errorEl.textContent = `ไม่พบรหัสสมาชิก "${rawCode}" ในระบบ`;
          errorEl.classList.add('show');
        }
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      const passInputNorm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(rawPassword) : rawPassword;
      const codeNorm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(memberMatch.code) : memberMatch.code;

      let isPasswordValid = false;
      let needsRehash = false;
      let newSaltedHash = null;

      // Single Source of Truth: เมื่อมีคอลัมน์ password จาก DB ให้เชื่อค่าใน DB เสมอ (ห้ามให้ Cache เก่ามาทับ!)
      const hasDbPasswordField = loadedFromDB && Object.prototype.hasOwnProperty.call(memberMatch, 'password');
      let targetStoredPwd = '';
      if (hasDbPasswordField) {
        targetStoredPwd = (memberMatch.password || '').trim();
        if (targetStoredPwd) {
          // อัปเดต localStorage cache ให้ตรงกับ DB ล่าสุดเสมอ
          setStoredMemberPassword(memberMatch.code, targetStoredPwd);
        } else {
          // ถ้าใน DB เป็นค่าว่าง (ยังไม่เคยตั้งหรือถูกรีเซ็ตเป็นค่าเริ่มต้น) ให้ล้าง Cache เก่าทิ้ง
          clearStoredMemberPassword(memberMatch.code);
        }
      } else {
        // กรณีออฟไลน์บนเว็บ (ไม่มี SQLite) หรือ Cloud ยังไม่ถูกเพิ่มคอลัมน์ password
        targetStoredPwd = (memberMatch.password || getStoredMemberPassword(memberMatch.code) || '').trim();
      }

      if (targetStoredPwd) {
        const verifyRes = await window.verifyPassword(rawPassword, targetStoredPwd, memberMatch.code);
        if (verifyRes.isValid) {
          isPasswordValid = true;
          if (verifyRes.needsRehash && verifyRes.newHash) {
            needsRehash = true;
            newSaltedHash = verifyRes.newHash;
          }
        } else if (targetStoredPwd === passInputNorm) {
          isPasswordValid = true;
          needsRehash = true;
          newSaltedHash = await window.hashPassword(rawPassword, memberMatch.code);
        }
      } else {
        // Phone and code fallback ONLY when no custom password is set
        if (memberMatch.phone && memberMatch.phone.trim() === rawPassword) {
          isPasswordValid = true;
        } else if (rawPassword === memberMatch.code || passInputNorm === codeNorm || rawPassword === codeNorm) {
          isPasswordValid = true;
        }
      }

      if (isPasswordValid) {
        // Background upgrade password hash silently
        if (needsRehash && newSaltedHash) {
          setStoredMemberPassword(memberMatch.code, newSaltedHash);
          if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
            try {
              await window.desktopDB.run('UPDATE members SET password = ? WHERE code = ? OR code = ?', [newSaltedHash, memberMatch.code, codeNorm]);
            } catch (e) {}
          }
          if (isOnline) {
            try {
              const escCode = window.escapePostgrestVal ? window.escapePostgrestVal(memberMatch.code) : memberMatch.code;
              const escNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;
              await window.sb.from('members').update({ password: newSaltedHash }).or(`code.eq.${escCode},code.eq.${escNorm}`);
            } catch (e) {}
          }
        }

        window.currentMemberUser = {
          code: memberMatch.code,
          name: memberMatch.name,
          account_no: memberMatch.account_no || '',
          phone: memberMatch.phone || '',
          share_count: (memberMatch.share_count !== undefined && memberMatch.share_count !== null) ? Number(memberMatch.share_count) : null
        };

        sessionStorage.setItem('rb_member_session', 'logged_in');
        sessionStorage.setItem('rb_member_user', JSON.stringify(window.currentMemberUser));
        if (errorEl) errorEl.classList.remove('show');

        // Dismiss mobile keyboard & reset viewport scroll cleanly (prevents iOS stuck zoom)
        try {
          if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
          }
          window.scrollTo(0, 0);
          setTimeout(() => window.scrollTo(0, 0), 60);
        } catch (e) {}

        // Record member login access cleanly before showing portal (max 2s wait so mobile stays snappy)
        if (typeof window.recordAccessActivity === 'function' && window.currentMemberUser) {
          try {
            await Promise.race([
              window.recordAccessActivity(
                'member',
                window.currentMemberUser.code,
                window.currentMemberUser.name || window.currentMemberUser.code,
                true
              ),
              new Promise(r => setTimeout(r, 2000))
            ]);
          } catch (e) {}
        }
        if (typeof window.showMemberPortalApp === 'function') {
          await window.showMemberPortalApp();
        }
        if (typeof window.showToast === 'function') {
          window.showToast(`ยินดีต้อนรับ คุณ${window.currentMemberUser.name}!`, 'success');
        }
      } else {
        if (errorEl) {
          errorEl.textContent = 'รหัสผ่านไม่ถูกต้อง (รหัสผ่านเริ่มต้นคือ รหัสสมาชิกของคุณ)';
          errorEl.classList.add('show');
        }
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ: ' + (err.message || err);
        errorEl.classList.add('show');
      }
    } finally {
      _isMemberLoggingIn = false;
      if (typeof window.hideLoading === 'function') window.hideLoading();
    }
  }

  /**
   * จัดการออกจากระบบของสมาชิก
   */
  function handleMemberLogout() {
    if (typeof window.cleanupMemberPortalRealtime === 'function') {
      window.cleanupMemberPortalRealtime();
    }
    sessionStorage.removeItem('rb_member_session');
    sessionStorage.removeItem('rb_member_user');
    window.currentMemberUser = null;
    if (typeof window.resetSuperAdminAccessActivityState === 'function') {
      window.resetSuperAdminAccessActivityState();
    }
    if (typeof window.resetMemberPortalState === 'function') {
      window.resetMemberPortalState();
    }

    const mpPage = document.getElementById('member-portal-page');
    if (mpPage) mpPage.style.display = 'none';

    const appEl = document.getElementById('app');
    if (appEl) appEl.classList.remove('active');

    const loginPage = document.getElementById('login-page');
    if (loginPage) loginPage.style.display = 'flex';

    const codeIn = document.getElementById('member-login-code');
    const passIn = document.getElementById('member-login-password');
    if (codeIn) codeIn.value = '';
    if (passIn) {
      passIn.value = '';
      passIn.type = 'password';
    }

    const errorEl = document.getElementById('login-error');
    if (errorEl) errorEl.classList.remove('show');

    // Restore staff/yard theme on login page so member portal theme never lingers
    if (typeof window.applyThemeMode === 'function') {
      const yardTheme = localStorage.getItem('setting_theme_mode') || 'light';
      window.applyThemeMode(yardTheme, false);
    }
  }

  // ========== 4. PASSWORD & PROFILE MANAGEMENT ==========

  /**
   * บันทึกแก้ไขชื่อแสดงส่วนตัวของเจ้าหน้าที่ (Profile)
   */
  async function saveProfileName() {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    const newName = document.getElementById('profile-display-name').value.trim();
    if (!newName) {
      if (typeof window.showToast === 'function') window.showToast('กรุณากรอกชื่อที่แสดง', 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
      const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());
      const isVirtualAdmin = ['desktop-admin', 'admin-fallback', 'offline-admin'].includes(String(window.currentUser?.id || ''));
      if (isDesktop) {
        let localUserId = window.currentUser.id;
        if (isVirtualAdmin) {
          const foundRows = window.currentUser?.username
            ? await window.desktopDB.query('SELECT id FROM app_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [window.currentUser.username])
            : [];
          if (!foundRows || foundRows.length === 0) {
            throw new Error('บัญชีแอดมินฉุกเฉินไม่มีข้อมูลในฐานข้อมูล กรุณาจัดการผู้ใช้จริงในเมนู "จัดการผู้ใช้"');
          }
          localUserId = foundRows[0].id;
        }
        await window.desktopDB.update('app_users', { display_name: newName }, { id: localUserId });
        let cloudOk = false;
        if (isOnline && window.currentUser.username) {
          try {
            const { data: cData, error: cErr } = await window.sb.from('app_users').update({ display_name: newName }).eq('username', window.currentUser.username).select();
            if (!cErr && cData && cData.length > 0) cloudOk = true;
          } catch (e) {}
        }
        if (!cloudOk && window.currentUser.username) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'app_users',
            action: 'UPDATE',
            row_data: JSON.stringify({ username: window.currentUser.username, display_name: newName }),
            local_id: localUserId
          });
        }
      } else if (isOnline) {
        if (isVirtualAdmin) {
          if (!window.currentUser?.username) {
            throw new Error('บัญชีแอดมินฉุกเฉินไม่สามารถแก้ไขโปรไฟล์ได้ กรุณาใช้บัญชีผู้ใช้จริง');
          }
          const { data: updRows, error } = await window.sb.from('app_users').update({
            display_name: newName
          }).eq('username', window.currentUser.username).select();
          if (error) throw error;
          if (!updRows || updRows.length === 0) {
            throw new Error('ไม่พบบัญชีผู้ใช้จริงบนระบบ กรุณาจัดการผู้ใช้ในเมนู "จัดการผู้ใช้"');
          }
        } else {
          const { error } = await window.sb.from('app_users').update({
            display_name: newName
          }).eq('id', window.currentUser.id);
          if (error) throw error;
        }
      } else {
        throw new Error('ไม่สามารถอัปเดตโปรไฟล์ขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }

      window.currentUser.display_name = newName;
      sessionStorage.setItem('rb_user', JSON.stringify(window.currentUser));
      try { localStorage.setItem('rb_user', JSON.stringify(window.currentUser)); } catch (e) {}
      if (typeof window.updateUserSidebarUI === 'function') window.updateUserSidebarUI();
      if (typeof window.renderIconPackPickerUI === 'function') window.renderIconPackPickerUI();

      if (typeof window.showToast === 'function') window.showToast('อัปเดตชื่อที่แสดงสำเร็จ!', 'success');
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('ไม่สามารถอัปเดตโปรไฟล์ได้: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * เปลี่ยนรหัสผ่านของเจ้าหน้าที่ (My Password)
   */
  async function changeMyPassword() {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    const oldPass = document.getElementById('profile-old-password').value;
    const newPass = document.getElementById('profile-new-password').value;
    const confirmPass = document.getElementById('profile-confirm-password').value;

    if (!oldPass || !newPass || !confirmPass) {
      if (typeof window.showToast === 'function') window.showToast('กรุณากรอกข้อมูลรหัสผ่านให้ครบทุกช่อง', 'error');
      return;
    }

    if (newPass !== confirmPass) {
      if (typeof window.showToast === 'function') window.showToast('รหัสผ่านใหม่กับยืนยันรหัสผ่านไม่ตรงกัน', 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
      const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());
      if (!isDesktop && !isOnline) {
        throw new Error('ไม่สามารถเปลี่ยนรหัสผ่านขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }
      const isVirtualAdmin = ['desktop-admin', 'admin-fallback', 'offline-admin'].includes(String(window.currentUser?.id || ''));
      let userCheck = null;
      let resolvedLocalUserId = window.currentUser.id;
      if (isDesktop) {
        const res = isVirtualAdmin
          ? (window.currentUser?.username
              ? await window.desktopDB.query('SELECT id, password, username FROM app_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [window.currentUser.username])
              : [])
          : await window.desktopDB.select('app_users', ['id', 'password', 'username'], { id: window.currentUser.id });
        userCheck = res && res.length > 0 ? res[0] : null;
        if (userCheck && userCheck.id !== undefined) resolvedLocalUserId = userCheck.id;
        if (isVirtualAdmin && !userCheck) {
          throw new Error('บัญชีแอดมินฉุกเฉินไม่มีข้อมูลในฐานข้อมูล กรุณาจัดการผู้ใช้จริงในเมนู "จัดการผู้ใช้"');
        }
      } else if (isOnline) {
        const q = isVirtualAdmin
          ? window.sb.from('app_users').select('id, password, username').eq('username', window.currentUser.username || '').maybeSingle()
          : window.sb.from('app_users').select('id, password, username').eq('id', window.currentUser.id).maybeSingle();
        const { data } = await q;
        userCheck = data;
        if (isVirtualAdmin && !userCheck) {
          throw new Error('บัญชีแอดมินฉุกเฉินไม่มีข้อมูลในระบบ กรุณาจัดการผู้ใช้จริงในเมนู "จัดการผู้ใช้"');
        }
      }

      const verifyOld = await window.verifyPassword(oldPass, userCheck ? userCheck.password : '', window.currentUser.username);
      if (!userCheck || !verifyOld.isValid) {
        if (typeof window.showToast === 'function') window.showToast('รหัสผ่านเดิมไม่ถูกต้อง', 'error');
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      const hashedNew = await window.hashPassword(newPass, window.currentUser.username);

      if (isDesktop) {
        await window.desktopDB.update('app_users', { password: hashedNew }, { id: resolvedLocalUserId });
        let cloudOk = false;
        if (isOnline && window.currentUser.username) {
          try {
            const { data: cData, error: cErr } = await window.sb.from('app_users').update({ password: hashedNew }).eq('username', window.currentUser.username).select();
            if (!cErr && cData && cData.length > 0) cloudOk = true;
          } catch (e) {}
        }
        if (!cloudOk && window.currentUser.username) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'app_users',
            action: 'UPDATE',
            row_data: JSON.stringify({ username: window.currentUser.username, password: hashedNew }),
            local_id: resolvedLocalUserId
          });
        }
      } else if (isOnline) {
        const targetId = userCheck.id || window.currentUser.id;
        const updQ = isVirtualAdmin
          ? window.sb.from('app_users').update({ password: hashedNew }).eq('username', window.currentUser.username)
          : window.sb.from('app_users').update({ password: hashedNew }).eq('id', targetId);
        const { error } = await updQ;
        if (error) throw error;
      }

      if (typeof window.showToast === 'function') window.showToast('เปลี่ยนรหัสผ่านส่วนตัวสำเร็จ!', 'success');
      document.getElementById('profile-old-password').value = '';
      document.getElementById('profile-new-password').value = '';
      document.getElementById('profile-confirm-password').value = '';
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * เปิด Modal เปลี่ยนรหัสผ่านของสมาชิก (Member Self-Service)
   */
  function openMemberChangePasswordModal() {
    if (!window.currentMemberUser) return;
    const modal = document.getElementById('mp-change-password-modal');
    const oldPwd = document.getElementById('mp-old-pwd');
    const newPwd = document.getElementById('mp-new-pwd');
    const confirmPwd = document.getElementById('mp-confirm-pwd');
    if (oldPwd) { oldPwd.value = ''; oldPwd.type = 'password'; }
    if (newPwd) { newPwd.value = ''; newPwd.type = 'password'; }
    if (confirmPwd) { confirmPwd.value = ''; confirmPwd.type = 'password'; }
    if (modal) modal.classList.add('show');
  }

  /**
   * ปิด Modal เปลี่ยนรหัสผ่านของสมาชิก
   */
  function closeMemberChangePasswordModal() {
    const modal = document.getElementById('mp-change-password-modal');
    if (modal) modal.classList.remove('show');
  }

  /**
   * บันทึกรหัสผ่านใหม่ของสมาชิก (Member Self-Service)
   */
  async function saveMemberNewPassword() {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    if (!window.currentMemberUser || !window.currentMemberUser.code) return;

    const oldPwd = document.getElementById('mp-old-pwd')?.value.trim();
    const newPwd = document.getElementById('mp-new-pwd')?.value.trim();
    const confirmPwd = document.getElementById('mp-confirm-pwd')?.value.trim();

    if (!oldPwd || !newPwd || !confirmPwd) {
      if (typeof window.showToast === 'function') window.showToast('กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง', 'error');
      return;
    }

    if (newPwd !== confirmPwd) {
      if (typeof window.showToast === 'function') window.showToast('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน', 'error');
      return;
    }

    if (newPwd.length < 3) {
      if (typeof window.showToast === 'function') window.showToast('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 3 ตัวอักษร', 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      const code = window.currentMemberUser.code;
      const codeNorm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(code) : code;
      const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
      const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());

      if (!isDesktop && !isOnline) {
        if (typeof window.showToast === 'function') {
          window.showToast('กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนเปลี่ยนรหัสผ่าน เพื่อให้รหัสผ่านใหม่มีผลกับทุกเครื่อง', 'error');
        }
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      let member = null;
      let loadedFromDB = false;
      const escCode = window.escapePostgrestVal ? window.escapePostgrestVal(code) : code;
      const escCodeNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;
      if (isOnline) {
        try {
          const { data: memberData } = await window.sb.from('members')
            .select('*')
            .or(`code.eq.${escCode},code.eq.${escCodeNorm}`)
            .maybeSingle();
          if (memberData) {
            member = memberData;
            loadedFromDB = true;
          }
        } catch (e) {}
      }

      if (!member && isDesktop) {
        try {
          const rows = await window.desktopDB.query('SELECT * FROM members WHERE code = ? OR code = ?', [code, codeNorm]);
          if (rows && rows.length > 0) {
            member = rows[0];
            loadedFromDB = true;
          }
        } catch (e) {}
      }

      if (!member) {
        member = { code: code, name: window.currentMemberUser.name };
      }

      const passInputNorm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(oldPwd) : oldPwd;
      const codeNormTarget = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(member.code) : member.code;

      let isOldValid = false;
      const hasDbPasswordField = loadedFromDB && Object.prototype.hasOwnProperty.call(member, 'password');
      const targetStoredPwd = hasDbPasswordField
        ? (member.password || '').trim()
        : (member.password || getStoredMemberPassword(code) || '').trim();

      if (targetStoredPwd) {
        const verifyRes = await window.verifyPassword(oldPwd, targetStoredPwd, code);
        if (verifyRes.isValid || targetStoredPwd === passInputNorm) {
          isOldValid = true;
        }
      } else {
        if (member.phone && member.phone.trim() === oldPwd) {
          isOldValid = true;
        } else if (oldPwd === member.code || passInputNorm === codeNormTarget || oldPwd === codeNormTarget) {
          isOldValid = true;
        }
      }

      if (!isOldValid) {
        if (typeof window.showToast === 'function') window.showToast('รหัสผ่านปัจจุบันไม่ถูกต้อง', 'error');
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      const hashedNewPwd = await window.hashPassword(newPwd, code);
      let cloudUpdated = false;

      // 1. อัปเดตบน Supabase Cloud ก่อน และตรวจสอบ Error จริงเสมอ (ฝั่ง Desktop ถ้าเน็ตหลุดชั่วคราวให้บันทึกลงเครื่องแล้วเข้าคิวซิงค์)
      if (isOnline) {
        try {
          const { data: updatedRows, error: cloudErr } = await window.sb.from('members')
            .update({ password: hashedNewPwd })
            .or(`code.eq.${escCode},code.eq.${escCodeNorm}`)
            .select('code');

          if (cloudErr) {
            console.error('[auth.js] Supabase member password update error:', cloudErr);
            const isMissingCol = cloudErr.code === '42703' || (cloudErr.message && cloudErr.message.includes('password'));
            if (isMissingCol) {
              throw new Error('ฐานข้อมูลเซิร์ฟเวอร์ (Supabase) ยังไม่มีคอลัมน์ password ในตาราง members กรุณาแจ้งแอดมินเพิ่มคอลัมน์ก่อนเปลี่ยนรหัสผ่าน');
            }
            if (!isDesktop) {
              throw new Error('ไม่สามารถบันทึกรหัสผ่านขึ้นเซิร์ฟเวอร์ได้: ' + cloudErr.message);
            }
          } else if (!updatedRows || updatedRows.length === 0) {
            if (!isDesktop) {
              throw new Error('ไม่พบข้อมูลสมาชิกบนเซิร์ฟเวอร์ หรือไม่มีสิทธิ์แก้ไขรหัสผ่าน');
            }
          } else {
            cloudUpdated = true;
          }
        } catch (cloudCatchErr) {
          if (!isDesktop || (cloudCatchErr.message && cloudCatchErr.message.includes('คอลัมน์ password'))) {
            throw cloudCatchErr;
          }
          console.warn('[auth.js] Transient cloud member password update error, queuing on Desktop:', cloudCatchErr);
        }
      }

      // 2. อัปเดต SQLite local DB (ฝั่ง Desktop) และเข้าคิวซิงค์หากออฟไลน์หรือส่งขึ้นคลาวด์ไม่สำเร็จ
      if (isDesktop) {
        await window.desktopDB.run(
          'UPDATE members SET password = ? WHERE code = ? OR code = ?',
          [hashedNewPwd, code, codeNorm]
        );
        if (!cloudUpdated) {
          const localRows = await window.desktopDB.query('SELECT id, code FROM members WHERE code = ? OR code = ? LIMIT 1', [code, codeNorm]);
          const localId = localRows && localRows[0] ? localRows[0].id : null;
          const exactCode = (localRows && localRows[0] && localRows[0].code) || member.code || codeNorm || code;
          await window.desktopDB.insert('sync_queue', {
            table_name: 'members',
            action: 'UPDATE',
            row_data: JSON.stringify({ code: exactCode, password: hashedNewPwd }),
            local_id: localId
          });
        }
      }

      // 3. อัปเดต localStorage Cache หลังจากบันทึกลง DB สำเร็จแล้วเท่านั้น
      setStoredMemberPassword(code, hashedNewPwd);

      closeMemberChangePasswordModal();
      if (typeof window.showToast === 'function') {
        window.showToast('เปลี่ยนรหัสผ่านใหม่เรียบร้อยแล้ว! รหัสผ่านเดิมไม่สามารถใช้งานได้อีกต่อไป', 'success');
      }
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  // ========== 5. ADMIN RESET MEMBER PASSWORD WORKFLOW ==========
  let currentResetTargetMember = null;

  /**
   * เปิด Modal แอดมินรีเซ็ตรหัสผ่านให้สมาชิก
   */
  async function openAdminResetMemberPasswordModal(memberIdOrCode) {
    if (window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถรีเซ็ตรหัสผ่านสมาชิกได้', 'error');
      return;
    }
    if (!memberIdOrCode) return;
    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      let member = null;
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const rows = await window.desktopDB.query('SELECT * FROM members WHERE id = ? OR code = ?', [memberIdOrCode, memberIdOrCode]);
        if (rows && rows.length > 0) member = rows[0];
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        // Query by exact id first (supports BOTH UUID and numeric Supabase primary keys), then fallback to code
        try {
          const { data: byId, error: byIdErr } = await window.sb.from('members')
            .select('*')
            .eq('id', memberIdOrCode)
            .maybeSingle();
          if (!byIdErr && byId) member = byId;
        } catch (e) {}
        if (!member) {
          const { data: byCode } = await window.sb.from('members')
            .select('*')
            .eq('code', String(memberIdOrCode))
            .limit(1);
          if (byCode && byCode.length > 0) member = byCode[0];
        }
      }

      if (!member) {
        if (typeof window.showToast === 'function') window.showToast('ไม่พบข้อมูลสมาชิก', 'error');
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      currentResetTargetMember = member;

      const titleEl = document.getElementById('armp-member-title');
      if (titleEl) {
        titleEl.textContent = `รหัส ${member.code} - ${member.name}`;
      }

      const input = document.getElementById('armp-new-pwd');
      if (input) input.value = '';

      const modal = document.getElementById('admin-reset-member-pwd-modal');
      if (modal) modal.classList.add('show');
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('เกิดข้อผิดพลาด: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * ปิด Modal แอดมินรีเซ็ตรหัสผ่านให้สมาชิก
   */
  function closeAdminResetMemberPasswordModal() {
    const modal = document.getElementById('admin-reset-member-pwd-modal');
    if (modal) modal.classList.remove('show');
    currentResetTargetMember = null;
  }

  /**
   * สุ่มรหัสผ่าน 6 หลักสำหรับรีเซ็ตรหัสผ่านสมาชิก
   */
  function generateRandomPassword6Digits() {
    const randomCode = Math.floor(100000 + Math.random() * 900000).toString();
    const input = document.getElementById('armp-new-pwd');
    if (input) input.value = randomCode;
  }

  /**
   * ยืนยันแอดมินรีเซ็ตรหัสผ่านให้สมาชิก
   */
  async function confirmAdminResetMemberPassword() {
    if (window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถรีเซ็ตรหัสผ่านสมาชิกได้', 'error');
      return;
    }
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    if (!currentResetTargetMember) return;

    const newPwdPlain = document.getElementById('armp-new-pwd')?.value.trim();
    if (!newPwdPlain) {
      if (typeof window.showToast === 'function') window.showToast('กรุณากรอกหรือกดสุ่มรหัสผ่านใหม่', 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      const member = currentResetTargetMember;
      const codeNorm = window.normalizeMemberCodeStr ? window.normalizeMemberCodeStr(member.code) : member.code;
      const hashedPwd = await window.hashPassword(newPwdPlain, member.code);
      const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
      const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());

      if (!isDesktop && !isOnline) {
        throw new Error('กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนรีเซ็ตรหัสผ่านสมาชิก');
      }

      let cloudUpdated = false;
      // 1. อัปเดตใน Supabase members table โดยจับคู่ด้วย code (เพราะ SQLite id ไม่ตรงกับ Supabase id)
      if (isOnline) {
        try {
          const escMemCode = window.escapePostgrestVal ? window.escapePostgrestVal(member.code) : member.code;
          const escMemNorm = window.escapePostgrestVal ? window.escapePostgrestVal(codeNorm) : codeNorm;
          const { data: updatedRows, error: cloudErr } = await window.sb.from('members')
            .update({ password: hashedPwd })
            .or(`code.eq.${escMemCode},code.eq.${escMemNorm}`)
            .select('code');

          if (cloudErr) {
            console.error('[auth.js] Supabase admin reset password error:', cloudErr);
            const isMissingCol = cloudErr.code === '42703' || (cloudErr.message && cloudErr.message.includes('password'));
            if (isMissingCol) {
              throw new Error('ฐานข้อมูล Supabase ยังไม่มีคอลัมน์ password ในตาราง members กรุณาเพิ่มคอลัมน์ password บน Supabase ก่อน');
            }
            if (!isDesktop) {
              throw new Error('อัปเดตรหัสผ่านขึ้นเซิร์ฟเวอร์ไม่สำเร็จ: ' + cloudErr.message);
            }
          } else if (updatedRows && updatedRows.length > 0) {
            cloudUpdated = true;
          }
        } catch (cloudCatchErr) {
          if (!isDesktop || (cloudCatchErr.message && cloudCatchErr.message.includes('คอลัมน์ password'))) {
            throw cloudCatchErr;
          }
          console.warn('[auth.js] Transient cloud admin reset password error, queuing on Desktop:', cloudCatchErr);
        }
      }

      // 2. อัปเดตใน SQLite local DB (และเข้าคิวซิงค์ถ้าออฟไลน์)
      if (isDesktop) {
        await window.desktopDB.run(
          'UPDATE members SET password = ? WHERE id = ? OR code = ? OR code = ?',
          [hashedPwd, member.id, member.code, codeNorm]
        );
        if (!cloudUpdated) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'members',
            action: 'UPDATE',
            row_data: JSON.stringify({ code: member.code, password: hashedPwd }),
            local_id: member.id
          });
        }
      }

      // 3. บันทึกลง local cache หลัง DB อัปเดตสำเร็จแล้ว
      setStoredMemberPassword(member.code, hashedPwd);

      const staffName = window.currentUser?.display_name || window.currentUser?.username || 'เจ้าหน้าที่';
      const logDetail = `รีเซ็ตรหัสผ่านสมาชิก ${member.code} (${member.name})`;
      const logNow = new Date().toISOString();
      if (isDesktop) {
        try {
          await window.desktopDB.insert('activity_logs', {
            action: 'reset_member_password',
            detail: logDetail,
            user_name: staffName,
            created_at: logNow
          });
        } catch (e) {}
      }
      try {
        let logSavedCloud = false;
        if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
          let { error: logErr } = await window.sb.from('activity_logs').insert({
            action: 'reset_member_password',
            user_name: staffName,
            detail: logDetail,
            created_at: logNow
          });
          if (logErr && logErr.message && logErr.message.includes('detail')) {
            const retryRes = await window.sb.from('activity_logs').insert({
              action: 'reset_member_password',
              user_name: staffName,
              details: logDetail,
              created_at: logNow
            });
            logErr = retryRes.error;
          }
          if (!logErr) logSavedCloud = true;
        }
        if (!logSavedCloud) {
          const logs = JSON.parse(localStorage.getItem('audit_logs_cache') || '[]');
          logs.unshift({
            action: 'reset_member_password',
            staff: staffName,
            target_member: `${member.code} - ${member.name}`,
            reset_at: logNow
          });
          localStorage.setItem('audit_logs_cache', JSON.stringify(logs));
        }
      } catch (e) {
        const logs = JSON.parse(localStorage.getItem('audit_logs_cache') || '[]');
        logs.unshift({
          action: 'reset_member_password',
          staff: staffName,
          target_member: `${member.code} - ${member.name}`,
          reset_at: logNow
        });
        localStorage.setItem('audit_logs_cache', JSON.stringify(logs));
      }

      closeAdminResetMemberPasswordModal();

      alert(`รีเซ็ตรหัสผ่านให้คุณ ${member.name} (รหัส ${member.code}) เรียบร้อยแล้ว!\n\nรหัสผ่านใหม่คือ: ${newPwdPlain}\n\nกรุณาแจ้งรหัสผ่านใหม่นี้แก่สมาชิก และแนะนำให้สมาชิกเปลี่ยนรหัสผ่านเองอีกครั้งหลังเข้าสู่ระบบ`);

      if (typeof window.renderMembers === 'function') await window.renderMembers();
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('รีเซ็ตรหัสผ่านไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  // ========== 6. USER MANAGEMENT (ADMIN ONLY) ==========

  // บัญชี Super Admin ที่ซ่อนจากตาราง "จัดการผู้ใช้งาน" (ยังล็อกอินดูแลระบบได้ตามปกติ)
  const SUPER_ADMIN_USERNAMES = ['admin', 'sansuang'];

  function isSuperAdminUser(userOrName) {
    if (!userOrName) return false;
    const uname = String(typeof userOrName === 'string' ? userOrName : (userOrName.username || '')).trim().toLowerCase();
    return SUPER_ADMIN_USERNAMES.includes(uname);
  }

  function toggleCustomUserPosition() {
    const sel = document.getElementById('user-position');
    const customInput = document.getElementById('user-position-custom');
    if (!sel || !customInput) return;
    if (sel.value === '__custom__') {
      customInput.style.display = 'block';
      customInput.focus();
    } else {
      customInput.style.display = 'none';
      customInput.value = '';
    }
  }

  /**
   * แสดงรายการผู้ใช้งานระบบ (app_users) — ซ่อนบัญชี Super Admin ออกจากหน้าจัดการผู้ใช้
   */
  async function renderUsers() {
    if (window.currentUser?.role !== 'admin') return;

    const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
    const shouldShowSpinner = !isDesktop && typeof window.showLoading === 'function';
    if (shouldShowSpinner) window.showLoading();
    try {
      let users = [];
      if (isDesktop) {
        // Instant Local-First read from SQLite (< 2ms; SyncEngine + Realtime app_users keep SQLite synced)
        users = await window.desktopDB.query('SELECT * FROM app_users ORDER BY created_at ASC') || [];
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { data, error } = await window.sb.from('app_users').select('*').order('created_at');
        if (error) throw error;
        users = data || [];
      }

      const list = (users || []).filter(u => !isSuperAdminUser(u));
      const tbody = document.getElementById('users-table-body');
      const emptyState = document.getElementById('users-empty');

      if (!tbody) return;

      if (list.length === 0) {
        tbody.innerHTML = '';
        if (emptyState) emptyState.style.display = 'block';
        const tbl = tbody.closest('.table-container');
        if (tbl) tbl.style.display = 'none';
      } else {
        if (emptyState) emptyState.style.display = 'none';
        const tbl = tbody.closest('.table-container');
        if (tbl) tbl.style.display = 'block';

        const esc = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
        tbody.innerHTML = list.map(u => `
          <tr>
            <td><strong>${esc(u.username)}</strong></td>
            <td>${esc(u.display_name)}</td>
            <td><span class="badge badge-gray">${esc(u.position || '-')}</span></td>
            <td>
              ${u.role === 'admin' 
                ? '<span class="badge badge-admin">แอดมิน (Admin)</span>' 
                : '<span class="badge badge-user">พนักงาน (User)</span>'}
            </td>
            <td>${window.formatDate ? window.formatDate(u.created_at) : (u.created_at || '-')}</td>
            <td>
              <button class="btn btn-secondary btn-sm btn-icon" onclick="openUserModal('${esc(u.id)}')" title="แก้ไข"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg></button>
              ${String(u.id) !== String(window.currentUser?.id) 
                ? `<button class="btn btn-danger btn-sm btn-icon" onclick="confirmDeleteUser('${esc(u.id)}', '${esc(u.username)}')" title="ลบ" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>` 
                : ''}
            </td>
          </tr>
        `).join('');
      }
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('โหลดรายชื่อผู้ใช้ไม่สำเร็จ: ' + err.message, 'error');
    }
    if (shouldShowSpinner && typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * เปิด Modal เพิ่ม/แก้ไข ผู้ใช้งานระบบ
   */
  async function openUserModal(id = null) {
    if (window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถจัดการผู้ใช้งานได้', 'error');
      return;
    }
    const modal = document.getElementById('user-modal');
    const titleEl = document.getElementById('user-modal-title');
    const usernameInput = document.getElementById('user-username');
    const nameInput = document.getElementById('user-display-name');
    const posInput = document.getElementById('user-position');
    const posCustomInput = document.getElementById('user-position-custom');
    const passInput = document.getElementById('user-password');
    const roleInput = document.getElementById('user-role');
    const hiddenId = document.getElementById('user-id-hidden');

    const applyPositionSelection = (val) => {
      const cleanVal = (val || '').trim();
      if (!posInput) return;
      const matchedOpt = Array.from(posInput.options || []).some(opt => opt.value === cleanVal && opt.value !== '__custom__');
      if (!cleanVal || matchedOpt) {
        posInput.value = cleanVal;
        if (posCustomInput) { posCustomInput.style.display = 'none'; posCustomInput.value = ''; }
      } else {
        posInput.value = '__custom__';
        if (posCustomInput) { posCustomInput.style.display = 'block'; posCustomInput.value = cleanVal; }
      }
    };

    if (id) {
      let u = null;
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const res = await window.desktopDB.select('app_users', ['*'], { id });
        u = res && res.length > 0 ? res[0] : null;
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { data } = await window.sb.from('app_users').select('*').eq('id', id).single();
        u = data;
      }
      if (!u) return;
      if (titleEl) titleEl.textContent = 'แก้ไขข้อมูลผู้ใช้งาน';
      if (hiddenId) hiddenId.value = u.id;
      if (usernameInput) {
        usernameInput.value = u.username;
        usernameInput.disabled = true;
      }
      if (nameInput) nameInput.value = u.display_name;
      applyPositionSelection(u.position);
      if (passInput) {
        passInput.value = '';
        passInput.type = 'password';
        passInput.placeholder = 'กรอกรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)';
      }
      if (roleInput) roleInput.value = (u.role === 'admin') ? 'admin' : 'user';
    } else {
      if (titleEl) titleEl.textContent = 'เพิ่มผู้ใช้งานใหม่';
      if (hiddenId) hiddenId.value = '';
      if (usernameInput) {
        usernameInput.value = '';
        usernameInput.disabled = false;
      }
      if (nameInput) nameInput.value = '';
      applyPositionSelection('');
      if (passInput) {
        passInput.value = '';
        passInput.type = 'password';
        passInput.placeholder = 'กรอกรหัสผ่าน';
      }
      if (roleInput) roleInput.value = 'user';
    }

    if (modal) modal.classList.add('show');
    if (usernameInput) usernameInput.focus();
  }

  /**
   * ปิด Modal ผู้ใช้งานระบบ
   */
  function closeUserModal() {
    const modal = document.getElementById('user-modal');
    if (modal) modal.classList.remove('show');
  }

  /**
   * บันทึกข้อมูลผู้ใช้งานระบบ (เพิ่ม/แก้ไข)
   */
  async function saveUser() {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    if (window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถจัดการผู้ใช้งานได้', 'error');
      return;
    }
    const hiddenId = document.getElementById('user-id-hidden').value;
    const username = document.getElementById('user-username').value.trim();
    const display_name = document.getElementById('user-display-name').value.trim();
    const rawPos = document.getElementById('user-position')?.value.trim() || '';
    const position = rawPos === '__custom__'
      ? (document.getElementById('user-position-custom')?.value.trim() || '')
      : rawPos;
    const password = document.getElementById('user-password').value;
    const rawRole = document.getElementById('user-role').value;
    const role = (rawRole === 'admin') ? 'admin' : 'user';

    if (!username) { if (typeof window.showToast === 'function') window.showToast('กรุณากรอกชื่อผู้ใช้ (Username)', 'error'); return; }
    if (isSuperAdminUser(username)) {
      if (typeof window.showToast === 'function') window.showToast('ชื่อผู้ใช้นี้สงวนไว้สำหรับผู้ดูแลระบบหลัก ไม่สามารถสร้างหรือแก้ไขได้', 'error');
      return;
    }
    if (hiddenId) {
      // Verify the target row by ID is NOT a Super Admin (prevents regular admin from editing/demoting Super Admin via hiddenId)
      try {
        let existingU = null;
        if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
          const rows = await window.desktopDB.select('app_users', ['username'], { id: hiddenId });
          existingU = rows && rows[0] ? rows[0] : null;
        } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
          const { data } = await window.sb.from('app_users').select('username').eq('id', hiddenId).maybeSingle();
          existingU = data;
        }
        if (existingU && isSuperAdminUser(existingU.username)) {
          if (typeof window.showToast === 'function') window.showToast('ไม่สามารถแก้ไขบัญชีผู้ดูแลระบบหลักได้', 'error');
          return;
        }
      } catch (e) {}
    }
    if (!display_name) { if (typeof window.showToast === 'function') window.showToast('กรุณากรอกชื่อที่แสดง', 'error'); return; }
    if (!hiddenId && !password) { if (typeof window.showToast === 'function') window.showToast('กรุณากรอกรหัสผ่าน', 'error'); return; }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        if (hiddenId) {
          const updatePayload = { display_name, position, role };
          if (password) {
            updatePayload.password = await window.hashPassword(password, username);
          }
          await window.desktopDB.update('app_users', updatePayload, { id: hiddenId });

          let cloudOk = false;
          if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
            try {
              const cloudUpd = { ...updatePayload };
              let { data: updRows, error: cErr } = await window.sb.from('app_users').update(cloudUpd).eq('username', username).select('username');
              if (cErr && cErr.message && cErr.message.includes('position')) {
                delete cloudUpd.position;
                const retryRes = await window.sb.from('app_users').update(cloudUpd).eq('username', username).select('username');
                cErr = retryRes.error;
                updRows = retryRes.data;
              }
              // Only treat as synced if Cloud actually updated a matching row (prevents deleting pending INSERT of offline-created users!)
              if (!cErr && updRows && updRows.length > 0) cloudOk = true;
            } catch (cloudErr) {
              console.warn('[auth.js] Direct cloud update user error:', cloudErr);
            }
          }
          if (cloudOk) {
            await window.desktopDB.run("DELETE FROM sync_queue WHERE table_name = 'app_users' AND local_id = ?", [hiddenId]);
          } else {
            // Preserve any pending INSERT queue row for an offline-created user while queuing updated fields
            await window.desktopDB.run("DELETE FROM sync_queue WHERE table_name = 'app_users' AND action = 'UPDATE' AND local_id = ?", [hiddenId]);
            await window.desktopDB.insert('sync_queue', {
              table_name: 'app_users',
              action: 'UPDATE',
              row_data: JSON.stringify({ id: hiddenId, username, ...updatePayload }),
              local_id: hiddenId
            });
          }
          if (typeof window.showToast === 'function') window.showToast('แก้ไขข้อมูลผู้ใช้งานสำเร็จ!', 'success');
        } else {
          // Guard against duplicate username in SQLite before inserting
          const dupLocal = await window.desktopDB.query('SELECT id FROM app_users WHERE LOWER(username) = LOWER(?) LIMIT 1', [username]);
          if (dupLocal && dupLocal.length > 0) {
            throw new Error(`ชื่อผู้ใช้ "${username}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น`);
          }
          const hashedPass = await window.hashPassword(password, username);
          const insertPayload = { username, display_name, position, password: hashedPass, role };

          let cloudOk = false;
          if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
            try {
              const safeLikeDup = String(username || '').trim().replace(/[\\%_*]/g, '\\$&');
              const { data: rawDupCloud } = await window.sb.from('app_users').select('username').ilike('username', safeLikeDup);
              const dupCloud = (rawDupCloud || []).filter(u => String(u.username || '').trim().toLowerCase() === String(username || '').trim().toLowerCase());
              if (dupCloud.length > 0) {
                throw new Error(`ชื่อผู้ใช้ "${username}" มีอยู่บนระบบแล้ว กรุณาใช้ชื่ออื่น`);
              }
              const cloudIns = { ...insertPayload };
              let { error: cErr } = await window.sb.from('app_users').insert(cloudIns).select();
              if (cErr && cErr.message && cErr.message.includes('position')) {
                delete cloudIns.position;
                const retryRes = await window.sb.from('app_users').insert(cloudIns).select();
                cErr = retryRes.error;
              }
              if (!cErr) cloudOk = true;
            } catch (cloudErr) {
              if (cloudErr.message && cloudErr.message.includes('มีอยู่บนระบบแล้ว')) throw cloudErr;
              console.warn('[auth.js] Direct cloud insert user error:', cloudErr);
            }
          }
          const inserted = await window.desktopDB.insert('app_users', insertPayload);
          if (!cloudOk) {
            await window.desktopDB.insert('sync_queue', {
              table_name: 'app_users',
              action: 'INSERT',
              row_data: JSON.stringify(insertPayload),
              local_id: inserted.id
            });
          }
          if (typeof window.showToast === 'function') window.showToast('เพิ่มผู้ใช้งานใหม่สำเร็จ!', 'success');
        }

        try {
          if (typeof window.desktopDB.syncUpload === 'function') {
            window.desktopDB.syncUpload().catch(() => {});
          }
        } catch (e) {}

      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        if (hiddenId) {
          const updatePayload = { display_name, position, role };
          if (password) {
            updatePayload.password = await window.hashPassword(password, username);
          }

          let { data, error } = await window.sb.from('app_users').update(updatePayload).eq('id', hiddenId).select();

          if (error && error.message && error.message.includes('position')) {
            delete updatePayload.position;
            const res = await window.sb.from('app_users').update(updatePayload).eq('id', hiddenId).select();
            error = res.error;
            data = res.data;
          }

          if (error) throw error;
          if (typeof window.showToast === 'function') window.showToast('แก้ไขข้อมูลผู้ใช้งานสำเร็จ!', 'success');
        } else {
          const hashedPass = await window.hashPassword(password, username);
          const insertPayload = { username, display_name, position, password: hashedPass, role };

          let { data, error } = await window.sb.from('app_users').insert(insertPayload).select();

          if (error && error.message && error.message.includes('position')) {
            delete insertPayload.position;
            const res = await window.sb.from('app_users').insert(insertPayload).select();
            error = res.error;
            data = res.data;
          }

          if (error) throw error;
          if (typeof window.showToast === 'function') window.showToast('เพิ่มผู้ใช้งานใหม่สำเร็จ!', 'success');
        }
      } else {
        throw new Error('ไม่สามารถบันทึกข้อมูลผู้ใช้งานได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }
      closeUserModal();
      await renderUsers();
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('บันทึกผู้ใช้ไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * เปิด Modal ยืนยันการลบผู้ใช้งาน
   */
  function confirmDeleteUser(id, username = null) {
    const modal = document.getElementById('confirm-modal');
    const msg = document.getElementById('confirm-message');
    const btn = document.getElementById('confirm-action-btn');
    if (msg) {
      msg.innerHTML = `
        <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
        ต้องการลบบัญชีผู้ใช้งาน <strong>${username || ''}</strong> ใช่หรือไม่?
      `;
    }
    if (btn) btn.onclick = () => deleteUser(id, username);
    if (modal) modal.classList.add('show');
  }

  /**
   * ลบผู้ใช้งานออกจากระบบ
   */
  async function deleteUser(id, username = null) {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    if (window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถลบผู้ใช้งานได้', 'error');
      return;
    }
    if (!id && !username) return;
    if (isSuperAdminUser(username)) {
      if (typeof window.showToast === 'function') window.showToast('ไม่สามารถลบบัญชีผู้ดูแลระบบหลักได้', 'error');
      return;
    }
    if (window.currentUser && (
      (id !== null && id !== undefined && String(id) === String(window.currentUser.id)) ||
      (username && String(username).trim().toLowerCase() === String(window.currentUser.username || '').trim().toLowerCase())
    )) {
      if (typeof window.showToast === 'function') window.showToast('ไม่สามารถลบบัญชีของตัวเองได้', 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        let targetUsername = username;
        if (!targetUsername && id) {
          const userRows = await window.desktopDB.select('app_users', ['*'], { id });
          const u = (userRows && userRows.length > 0) ? userRows[0] : null;
          if (u) targetUsername = u.username;
        }
        if (isSuperAdminUser(targetUsername)) {
          throw new Error('ไม่สามารถลบบัญชีผู้ดูแลระบบหลักได้');
        }

        if (id) {
          await window.desktopDB.delete('app_users', { id });
          await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "app_users" AND local_id = ?', [id]);
        }
        if (targetUsername) {
          await window.desktopDB.delete('app_users', { username: targetUsername });
          await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "app_users" AND row_data LIKE ?', [`%"username":"${targetUsername}"%`]);
        }

        let cloudDeleted = false;
        if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline() && targetUsername) {
          try {
            const { error: delErr } = await window.sb.from('app_users').delete().eq('username', targetUsername);
            if (!delErr) cloudDeleted = true;
          } catch (e) {
            console.warn('[auth.js] Cloud delete user error:', e);
          }
        }
        if (!cloudDeleted && targetUsername) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'app_users',
            action: 'DELETE',
            row_data: JSON.stringify({ username: targetUsername }),
            local_id: id || null
          });
        }

        try {
          if (typeof window.desktopDB.syncUpload === 'function') {
            window.desktopDB.syncUpload().catch(() => {});
          }
        } catch (e) {}
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        let targetUsername = username;
        if (!targetUsername && id) {
          const { data: targetU } = await window.sb.from('app_users').select('username').eq('id', id).maybeSingle();
          if (targetU && targetU.username) targetUsername = targetU.username;
        }
        if (isSuperAdminUser(targetUsername)) {
          throw new Error('ไม่สามารถลบบัญชีผู้ดูแลระบบหลักได้');
        }
        if (window.currentUser && targetUsername && String(targetUsername).trim().toLowerCase() === String(window.currentUser.username || '').trim().toLowerCase()) {
          throw new Error('ไม่สามารถลบบัญชีของตัวเองได้');
        }
        if (id) {
          const { error } = await window.sb.from('app_users').delete().eq('id', id);
          if (error) throw error;
        }
        if (targetUsername) {
          const { error } = await window.sb.from('app_users').delete().eq('username', targetUsername);
          if (error) throw error;
        }
      } else {
        throw new Error('ไม่สามารถลบผู้ใช้งานได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }

      if (typeof window.closeConfirmModal === 'function') {
        window.closeConfirmModal();
      } else {
        const modal = document.getElementById('confirm-modal');
        if (modal) modal.classList.remove('show');
      }

      await renderUsers();
      if (typeof window.showToast === 'function') window.showToast('ลบผู้ใช้งานออกจากระบบเรียบร้อยแล้ว!', 'success');
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('ลบผู้ใช้ไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  // ส่งออกฟังก์ชันไปยัง Global window scope เพื่อให้ HTML onclick และไฟล์อื่นๆ เรียกใช้ได้
  window.checkAuth = checkAuth;
  window.checkMemberAuth = checkMemberAuth;
  window.switchLoginRole = switchLoginRole;
  window.togglePasswordVisibility = togglePasswordVisibility;
  window.togglePasswordField = togglePasswordField;
  window.toggleMemberPasswordVisibility = toggleMemberPasswordVisibility;
  window.loadRememberedCredentials = loadRememberedCredentials;
  window.handleLogin = handleLogin;
  window.handleLogout = handleLogout;
  window.getStoredMemberPassword = getStoredMemberPassword;
  window.setStoredMemberPassword = setStoredMemberPassword;
  window.clearStoredMemberPassword = clearStoredMemberPassword;
  window.handleMemberLogin = handleMemberLogin;
  window.handleMemberLogout = handleMemberLogout;
  window.saveProfileName = saveProfileName;
  window.changeMyPassword = changeMyPassword;
  window.openMemberChangePasswordModal = openMemberChangePasswordModal;
  window.closeMemberChangePasswordModal = closeMemberChangePasswordModal;
  window.saveMemberNewPassword = saveMemberNewPassword;
  window.openAdminResetMemberPasswordModal = openAdminResetMemberPasswordModal;
  window.closeAdminResetMemberPasswordModal = closeAdminResetMemberPasswordModal;
  window.generateRandomPassword6Digits = generateRandomPassword6Digits;
  window.confirmAdminResetMemberPassword = confirmAdminResetMemberPassword;
  window.renderUsers = renderUsers;
  window.openUserModal = openUserModal;
  window.closeUserModal = closeUserModal;
  window.toggleCustomUserPosition = toggleCustomUserPosition;
  window.saveUser = saveUser;
  window.confirmDeleteUser = confirmDeleteUser;
  window.deleteUser = deleteUser;

})(window);
