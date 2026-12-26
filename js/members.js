/**
 * js/members.js - Member Management, Excel Import & Sales History Layer
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * Version: 2.0 (Phase 2 Refactoring)
 */

(function (window) {
  'use strict';

  // Shared Module State
  let memberSearchTimeout = null;

  // ========== 1. MEMBER CRUD OPERATIONS ==========

  /**
   * ดึงและแสดงผลตารางรายชื่อสมาชิกทั้งหมด (รองรับค้นหาแบบ Filter)
   */
  async function renderMembers(filter = '') {
    if (typeof window.showLoading === 'function') window.showLoading('กำลังโหลดรายชื่อสมาชิก...');
    try {
      let members = [];
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        // ซิงค์สมาชิกจาก Cloud ลง SQLite ถ้าออนไลน์และไม่ได้ค้นหา (ข้ามเมื่อมีคิว members ค้างส่ง)
        if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline() && !filter) {
          try {
            const pendingMemQueue = await window.desktopDB.query("SELECT id FROM sync_queue WHERE table_name = 'members' LIMIT 1");
            if (!pendingMemQueue || pendingMemQueue.length === 0) {
              const { data: cloudMembers } = await window.sb.from('members').select('*').order('code');
              if (cloudMembers && cloudMembers.length > 0) {
                for (const cm of cloudMembers) {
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
                    await window.desktopDB.update('members', updateFields, { code: cm.code });
                  } else {
                    await window.desktopDB.insert('members', {
                      code: cm.code,
                      name: cm.name,
                      phone: cm.phone || '',
                      account_no: cm.account_no || '',
                      password: cm.password || '',
                      created_at: cm.created_at || new Date().toISOString()
                    });
                  }
                }
              }
            }
          } catch (mErr) {
            console.warn('[members.js] Render members sync error:', mErr);
          }
        }

        if (filter) {
          const likeQ = `%${filter}%`;
          members = await window.desktopDB.query(
            'SELECT * FROM members WHERE code LIKE ? OR name LIKE ? ORDER BY CAST(code AS INTEGER) ASC, code ASC',
            [likeQ, likeQ]
          );
        } else {
          members = await window.desktopDB.query('SELECT * FROM members ORDER BY CAST(code AS INTEGER) ASC, code ASC');
          // หากฐานข้อมูล SQLite ว่างเปล่า ให้เติมค่าเริ่มต้นจาก SEED_MEMBERS
          if ((!members || members.length === 0) && typeof window.SEED_MEMBERS !== 'undefined' && window.SEED_MEMBERS.length > 0) {
            for (const sm of window.SEED_MEMBERS) {
              const exists = await window.desktopDB.select('members', ['id'], { code: sm.code });
              if (!exists || exists.length === 0) {
                await window.desktopDB.insert('members', sm);
              }
            }
            members = await window.desktopDB.query('SELECT * FROM members ORDER BY CAST(code AS INTEGER) ASC, code ASC');
          }
        }
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const fetcher = () => {
          let query = window.sb.from('members').select('*').order('code');
          if (filter) {
            const escLike = window.escapePostgrestVal ? window.escapePostgrestVal(`%${filter}%`) : `%${filter}%`;
            query = query.or(`code.ilike.${escLike},name.ilike.${escLike}`);
          }
          return query;
        };
        const { data, error } = typeof window.fetchAllSupabaseRows === 'function'
          ? await window.fetchAllSupabaseRows(fetcher)
          : await fetcher();
        if (error) throw error;
        members = data || [];
      }

      const tbody = document.getElementById('members-table-body');
      const emptyState = document.getElementById('members-empty');
      const countEl = document.getElementById('member-total-count');

      if (countEl) {
        if (filter) {
          let totalAll = members.length;
          if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
            totalAll = await window.desktopDB.count('members');
          } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
            const { count } = await window.sb.from('members').select('*', { count: 'exact', head: true });
            totalAll = count || members.length;
          }
          countEl.textContent = `${members.length} / ${totalAll} คน`;
        } else {
          countEl.textContent = `${members.length} คน`;
        }
      }

      if (!tbody) {
        if (typeof window.hideLoading === 'function') window.hideLoading();
        return;
      }

      const escHtml = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
      if (members.length === 0) {
        tbody.innerHTML = '';
        if (emptyState) emptyState.style.display = 'block';
        const tbl = tbody.closest('.table-container');
        if (tbl) tbl.style.display = 'none';
      } else {
        if (emptyState) emptyState.style.display = 'none';
        const tbl = tbody.closest('.table-container');
        if (tbl) tbl.style.display = 'block';

        tbody.innerHTML = members.map(m => `
          <tr>
            <td><span class="badge badge-green" style="font-family:'Inter',monospace;font-size:0.85rem;">${escHtml(m.code)}</span></td>
            <td>${escHtml(m.name)}</td>
            <td>${escHtml(m.phone || '-')}</td>
            <td>${escHtml(m.account_no || '-')}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="showMemberSalesHistory('${escHtml(String(m.code || '').replace(/'/g, "\\'"))}')">
                ${window.uiIcon('chart', 'lucide-sm')} ประวัติขาย
              </button>
            </td>
            <td>${window.formatDate ? window.formatDate(m.created_at) : escHtml(m.created_at || '-')}</td>
            <td>
              <button class="btn btn-secondary btn-sm btn-icon" onclick="openMemberModal('${escHtml(m.id)}')" title="แก้ไขข้อมูล"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg></button>
              ${window.currentUser?.role === 'admin' ? `<button class="btn btn-warning btn-sm btn-icon" onclick="openAdminResetMemberPasswordModal('${escHtml(m.id)}')" title="รีเซ็ตรหัสผ่าน" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/></svg></button>` : ''}
              <button class="btn btn-danger btn-sm btn-icon" onclick="confirmDeleteMember('${escHtml(m.id)}', '${escHtml(String(m.code || '').replace(/'/g, "\\'"))}', '${escHtml(String(m.name || '').replace(/'/g, "\\'"))}')" title="ลบสมาชิก" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>
            </td>
          </tr>
        `).join('');
      }
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('โหลดข้อมูลสมาชิกไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * ค้นหาสมาชิกแบบ Debounce 300ms
   */
  function searchMembers(query) {
    clearTimeout(memberSearchTimeout);
    memberSearchTimeout = setTimeout(() => renderMembers(query), 300);
  }

  /**
   * เปิด Modal เพิ่ม/แก้ไข ข้อมูลสมาชิก
   */
  async function openMemberModal(id = null) {
    const modal = document.getElementById('member-modal');
    const titleEl = document.getElementById('member-modal-title');
    const codeInput = document.getElementById('member-code');
    const nameInput = document.getElementById('member-name');
    const phoneInput = document.getElementById('member-phone');
    const accountInput = document.getElementById('member-account');
    const passwordInput = document.getElementById('member-password');
    const hiddenId = document.getElementById('member-id-hidden');

    if (id) {
      let member = null;
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const res = await window.desktopDB.select('members', ['*'], { id });
        member = res && res.length > 0 ? res[0] : null;
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { data } = await window.sb.from('members').select('*').eq('id', id).single();
        member = data;
      }
      if (!member) return;
      if (titleEl) titleEl.textContent = 'แก้ไขข้อมูลสมาชิก';
      if (hiddenId) hiddenId.value = member.id;
      if (codeInput) codeInput.value = member.code;
      if (nameInput) nameInput.value = member.name;
      if (phoneInput) phoneInput.value = member.phone || '';
      if (accountInput) accountInput.value = member.account_no || '';
      if (passwordInput) {
        passwordInput.value = '';
        passwordInput.placeholder = 'เว้นว่างหากไม่เปลี่ยนรหัสผ่าน';
        const pwdGroup = passwordInput.closest('.form-group');
        const isAdmin = window.currentUser?.role === 'admin';
        if (pwdGroup) pwdGroup.style.display = isAdmin ? '' : 'none';
        passwordInput.disabled = !isAdmin;
      }
    } else {
      if (titleEl) titleEl.textContent = 'เพิ่มสมาชิกใหม่';
      if (hiddenId) hiddenId.value = '';
      if (nameInput) nameInput.value = '';
      if (phoneInput) phoneInput.value = '';
      if (accountInput) accountInput.value = '';
      if (passwordInput) {
        passwordInput.value = '';
        passwordInput.disabled = false;
        const pwdGroup = passwordInput.closest('.form-group');
        if (pwdGroup) pwdGroup.style.display = '';
      }

      // แนะนำรหัสสมาชิกลำดับถัดไปแบบอัตโนมัติ
      let members = [];
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        members = await window.desktopDB.query('SELECT code FROM members ORDER BY CAST(code AS INTEGER) DESC LIMIT 1') || [];
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { data } = await window.sb.from('members').select('code').order('code', { ascending: false }).limit(1);
        members = data || [];
      }
      if (members && members.length > 0) {
        const maxCode = parseInt(members[0].code) || 0;
        if (codeInput) codeInput.value = String(maxCode + 1).padStart(3, '0');
      } else {
        if (codeInput) codeInput.value = '001';
      }
    }

    if (modal) modal.classList.add('show');
    if (codeInput) codeInput.focus();
  }

  /**
   * ปิด Modal ข้อมูลสมาชิก
   */
  function closeMemberModal() {
    const modal = document.getElementById('member-modal');
    if (modal) modal.classList.remove('show');
  }

  /**
   * บันทึกข้อมูลสมาชิก (เพิ่มใหม่ / แก้ไข)
   */
  async function saveMember() {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    const hiddenId = document.getElementById('member-id-hidden').value;
    const code = document.getElementById('member-code').value.trim();
    const name = document.getElementById('member-name').value.trim();
    const phone = document.getElementById('member-phone').value.trim();
    const account_no = document.getElementById('member-account').value.trim();
    const passwordInput = document.getElementById('member-password');
    const password = passwordInput ? passwordInput.value.trim() : '';

    if (hiddenId && password && window.currentUser?.role !== 'admin') {
      if (typeof window.showToast === 'function') window.showToast('เฉพาะแอดมินเท่านั้นที่สามารถเปลี่ยนรหัสผ่านสมาชิกได้', 'error');
      return;
    }

    if (!code) { if (typeof window.showToast === 'function') window.showToast('กรุณากรอกรหัสสมาชิก', 'error'); return; }
    if (!name) { if (typeof window.showToast === 'function') window.showToast('กรุณากรอกชื่อ-นามสกุล', 'error'); return; }

    // ตรวจสอบรหัสสมาชิกซ้ำ
    let existing = [];
    if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
      existing = await window.desktopDB.select('members', ['id', 'name', 'code'], { code }) || [];
    } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
      const { data } = await window.sb.from('members').select('id, name').eq('code', code);
      existing = data || [];
    }
    const duplicate = existing?.find(m => String(m.id) !== String(hiddenId));
    if (duplicate) {
      if (typeof window.showToast === 'function') window.showToast(`รหัส ${code} ถูกใช้แล้วโดย ${duplicate.name}`, 'error');
      return;
    }

    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      const hashedPassword = password && typeof window.hashPassword === 'function'
        ? await window.hashPassword(password, code)
        : password;
      const payload = { code, name, phone, account_no };
      if (hashedPassword) payload.password = hashedPassword;
      const cloudPayload = { code, name, phone, account_no };
      if (hashedPassword) cloudPayload.password = hashedPassword;

      const runCloudMemberOp = async (fn) => {
        const p = { ...cloudPayload };
        let res = await fn(p);
        if (res && res.error && res.error.message && res.error.message.includes('password') && p.password !== undefined) {
          delete p.password;
          res = await fn(p);
        }
        return res;
      };

      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        if (hiddenId) {
          let origCode = code;
          try {
            const origRows = await window.desktopDB.select('members', ['code'], { id: hiddenId });
            if (origRows && origRows[0] && origRows[0].code) origCode = origRows[0].code;
          } catch (e) {}
          await window.desktopDB.update('members', payload, { id: hiddenId });
          await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "members" AND action = "UPDATE" AND local_id = ?', [hiddenId]);
          let cloudOk = false;
          if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
            try {
              const res = await runCloudMemberOp((p) => window.sb.from('members').update(p).eq('code', origCode).select());
              if (res && !res.error && res.data && res.data.length > 0) cloudOk = true;
            } catch (cloudErr) {
              console.warn('[members.js] Direct cloud update member error:', cloudErr);
            }
          }
          if (!cloudOk) {
            await window.desktopDB.insert('sync_queue', {
              table_name: 'members',
              action: 'UPDATE',
              row_data: JSON.stringify({ ...cloudPayload, orig_code: origCode }),
              local_id: hiddenId
            });
          }
          if (typeof window.showToast === 'function') window.showToast('แก้ไขข้อมูลสมาชิกสำเร็จ!', 'success');
        } else {
          const inserted = await window.desktopDB.insert('members', payload);
          let cloudOk = false;
          if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
            try {
              const res = await runCloudMemberOp((p) => window.sb.from('members').upsert(p, { onConflict: 'code' }));
              if (res && !res.error) cloudOk = true;
            } catch (cloudErr) {
              console.warn('[members.js] Direct cloud insert member error:', cloudErr);
            }
          }
          if (!cloudOk && inserted && inserted.id) {
            await window.desktopDB.insert('sync_queue', {
              table_name: 'members',
              action: 'INSERT',
              row_data: JSON.stringify(cloudPayload),
              local_id: inserted.id
            });
          }
          if (typeof window.showToast === 'function') window.showToast('เพิ่มสมาชิกใหม่สำเร็จ!', 'success');
        }

        try {
          if (typeof window.desktopDB.syncUpload === 'function') {
            window.desktopDB.syncUpload().catch(() => {});
          }
        } catch (e) {}

      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        if (hiddenId) {
          const { error } = await runCloudMemberOp((p) => window.sb.from('members').update(p).eq('id', hiddenId));
          if (error) throw error;
          if (typeof window.showToast === 'function') window.showToast('แก้ไขข้อมูลสมาชิกสำเร็จ!', 'success');
        } else {
          const { error } = await runCloudMemberOp((p) => window.sb.from('members').upsert(p, { onConflict: 'code' }));
          if (error) throw error;
          if (typeof window.showToast === 'function') window.showToast('เพิ่มสมาชิกใหม่สำเร็จ!', 'success');
        }
      } else {
        throw new Error('ไม่สามารถบันทึกข้อมูลสมาชิกขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }
      closeMemberModal();
      await renderMembers();
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * เปิด Modal ยืนยันการลบสมาชิก
   */
  function confirmDeleteMember(id, code, name) {
    const modal = document.getElementById('confirm-modal');
    const msg = document.getElementById('confirm-message');
    const btn = document.getElementById('confirm-action-btn');
    const escHtml = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
    if (msg) {
      msg.innerHTML = `
        <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
        ต้องการลบสมาชิก <strong>${escHtml(code)} - ${escHtml(name || '')}</strong> ใช่หรือไม่?
      `;
    }
    if (btn) btn.onclick = () => deleteMember(id);
    if (modal) modal.classList.add('show');
  }

  /**
   * ลบสมาชิกออกจากระบบ
   */
  async function deleteMember(id) {
    if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
    if (!id) return;
    if (typeof window.showLoading === 'function') window.showLoading();
    try {
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const memberRows = await window.desktopDB.select('members', ['*'], { id });
        const member = (memberRows && memberRows.length > 0) ? memberRows[0] : null;

        await window.desktopDB.delete('members', { id });
        await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "members" AND local_id = ?', [id]);

        let cloudDeleted = false;
        if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline() && member) {
          try {
            const { error: delErr } = await window.sb.from('members').delete().eq('code', member.code);
            if (!delErr) cloudDeleted = true;
          } catch (e) {
            console.warn('[members.js] Cloud delete member error:', e);
          }
        }
        if (!cloudDeleted && member) {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'members',
            action: 'DELETE',
            row_data: JSON.stringify({ code: member.code }),
            local_id: id
          });
        }

        try {
          if (typeof window.desktopDB.syncUpload === 'function') {
            window.desktopDB.syncUpload().catch(() => {});
          }
        } catch (e) {}
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { error } = await window.sb.from('members').delete().eq('id', id);
        if (error) throw error;
      } else {
        throw new Error('ไม่สามารถลบสมาชิกขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
      }

      if (typeof window.closeConfirmModal === 'function') {
        window.closeConfirmModal();
      } else {
        const modal = document.getElementById('confirm-modal');
        if (modal) modal.classList.remove('show');
      }

      await renderMembers();
      if (typeof window.showToast === 'function') window.showToast('ลบสมาชิกเรียบร้อยแล้ว!', 'success');
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('ลบสมาชิกไม่สำเร็จ: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  // ========== 2. MEMBER SALES HISTORY & PRINTING ==========
  let currentMemberSalesList = [];
  let currentMemberRoundTitleMap = {};

  /**
   * เปิดหน้าต่างประวัติการขายยางของสมาชิกรายคน
   */
  async function showMemberSalesHistory(memberCode) {
    if (typeof window.showLoading === 'function') window.showLoading('กำลังโหลดประวัติการขาย...');
    try {
      let member = null;
      let transactions = [];
      let rounds = [];

      const codeRaw = String(memberCode || '').trim();
      const codeNorm = typeof window.normalizeMemberCodeStr === 'function' ? window.normalizeMemberCodeStr(codeRaw) : codeRaw;
      const codeNoZero = codeNorm.replace(/^0+/, '') || codeNorm;
      const codeVariants = Array.from(new Set([codeRaw, codeNorm, codeNoZero].filter(Boolean)));

      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const placeholders = codeVariants.map(() => '?').join(',');
        const mList = await window.desktopDB.query(`SELECT * FROM members WHERE code IN (${placeholders}) LIMIT 1`, codeVariants);
        member = mList && mList.length > 0 ? mList[0] : null;
        if (!member && codeNorm) {
          const allM = await window.desktopDB.query('SELECT * FROM members') || [];
          member = allM.find(m => typeof window.normalizeMemberCodeStr === 'function' && window.normalizeMemberCodeStr(m.code) === codeNorm) || null;
        }
        const txVariants = Array.from(new Set([...codeVariants, member?.code].filter(Boolean)));
        const txPh = txVariants.map(() => '?').join(',');
        transactions = await window.desktopDB.query(
          `SELECT * FROM transactions WHERE member_code IN (${txPh}) OR (LTRIM(member_code, '0') = ? AND ? != '') ORDER BY date DESC`,
          [...txVariants, codeNoZero, codeNoZero]
        ) || [];
        rounds = await window.desktopDB.query('SELECT id, title, supabase_id FROM purchase_rounds') || [];
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const esc = typeof window.escapePostgrestVal === 'function' ? window.escapePostgrestVal : (v => String(v || '').replace(/[(),\\"]/g, ''));
        const mOr = codeVariants.map(c => `code.eq.${esc(c)}`).join(',');
        const { data: mList } = await window.sb.from('members').select('*').or(mOr).limit(1);
        member = mList && mList.length > 0 ? mList[0] : null;
        const txVariants = Array.from(new Set([...codeVariants, member?.code].filter(Boolean)));
        const txOr = txVariants.map(c => `member_code.eq.${esc(c)}`).join(',');
        const txFetcher = () => window.sb.from('transactions')
          .select('*')
          .or(txOr)
          .order('date', { ascending: false });
        const { data: txList } = typeof window.fetchAllSupabaseRows === 'function'
          ? await window.fetchAllSupabaseRows(txFetcher)
          : await txFetcher();
        transactions = txList || [];
        const { data: rData } = await window.sb.from('purchase_rounds').select('id, title');
        rounds = rData || [];
      }

      if (!member) throw new Error('ไม่พบข้อมูลสมาชิก');

      const roundTitleMap = {};
      (rounds || []).forEach(r => {
        if (r.id) roundTitleMap[String(r.id)] = r.title;
        if (r.supabase_id) roundTitleMap[String(r.supabase_id)] = r.title;
      });
      currentMemberSalesList = transactions || [];
      currentMemberRoundTitleMap = roundTitleMap;

      const distinctRounds = new Set(transactions.map(t => t.round_id).filter(Boolean)).size;
      const txCount = transactions.length;
      const totalWeight = Math.round(transactions.reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0) * 100) / 100;
      const totalAmount = Math.round(transactions.reduce((s, t) => s + (Math.round(Number(t.total_price || 0) * 100) / 100), 0) * 100) / 100;

      const avatarEl = document.getElementById('m-history-avatar');
      const nameEl = document.getElementById('m-history-name');
      const codeAccEl = document.getElementById('m-history-code-account');

      if (avatarEl) avatarEl.textContent = member.name.charAt(0);
      if (nameEl) nameEl.textContent = member.name;
      if (codeAccEl) codeAccEl.textContent = `รหัสสมาชิก: ${member.code} | เลขที่บัญชี: ${member.account_no || '-'}`;

      const rCountEl = document.getElementById('m-stat-rounds-count');
      const txCountEl = document.getElementById('m-stat-tx-count');
      const tWeightEl = document.getElementById('m-stat-total-weight');
      const tAmountEl = document.getElementById('m-stat-total-amount');

      if (rCountEl) rCountEl.innerHTML = `${distinctRounds} <span class="unit">รอบ</span>`;
      if (txCountEl) txCountEl.innerHTML = `${txCount} <span class="unit">ครั้ง</span>`;
      if (tWeightEl) tWeightEl.innerHTML = `${window.formatNumber ? window.formatNumber(totalWeight) : totalWeight} <span class="unit">กก.</span>`;
      if (tAmountEl) tAmountEl.innerHTML = `${window.formatNumber ? window.formatNumber(totalAmount) : totalAmount} <span class="unit">บาท</span>`;

      const tbody = document.getElementById('m-history-table-body');
      const emptyState = document.getElementById('m-history-empty');

      if (tbody) {
        if (transactions.length === 0) {
          tbody.innerHTML = '';
          if (emptyState) emptyState.style.display = 'block';
          const tbl = tbody.closest('.table-container');
          if (tbl) tbl.style.display = 'none';
        } else {
          if (emptyState) emptyState.style.display = 'none';
          const tbl = tbody.closest('.table-container');
          if (tbl) tbl.style.display = 'block';

          const renderLimit = 100;
          const paginatedTx = transactions.slice(0, renderLimit);

          const escHtml = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
          let rowsHtml = paginatedTx.map(t => `
            <tr>
              <td>${window.formatDateTime ? window.formatDateTime(t.date) : escHtml(t.date || '-')}</td>
              <td><span class="badge badge-green">${escHtml(roundTitleMap[t.round_id] || 'นอกรอบ')}</span></td>
              <td>${window.getRubberTypeBadge ? window.getRubberTypeBadge(t.rubber_type) : escHtml(t.rubber_type || '-')}</td>
              <td>${t.trip_count || 1}</td>
              <td>${window.formatNumber ? window.formatNumber(t.final_weight || t.net_weight) : (t.final_weight || t.net_weight)} กก.</td>
              <td style="font-weight:600; color:var(--gold);">${window.formatNumber ? window.formatNumber(t.total_price) : t.total_price} ฿</td>
              <td><span class="badge badge-gray">${escHtml(t.created_by_name || 'ผู้ดูแลระบบ')}</span></td>
              <td>
                <button class="btn btn-secondary btn-sm btn-icon" onclick="showReceiptFromHistory('${escHtml(t.id)}')" title="ใบเสร็จ">${window.uiIcon('receipt', 'lucide-sm')}</button>
              </td>
            </tr>
          `).join('');

          if (transactions.length > renderLimit) {
            rowsHtml += `
              <tr>
                <td colspan="8" style="text-align:center; padding:10px 14px; background:rgba(59, 130, 246, 0.08); color:var(--text-accent, #60a5fa); font-size:0.8rem; font-weight:500; border-top:1px solid var(--border);">
                  แสดงข้อมูลล่าสุด 100 รายการ จากทั้งหมด ${txCount} ครั้ง (กรุณาพิมพ์ค้นหาหากต้องการดูข้อมูลที่เก่ากว่านี้)
                </td>
              </tr>
            `;
          }

          tbody.innerHTML = rowsHtml;
        }
      }

      const prefFormat = localStorage.getItem('print_pref_member_summary') || '1';
      const formatSelect = document.getElementById('member-summary-print-format');
      if (formatSelect) formatSelect.value = prefFormat;

      const modal = document.getElementById('member-sales-modal');
      if (modal) modal.classList.add('show');
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast('ไม่สามารถโหลดประวัติสมาชิกได้: ' + err.message, 'error');
    }
    if (typeof window.hideLoading === 'function') window.hideLoading();
  }

  /**
   * ปิด Modal ประวัติการขายยางของสมาชิก
   */
  function closeMemberSalesModal() {
    const modal = document.getElementById('member-sales-modal');
    if (modal) modal.classList.remove('show');
  }

  /**
   * บันทึก Preference รูปแบบพิมพ์สรุปยอดขายสมาชิก (ฉบับเดียว หรือ 2 ฉบับ)
   */
  function onMemberSummaryFormatChange(format) {
    localStorage.setItem('print_pref_member_summary', format);
  }

  /**
   * พิมพ์เอกสารสรุปยอดขายของสมาชิก (A4 สวยงาม พร้อมลายเซ็น)
   */
  async function printMemberSalesSummary() {
    const name = document.getElementById('m-history-name')?.textContent || '';
    const codeAccount = document.getElementById('m-history-code-account')?.textContent || '';
    const rounds = document.getElementById('m-stat-rounds-count')?.textContent || '0';
    const txCount = document.getElementById('m-stat-tx-count')?.textContent || '0';
    const totalWeight = document.getElementById('m-stat-total-weight')?.textContent || '0';
    const totalAmount = document.getElementById('m-stat-total-amount')?.textContent || '0';
    const plantName = window.cachedSettings?.plantation_name || 'ลานยางพาราชุมชน';

    const format = document.getElementById('member-summary-print-format')?.value || localStorage.getItem('print_pref_member_summary') || '1';
    localStorage.setItem('print_pref_member_summary', format);

    let chairmanName = '..................................';
    try {
      if (typeof window.isDesktopApp === 'function' && window.isDesktopApp()) {
        const chairmen = await window.desktopDB.query("SELECT display_name FROM app_users WHERE position LIKE '%ประธาน%' ORDER BY created_at ASC LIMIT 1");
        if (chairmen && chairmen.length > 0 && chairmen[0].display_name) chairmanName = chairmen[0].display_name;
      } else if (window.sb && typeof window.isAppOffline === 'function' && !window.isAppOffline()) {
        const { data: chairmen } = await window.sb.from('app_users')
          .select('display_name')
          .ilike('position', '%ประธาน%')
          .order('created_at', { ascending: true })
          .limit(1);

        if (chairmen && chairmen.length > 0 && chairmen[0].display_name) {
          chairmanName = chairmen[0].display_name;
        }
      }
    } catch (err) {
      console.warn('[members.js] Could not fetch chairman name:', err);
    }

    const esc = typeof window.escapeHTML === 'function' ? window.escapeHTML : (s) => String(s || '');
    const allTx = Array.isArray(currentMemberSalesList) ? currentMemberSalesList : [];
    const rowCount = allTx.length;

    let fontSize = '11px';
    let rowPadding = '4px 6px';
    if (format === '2' || rowCount > 20) { fontSize = '9px'; rowPadding = '2px 4px'; }
    else if (rowCount > 12) { fontSize = '10px'; rowPadding = '3px 5px'; }

    let tableRowsHtml = '';
    if (allTx.length > 0) {
      tableRowsHtml = allTx.map((t, idx) => {
        const dtStr = window.formatDateTime ? window.formatDateTime(t.date) : (t.date || '-');
        const rTitle = currentMemberRoundTitleMap[String(t.round_id || '')] || 'นอกรอบ';
        const wtStr = (window.formatNumber ? window.formatNumber(t.final_weight || t.net_weight) : (t.final_weight || t.net_weight)) + ' กก.';
        const amtStr = (window.formatNumber ? window.formatNumber(t.total_price) : t.total_price) + ' ฿';
        return `<tr>
          <td style="padding:${rowPadding};text-align:center;">${idx + 1}</td>
          <td style="padding:${rowPadding};">${esc(dtStr)}</td>
          <td style="padding:${rowPadding};">${esc(rTitle)}</td>
          <td style="padding:${rowPadding};text-align:center;">${t.trip_count || 1}</td>
          <td style="padding:${rowPadding};text-align:right;">${esc(wtStr)}</td>
          <td style="padding:${rowPadding};text-align:right;font-weight:600;">${esc(amtStr)}</td>
        </tr>`;
      }).join('');
    } else {
      tableRowsHtml = `<tr><td colspan="6" style="padding:10px;text-align:center;color:#666;">ไม่มีประวัติการขายยาง</td></tr>`;
    }

    const singleDocHtml = `
      <div style="page-break-inside: auto;">
        <div class="header">
          <h2><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg> ${esc(plantName)}</h2>
          <h3>เอกสารสรุปรายการขายยางพารา</h3>
          <p>${esc(codeAccount)}</p>
          <p style="font-size:13px;font-weight:600;margin-top:4px;">${esc(name)}</p>
        </div>

        <div class="stats">
          <div class="stat-item"><div class="stat-label">จำนวนรอบ</div><div class="stat-value">${esc(rounds)}</div></div>
          <div class="stat-item"><div class="stat-label">จำนวนครั้ง</div><div class="stat-value">${esc(txCount)}</div></div>
          <div class="stat-item"><div class="stat-label">น้ำหนักรวม</div><div class="stat-value">${esc(totalWeight)}</div></div>
          <div class="stat-item"><div class="stat-label">ยอดเงินรวม</div><div class="stat-value">${esc(totalAmount)}</div></div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th>วันเวลา</th>
              <th>รอบ</th>
              <th style="text-align:center;">เที่ยว</th>
              <th style="text-align:right;">น้ำหนักสุทธิ</th>
              <th style="text-align:right;">ยอดเงิน</th>
            </tr>
          </thead>
          <tbody>${tableRowsHtml}</tbody>
        </table>

        <div class="footer-sign">
          <div class="sign-box">
            <div class="dots">ลงชื่อ..................................</div>
            <div style="margin-top:4px;">(${esc(name)})</div>
            <div style="font-weight:600;margin-top:2px;">สมาชิก</div>
          </div>
          <div class="sign-box">
            <div class="dots">ลงชื่อ..................................</div>
            <div style="margin-top:4px;">(${esc(chairmanName)})</div>
            <div style="font-weight:600;margin-top:2px;">ประธานกรรมการ</div>
          </div>
        </div>
      </div>
    `;

    let bodyContent = singleDocHtml;
    if (format === '2') {
      bodyContent = `
        ${singleDocHtml}
        <div style="border-top:1px dashed #666; margin:15px 0; text-align:center; font-size:10px; color:#888;">---------------------------------------------------------------------------------------------------</div>
        ${singleDocHtml}
      `;
    }

    const printHtml = `
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="UTF-8">
        <title>สรุปรายการขาย - ${esc(name)}</title>
        <style>
          @page { size: A4 portrait; margin: 8mm; }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { font-family: 'Sarabun', sans-serif; font-size: ${fontSize}; color: #000; background: #fff; }
          .header { text-align: center; margin-bottom: 6px; }
          .header h2 { font-size: 15px; margin-bottom: 2px; }
          .header h3 { font-size: 12px; margin-bottom: 2px; }
          .header p { font-size: 10px; color: #555; }
          .stats { display: flex; justify-content: space-around; margin: 6px 0; padding: 5px; border: 1px solid #ccc; border-radius: 4px; }
          .stat-item { text-align: center; }
          .stat-label { font-size: 9px; color: #666; }
          .stat-value { font-size: 12px; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; margin-top: 4px; }
          th { background: #f0f0f0; font-weight: 600; padding: ${rowPadding}; border: 1px solid #ccc; text-align: left; font-size: ${fontSize}; }
          td { padding: ${rowPadding}; border: 1px solid #ddd; font-size: ${fontSize}; }
          tr:nth-child(even) { background: #fafafa; }
          .footer-sign { display: flex; justify-content: space-around; margin-top: 14px; font-size: 10px; text-align: center; page-break-inside: avoid; }
          .sign-box { flex: 0 0 40%; }
          .sign-box .dots { margin-top: 18px; }
          .lucide { width: 13px; height: 13px; stroke: currentColor; stroke-width: 1.85; fill: none; display: inline-block; vertical-align: -2px; }
        </style>
      </head>
      <body>
        ${bodyContent}
      </body>
      </html>
    `;

    // พิมพ์ผ่าน hidden iframe เพื่อให้พิมพ์ข้อมูลสมาชิกครบทั้งหมดโดยไม่ติด Popup Blocker
    let printFrame = document.getElementById('member-summary-print-iframe');
    if (!printFrame) {
      printFrame = document.createElement('iframe');
      printFrame.id = 'member-summary-print-iframe';
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      document.body.appendChild(printFrame);
    }
    const frameDoc = printFrame.contentWindow.document;
    frameDoc.open();
    frameDoc.write(printHtml);
    frameDoc.close();
    setTimeout(() => {
      printFrame.contentWindow.focus();
      printFrame.contentWindow.print();
    }, 250);
  }

  // ส่งออกฟังก์ชันไปยัง Global window scope เพื่อให้ HTML onclick และไฟล์อื่นๆ เรียกใช้ได้
  window.renderMembers = renderMembers;
  window.searchMembers = searchMembers;
  window.openMemberModal = openMemberModal;
  window.closeMemberModal = closeMemberModal;
  window.saveMember = saveMember;
  window.confirmDeleteMember = confirmDeleteMember;
  window.deleteMember = deleteMember;
  window.showMemberSalesHistory = showMemberSalesHistory;
  window.closeMemberSalesModal = closeMemberSalesModal;
  window.onMemberSummaryFormatChange = onMemberSummaryFormatChange;
  window.printMemberSalesSummary = printMemberSalesSummary;

})(window);
