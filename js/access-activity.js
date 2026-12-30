/**
 * js/access-activity.js - Feature #28: Super Admin Access Activity Monitor
 * บันทึกและแสดงรายชื่อสมาชิก/กรรมการที่เข้าใช้งานระบบ (เฉพาะ Super Admin เท่านั้น)
 */
(function (window) {
  'use strict';

  window.__saActivityCache = [];
  window.__lastAccessActivityWriteError = '';
  const _inflightRecordKeys = new Set();
  let currentRange = 'today'; // 'today' | '7d' | 'all'
  let currentRole = 'member'; // 'member' | 'staff' | 'all'

  function isSuperAdmin() {
    return typeof window.isCurrentUserSuperAdmin === 'function' && window.isCurrentUserSuperAdmin();
  }

  function getLocalTodayStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function detectDeviceLabel() {
    try {
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        return 'โปรแกรมคอม (.exe)';
      }
      const ua = String(navigator.userAgent || '');
      if (/iPhone|iPad|iPod/i.test(ua)) return 'เว็บมือถือ (iOS)';
      if (/Android/i.test(ua)) return 'เว็บมือถือ (Android)';
      if (/Mobile|Mobi/i.test(ua)) return 'เว็บมือถือ';
    } catch (e) {}
    return 'เว็บคอมพิวเตอร์';
  }

  function isMissingTableError(err) {
    const code = String(err?.code || '').toUpperCase();
    const msg = String(err?.message || err || '').toLowerCase();
    if (code === '42P01' || code === 'PGRST205') return true;
    return msg.includes('could not find the table') ||
      msg.includes('relation "public.user_access_logs" does not exist') ||
      msg.includes('relation "user_access_logs" does not exist') ||
      (msg.includes('schema cache') && msg.includes('user_access_logs'));
  }

  function clearSessionLogFlags() {
    try {
      const toRemove = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith('rb_act_logged_')) toRemove.push(k);
      }
      toRemove.forEach(k => sessionStorage.removeItem(k));
    } catch (e) {}
  }

  /**
   * บันทึกการเข้าใช้งานแบบเบื้องหลัง (1 แถวต่อ 1 ผู้ใช้ — ไม่หน่วงหน้าจอ)
   */
  async function recordAccessActivity(userType, userCode, displayName, force = false) {
    const code = String(userCode || '').trim();
    if (!code) return;
    const normType = userType === 'member' ? 'member' : (userType === 'admin' ? 'admin' : 'staff');
    const keyPrefix = normType === 'member' ? 'member' : 'staff';
    const userKey = `${keyPrefix}:${code.toLowerCase()}`;
    const sessKey = `rb_act_logged_${userKey}`;

    if (_inflightRecordKeys.has(userKey)) return;
    if (!force) {
      try {
        if (sessionStorage.getItem(sessKey) === '1') return;
      } catch (e) {}
    }
    _inflightRecordKeys.add(userKey);
    try { sessionStorage.setItem(sessKey, '1'); } catch (e) {}

    const todayStr = getLocalTodayStr();
    const nowIso = new Date().toISOString();
    const deviceLabel = detectDeviceLabel();
    const safeName = String(displayName || code).trim();

    const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
    const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());

    try {
      window.__lastAccessActivityWriteError = '';
      if (isDesktop) {
        let existing = null;
        try {
          const rows = await window.desktopDB.select('user_access_logs', ['*'], { user_key: userKey });
          if (rows && rows.length > 0) existing = rows[0];
        } catch (e) {}

        const visitCount = (Number(existing?.visit_count) || 0) + 1;
        const todayCount = (existing && existing.today_date === todayStr)
          ? (Number(existing.today_count) || 0) + 1
          : 1;

        const payload = {
          user_key: userKey,
          user_type: normType,
          user_code: code,
          display_name: safeName,
          device_label: deviceLabel,
          visit_count: visitCount,
          today_count: todayCount,
          today_date: todayStr,
          last_seen_at: nowIso
        };

        let localId = existing?.id || null;
        if (existing) {
          await window.desktopDB.update('user_access_logs', payload, { user_key: userKey });
        } else {
          const ins = await window.desktopDB.insert('user_access_logs', payload);
          localId = ins?.id || null;
        }

        // Deduplicate previous queued UPDATE for same user_key
        if (localId) {
          try {
            await window.desktopDB.run(
              "DELETE FROM sync_queue WHERE table_name = 'user_access_logs' AND action = 'UPDATE' AND local_id = ?",
              [localId]
            );
          } catch (e) {}
        }

        let cloudOk = false;
        let cloudMissingTable = false;
        if (isOnline) {
          try {
            const { data: cloudRow, error: selErr } = await window.sb
              .from('user_access_logs')
              .select('visit_count, today_count, today_date')
              .eq('user_key', userKey)
              .maybeSingle();
            if (selErr) {
              if (isMissingTableError(selErr)) cloudMissingTable = true;
            } else {
              const mergedVisit = Math.max(visitCount, (Number(cloudRow?.visit_count) || 0) + 1);
              const mergedToday = (cloudRow && cloudRow.today_date === todayStr)
                ? Math.max(todayCount, (Number(cloudRow.today_count) || 0) + 1)
                : todayCount;
              const cloudPayload = { ...payload, visit_count: mergedVisit, today_count: mergedToday };
              const { error: upErr } = await window.sb
                .from('user_access_logs')
                .upsert(cloudPayload, { onConflict: 'user_key' });
              if (!upErr) {
                cloudOk = true;
                await window.desktopDB.update('user_access_logs', { visit_count: mergedVisit, today_count: mergedToday }, { user_key: userKey });
              } else if (isMissingTableError(upErr)) {
                cloudMissingTable = true;
              }
            }
          } catch (e) {}
        }

        if (!cloudOk && !cloudMissingTable) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'user_access_logs',
            action: 'UPDATE',
            row_data: JSON.stringify(payload),
            local_id: localId
          });
        }
      } else if (isOnline) {
        const { data: cloudRow, error: selErr } = await window.sb
          .from('user_access_logs')
          .select('visit_count, today_count, today_date')
          .eq('user_key', userKey)
          .maybeSingle();
        if (selErr) {
          if (!isMissingTableError(selErr)) {
            window.__lastAccessActivityWriteError = `SELECT error (${selErr.code || ''}): ${selErr.message}`;
            console.warn('[access-activity] Cloud select error:', selErr.message);
          }
          return;
        }
        const nextVisit = (Number(cloudRow?.visit_count) || 0) + 1;
        const nextToday = (cloudRow && cloudRow.today_date === todayStr)
          ? (Number(cloudRow.today_count) || 0) + 1
          : 1;
        const { error: upErr } = await window.sb
          .from('user_access_logs')
          .upsert({
            user_key: userKey,
            user_type: normType,
            user_code: code,
            display_name: safeName,
            device_label: deviceLabel,
            visit_count: nextVisit,
            today_count: nextToday,
            today_date: todayStr,
            last_seen_at: nowIso
          }, { onConflict: 'user_key' });
        if (upErr) {
          if (!isMissingTableError(upErr)) {
            window.__lastAccessActivityWriteError = `UPSERT error (${upErr.code || ''}): ${upErr.message}`;
            console.warn('[access-activity] Cloud upsert error:', upErr.message);
          }
        }
      }
    } catch (err) {
      window.__lastAccessActivityWriteError = String(err?.message || err);
      console.warn('[access-activity] Record skipped:', err?.message || err);
    } finally {
      _inflightRecordKeys.delete(userKey);
    }
  }

  function setStatusNotice(text, tone = 'info') {
    const el = document.getElementById('sa-act-status-note');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'sa-act-status-note';
      return;
    }
    el.style.display = 'block';
    el.textContent = text;
    el.className = `sa-act-status-note tone-${tone}`;
  }

  /**
   * โหลดข้อมูลประวัติการเข้าใช้งาน (เฉพาะ Super Admin เท่านั้น!)
   */
  async function loadSuperAdminAccessActivity(forceRefresh = false) {
    if (!isSuperAdmin()) return;

    const isDesktop = typeof window.isDesktopApp === 'function' && window.isDesktopApp();
    const isOnline = Boolean(window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline());

    setStatusNotice('', 'info');
    let mergedMap = new Map();
    let cloudMissingTable = false;

    try {
      if (isDesktop) {
        try {
          const localRows = await window.desktopDB.query('SELECT * FROM user_access_logs ORDER BY last_seen_at DESC LIMIT 500') || [];
          localRows.forEach(r => {
            if (r && r.user_key) mergedMap.set(r.user_key, r);
          });
        } catch (e) {}

        if (isOnline) {
          const { data: cloudRows, error } = await window.sb
            .from('user_access_logs')
            .select('*')
            .order('last_seen_at', { ascending: false })
            .limit(500);
          if (error) {
            if (isMissingTableError(error)) {
              cloudMissingTable = true;
              setStatusNotice('กำลังแสดงข้อมูลเฉพาะในเครื่องนี้ — กรุณารันคำสั่ง SQL สร้างตาราง user_access_logs บน Supabase เพื่อดูข้อมูลจากมือถือสมาชิกด้วย', 'warn');
            } else {
              setStatusNotice('ดึงข้อมูลจากคลาวด์ไม่สำเร็จ (แสดงข้อมูลในเครื่องแทน): ' + error.message, 'warn');
            }
          } else if (Array.isArray(cloudRows)) {
            cloudRows.forEach(cr => {
              if (!cr || !cr.user_key) return;
              const prev = mergedMap.get(cr.user_key);
              if (!prev || new Date(cr.last_seen_at || 0) >= new Date(prev.last_seen_at || 0)) {
                mergedMap.set(cr.user_key, cr);
              }
            });
          }
        } else {
          setStatusNotice('กำลังแสดงข้อมูลในเครื่อง (โหมดออฟไลน์) — เชื่อมต่ออินเทอร์เน็ตเพื่อดูการเข้าใช้งานจากมือถือสมาชิก', 'info');
        }
      } else if (isOnline) {
        const { data: cloudRows, error } = await window.sb
          .from('user_access_logs')
          .select('*')
          .order('last_seen_at', { ascending: false })
          .limit(500);
        if (error) {
          if (isMissingTableError(error)) {
            cloudMissingTable = true;
            window.__saActivityCache = [];
            setStatusNotice('ยังไม่ได้สร้างตาราง user_access_logs ใน Supabase กรุณารันคำสั่ง SQL ใน Supabase SQL Editor ก่อนใช้งานครับ', 'warn');
            renderSuperAdminAccessActivity();
            return;
          }
          setStatusNotice('โหลดประวัติการเข้าใช้งานไม่สำเร็จ: ' + error.message, 'error');
          if (forceRefresh && typeof window.showToast === 'function') {
            window.showToast('โหลดประวัติการเข้าใช้งานไม่สำเร็จ: ' + error.message, 'error');
          }
          return;
        }
        (cloudRows || []).forEach(cr => {
          if (cr && cr.user_key) mergedMap.set(cr.user_key, cr);
        });
      } else {
        setStatusNotice('โหมดออฟไลน์ — ไม่สามารถดึงประวัติการเข้าใช้งานล่าสุดจากคลาวด์ได้', 'error');
        if (forceRefresh && typeof window.showToast === 'function') {
          window.showToast('ไม่สามารถดึงข้อมูลขณะออฟไลน์บนเว็บแอพได้', 'error');
        }
        renderSuperAdminAccessActivity();
        return;
      }

      window.__saActivityCache = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.last_seen_at || 0) - new Date(a.last_seen_at || 0)
      );
      if (window.__saActivityCache.length === 0 && window.__lastAccessActivityWriteError) {
        setStatusNotice('บันทึกประวัติขึ้น Supabase ไม่สำเร็จ (ตรวจสอบ RLS Policy ของตาราง user_access_logs): ' + window.__lastAccessActivityWriteError, 'error');
      }
      renderSuperAdminAccessActivity();
      if (forceRefresh && !cloudMissingTable && typeof window.showToast === 'function') {
        window.showToast('อัปเดตประวัติการเข้าใช้งานล่าสุดแล้ว', 'success');
      }
    } catch (err) {
      setStatusNotice('เกิดข้อผิดพลาดในการโหลดประวัติ: ' + (err?.message || err), 'error');
      if (forceRefresh && typeof window.showToast === 'function') {
        window.showToast('โหลดข้อมูลไม่สำเร็จ: ' + (err?.message || err), 'error');
      }
    }
  }

  function setSuperAdminActivityRange(rangeKey) {
    if (!isSuperAdmin()) return;
    currentRange = ['today', '7d', 'all'].includes(rangeKey) ? rangeKey : 'today';
    document.querySelectorAll('#sa-act-range-pills .sa-act-rpill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.range === currentRange);
    });
    renderSuperAdminAccessActivity();
  }

  function setSuperAdminActivityRole(roleKey) {
    if (!isSuperAdmin()) return;
    currentRole = ['member', 'staff', 'all'].includes(roleKey) ? roleKey : 'member';
    document.querySelectorAll('#sa-act-role-tabs .sa-act-rtab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.role === currentRole);
    });
    renderSuperAdminAccessActivity();
  }

  function formatThaiActivityTime(isoStr) {
    if (!isoStr) return { text: '-', isLive: false };
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return { text: String(isoStr), isLive: false };
    const now = new Date();
    const diffMs = now.getTime() - dt.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const isLive = diffMin >= 0 && diffMin < 15;

    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const todayStr = getLocalTodayStr(now);
    const yest = new Date(now.getTime() - 86400000);
    const yestStr = getLocalTodayStr(yest);
    const dtStr = getLocalTodayStr(dt);

    if (dtStr === todayStr) {
      if (diffMin >= 0 && diffMin < 1) return { text: `${hh}:${mm} น. (เมื่อสักครู่)`, isLive: true };
      if (diffMin >= 1 && diffMin < 60) return { text: `${hh}:${mm} น. (${diffMin} นาทีที่แล้ว)`, isLive };
      return { text: `${hh}:${mm} น. (วันนี้)`, isLive: false };
    }
    if (dtStr === yestStr) {
      return { text: `เมื่อวาน ${hh}:${mm} น.`, isLive: false };
    }
    const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const dNum = dt.getDate();
    const mStr = thaiMonths[dt.getMonth()] || '';
    return { text: `${dNum} ${mStr} ${hh}:${mm} น.`, isLive: false };
  }

  function filterByRange(list) {
    const todayStr = getLocalTodayStr();
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 86400000;
    return list.filter(item => {
      if (currentRange === 'all') return true;
      const dt = new Date(item.last_seen_at || 0);
      if (currentRange === 'today') {
        if (item.today_date === todayStr) return true;
        return !isNaN(dt.getTime()) && getLocalTodayStr(dt) === todayStr;
      }
      if (currentRange === '7d') {
        return !isNaN(dt.getTime()) && (nowMs - dt.getTime()) <= sevenDaysMs;
      }
      return true;
    });
  }

  function renderSuperAdminAccessActivity() {
    if (!isSuperAdmin()) return;

    const allLogs = Array.isArray(window.__saActivityCache) ? window.__saActivityCache : [];
    const ranged = filterByRange(allLogs);
    const todayStr = getLocalTodayStr();

    const memberRows = ranged.filter(r => r.user_type === 'member');
    const staffRows = ranged.filter(r => r.user_type !== 'member');
    const getRowVisits = (r) => {
      if (currentRange === 'today') {
        return r.today_date === todayStr ? (Number(r.today_count) || 1) : 1;
      }
      return Number(r.visit_count) || 1;
    };
    const totalVisits = ranged.reduce((s, r) => s + getRowVisits(r), 0);

    const kRangeLbl = document.getElementById('sa-act-k-range-lbl');
    const kMem = document.getElementById('sa-act-k-members');
    const kStaff = document.getElementById('sa-act-k-staff');
    const kVisits = document.getElementById('sa-act-k-visits');
    const cMem = document.getElementById('sa-act-cnt-member');
    const cStaff = document.getElementById('sa-act-cnt-staff');
    const cAll = document.getElementById('sa-act-cnt-all');

    if (kRangeLbl) kRangeLbl.textContent = currentRange === 'today' ? 'วันนี้' : (currentRange === '7d' ? '7 วันล่าสุด' : 'ทั้งหมด');
    if (kMem) kMem.textContent = memberRows.length.toLocaleString('th-TH');
    if (kStaff) kStaff.textContent = staffRows.length.toLocaleString('th-TH');
    if (kVisits) kVisits.textContent = totalVisits.toLocaleString('th-TH');
    if (cMem) cMem.textContent = memberRows.length;
    if (cStaff) cStaff.textContent = staffRows.length;
    if (cAll) cAll.textContent = ranged.length;

    const q = String(document.getElementById('sa-act-search')?.value || '').trim().toLowerCase();
    const filtered = ranged.filter(r => {
      if (currentRole === 'member' && r.user_type !== 'member') return false;
      if (currentRole === 'staff' && r.user_type === 'member') return false;
      if (q) {
        const c = String(r.user_code || '').toLowerCase();
        const n = String(r.display_name || '').toLowerCase();
        if (!c.includes(q) && !n.includes(q)) return false;
      }
      return true;
    });

    const esc = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
    const tbody = document.getElementById('sa-act-tbody');
    const mobList = document.getElementById('sa-act-mobile-list');
    const emptyEl = document.getElementById('sa-act-empty');

    if (filtered.length === 0) {
      if (tbody) tbody.innerHTML = '';
      if (mobList) mobList.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    if (tbody) {
      tbody.innerHTML = filtered.map(r => {
        const isMem = r.user_type === 'member';
        const roleLabel = isMem ? 'สมาชิก' : (r.user_type === 'admin' ? 'แอดมิน' : 'พนักงาน');
        const badgeCls = isMem ? 'sa-act-b-member' : (r.user_type === 'admin' ? 'sa-act-b-admin' : 'sa-act-b-staff');
        const tInfo = formatThaiActivityTime(r.last_seen_at);
        const vCount = getRowVisits(r);
        return `
          <tr>
            <td>
              <div class="sa-act-user-cell">
                <span class="sa-act-code ${isMem ? 'is-member' : ''}">${esc(r.user_code)}</span>
                <strong>${esc(r.display_name || r.user_code)}</strong>
              </div>
            </td>
            <td style="text-align:center;"><span class="sa-act-badge ${badgeCls}">${roleLabel}</span></td>
            <td><span class="sa-act-device">${esc(r.device_label || '-')}</span></td>
            <td style="text-align:center; font-weight:600; font-variant-numeric:tabular-nums;">${vCount.toLocaleString('th-TH')} ครั้ง</td>
            <td style="text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap;">
              ${tInfo.isLive ? '<span class="sa-act-live-dot"></span>' : ''}${esc(tInfo.text)}
            </td>
          </tr>
        `;
      }).join('');
    }

    if (mobList) {
      mobList.innerHTML = filtered.map(r => {
        const isMem = r.user_type === 'member';
        const roleLabel = isMem ? 'สมาชิก' : (r.user_type === 'admin' ? 'แอดมิน' : 'พนักงาน');
        const tInfo = formatThaiActivityTime(r.last_seen_at);
        const vCount = getRowVisits(r);
        return `
          <div class="sa-act-mob-row">
            <div class="sa-act-mob-main">
              <div class="sa-act-mob-top">
                <span class="sa-act-code ${isMem ? 'is-member' : ''}">${esc(r.user_code)}</span>
                <strong>${esc(r.display_name || r.user_code)}</strong>
              </div>
              <div class="sa-act-mob-sub">${roleLabel} · ${esc(r.device_label || '-')} · เข้า ${vCount} ครั้ง</div>
            </div>
            <div class="sa-act-mob-time">
              ${tInfo.isLive ? '<span class="sa-act-live-dot"></span>' : ''}${esc(tInfo.text)}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  function resetSuperAdminAccessActivityState() {
    window.__saActivityCache = [];
    currentRange = 'today';
    currentRole = 'member';
    clearSessionLogFlags();
    const tbody = document.getElementById('sa-act-tbody');
    const mobList = document.getElementById('sa-act-mobile-list');
    const searchIn = document.getElementById('sa-act-search');
    const emptyEl = document.getElementById('sa-act-empty');
    if (tbody) tbody.innerHTML = '';
    if (mobList) mobList.innerHTML = '';
    if (searchIn) searchIn.value = '';
    if (emptyEl) emptyEl.style.display = 'none';
    ['sa-act-k-members', 'sa-act-k-staff', 'sa-act-k-visits', 'sa-act-cnt-member', 'sa-act-cnt-staff', 'sa-act-cnt-all'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '0';
    });
    setStatusNotice('', 'info');
    const saCard = document.getElementById('super-admin-license-card');
    if (saCard) saCard.style.display = 'none';
  }

  window.recordAccessActivity = recordAccessActivity;
  window.isAccessActivityMissingTableError = isMissingTableError;
  window.loadSuperAdminAccessActivity = loadSuperAdminAccessActivity;
  window.renderSuperAdminAccessActivity = renderSuperAdminAccessActivity;
  window.setSuperAdminActivityRange = setSuperAdminActivityRange;
  window.setSuperAdminActivityRole = setSuperAdminActivityRole;
  window.resetSuperAdminAccessActivityState = resetSuperAdminAccessActivityState;
})(window);
