/**
 * js/rounds.js - Purchase Rounds & Round Summary Reports Layer
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * Version: 2.0 (Phase 2 Part 2 Refactoring)
 */

(function (window) {
  'use strict';

  // ========== GLOBAL STATE & SEASON GETTERS ==========
  window.currentRound = window.currentRound || null;
  window.currentActiveSeason = window.currentActiveSeason || {
    id: 1,
    name: 'ฤดูกาล 2569',
    is_active: 1
  };

  function getDefaultYardFee() {
    return (typeof cachedSettings !== 'undefined' && cachedSettings && cachedSettings.yard_fee !== undefined && cachedSettings.yard_fee !== null && !isNaN(Number(cachedSettings.yard_fee)))
      ? Number(cachedSettings.yard_fee)
      : 0.50;
  }

// ========== PURCHASE ROUNDS MANAGEMENT ==========
async function loadCurrentRound(forceCloudCheck = false) {
  try {
    let data = null;
    if (isDesktopApp()) {
      if (forceCloudCheck && sb && !isAppOffline()) {
        try {
          const pendingRoundSync = await window.desktopDB.query(
            'SELECT COUNT(*) as cnt FROM sync_queue WHERE table_name = "purchase_rounds"'
          );
          const hasPending = pendingRoundSync && pendingRoundSync[0] && pendingRoundSync[0].cnt > 0;
          if (hasPending) {
            data = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE status = "open" ORDER BY created_at DESC LIMIT 1');
          } else {
            const res = await sb.from('purchase_rounds').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(1);
            if (res.error) throw res.error;
            if (res.data && res.data.length > 0) {
              const r = res.data[0];
              const existing = await window.desktopDB.query(
                "SELECT id, title, status, start_date, season_id, supabase_id FROM purchase_rounds WHERE supabase_id = ? OR ((supabase_id IS NULL OR supabase_id = '') AND title = ? AND title != '')",
                [String(r.id), r.title || '']
              );
              let mappedSeasonId = (existing && existing[0] && existing[0].season_id) ? existing[0].season_id : 1;
              if (r.season_id) {
                try {
                  const sRow = await window.desktopDB.query('SELECT id FROM seasons WHERE supabase_id = ? OR id = ? LIMIT 1', [String(r.season_id), r.season_id]);
                  if (sRow && sRow[0]) mappedSeasonId = sRow[0].id;
                  else if (/^\d+$/.test(String(r.season_id))) mappedSeasonId = Number(r.season_id);
                } catch (se) {}
              }
              if (!existing || existing.length === 0) {
                await window.desktopDB.insert('purchase_rounds', {
                  title: r.title || '',
                  status: 'open',
                  start_date: r.start_date || new Date().toISOString(),
                  season_id: mappedSeasonId,
                  supabase_id: String(r.id)
                });
              } else {
                const ex = existing[0];
                // Skip redundant disk write when local SQLite already matches cloud
                if (ex.status !== 'open' || ex.title !== (r.title || '') || String(ex.supabase_id || '') !== String(r.id) || Number(ex.season_id || 1) !== Number(mappedSeasonId)) {
                  await window.desktopDB.update('purchase_rounds', {
                    status: 'open',
                    title: r.title || '',
                    start_date: r.start_date || new Date().toISOString(),
                    season_id: mappedSeasonId,
                    supabase_id: String(r.id)
                  }, { id: ex.id });
                }
              }
              const staleOpen = await window.desktopDB.query(
                "SELECT id FROM purchase_rounds WHERE status = 'open' AND (supabase_id IS NULL OR supabase_id != ?) LIMIT 1",
                [String(r.id)]
              );
              if (staleOpen && staleOpen.length > 0) {
                await window.desktopDB.run(
                  "UPDATE purchase_rounds SET status = 'closed' WHERE status = 'open' AND (supabase_id IS NULL OR supabase_id != ?)",
                  [String(r.id)]
                );
              }
              const localRoundRows = await window.desktopDB.query(
                'SELECT * FROM purchase_rounds WHERE supabase_id = ? ORDER BY id DESC LIMIT 1',
                [String(r.id)]
              );
              data = (localRoundRows && localRoundRows.length > 0) ? localRoundRows : [{ ...r, supabase_id: String(r.id) }];
            } else {
              const staleOpen = await window.desktopDB.query("SELECT id FROM purchase_rounds WHERE status = 'open' AND supabase_id IS NOT NULL AND supabase_id != '' LIMIT 1");
              if (staleOpen && staleOpen.length > 0) {
                await window.desktopDB.run("UPDATE purchase_rounds SET status = 'closed' WHERE status = 'open' AND supabase_id IS NOT NULL AND supabase_id != ''");
              }
              data = null;
            }
          }
        } catch (e) {
          console.warn('Sync loadCurrentRound error:', e);
          const openRounds = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE status = "open" ORDER BY created_at DESC LIMIT 1');
          data = openRounds;
        }
      } else {
        // Instant Local-First read from SQLite (< 1ms; background syncAll & Realtime keep SQLite synced!)
        const openRounds = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE status = "open" ORDER BY created_at DESC LIMIT 1');
        data = openRounds;
      }
    } else if (sb && !isAppOffline()) {
      const roundsList = typeof getCachedWebRounds === 'function'
        ? await getCachedWebRounds(forceCloudCheck)
        : (await sb.from('purchase_rounds').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(1)).data;
      const openList = (roundsList || []).filter(r => r.status === 'open');
      data = openList.length > 0 ? [openList[0]] : [];
    }

    if (data && data.length > 0) {
      currentRound = data[0];
    } else {
      currentRound = null;
    }
    updateRoundBanner();
  } catch (err) {
    console.error('Error loading round:', err);
    currentRound = null;
    updateRoundBanner();
  }
}

function updateRoundBanner() {
  const titleEl = document.getElementById('banner-round-title');
  const actionsEl = document.getElementById('banner-round-actions');
  const mobileRoundEl = document.getElementById('mobile-top-round');

  if (currentRound) {
    titleEl.textContent = `${currentRound.title} (เริ่มเมื่อ ${formatDateTime(currentRound.start_date)})`;
    if (mobileRoundEl) {
      mobileRoundEl.innerHTML = `<span class="mobile-round-dot is-open"></span><span>${escapeHTML(currentRound.title)}</span>`;
    }
    actionsEl.innerHTML = `
      <button class="btn btn-secondary btn-sm" onclick="navigateTo('rounds')">
        <svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
        ดูรายละเอียดรอบ
      </button>
      <button class="btn btn-danger btn-sm" onclick="confirmCloseRound('${currentRound.id}')">
        <svg class="lucide lucide-sm" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        ปิดรอบนี้
      </button>
    `;
  } else {
    titleEl.textContent = 'ยังไม่มีรอบการรับซื้อเปิดอยู่';
    if (mobileRoundEl) {
      mobileRoundEl.innerHTML = `<span class="mobile-round-dot"></span><span>ยังไม่เปิดรอบรับซื้อ</span>`;
    }
    actionsEl.innerHTML = `
      <button class="btn btn-secondary btn-sm" onclick="openStartRoundModal()">
        <svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
        เริ่มรอบใหม่
      </button>
    `;
  }
}

function openStartRoundModal() {
  const modal = document.getElementById('start-round-modal');
  const titleInput = document.getElementById('round-title-input');
  
  // Default round name suggestion: "วันที่ 30 ส.ค. 2569"
  const today = new Date();
  titleInput.value = `วันที่ ${formatDate(today)}`;
  
  modal.classList.add('show');
  titleInput.focus();
}

function closeStartRoundModal() {
  document.getElementById('start-round-modal').classList.remove('show');
}

async function saveStartNewRound() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  const title = document.getElementById('round-title-input').value.trim();
  if (!title) {
    showToast('กรุณากรอกชื่อรอบการรับซื้อ', 'error');
    return;
  }

  showLoading();
  try {
    // If there is an active round, close it first
    const isUUID = (s) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
    if (currentRound) {
      const closedTs = new Date().toISOString();
      const closedByName = currentUser ? currentUser.display_name : 'ผู้ดูแลระบบ';
      let closePayload = {
        status: 'closed',
        end_date: closedTs,
        closed_at: closedTs,
        closed_by_name: closedByName
      };
      if (isAppOffline() || !sb) {
        closePayload.id = currentRound.id;
        await saveOfflineRound(closePayload, 'round_close');
      } else {
        let cloudCloseId = isUUID(String(currentRound.supabase_id || ''))
          ? String(currentRound.supabase_id)
          : (isUUID(String(currentRound.id || '')) ? String(currentRound.id) : null);
        if (isDesktopApp() && !cloudCloseId) {
          try {
            const rLookup = await window.desktopDB.query('SELECT supabase_id FROM purchase_rounds WHERE id = ? LIMIT 1', [currentRound.id]);
            if (rLookup && rLookup[0] && isUUID(String(rLookup[0].supabase_id || ''))) {
              cloudCloseId = String(rLookup[0].supabase_id);
            }
          } catch (e) {}
        }
        if (isDesktopApp() && !cloudCloseId) {
          // Offline-created round without a cloud UUID yet -> close locally & queue safely so Cloud won't have 2 open rounds!
          closePayload.id = currentRound.id;
          await saveOfflineRound(closePayload, 'round_close');
        } else {
          const targetCloseId = cloudCloseId || currentRound.id;
          const cloudClosePayload = { ...closePayload };
          let { error: closeErr } = await sb.from('purchase_rounds').update(cloudClosePayload).eq('id', targetCloseId);
          if (closeErr) {
            delete cloudClosePayload.closed_at;
            delete cloudClosePayload.closed_by_name;
            const retryRes = await sb.from('purchase_rounds').update(cloudClosePayload).eq('id', targetCloseId);
            closeErr = retryRes.error;
          }
          if (closeErr) {
            if (isDesktopApp()) {
              closePayload.id = currentRound.id;
              await saveOfflineRound(closePayload, 'round_close');
            } else {
              // On Web, NEVER insert a 2nd open round if closing the previous round failed!
              throw closeErr;
            }
          } else if (isDesktopApp()) {
            try {
              await window.desktopDB.run(
                'UPDATE purchase_rounds SET status = "closed", closed_at = ?, end_date = ?, closed_by_name = ? WHERE id = ? OR supabase_id = ?',
                [closedTs, closedTs, closedByName, currentRound.id, String(targetCloseId)]
              );
            } catch (e) { console.warn('Close round in SQLite failed:', e); }
          }
        }
      }
    }

    // Fetch active season if not yet loaded
    if (!currentActiveSeason) {
      await loadActiveSeason();
    }
    const activeSeasonId = currentActiveSeason ? currentActiveSeason.id : null;
    const activeCloudSeasonId = currentActiveSeason ? (currentActiveSeason.supabase_id || currentActiveSeason.id) : null;

    // Insert new open round
    const payload = {
      title: title,
      status: 'open',
      start_date: new Date().toISOString()
    };
    if (activeSeasonId) {
      payload.season_id = activeSeasonId;
    }
    
    let data, error;
    if (isAppOffline() || !sb) {
      try {
        data = await saveOfflineRound(payload, 'round_create');
      } catch (err) {
        error = err;
      }
    } else {
      const cloudPayload = { ...payload };
      if (activeCloudSeasonId) cloudPayload.season_id = activeCloudSeasonId;
      let res = await sb.from('purchase_rounds').insert(cloudPayload).select().single();
      while (res && res.error && res.error.message && res.error.message.includes('column')) {
        const match = res.error.message.match(/Could not find the '([^']+)' column/);
        if (match && match[1] && cloudPayload[match[1]] !== undefined) {
          delete cloudPayload[match[1]];
          res = await sb.from('purchase_rounds').insert(cloudPayload).select().single();
        } else {
          break;
        }
      }
      data = res.data;
      error = res.error;
      // FIX C6: Also insert the new round into local SQLite and keep currentRound.id as local integer ID
      if (!error && data && isDesktopApp()) {
        try {
          const insertedLocal = await window.desktopDB.insert('purchase_rounds', {
            title: data.title || title,
            status: 'open',
            start_date: data.start_date || payload.start_date,
            season_id: activeSeasonId,
            supabase_id: String(data.id)
          });
          if (insertedLocal && insertedLocal.id) {
            data = { ...data, id: insertedLocal.id, supabase_id: String(data.id) };
          }
        } catch (e) { console.warn('Insert round into SQLite failed:', e); }
      }
    }

    if (error) throw error;

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache(['rounds', 'transactions']);
    currentRound = data;
    showToast(`เริ่มรอบใหม่ "${title}" สำเร็จ!`);
    closeStartRoundModal();
    updateRoundBanner();

    if (currentSection === 'rounds') renderRounds();
    if (currentSection === 'dashboard') renderDashboard();
  } catch (err) {
    showToast('ไม่สามารถเริ่มรอบใหม่ได้: ' + err.message, 'error');
    try { await loadCurrentRound(); } catch (e) {}
  }
  hideLoading();
}

function confirmCloseRound(roundId) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-message').innerHTML = `
    <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>
    คุณต้องการ <strong>ปิดรอบการรับซื้อ</strong> นี้ใช่หรือไม่?<br>
    <small style="color:var(--text-muted);">เมื่อปิดรอบแล้ว ธุรกรรมใหม่หลังจากนี้จะต้องสร้างในรอบถัดไป</small>
  `;
  document.getElementById('confirm-action-btn').onclick = () => closeRound(roundId);
  modal.classList.add('show');
}

async function closeRound(roundId) {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  showLoading();
  try {
    const closedTs = new Date().toISOString();
    const closedByName = currentUser ? currentUser.display_name : 'ผู้ดูแลระบบ';
    let updatePayload = {
      status: 'closed',
      end_date: closedTs,
      closed_at: closedTs,
      closed_by_name: closedByName
    };

    let error = null;
    if (isAppOffline() || !sb) {
      updatePayload.id = roundId;
      try {
        await saveOfflineRound(updatePayload, 'round_close');
      } catch (err) {
        error = err;
      }
    } else {
      const isUUID = (s) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
      let cloudCloseId = isUUID(String(roundId)) ? String(roundId) : null;
      let localRoundId = roundId;
      if (isDesktopApp()) {
        try {
          const rRows = await window.desktopDB.query('SELECT id, supabase_id FROM purchase_rounds WHERE id = ? OR supabase_id = ? LIMIT 1', [roundId, String(roundId)]);
          if (rRows && rRows.length > 0) {
            localRoundId = rRows[0].id;
            if (isUUID(String(rRows[0].supabase_id || ''))) cloudCloseId = String(rRows[0].supabase_id);
          }
        } catch (e) {}
      }
      if (isDesktopApp() && !cloudCloseId) {
        // Offline-created round without a cloud UUID yet -> close locally & queue safely!
        updatePayload.id = localRoundId;
        await saveOfflineRound(updatePayload, 'round_close');
      } else {
        const targetId = cloudCloseId || roundId;
        const cloudUpdatePayload = { ...updatePayload };
        let res = await sb.from('purchase_rounds').update(cloudUpdatePayload).eq('id', targetId);
        error = res.error;
        if (error) {
          console.warn('closeRound update fallback executed:', error.message);
          delete cloudUpdatePayload.closed_at;
          delete cloudUpdatePayload.closed_by_name;
          res = await sb.from('purchase_rounds').update(cloudUpdatePayload).eq('id', targetId);
          error = res.error;
        }
        if (!error && isDesktopApp()) {
          try {
            await window.desktopDB.run(
              'UPDATE purchase_rounds SET status = "closed", closed_at = ?, end_date = ?, closed_by_name = ? WHERE id = ? OR supabase_id = ?',
              [closedTs, closedTs, closedByName, localRoundId, String(targetId)]
            );
          } catch (e) { console.warn('Close round in SQLite failed:', e); }
        }
      }
    }

    if (error) throw error;

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache(['rounds', 'transactions']);
    closeConfirmModal();
    showToast('ปิดรอบการรับซื้อสำเร็จ!');
    await loadCurrentRound();

    if (currentSection === 'rounds') renderRounds();
    if (currentSection === 'dashboard') renderDashboard();
  } catch (err) {
    showToast('ปิดรอบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

async function renderRounds() {
  const isDesk = isDesktopApp();
  const hasWarmCache = !isDesk && Array.isArray(window.__webCache?.rounds) && (Date.now() - (window.__webCache?.ts?.rounds || 0)) < 45000;
  const shouldShowSpinner = !isDesk && !hasWarmCache;
  if (shouldShowSpinner) showLoading();
  try {
    // Render active round detail card
    const activeDetailEl = document.getElementById('active-round-detail');
    if (currentRound) {
      // 1. Query member transactions summary for active round
      let txArr = [];
      if (isDesk) {
        const roundIds = [String(currentRound.id)];
        if (currentRound.supabase_id) roundIds.push(String(currentRound.supabase_id));
        txArr = await window.desktopDB.query('SELECT net_weight, final_weight, total_price, member_code, truck_number, trailer_type FROM transactions WHERE round_id = ? OR round_id = ?', [roundIds[0], roundIds[1] || roundIds[0]]) || [];
      } else if (sb && !isAppOffline()) {
        if (typeof getCachedWebTransactions === 'function') {
          const allWebTx = await getCachedWebTransactions();
          const targetId = String(currentRound.id);
          txArr = (allWebTx || []).filter(t => String(t.round_id) === targetId);
        } else {
          const { data: roundTx } = await fetchAllSupabaseRows(() =>
            sb.from('transactions')
              .select('net_weight, final_weight, total_price, member_code, truck_number, trailer_type')
              .eq('round_id', currentRound.id)
              .order('id', { ascending: true })
          );
          txArr = roundTx || [];
        }
      }

      const totalCount = txArr.length;
      const uniqueMembers = new Set(txArr.map(t => t.member_code)).size;
      const totalPurchasedWeight = Math.round(txArr.reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0) * 100) / 100;
      const totalPurchasedAmount = Math.round(txArr.reduce((s, t) => s + (Math.round(Number(t.total_price || 0) * 100) / 100), 0) * 100) / 100;

      // 2. Aggregate truck weights directly from this round's transactions (matches Truck Weights page 100%!)
      const truckMap = {};
      txArr.forEach(t => {
        const cleanTruck = typeof extractCleanTruckNumber === 'function'
          ? extractCleanTruckNumber(t.truck_number)
          : String(t.truck_number || '').split('__TRIPS__')[0].trim();
        if (!cleanTruck || cleanTruck === '-- ไม่ระบุ --' || cleanTruck === 'NEW') return;
        if (!truckMap[cleanTruck]) {
          truckMap[cleanTruck] = { truck_number: cleanTruck, head_weight: 0, trailer_weight: 0, total_weight: 0, target_weight: 0 };
        }
        const wt = Number(t.final_weight || t.net_weight || 0);
        if (t.trailer_type === 'trailer' || t.trailer_type === 'ลูก' || t.trailer_type === 'ตัวลูก') {
          truckMap[cleanTruck].trailer_weight = Math.round((truckMap[cleanTruck].trailer_weight + wt) * 100) / 100;
        } else {
          truckMap[cleanTruck].head_weight = Math.round((truckMap[cleanTruck].head_weight + wt) * 100) / 100;
        }
        truckMap[cleanTruck].total_weight = Math.round((truckMap[cleanTruck].head_weight + truckMap[cleanTruck].trailer_weight) * 100) / 100;
      });
      const truckDeliveries = Object.values(truckMap).sort((a, b) => String(a.truck_number).localeCompare(String(b.truck_number), 'th', { numeric: true }));

      const sumHeadWeight = Math.round(truckDeliveries.reduce((s, t) => s + Number(t.head_weight || 0), 0) * 100) / 100;
      const sumTrailerWeight = Math.round(truckDeliveries.reduce((s, t) => s + Number(t.trailer_weight || 0), 0) * 100) / 100;
      const sumTotalTruckWeight = Math.round(truckDeliveries.reduce((s, t) => s + Number(t.total_weight || 0), 0) * 100) / 100;
      const rawDiscrepancy = Math.round((totalPurchasedWeight - sumTotalTruckWeight) * 100) / 100;
      const discrepancy = Math.abs(rawDiscrepancy) < 0.01 ? 0 : rawDiscrepancy;

      let discrepancyBadge = '';
      let discrepancyText = '';

      if (sumTotalTruckWeight === 0 && totalPurchasedWeight === 0) {
        discrepancyBadge = '<span class="badge badge-gray" style="font-size:0.85rem;">ยังไม่มีรายการ</span>';
        discrepancyText = 'ยังไม่มีข้อมูลการรับซื้อหรือจัดขึ้นรถ';
      } else if (Math.abs(discrepancy) < 0.01) {
        discrepancyBadge = '<span class="badge badge-green" style="font-size:0.85rem; padding:4px 12px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#10B981" stroke="none"/></svg> ยอดตรงกัน 100%</span>';
        discrepancyText = 'ยอดรับซื้อรวมเท่ากับยอดจัดขึ้นรถพอดี';
      } else if (discrepancy > 0) {
        discrepancyBadge = '<span class="badge badge-warning" style="font-size:0.85rem; padding:4px 12px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#F59E0B" stroke="none"/></svg> ยอดรับซื้อมากกว่าขึ้นรถ</span>';
        discrepancyText = `ยางรับซื้อคงเหลือในลานยังไม่ได้ขึ้นรถ <strong>${formatNumber(discrepancy)} กก.</strong>`;
      } else {
        discrepancyBadge = '<span class="badge badge-info" style="font-size:0.85rem; padding:4px 12px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#3B82F6" stroke="none"/></svg> ยอดขึ้นรถมากกว่ารับซื้อ</span>';
        discrepancyText = `น้ำหนักขึ้นรถพ่วงเกินยอดรับซื้อ <strong>${formatNumber(Math.abs(discrepancy))} กก.</strong>`;
      }

      let truckTableHtml = '';
      if (truckDeliveries.length === 0) {
        truckTableHtml = `<p style="font-size:0.85rem; color:var(--text-muted); padding:10px 0; margin:0;">ยังไม่มีการบันทึกจัดส่งมอบขึ้นรถพ่วงในรอบนี้</p>`;
      } else {
        truckTableHtml = `
          <div class="table-container" style="margin-top:12px;">
            <table class="data-table" style="font-size:0.85rem;">
              <thead>
                <tr>
                  <th>รถคันที่ / ทะเบียน</th>
                  <th><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> พ่วงตัวแม่ (กก.)</th>
                  <th><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> พ่วงตัวลูก (กก.)</th>
                  <th><svg class="lucide lucide-sm" viewBox="0 0 24 24"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg> รวมทั้งคัน (กก.)</th>
                  <th><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg> เป้าหมายคันนี้</th>
                </tr>
              </thead>
              <tbody>
                ${truckDeliveries.map(t => {
                  const target = Number(t.target_weight || 0);
                  const headWt = Number(t.head_weight ?? t.gross_weight ?? 0);
                  const trailerWt = Number(t.trailer_weight ?? t.tare_weight ?? 0);
                  const total = Number(t.total_weight ?? t.net_weight ?? 0);
                  let targetText = '-';
                  if (target > 0) {
                    const pct = Math.round((total / target) * 100);
                    targetText = `${formatNumber(target)} กก. <span class="badge ${pct > 100 ? 'badge-warning' : 'badge-green'}" style="font-size:0.7rem;">${pct}%</span>`;
                  }
                  return `
                    <tr>
                      <td><strong style="color:var(--gold); font-size:0.95rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ${escapeHTML(t.truck_number)}</strong></td>
                      <td>${formatNumber(headWt)} กก.</td>
                      <td>${formatNumber(trailerWt)} กก.</td>
                      <td style="font-weight:700; color:var(--green);">${formatNumber(total)} กก.</td>
                      <td>${targetText}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      }

      const reconciliationHtml = `
        <div style="margin-top:20px; background:rgba(255,255,255,0.03); border:1px solid var(--border); border-radius:var(--radius-md); padding:16px 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:8px;">
            <h5 style="font-size:1.05rem; margin:0; color:var(--text-accent);"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> สรุปยอดจัดขึ้นรถพ่วง & ตรวจสอบผลต่างยาง (ประจำรอบ)</h5>
            ${discrepancyBadge}
          </div>
          <div style="font-size:0.85rem; color:var(--text-secondary); margin-bottom:12px;">
            ${discrepancyText}
          </div>

          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:12px; font-size:0.85rem; margin-top:10px; margin-bottom:14px;">
            <div style="background:rgba(255,255,255,0.02); padding:10px; border-radius:var(--radius-sm);">
              <span style="color:var(--text-muted); display:block; font-size:0.75rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg> ยอดรับซื้อรวมจากสมาชิก</span>
              <strong style="font-size:1.1rem; color:var(--text-primary);">${formatNumber(totalPurchasedWeight)} กก.</strong>
              <div style="font-size:0.75rem; color:var(--gold);">${formatNumber(totalPurchasedAmount)} บาท</div>
            </div>
            <div style="background:rgba(16,185,129,0.05); border:1px solid rgba(16,185,129,0.2); padding:10px; border-radius:var(--radius-sm);">
              <span style="color:var(--green); display:block; font-size:0.75rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ยอดรวมจัดขึ้นรถพ่วงทุกคัน</span>
              <strong style="font-size:1.1rem; color:var(--green);">${formatNumber(sumTotalTruckWeight)} กก.</strong>
              <div style="font-size:0.75rem; color:var(--text-muted);">ตัวแม่: ${formatNumber(sumHeadWeight)} | ตัวลูก: ${formatNumber(sumTrailerWeight)}</div>
            </div>
            <div style="background:${discrepancy > 0 ? 'rgba(245,158,11,0.08)' : (discrepancy < 0 ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.02)')}; border:1px solid ${discrepancy > 0 ? 'rgba(245,158,11,0.3)' : (discrepancy < 0 ? 'rgba(56,189,248,0.3)' : 'var(--border)')}; padding:10px; border-radius:var(--radius-sm);">
              <span style="color:${discrepancy !== 0 ? 'var(--text-accent)' : 'var(--text-muted)'}; display:block; font-size:0.75rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/></svg> ผลต่าง (ขาด/เกิน)</span>
              <strong style="font-size:1.1rem; color:${discrepancy > 0 ? 'var(--warning)' : (discrepancy < 0 ? 'var(--text-accent)' : 'var(--green)')};">${formatNumber(Math.abs(discrepancy))} กก.</strong>
              <div style="font-size:0.75rem; color:var(--text-muted);">${discrepancy > 0 ? 'ยางรับซื้อยังไม่ออก' : (discrepancy < 0 ? 'ยางออกเกินรับซื้อ' : 'ตรงกัน 100%')}</div>
            </div>
          </div>

          ${truckTableHtml}
        </div>
      `;

      activeDetailEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
          <div>
            <h4 style="font-size:1.2rem; font-weight:700; color:var(--text-accent);">${currentRound.title}</h4>
            <p style="color:var(--text-secondary); font-size:0.85rem; margin-top:4px;">
              เริ่มวันที่: ${formatDateTime(currentRound.start_date)}
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-secondary btn-sm" onclick="showRoundReport('${currentRound.id}')"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg> ดูเอกสารสรุปรอบนี้</button>
            <button class="btn btn-gold btn-sm" onclick="openMarketDeliveryModal('${currentRound.id}')" title="สร้างรายงานแจ้งน้ำหนักส่งมอบยาง (ตลาดกลาง)"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg> แจ้งน้ำหนักส่งมอบยาง</button>
            <button class="btn btn-secondary btn-sm" onclick="openMemberWeightSheetModal('${currentRound.id}')" title="สร้างใบจดน้ำหนักสมาชิก แยกครั้งที่ 1-5 (ตลาดกลาง)"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg> ใบจดน้ำหนักสมาชิก</button>
            <button class="btn btn-danger btn-sm" onclick="confirmCloseRound('${currentRound.id}')"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> ปิดรอบนี้</button>
          </div>
        </div>
        <div class="stats-grid" style="margin-top:16px; margin-bottom:0;">
          <div class="glass-card stat-card" style="padding:12px 16px;">
            <div class="card-title">สมาชิกที่ขาย</div>
            <div class="card-value" style="font-size:1.3rem;">${uniqueMembers} <span class="unit">คน</span></div>
          </div>
          <div class="glass-card stat-card" style="padding:12px 16px;">
            <div class="card-title">รายการรับซื้อ</div>
            <div class="card-value" style="font-size:1.3rem;">${totalCount} <span class="unit">รายการ</span></div>
          </div>
          <div class="glass-card stat-card" style="padding:12px 16px;">
            <div class="card-title">น้ำหนักรวม</div>
            <div class="card-value" style="font-size:1.3rem;">${formatNumber(totalPurchasedWeight)} <span class="unit">กก.</span></div>
          </div>
          <div class="glass-card stat-card" style="padding:12px 16px;">
            <div class="card-title">ยอดเงินรวม</div>
            <div class="card-value" style="font-size:1.3rem; color:var(--gold);">${formatNumber(totalPurchasedAmount)} <span class="unit">บาท</span></div>
          </div>
        </div>
        ${reconciliationHtml}
      `;
    } else {
      activeDetailEl.innerHTML = `
        <div class="empty-state" style="padding:20px;">
          <div class="empty-icon"></div>
          <p>ยังไม่มีรอบการรับซื้อที่เปิดอยู่ กดปุ่ม "เริ่มรอบใหม่" เพื่อเปิดรอบ</p>
        </div>
      `;
    }

    // Render rounds table (Instant Local-First on Desktop; Cached on Web)
    let rounds = [];
    if (isDesk) {
      rounds = await window.desktopDB.query('SELECT * FROM purchase_rounds ORDER BY created_at DESC') || [];
    } else if (sb && !isAppOffline()) {
      if (typeof getCachedWebRounds === 'function') {
        rounds = await getCachedWebRounds();
      } else {
        const { data, error } = await sb.from('purchase_rounds')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        rounds = data || [];
      }
    }

    const tbody = document.getElementById('rounds-table-body');
    const emptyState = document.getElementById('rounds-empty');
    const list = rounds || [];

    if (list.length === 0) {
      tbody.innerHTML = '';
      emptyState.style.display = 'block';
      tbody.closest('.table-container').style.display = 'none';
    } else {
      emptyState.style.display = 'none';
      tbody.closest('.table-container').style.display = 'block';

      tbody.innerHTML = list.map(r => `
        <tr>
          <td><strong>${r.title}</strong></td>
          <td>
            ${r.status === 'open' 
              ? '<span class="badge badge-green"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg> เปิดรับซื้ออยู่</span>' 
              : '<span class="badge badge-gray"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> ปิดรอบแล้ว</span>'}
          </td>
          <td>${formatDateTime(r.start_date)}</td>
          <td>${(r.closed_at || r.end_date) ? formatDateTime(r.closed_at || r.end_date) : '-'}</td>
          <td>${r.closed_by_name || '-'}</td>
          <td>
            <button class="btn btn-secondary btn-sm" onclick="showRoundReport('${r.id}')" title="ดูสรุปรอบ">
              ${window.uiIcon('fileText', 'lucide-sm')} สรุปรอบ
            </button>
          </td>
          <td>
            <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">
              <button class="btn btn-secondary btn-sm" onclick="openMarketDeliveryModal('${r.id}')" title="รายงานแจ้งน้ำหนักส่งมอบยาง (ตลาดกลาง)"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg> แจ้งน้ำหนัก</button>
              <button class="btn btn-secondary btn-sm" onclick="openMemberWeightSheetModal('${r.id}')" title="ใบจดน้ำหนักสมาชิก แยกครั้งที่ 1-5 (ตลาดกลาง)"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg> จดน้ำหนัก</button>
              <button class="btn btn-gold btn-sm" onclick="exportRoundToExcel('${r.id}')" title="ดาวน์โหลด Excel สำหรับธนาคาร"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg> Excel</button>
              <button class="btn btn-primary btn-sm" onclick="printRoundReport('${r.id}')" title="พิมพ์ A4 / บันทึก PDF สำหรับธนาคาร"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect width="12" height="8" x="6" y="14"/></svg> PDF/พิมพ์</button>
              ${r.status === 'open' 
                ? `<button class="btn btn-danger btn-sm" onclick="confirmCloseRound('${r.id}')" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> ปิดรอบ</button>` 
                : ''}
              ${currentUser?.role === 'admin' 
                ? `<button class="btn btn-danger btn-sm btn-icon" onclick="confirmDeleteRound('${r.id}')" title="ลบรอบนี้" style="margin-left:4px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>` 
                : ''}
            </div>
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    showToast('โหลดข้อมูลรอบไม่สำเร็จ: ' + err.message, 'error');
  }
  if (shouldShowSpinner) hideLoading();
}

async function showRoundReport(roundId) {
  showLoading();
  try {
    let round = null;
    let transactions = [];
    if (isDesktopApp()) {
      let r = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?', [roundId, String(roundId)]);
      round = r && r.length > 0 ? r[0] : null;

      if (!round && sb && !isAppOffline()) {
        try {
          const { data: cloudR } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
          if (cloudR) round = cloudR;
        } catch (e) {}
      }

      transactions = await window.desktopDB.query(
        "SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != '') ORDER BY sequence_no ASC, id ASC",
        [String(roundId), String(round?.supabase_id || roundId), String(roundId), roundId]
      ) || [];

      if ((!transactions || transactions.length === 0) && sb && !isAppOffline() && round) {
        try {
          const targetRId = round.supabase_id || round.id;
          const { data: txList } = await fetchAllSupabaseRows(() =>
            sb.from('transactions').select('*').eq('round_id', targetRId).order('created_at', { ascending: true })
          );
          if (txList && txList.length > 0) {
            transactions = txList;
          }
        } catch (e) {}
      }
    } else if (sb && !isAppOffline()) {
      const [allR, allTx] = await Promise.all([
        typeof getCachedWebRounds === 'function' ? getCachedWebRounds(false) : sb.from('purchase_rounds').select('*').then(r => r.data || []),
        typeof getCachedWebTransactions === 'function' ? getCachedWebTransactions(false) : fetchAllSupabaseRows(() => sb.from('transactions').select('*').eq('round_id', roundId).order('created_at', { ascending: true })).then(r => r.data || [])
      ]);
      round = (allR || []).find(r => String(r.id) === String(roundId)) || null;
      if (!round) {
        const { data } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
        round = data;
      }
      transactions = (allTx || [])
        .filter(t => String(t.round_id) === String(roundId))
        .sort((a, b) => new Date(a.created_at || a.date || 0) - new Date(b.created_at || b.date || 0));
    }
    if (!round) throw new Error('ไม่พบข้อมูลรอบการรับซื้อ');

    currentReportRound = round;
    currentReportTxList = transactions;

    renderRoundReportContent(round, transactions, '1');
    document.getElementById('round-report-modal').classList.add('show');
  } catch (err) {
    showToast('ไม่สามารถสร้างเอกสารสรุปรอบได้: ' + err.message, 'error');
  }
  hideLoading();
}

let currentReportRound = null;
let currentReportTxList = [];
let currentReportView = 'queue'; // 'queue' (default - เรียงตามคิวชั่ง) or 'member' (สรุปรายสมาชิก)

function switchRoundReportView(view) {
  currentReportView = view;
  if (currentReportRound) {
    renderRoundReportContent(currentReportRound, currentReportTxList, '1');
  }
}

function renderRoundReportContent(round, transactions, format) {
  const plantationName = cachedSettings?.plantation_name || 'ลานยางพาราชุมชน';

  // Ensure transactions are sorted by sequence_no ASC (คิวชั่ง), falling back to creation time
  const sortedTxs = [...transactions].sort((a, b) => {
    const seqA = (a.sequence_no !== undefined && a.sequence_no !== null && !isNaN(Number(a.sequence_no)) && Number(a.sequence_no) > 0) ? Number(a.sequence_no) : null;
    const seqB = (b.sequence_no !== undefined && b.sequence_no !== null && !isNaN(Number(b.sequence_no)) && Number(b.sequence_no) > 0) ? Number(b.sequence_no) : null;
    if (seqA !== null && seqB !== null) return seqA - seqB;
    if (seqA !== null) return -1;
    if (seqB !== null) return 1;
    const timeA = new Date(a.date || a.created_at || 0).getTime();
    const timeB = new Date(b.date || b.created_at || 0).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  // Group transactions by member (using transaction's own historical saved rates)
  const memberSummary = {};
  let grandTotalWeight = 0;
  let grandTotalGross = 0;
  let grandTotalYardFee = 0;
  let grandTotalAmount = 0;

  sortedTxs.forEach(t => {
    const code = t.member_code;
    const weight = Number(t.final_weight || t.net_weight || 0);
    const netRate = Number(t.price_per_kg || 0);
    const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : (cachedSettings?.yard_fee !== undefined ? Number(cachedSettings.yard_fee) : 0.50);
    const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);

    const grossAmt = Math.round((weight * auctionRate) * 100) / 100;
    const amount = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (weight * netRate)) * 100) / 100;
    const feeAmt = Math.round((grossAmt - amount) * 100) / 100;

    if (!memberSummary[code]) {
      memberSummary[code] = {
        code: code,
        name: t.member_name,
        account_no: t.member_account_no || '-',
        txCount: 0,
        totalWeight: 0,
        grossAmount: 0,
        yardFeeAmount: 0,
        totalAmount: 0,
        auctionPrice: auctionRate,
        yardFeeRate: yardFeeRate,
        netPrice: netRate
      };
    }
    memberSummary[code].txCount += 1;
    memberSummary[code].totalWeight += weight;
    memberSummary[code].grossAmount += grossAmt;
    memberSummary[code].yardFeeAmount += feeAmt;
    memberSummary[code].totalAmount += amount;

    grandTotalWeight += weight;
    grandTotalGross += grossAmt;
    grandTotalYardFee += feeAmt;
    grandTotalAmount += amount;
  });

  grandTotalWeight = Math.round(grandTotalWeight * 100) / 100;
  grandTotalGross = Math.round(grandTotalGross * 100) / 100;
  grandTotalYardFee = Math.round(grandTotalYardFee * 100) / 100;
  grandTotalAmount = Math.round(grandTotalAmount * 100) / 100;

  // Calculate weighted average prices for members with multiple sales
  Object.values(memberSummary).forEach(m => {
    if (m.totalWeight > 0) {
      m.auctionPrice = m.grossAmount / m.totalWeight;
      m.yardFeeRate = m.yardFeeAmount / m.totalWeight;
      m.netPrice = m.totalAmount / m.totalWeight;
    }
  });

  const memberRows = Object.values(memberSummary).sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
  const cupWeight = sortedTxs.filter(t => t.rubber_type !== 'overnight').reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0);
  const overnightWeight = sortedTxs.filter(t => t.rubber_type === 'overnight').reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0);

  // Determine Table HTML based on active view mode
  let tableHtml = '';
  if (currentReportView === 'queue') {
    tableHtml = `
      <table class="report-table">
        <thead>
          <tr>
            <th style="text-align:center; width:55px;">คิวที่</th>
            <th style="text-align:center; width:65px;">รหัส</th>
            <th>ชื่อ-นามสกุลสมาชิก</th>
            <th style="text-align:right;">น้ำหนัก (กก.)</th>
            <th style="text-align:right;">ราคาประมูล</th>
            <th style="text-align:right;">ยอดรวมก่อนหัก</th>
            <th style="text-align:right;">หักเข้ากลุ่ม</th>
            <th style="text-align:right;">ราคาจ่าย/กก.</th>
            <th style="text-align:right;">ยอดสุทธิ (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${sortedTxs.length === 0 ? '<tr><td colspan="9" style="text-align:center;color:#64748b;">ไม่มีข้อมูลธุรกรรมในรอบนี้</td></tr>' : 
            sortedTxs.map((t, idx) => {
              const seq = t.sequence_no || t.seq_no || t.queue_no || (idx + 1);
              const wt = Number(t.final_weight || t.net_weight || 0);
              const netRate = Number(t.price_per_kg || 0);
              const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : getDefaultYardFee();
              const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);
              const grossAmt = Math.round((wt * auctionRate) * 100) / 100;
              const netAmt = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (wt * netRate)) * 100) / 100;
              const feeAmt = Math.round((grossAmt - netAmt) * 100) / 100;

              return `
                <tr>
                  <td style="text-align:center; font-weight:bold; color:#0f172a; background:#f8fafc;">${seq}</td>
                  <td style="text-align:center;"><strong>${escapeHTML(t.member_code)}</strong></td>
                  <td>${escapeHTML(t.member_name)} ${t.rubber_type === 'overnight' ? '<span style="font-size:10px; background:#dbeafe; color:#1d4ed8; padding:2px 6px; border-radius:4px; margin-left:4px; font-weight:600;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg> ยางพักคืน</span>' : ''}</td>
                  <td style="text-align:right; font-weight:600;">${formatNumber(wt)}</td>
                  <td style="text-align:right;">${formatNumber(auctionRate)}</td>
                  <td style="text-align:right; font-weight:600;">${formatNumber(grossAmt)}</td>
                  <td style="text-align:right; color:#b45309; font-weight:600;">${formatNumber(feeAmt)}</td>
                  <td style="text-align:right;">${formatNumber(netRate)}</td>
                  <td style="text-align:right; font-weight:700; color:#059669;">${formatNumber(netAmt)}</td>
                </tr>
              `;
            }).join('')
          }
          <tr class="total-row">
            <td colspan="3" style="text-align:right;">ยอดรวมสุทธิทั้งรอบ:</td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalWeight)} กก.</td>
            <td></td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalGross)}</td>
            <td style="text-align:right; color:#b45309; font-weight:bold;">${formatNumber(grandTotalYardFee)}</td>
            <td></td>
            <td style="text-align:right; color:#059669; font-weight:bold;">${formatNumber(grandTotalAmount)} บาท</td>
          </tr>
        </tbody>
      </table>
    `;
  } else {
    tableHtml = `
      <table class="report-table">
        <thead>
          <tr>
            <th style="text-align:center; width:65px;">รหัส</th>
            <th>ชื่อ-นามสกุลสมาชิก</th>
            <th style="text-align:center; width:130px;">เลขที่บัญชี</th>
            <th style="text-align:right;">น้ำหนัก (กก.)</th>
            <th style="text-align:right;">ราคาประมูล</th>
            <th style="text-align:right;">ยอดรวมก่อนหัก</th>
            <th style="text-align:right;">หักเข้ากลุ่ม</th>
            <th style="text-align:right;">ราคาจ่าย/กก.</th>
            <th style="text-align:right;">ยอดสุทธิ (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${memberRows.length === 0 ? '<tr><td colspan="9" style="text-align:center;color:#64748b;">ไม่มีข้อมูลธุรกรรมในรอบนี้</td></tr>' : 
            memberRows.map(m => `
              <tr>
                <td style="text-align:center;"><strong>${escapeHTML(m.code)}</strong></td>
                <td>${escapeHTML(m.name)}</td>
                <td style="text-align:center; font-family:monospace;">${escapeHTML(m.account_no)}</td>
                <td style="text-align:right;">${formatNumber(m.totalWeight)}</td>
                <td style="text-align:right;">${formatNumber(m.auctionPrice)}</td>
                <td style="text-align:right; font-weight:600;">${formatNumber(m.grossAmount)}</td>
                <td style="text-align:right; color:#b45309; font-weight:600;">${formatNumber(m.yardFeeAmount)}</td>
                <td style="text-align:right;">${formatNumber(m.netPrice)}</td>
                <td style="text-align:right; font-weight:700; color:#059669;">${formatNumber(m.totalAmount)}</td>
              </tr>
            `).join('')
          }
          <tr class="total-row">
            <td colspan="3" style="text-align:right;">ยอดรวมสุทธิทั้งรอบ:</td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalWeight)} กก.</td>
            <td></td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalGross)}</td>
            <td style="text-align:right; color:#b45309; font-weight:bold;">${formatNumber(grandTotalYardFee)}</td>
            <td></td>
            <td style="text-align:right; color:#059669; font-weight:bold;">${formatNumber(grandTotalAmount)} บาท</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const singleReportHtml = `
    <div class="no-print" style="display:flex; justify-content:center; gap:10px; margin-bottom:16px;">
      <button class="btn btn-sm ${currentReportView === 'queue' ? 'btn-primary' : 'btn-secondary'}" onclick="switchRoundReportView('queue')" style="${currentReportView === 'queue' ? 'font-weight:bold; box-shadow: 0 0 8px rgba(16,185,129,0.3);' : ''}">
        เรียงตามลำดับคิวชั่ง (${sortedTxs.length} คิว)
      </button>
      <button class="btn btn-sm ${currentReportView === 'member' ? 'btn-primary' : 'btn-secondary'}" onclick="switchRoundReportView('member')" style="${currentReportView === 'member' ? 'font-weight:bold; box-shadow: 0 0 8px rgba(16,185,129,0.3);' : ''}">
        รวมยอดรายสมาชิก (${memberRows.length} คน)
      </button>
    </div>

    <div class="round-report-header">
      <h2><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg> ${plantationName}</h2>
      <p>เอกสารสรุปผลการส่งมอบยางพาราประจำรอบ ${currentReportView === 'queue' ? '(เรียงตามลำดับคิวชั่ง)' : '(สรุปยอดรายสมาชิก)'}</p>
      <h3 style="margin-top:6px; color:#0f172a;">${round.title}</h3>
    </div>

    <div class="report-meta-grid" style="display:grid; grid-template-columns:repeat(4, 1fr); gap:10px; margin-bottom:14px;">
      <div class="report-meta-item">
        <div class="meta-label">วันที่</div>
        <div class="meta-val">${formatDate(round.start_date)}</div>
      </div>
      <div class="report-meta-item">
        <div class="meta-label">จำนวนรายการ</div>
        <div class="meta-val">${sortedTxs.length} คิว (${memberRows.length} คน)</div>
      </div>
      <div class="report-meta-item">
        <div class="meta-label">น้ำหนักสุทธิรวม</div>
        <div class="meta-val" style="color:#0f172a;">${formatNumber(grandTotalWeight)} กก.</div>
        ${overnightWeight > 0 ? `<div style="font-size:10.5px; color:#64748b; margin-top:2px;">(ก้อนถ้วย ${formatNumber(cupWeight)} / พักคืน ${formatNumber(overnightWeight)})</div>` : ''}
      </div>
      <div class="report-meta-item">
        <div class="meta-label">เงินคงเหลือเข้ากลุ่ม</div>
        <div class="meta-val" style="color:#b45309;">${formatNumber(grandTotalYardFee)} บาท</div>
      </div>
    </div>

    ${tableHtml}

    <div class="report-footer-sign">
      <div class="sign-box">
        ลงชื่อ...................................................<br>
        (${round.closed_by_name || currentUser?.display_name || 'ผู้สรุปรอบ'})<br>
        ผู้สรุปรอบส่งมอบยาง
      </div>
      <div class="sign-box">
        ลงชื่อ...................................................<br>
        (...................................................)<br>
        ประธาน / ผู้ตรวจสอบ
      </div>
    </div>
  `;

  const reportContent = document.getElementById('round-report-content');
  if (format === '2') {
    const cutLine = `<div class="receipt-cut-line" style="margin:20px 0;">--------------------------------------------------</div>`;
    reportContent.innerHTML = `${singleReportHtml}${cutLine}${singleReportHtml}`;
  } else {
    reportContent.innerHTML = singleReportHtml;
  }
}

function closeRoundReportModal() {
  document.getElementById('round-report-modal').classList.remove('show');
  currentReportRound = null;
  currentReportTxList = [];
}

async function exportRoundToExcel(roundId = null) {
  let round = currentReportRound;
  let transactions = currentReportTxList;

  if (roundId && (!round || (String(round.id) !== String(roundId) && String(round.supabase_id || '') !== String(roundId)))) {
    try {
      if (isDesktopApp()) {
        const r = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?', [roundId, String(roundId)]);
        if (r && r.length > 0) round = r[0];
        transactions = await window.desktopDB.query("SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) ORDER BY sequence_no ASC, id ASC", [roundId, String(round?.supabase_id || roundId), String(roundId)]) || [];
      } else if (sb && !isAppOffline()) {
        const { data } = await sb.from('purchase_rounds').select('*').eq('id', roundId).single();
        if (data) round = data;
        const { data: txList } = await fetchAllSupabaseRows(() =>
          sb.from('transactions').select('*').eq('round_id', roundId).order('created_at', { ascending: true })
        );
        transactions = txList || [];
      }
    } catch (e) { /* ignore */ }
  }

  if (!round) {
    showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
    return;
  }

  if (!transactions || transactions.length === 0) {
    if (isDesktopApp()) {
      transactions = await window.desktopDB.query(
        "SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != '') ORDER BY sequence_no ASC, id ASC",
        [round.id, String(round.supabase_id || round.id), String(round.id), round.id]
      ) || [];
    }
    if ((!transactions || transactions.length === 0) && sb && !isAppOffline()) {
      try {
        const targetRId = round.supabase_id || round.id;
        const { data: txList } = await fetchAllSupabaseRows(() =>
          sb.from('transactions').select('*').eq('round_id', targetRId).order('created_at', { ascending: true })
        );
        transactions = txList || [];
      } catch (e) {}
    }
  }

  showLoading();
  try {
    const plantationName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
    const plantationAddress = cachedSettings?.plantation_address || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก';

    // Sort by sequence_no ASC, falling back to creation time
    const sortedTxs = [...transactions].sort((a, b) => {
      const seqA = (a.sequence_no !== undefined && a.sequence_no !== null && !isNaN(Number(a.sequence_no)) && Number(a.sequence_no) > 0) ? Number(a.sequence_no) : null;
      const seqB = (b.sequence_no !== undefined && b.sequence_no !== null && !isNaN(Number(b.sequence_no)) && Number(b.sequence_no) > 0) ? Number(b.sequence_no) : null;
      if (seqA !== null && seqB !== null) return seqA - seqB;
      if (seqA !== null) return -1;
      if (seqB !== null) return 1;
      const timeA = new Date(a.date || a.created_at || 0).getTime();
      const timeB = new Date(b.date || b.created_at || 0).getTime();
      if (timeA !== timeB) return timeA - timeB;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    let grandTotalWeight = 0;
    let grandTotalGross = 0;
    let grandTotalYardFee = 0;
    let grandTotalAmount = 0;

    const memberSummary = {};

    sortedTxs.forEach(t => {
      const code = t.member_code;
      const wt = Number(t.final_weight || t.net_weight || 0);
      const netRate = Number(t.price_per_kg || 0);
      const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : getDefaultYardFee();
      const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);
      const grossAmt = Math.round((wt * auctionRate) * 100) / 100;
      const amt = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (wt * netRate)) * 100) / 100;
      const feeAmt = Math.round((grossAmt - amt) * 100) / 100;

      if (!memberSummary[code]) {
        memberSummary[code] = {
          code: code,
          name: t.member_name,
          account_no: t.member_account_no || '-',
          totalWeight: 0,
          grossAmount: 0,
          yardFeeAmount: 0,
          totalAmount: 0,
          auctionPrice: auctionRate,
          yardFeeRate: yardFeeRate,
          netPrice: netRate
        };
      }
      memberSummary[code].totalWeight += wt;
      memberSummary[code].grossAmount += grossAmt;
      memberSummary[code].yardFeeAmount += feeAmt;
      memberSummary[code].totalAmount += amt;

      grandTotalWeight += wt;
      grandTotalGross += grossAmt;
      grandTotalYardFee += feeAmt;
      grandTotalAmount += amt;
    });

    grandTotalWeight = Math.round(grandTotalWeight * 100) / 100;
    grandTotalGross = Math.round(grandTotalGross * 100) / 100;
    grandTotalYardFee = Math.round(grandTotalYardFee * 100) / 100;
    grandTotalAmount = Math.round(grandTotalAmount * 100) / 100;

    Object.values(memberSummary).forEach(m => {
      if (m.totalWeight > 0) {
        m.auctionPrice = m.grossAmount / m.totalWeight;
        m.yardFeeRate = m.yardFeeAmount / m.totalWeight;
        m.netPrice = m.totalAmount / m.totalWeight;
      }
    });

    const memberRows = Object.values(memberSummary).sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

    let tableRowsHtml = '';
    let tableHeaderHtml = '';
    let sheetName = '';
    let filePrefix = '';

    if (currentReportView === 'queue') {
      sheetName = 'สรุปตามคิวชั่ง';
      filePrefix = 'สรุปผลส่งมอบยาง_ตามคิวชั่ง';
      tableHeaderHtml = `
        <tr>
          <th style="width: 55px;">คิวที่</th>
          <th style="width: 80px;">รหัสสมาชิก</th>
          <th style="width: 220px;">ชื่อ-นามสกุลสมาชิก</th>
          <th style="width: 100px;">ประเภทยาง</th>
          <th style="width: 130px;">น้ำหนักยางสุทธิ (กก.)</th>
          <th style="width: 110px;">ราคาประมูล (บาท)</th>
          <th style="width: 150px;">ยอดรวมก่อนหัก (บาท)</th>
          <th style="width: 140px;">หักเข้ากลุ่ม (บาท)</th>
          <th style="width: 110px;">ราคาจ่าย/กก. (บาท)</th>
          <th style="width: 170px;">ยอดสุทธิ (บาท)</th>
        </tr>
      `;
      tableRowsHtml = sortedTxs.map((t, idx) => {
        const seq = t.sequence_no || t.seq_no || t.queue_no || (idx + 1);
        const wt = Number(t.final_weight || t.net_weight || 0);
        const netRate = Number(t.price_per_kg || 0);
        const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : getDefaultYardFee();
        const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);
        const grossAmt = Math.round((wt * auctionRate) * 100) / 100;
        const netAmt = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (wt * netRate)) * 100) / 100;
        const feeAmt = Math.round((grossAmt - netAmt) * 100) / 100;
        const rowClass = idx % 2 === 1 ? 'class="even-row"' : '';

        return `
          <tr ${rowClass}>
            <td class="text-center" style="font-weight:bold;">${seq}</td>
            <td class="member-code">${escapeHTML(t.member_code)}</td>
            <td class="text-left"><b>${escapeHTML(t.member_name)}</b></td>
            <td class="text-center" style="font-weight:600; color:${t.rubber_type === 'overnight' ? '#1d4ed8' : '#b45309'};">${t.rubber_type === 'overnight' ? 'ยางพักคืน' : 'ยางก้อนถ้วย'}</td>
            <td class="num-format">${wt.toFixed(2)}</td>
            <td class="num-format">${auctionRate.toFixed(2)}</td>
            <td class="num-format" style="font-weight:600; color:#1e293b;">${grossAmt.toFixed(2)}</td>
            <td class="num-format" style="font-weight:600; color:#b45309;">${feeAmt.toFixed(2)}</td>
            <td class="num-format">${netRate.toFixed(2)}</td>
            <td class="num-format" style="font-weight:bold; color:#047857;">${netAmt.toFixed(2)}</td>
          </tr>
        `;
      }).join('');
    } else {
      sheetName = 'สรุปรายสมาชิก';
      filePrefix = 'สรุปผลส่งมอบยาง_รายสมาชิก';
      tableHeaderHtml = `
        <tr>
          <th style="width: 55px;">ลำดับ</th>
          <th style="width: 100px;">รหัสสมาชิก</th>
          <th style="width: 240px;">ชื่อ-นามสกุลสมาชิก</th>
          <th style="width: 180px;">เลขที่บัญชีธนาคาร</th>
          <th style="width: 140px;">น้ำหนักยางสุทธิ (กก.)</th>
          <th style="width: 130px;">ราคาประมูล (บาท)</th>
          <th style="width: 170px;">ยอดรวมก่อนหัก (บาท)</th>
          <th style="width: 170px;">หักค่าจัดการเข้ากลุ่ม (บาท)</th>
          <th style="width: 130px;">ราคาโอน/กก. (บาท)</th>
          <th style="width: 200px;">จำนวนเงินที่ต้องโอน (บาท)</th>
        </tr>
      `;
      tableRowsHtml = memberRows.map((m, idx) => {
        const rowClass = idx % 2 === 1 ? 'class="even-row"' : '';
        return `
          <tr ${rowClass}>
            <td class="text-center">${idx + 1}</td>
            <td class="member-code">${escapeHTML(m.code)}</td>
            <td class="text-left"><b>${escapeHTML(m.name)}</b></td>
            <td class="bank-acc">${escapeHTML(m.account_no)}</td>
            <td class="num-format">${m.totalWeight.toFixed(2)}</td>
            <td class="num-format">${m.auctionPrice.toFixed(2)}</td>
            <td class="num-format" style="font-weight:600; color:#1e293b;">${m.grossAmount.toFixed(2)}</td>
            <td class="num-format" style="font-weight:600; color:#b45309;">${m.yardFeeAmount.toFixed(2)}</td>
            <td class="num-format">${m.netPrice.toFixed(2)}</td>
            <td class="num-format" style="font-weight:bold; color:#047857;">${m.totalAmount.toFixed(2)}</td>
          </tr>
        `;
      }).join('');
    }

    const docTitle = currentReportView === 'queue' ? 'เอกสารสรุปผลการส่งมอบยางพาราประจำรอบ (เรียงตามลำดับคิวชั่ง)' : 'เอกสารสรุปผลการส่งมอบยางพาราประจำรอบ (สรุปยอดรายสมาชิก)';

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>${sheetName}</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          body { font-family: 'Sarabun', 'Segoe UI', Tahoma, sans-serif; font-size: 13px; }
          .title-header { font-size: 18px; font-weight: bold; color: #064e3b; text-align: center; height: 30px; }
          .subtitle-header { font-size: 12px; color: #475569; text-align: center; height: 22px; }
          .doc-title { font-size: 14px; font-weight: bold; color: #0f172a; text-align: center; background-color: #ecfdf5; height: 28px; border: 1px solid #10b981; }
          .meta-info { font-size: 12px; color: #334155; height: 24px; text-align: center; }
          table { border-collapse: collapse; width: 100%; font-family: 'Sarabun', 'Segoe UI', sans-serif; }
          th { background-color: #064e3b; color: #ffffff; font-weight: bold; font-size: 13px; text-align: center; border: 1px solid #000000; padding: 8px; height: 32px; }
          td { border: 1px solid #cbd5e1; padding: 6px 10px; font-size: 12px; vertical-align: middle; }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .text-left { text-align: left; }
          .member-code { mso-number-format:"\\@"; text-align: center; font-weight: bold; background-color: #f1f5f9; }
          .bank-acc { mso-number-format:"\\@"; text-align: center; font-family: monospace; font-weight: bold; }
          .num-format { mso-number-format:"\\#\\,\\#\\#0\\.00"; text-align: right; }
          tr.even-row td { background-color: #f8fafc; }
          tr.total-row td { background-color: #d1fae5; font-weight: bold; font-size: 13px; border-top: 2px solid #047857; border-bottom: 2px double #047857; height: 35px; }
        </style>
      </head>
      <body>
        <table>
          <tr><td colspan="10" class="title-header">${plantationName}</td></tr>
          <tr><td colspan="10" class="subtitle-header">${plantationAddress}</td></tr>
          <tr><td colspan="10" class="doc-title">${docTitle}</td></tr>
          <tr>
            <td colspan="10" class="meta-info">
              <b>รอบส่งมอบยาง:</b> ${round.title} &nbsp;&nbsp;|&nbsp;&nbsp; 
              <b>วันที่:</b> ${formatDate(round.start_date)} &nbsp;&nbsp;|&nbsp;&nbsp;
              <b>จำนวนรายการ:</b> ${sortedTxs.length} คิว (${memberRows.length} คน)
            </td>
          </tr>
          <tr><td colspan="10"></td></tr>
          <thead>
            ${tableHeaderHtml}
          </thead>
          <tbody>
            ${tableRowsHtml}
            <tr class="total-row">
              <td colspan="4" class="text-right"><b>ยอดรวมสุทธิทั้งรอบ:</b></td>
              <td class="num-format" style="font-weight:bold;">${grandTotalWeight.toFixed(2)}</td>
              <td></td>
              <td class="num-format" style="font-weight:bold; color:#1e293b;">${grandTotalGross.toFixed(2)}</td>
              <td class="num-format" style="font-weight:bold; color:#b45309;">${grandTotalYardFee.toFixed(2)}</td>
              <td></td>
              <td class="num-format" style="font-weight:bold; color:#047857;">${grandTotalAmount.toFixed(2)}</td>
            </tr>
            <tr><td colspan="10"></td></tr>
            <tr>
              <td colspan="4" style="background:#f1f5f9; border:1px solid #94a3b8; padding:8px 12px; font-size:13px;"><b>สรุปภาพรวมการเงินประจำรอบ:</b></td>
              <td colspan="6" style="background:#f8fafc; border:1px solid #94a3b8;"></td>
            </tr>
            <tr>
              <td colspan="4" style="border:1px solid #cbd5e1; padding:6px 12px;">น้ำหนักยางส่งมอบรวมทั้งรอบ:</td>
              <td colspan="6" class="num-format" style="border:1px solid #cbd5e1; font-weight:bold; color:#0f172a;">${grandTotalWeight.toFixed(2)} กิโลกรัม</td>
            </tr>
            <tr>
              <td colspan="4" style="border:1px solid #cbd5e1; padding:6px 12px;">ยอดเงินรวมก่อนหักค่าจัดการ (ยอดขายยางรวม):</td>
              <td colspan="6" class="num-format" style="border:1px solid #cbd5e1; font-weight:bold; color:#1e293b;">${grandTotalGross.toFixed(2)} บาท</td>
            </tr>
            <tr>
              <td colspan="4" style="border:1px solid #cbd5e1; padding:6px 12px; background:#fef3c7;"><b>เงินค่าจัดการคงเหลือเข้ากลุ่ม (รายได้กลุ่มเกษตรกร):</b></td>
              <td colspan="6" class="num-format" style="border:1px solid #cbd5e1; font-weight:bold; color:#b45309; background:#fef3c7;">${grandTotalYardFee.toFixed(2)} บาท</td>
            </tr>
            <tr>
              <td colspan="4" style="border:1px solid #cbd5e1; padding:6px 12px; background:#d1fae5;"><b>ยอดเงินสุทธิจ่ายสมาชิกทุกคน:</b></td>
              <td colspan="6" class="num-format" style="border:1px solid #cbd5e1; font-weight:bold; color:#047857; background:#d1fae5;">${grandTotalAmount.toFixed(2)} บาท</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `;

    const cleanTitle = String(round.title || 'round').replace(/[\/\s]/g, '_');
    const fileName = `${filePrefix}_${cleanTitle}.xls`;

    const blob = new Blob(['\ufeff' + excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const link = document.createElement('a');
    const objUrl = URL.createObjectURL(blob);
    link.href = objUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) {} }, 1500);

    showToast('ดาวน์โหลดไฟล์ Excel สำเร็จ!');
  } catch (err) {
    showToast('ดาวน์โหลด Excel ไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

async function printRoundReport(roundId = null) {
  let round = currentReportRound;
  let transactions = currentReportTxList;

  if (roundId && (!round || (String(round.id) !== String(roundId) && String(round.supabase_id || '') !== String(roundId)))) {
    showLoading();
    try {
      if (isDesktopApp()) {
        const r = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?', [roundId, String(roundId)]);
        if (r && r.length > 0) round = r[0];
        transactions = await window.desktopDB.query(
          "SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != '') ORDER BY sequence_no ASC, id ASC",
          [String(roundId), String(round?.supabase_id || roundId), String(roundId), roundId]
        ) || [];
        if ((!transactions || transactions.length === 0) && sb && !isAppOffline() && round) {
          const targetRId = round.supabase_id || round.id;
          const { data: txList } = await fetchAllSupabaseRows(() =>
            sb.from('transactions').select('*').eq('round_id', targetRId).order('created_at', { ascending: true })
          );
          if (txList && txList.length > 0) transactions = txList;
        }
      } else if (sb && !isAppOffline()) {
        const { data: rData } = await sb.from('purchase_rounds').select('*').eq('id', roundId).single();
        const { data: tData } = await fetchAllSupabaseRows(() =>
          sb.from('transactions').select('*').eq('round_id', roundId).order('created_at', { ascending: true })
        );
        round = rData;
        transactions = tData || [];
      }
    } catch (e) { /* ignore */ }
    hideLoading();
  }

  if (!round) {
    showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
    return;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    showToast('เบราว์เซอร์บล็อกป๊อปอัพ กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์', 'error');
    return;
  }

  const plantationName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
  const plantationAddress = cachedSettings?.plantation_address || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก';

  // Sort by sequence_no ASC, falling back to creation time
  const sortedTxs = [...transactions].sort((a, b) => {
    const seqA = (a.sequence_no !== undefined && a.sequence_no !== null && !isNaN(Number(a.sequence_no)) && Number(a.sequence_no) > 0) ? Number(a.sequence_no) : null;
    const seqB = (b.sequence_no !== undefined && b.sequence_no !== null && !isNaN(Number(b.sequence_no)) && Number(b.sequence_no) > 0) ? Number(b.sequence_no) : null;
    if (seqA !== null && seqB !== null) return seqA - seqB;
    if (seqA !== null) return -1;
    if (seqB !== null) return 1;
    const timeA = new Date(a.date || a.created_at || 0).getTime();
    const timeB = new Date(b.date || b.created_at || 0).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  const memberSummary = {};
  let grandTotalWeight = 0;
  let grandTotalGross = 0;
  let grandTotalYardFee = 0;
  let grandTotalAmount = 0;

  sortedTxs.forEach(t => {
    const code = t.member_code;
    const weight = Number(t.final_weight || t.net_weight || 0);
    const netRate = Number(t.price_per_kg || 0);
    const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : getDefaultYardFee();
    const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);
    const grossAmt = Math.round((weight * auctionRate) * 100) / 100;
    const amount = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (weight * netRate)) * 100) / 100;
    const feeAmt = Math.round((grossAmt - amount) * 100) / 100;

    if (!memberSummary[code]) {
      memberSummary[code] = {
        code: code,
        name: t.member_name,
        account_no: t.member_account_no || '-',
        txCount: 0,
        totalWeight: 0,
        grossAmount: 0,
        yardFeeAmount: 0,
        totalAmount: 0,
        auctionPrice: auctionRate,
        yardFeeRate: yardFeeRate,
        netPrice: netRate
      };
    }
    memberSummary[code].txCount += 1;
    memberSummary[code].totalWeight += weight;
    memberSummary[code].grossAmount += grossAmt;
    memberSummary[code].yardFeeAmount += feeAmt;
    memberSummary[code].totalAmount += amount;

    grandTotalWeight += weight;
    grandTotalGross += grossAmt;
    grandTotalYardFee += feeAmt;
    grandTotalAmount += amount;
  });

  grandTotalWeight = Math.round(grandTotalWeight * 100) / 100;
  grandTotalGross = Math.round(grandTotalGross * 100) / 100;
  grandTotalYardFee = Math.round(grandTotalYardFee * 100) / 100;
  grandTotalAmount = Math.round(grandTotalAmount * 100) / 100;

  Object.values(memberSummary).forEach(m => {
    if (m.totalWeight > 0) {
      m.auctionPrice = m.grossAmount / m.totalWeight;
      m.yardFeeRate = m.yardFeeAmount / m.totalWeight;
      m.netPrice = m.totalAmount / m.totalWeight;
    }
  });

  const memberRows = Object.values(memberSummary).sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

  // Resolve President name for dynamic signature (with offline Desktop SQLite fallback)
  let presidentName = '';
  try {
    if (sb && !isAppOffline()) {
      const { data: presUser } = await sb.from('app_users').select('display_name').eq('position', 'ประธานกรรมการ').limit(1);
      if (presUser && presUser.length > 0) presidentName = presUser[0].display_name;
    }
    if (!presidentName && isDesktopApp() && window.desktopDB) {
      const localPres = await window.desktopDB.query("SELECT display_name FROM app_users WHERE position LIKE '%ประธาน%' ORDER BY created_at ASC LIMIT 1");
      if (localPres && localPres.length > 0) presidentName = localPres[0].display_name || '';
    }
  } catch (e) { /* ignore */ }

  let printTableHtml = '';
  const printDocTitle = currentReportView === 'queue'
    ? 'เอกสารสรุปผลการส่งมอบยางพาราประจำรอบ (เรียงตามลำดับคิวชั่ง)'
    : 'เอกสารสรุปผลการส่งมอบยางพาราประจำรอบ (สรุปยอดรายสมาชิก)';

  if (currentReportView === 'queue') {
    printTableHtml = `
      <table>
        <thead>
          <tr>
            <th style="width:40px;">คิวที่</th>
            <th style="width:55px;">รหัส</th>
            <th>ชื่อ-นามสกุลสมาชิก</th>
            <th style="width:90px; text-align:right;">น้ำหนัก (กก.)</th>
            <th style="width:80px; text-align:right;">ราคาประมูล</th>
            <th style="width:105px; text-align:right;">ยอดรวมก่อนหัก</th>
            <th style="width:95px; text-align:right;">หักเข้ากลุ่ม</th>
            <th style="width:80px; text-align:right;">ราคาจ่าย/กก.</th>
            <th style="width:110px; text-align:right;">ยอดสุทธิ (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${sortedTxs.length === 0 ? '<tr><td colspan="9" style="text-align:center; padding:15px; color:#64748b;">ไม่มีข้อมูลธุรกรรมในรอบนี้</td></tr>' :
            sortedTxs.map((t, idx) => {
              const seq = t.sequence_no || t.seq_no || t.queue_no || (idx + 1);
              const wt = Number(t.final_weight || t.net_weight || 0);
              const netRate = Number(t.price_per_kg || 0);
              const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee))) ? Number(t.yard_fee) : getDefaultYardFee();
              const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0) ? Number(t.auction_price) : (netRate + yardFeeRate);
              const grossAmt = Math.round((wt * auctionRate) * 100) / 100;
              const netAmt = Math.round(Number(t.total_price !== undefined && t.total_price !== null ? t.total_price : (wt * netRate)) * 100) / 100;
              const feeAmt = Math.round((grossAmt - netAmt) * 100) / 100;

              return `
                <tr>
                  <td style="text-align:center; font-weight:bold;">${seq}</td>
                  <td style="text-align:center;"><span class="code-badge">${escapeHTML(t.member_code)}</span></td>
                  <td><strong>${escapeHTML(t.member_name)}</strong> ${t.rubber_type === 'overnight' ? '<span style="font-size:10px; background:#dbeafe; color:#1d4ed8; padding:2px 5px; border-radius:3px; margin-left:4px; font-weight:600;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg> ยางพักคืน</span>' : ''}</td>
                  <td style="text-align:right; font-weight:600;">${formatNumber(wt)}</td>
                  <td style="text-align:right;">${formatNumber(auctionRate)}</td>
                  <td style="text-align:right; font-weight:600;">${formatNumber(grossAmt)}</td>
                  <td style="text-align:right; color:#b45309; font-weight:600;">${formatNumber(feeAmt)}</td>
                  <td style="text-align:right;">${formatNumber(netRate)}</td>
                  <td style="text-align:right; font-weight:bold; color:#047857;">${formatNumber(netAmt)}</td>
                </tr>
              `;
            }).join('')
          }
          <tr class="total-row">
            <td colspan="3" style="text-align:right;">ยอดรวมสุทธิทั้งรอบ:</td>
            <td style="text-align:right;">${formatNumber(grandTotalWeight)} กก.</td>
            <td></td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalGross)}</td>
            <td style="text-align:right; color:#b45309; font-weight:bold;">${formatNumber(grandTotalYardFee)}</td>
            <td></td>
            <td style="text-align:right; color:#047857; font-size:13px; font-weight:bold;">${formatNumber(grandTotalAmount)} บาท</td>
          </tr>
        </tbody>
      </table>
    `;
  } else {
    printTableHtml = `
      <table>
        <thead>
          <tr>
            <th style="width:40px;">ลำดับ</th>
            <th style="width:65px;">รหัสสมาชิก</th>
            <th>ชื่อ-นามสกุลสมาชิก</th>
            <th style="width:140px;">เลขที่บัญชีธนาคาร</th>
            <th style="width:100px; text-align:right;">น้ำหนัก (กก.)</th>
            <th style="width:85px; text-align:right;">ราคาประมูล</th>
            <th style="width:110px; text-align:right;">ยอดรวมก่อนหัก</th>
            <th style="width:105px; text-align:right;">หักเข้ากลุ่ม</th>
            <th style="width:85px; text-align:right;">ราคาโอน/กก.</th>
            <th style="width:120px; text-align:right;">ยอดสุทธิ (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${memberRows.length === 0 ? '<tr><td colspan="10" style="text-align:center; padding:15px; color:#64748b;">ไม่มีข้อมูลสมาชิกในรอบนี้</td></tr>' :
            memberRows.map((m, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td style="text-align:center;"><span class="code-badge">${escapeHTML(m.code)}</span></td>
                <td><strong>${escapeHTML(m.name)}</strong></td>
                <td style="text-align:center; font-family:monospace; font-weight:bold; color:#1e293b;">${escapeHTML(m.account_no)}</td>
                <td style="text-align:right; font-weight:600;">${formatNumber(m.totalWeight)}</td>
                <td style="text-align:right;">${formatNumber(m.auctionPrice)}</td>
                <td style="text-align:right; font-weight:600;">${formatNumber(m.grossAmount)}</td>
                <td style="text-align:right; color:#b45309; font-weight:600;">${formatNumber(m.yardFeeAmount)}</td>
                <td style="text-align:right;">${formatNumber(m.netPrice)}</td>
                <td style="text-align:right; font-weight:bold; color:#047857;">${formatNumber(m.totalAmount)}</td>
              </tr>
            `).join('')
          }
          <tr class="total-row">
            <td colspan="4" style="text-align:right;">ยอดรวมสุทธิทั้งรอบ:</td>
            <td style="text-align:right;">${formatNumber(grandTotalWeight)} กก.</td>
            <td></td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(grandTotalGross)}</td>
            <td style="text-align:right; color:#b45309; font-weight:bold;">${formatNumber(grandTotalYardFee)}</td>
            <td></td>
            <td style="text-align:right; color:#047857; font-size:13px; font-weight:bold;">${formatNumber(grandTotalAmount)} บาท</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHTML(printDocTitle)} - ${escapeHTML(round.title)}</title>
      <style>
        @page { size: A4 landscape; margin: 8mm 10mm; }
        * { box-sizing: border-box; }
        body {
          font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
          font-size: 11px;
          color: #0f172a;
          margin: 0;
          padding: 0;
          background: #fff;
        }
        .header { text-align: center; margin-bottom: 10px; border-bottom: 2px solid #0f172a; padding-bottom: 6px; }
        .header h2 { margin: 0 0 3px 0; font-size: 17px; font-weight: bold; color: #064e3b; }
        .header p { margin: 0 0 3px 0; font-size: 11px; color: #475569; }
        .header h3 { margin: 4px 0 0 0; font-size: 13px; font-weight: bold; color: #0f172a; }

        .meta-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 8px;
          margin-bottom: 10px;
          border: 1px solid #cbd5e1;
          padding: 6px 10px;
          border-radius: 6px;
          background: #f8fafc;
          font-size: 11px;
        }
        .meta-item strong { display: block; font-size: 10px; color: #64748b; margin-bottom: 1px; }
        .meta-item span { font-size: 12px; font-weight: bold; color: #0f172a; }

        table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
        th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
        th { background-color: #f1f5f9; text-align: center; font-weight: bold; color: #1e293b; }
        tr:nth-child(even) td { background-color: #f8fafc; }
        tr.total-row td { font-weight: bold; background-color: #ecfdf5; font-size: 11px; border-top: 2px solid #047857; border-bottom: 2px double #047857; }

        .code-badge {
          display: inline-block;
          background: #e2e8f0;
          color: #0f172a;
          padding: 1px 5px;
          border-radius: 4px;
          font-family: monospace;
          font-weight: bold;
        }
        .badge {
          display: inline-block;
          padding: 1px 5px;
          border-radius: 4px;
          font-size: 9.5px;
          font-weight: 600;
          background: #e0f2fe;
          color: #0369a1;
        }

        .signatures {
          margin-top: 20px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 40px;
          text-align: center;
          page-break-inside: avoid;
        }
        .sig-box { border: 1px solid #cbd5e1; padding: 8px; border-radius: 6px; background: #fff; }
        .sig-line { margin-top: 25px; border-bottom: 1px dotted #0f172a; display: inline-block; width: 75%; }
        .sig-name { margin-top: 5px; font-size: 10.5px; color: #334155; }
        .sig-role { font-size: 11px; font-weight: bold; color: #0f172a; margin-bottom: 2px; }
        .lucide { width: 13px; height: 13px; stroke: currentColor; stroke-width: 1.85; fill: none; display: inline-block; vertical-align: -2px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>${escapeHTML(plantationName)}</h2>
        <p>${escapeHTML(plantationAddress)}</p>
        <h3>${escapeHTML(printDocTitle)}</h3>
        <p style="margin-top:3px;"><strong>รอบส่งมอบยาง:</strong> ${escapeHTML(round.title)} &nbsp;|&nbsp; <strong>วันที่:</strong> ${formatDate(round.start_date)}</p>
      </div>

      <div class="meta-grid">
        <div class="meta-item"><strong>จำนวนรายการ:</strong> <span>${sortedTxs.length} คิว (${memberRows.length} คน)</span></div>
        <div class="meta-item"><strong>น้ำหนักสุทธิรวม:</strong> <span style="color:#0f172a;">${formatNumber(grandTotalWeight)} กก.</span></div>
        <div class="meta-item"><strong>เงินคงเหลือเข้ากลุ่ม (ค่าลาน):</strong> <span style="color:#b45309;">${formatNumber(grandTotalYardFee)} บาท</span></div>
        <div class="meta-item"><strong>ยอดเงินสุทธิจ่ายสมาชิก:</strong> <span style="color:#047857;">${formatNumber(grandTotalAmount)} บาท</span></div>
      </div>

      ${printTableHtml}

      <div class="signatures">
        <div class="sig-box">
          <div class="sig-role">ผู้สรุปรอบส่งมอบยาง</div>
          <div class="sig-line"></div>
          <div class="sig-name">(${escapeHTML(round.closed_by_name || currentUser?.display_name || 'ผู้สรุปรอบ')})</div>
        </div>
        <div class="sig-box">
          <div class="sig-role">ประธาน / ผู้ตรวจสอบ</div>
          <div class="sig-line"></div>
          <div class="sig-name">(${escapeHTML(presidentName || '...................................................')})</div>
        </div>
      </div>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();

  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 350);
}

function confirmDeleteRound(roundId) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-message').innerHTML = `
    <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></span>
    ต้องการ <strong>ลบประวัติรอบส่งมอบยาง</strong> นี้ใช่หรือไม่?<br>
    <span style="font-size:0.85rem;color:var(--danger);"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg> การลบรอบจะทำการลบรายการรับซื้อทั้งหมดที่อยู่ในรอบนี้ออกจากระบบด้วย</span>
  `;
  document.getElementById('confirm-action-btn').onclick = () => deleteRound(roundId);
  modal.classList.add('show');
}

async function deleteRound(roundId) {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  if (!roundId) return;
  showLoading();
  try {
    if (isDesktopApp()) {
      const r = await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE id = ? OR (supabase_id != "" AND supabase_id = ?)', [roundId, String(roundId)]);
      const roundObj = r && r.length > 0 ? r[0] : null;
      const targetLocalId = roundObj ? roundObj.id : roundId;
      const targetCloudId = (roundObj && roundObj.supabase_id) ? String(roundObj.supabase_id).trim() : (typeof roundId === 'string' && roundId.includes('-') ? roundId.trim() : '');

      // Build STRICT non-empty round ID matchers (NEVER pass '' into OR supabase_id = '' which would wipe ALL unsynced rounds!)
      const matchRoundIds = Array.from(new Set([String(targetLocalId), String(roundId), targetCloudId].filter(v => v && v !== 'null' && v !== 'undefined')));
      const roundPh = matchRoundIds.map(() => '?').join(', ');

      const roundTxRows = await window.desktopDB.query(
        `SELECT id FROM transactions WHERE round_id IN (${roundPh})`,
        matchRoundIds
      ) || [];
      const deletedTxIdSet = new Set(roundTxRows.map(x => String(x.id)));

      await window.desktopDB.run(`DELETE FROM transactions WHERE round_id IN (${roundPh})`, matchRoundIds);
      await window.desktopDB.run(`DELETE FROM truck_deliveries WHERE round_id IN (${roundPh})`, matchRoundIds);
      if (targetCloudId) {
        await window.desktopDB.run(
          'DELETE FROM purchase_rounds WHERE id = ? OR supabase_id = ?',
          [targetLocalId, targetCloudId]
        );
      } else {
        await window.desktopDB.run('DELETE FROM purchase_rounds WHERE id = ?', [targetLocalId]);
      }

      // ลบเฉพาะรายการ sync_queue ที่ตรงกับรอบนี้จริงๆ (ห้ามใช้ LIKE '%1%' ที่จะไปลบคิวอื่นมั่ว!)
      try {
        const qRows = await window.desktopDB.query(
          "SELECT id, table_name, local_id, row_data FROM sync_queue WHERE table_name IN ('transactions', 'purchase_rounds', 'truck_deliveries')"
        ) || [];
        const matchRoundSet = new Set([String(targetLocalId), String(roundId)]);
        if (targetCloudId) matchRoundSet.add(String(targetCloudId));
        for (const qr of qRows) {
          let shouldDelete = false;
          if (qr.table_name === 'purchase_rounds' && matchRoundSet.has(String(qr.local_id))) {
            shouldDelete = true;
          } else if (qr.table_name === 'transactions' && deletedTxIdSet.has(String(qr.local_id))) {
            shouldDelete = true;
          } else if (qr.row_data) {
            try {
              const parsed = JSON.parse(qr.row_data);
              if (qr.table_name === 'purchase_rounds' && (matchRoundSet.has(String(parsed.id || '')) || matchRoundSet.has(String(parsed.supabase_id || '')))) {
                shouldDelete = true;
              } else if ((qr.table_name === 'transactions' || qr.table_name === 'truck_deliveries') && matchRoundSet.has(String(parsed.round_id || ''))) {
                shouldDelete = true;
              }
            } catch (pe) {}
          }
          if (shouldDelete) {
            await window.desktopDB.run('DELETE FROM sync_queue WHERE id = ?', [qr.id]);
          }
        }
      } catch (qCleanErr) {
        console.warn('Safe sync_queue cleanup error:', qCleanErr);
      }

      let cloudDeleted = false;
      if (sb && !isAppOffline() && targetCloudId) {
        try {
          const { error: txDelErr } = await sb.from('transactions').delete().eq('round_id', targetCloudId);
          if (txDelErr) throw txDelErr;
          try { await sb.from('truck_deliveries').delete().eq('round_id', targetCloudId); } catch (e) {}
          const { error: rDelErr } = await sb.from('purchase_rounds').delete().eq('id', targetCloudId);
          if (!rDelErr) cloudDeleted = true;
        } catch (e) {
          console.warn('Cloud deleteRound failed, will queue:', e);
        }
      }
      if (!cloudDeleted && targetCloudId) {
        await window.desktopDB.insert('sync_queue', {
          table_name: 'purchase_rounds',
          action: 'DELETE',
          row_data: JSON.stringify({ id: targetCloudId, supabase_id: targetCloudId }),
          local_id: targetLocalId
        });
      }
    } else if (sb && !isAppOffline()) {
      const { error: txDelErr } = await sb.from('transactions').delete().eq('round_id', roundId);
      if (txDelErr) throw txDelErr;
      try { await sb.from('truck_deliveries').delete().eq('round_id', roundId); } catch (e) {}
      const { data, error } = await sb.from('purchase_rounds').delete().eq('id', roundId).select();
      if (error) throw error;
    } else {
      throw new Error('ไม่สามารถลบรอบได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache(['rounds', 'transactions']);
    closeConfirmModal();
    showToast('ลบรอบส่งมอบยางและรายการทั้งหมดในรอบเรียบร้อยแล้ว!');

    if (currentRound && String(currentRound.id) === String(roundId)) {
      currentRound = null;
      updateRoundBanner();
    }

    await loadCurrentRound();
    if (currentSection === 'rounds') renderRounds();
    if (currentSection === 'dashboard') renderDashboard();
    if (currentSection === 'history') filterHistory();
  } catch (err) {
    showToast('ลบรอบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}



async function saveOfflineRound(roundData, actionType) {
  if (isDesktopApp()) {
    if (actionType === 'round_create') {
      const inserted = await window.desktopDB.insert('purchase_rounds', {
        ...roundData,
        status: 'open'
      });
      await window.desktopDB.insert('sync_queue', {
        table_name: 'purchase_rounds',
        action: 'INSERT',
        row_data: JSON.stringify(roundData),
        local_id: inserted.id
      });
      roundData.id = inserted.id;
    } else if (actionType === 'round_close') {
      const closedTs = roundData.closed_at || roundData.end_date || new Date().toISOString();
      await window.desktopDB.update('purchase_rounds', {
        status: 'closed',
        closed_at: closedTs,
        end_date: closedTs,
        closed_by_name: roundData.closed_by_name || ''
      }, { id: roundData.id });

      await window.desktopDB.insert('sync_queue', {
        table_name: 'purchase_rounds',
        action: 'UPDATE',
        row_data: JSON.stringify({ ...roundData, closed_at: closedTs, end_date: closedTs }),
        local_id: roundData.id
      });
    }
    return roundData;
  }
  throw new Error('ไม่สามารถจัดการรอบรับซื้อขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต');
}

// ========== MARKET DELIVERY WEIGHT NOTICE (รายงานแจ้งน้ำหนักส่งมอบยาง ตลาดกลาง) ==========
let marketDeliveryState = null;

const DEFAULT_MARKET_DELIVERY_HEADING = 'แจ้งน้ำหนักส่งมอบยางกลุ่ม  กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';

function toLocalISODate(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatThaiSlashDate(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const beYear = y < 2400 ? y + 543 : y;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${beYear}`;
}

function getCurrentGroupLogoSrc() {
  if (typeof window !== 'undefined' && window.RAOT_LOGO_BASE64) {
    return 'data:image/png;base64,' + window.RAOT_LOGO_BASE64;
  }
  return 'assets/raot-logo.png';
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function escapeXmlStr(str) {
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Pure-JS Zero-Dependency ZIP (STORE method 0) writer for native OOXML .xlsx with embedded PNG images
function createZipStore(entries) {
  const encoder = new TextEncoder();
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach(entry => {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = (entry.data instanceof Uint8Array) ? entry.data : encoder.encode(String(entry.data));
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local File Header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(lh.buffer);
    ldv.setUint32(0, 0x04034B50, true);
    ldv.setUint16(4, 20, true);      // version needed
    ldv.setUint16(6, 0x0800, true);  // UTF-8 filename flag
    ldv.setUint16(8, 0, true);       // compression: 0 = STORE
    ldv.setUint16(10, 0, true);      // mod time
    ldv.setUint16(12, 0x5421, true); // mod date
    ldv.setUint32(14, crc, true);
    ldv.setUint32(18, size, true);
    ldv.setUint32(22, size, true);
    ldv.setUint16(26, nameBytes.length, true);
    ldv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central Directory Header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014B50, true);
    cdv.setUint16(4, 20, true);      // version made by
    cdv.setUint16(6, 20, true);      // version needed
    cdv.setUint16(8, 0x0800, true);  // UTF-8 flag
    cdv.setUint16(10, 0, true);      // STORE
    cdv.setUint16(12, 0, true);
    cdv.setUint16(14, 0x5421, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, size, true);
    cdv.setUint32(24, size, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + size;
  });

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054B50, true);
  edv.setUint16(4, 0, true);
  edv.setUint16(6, 0, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  edv.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  localParts.forEach(p => { out.set(p, pos); pos += p.length; });
  centralParts.forEach(p => { out.set(p, pos); pos += p.length; });
  out.set(eocd, pos);
  return out;
}

function buildMarketDeliveryXlsxBytes(f, s, logoPngBytes) {
  const hasLogo = logoPngBytes && logoPngBytes.length > 0;
  const inlineStrCell = (ref, styleId, text) =>
    `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlStr(text)}</t></is></c>`;
  const numCell = (ref, styleId, val, formula = null) =>
    formula
      ? `<c r="${ref}" s="${styleId}"><f>${escapeXmlStr(formula)}</f><v>${val}</v></c>`
      : `<c r="${ref}" s="${styleId}"><v>${val}</v></c>`;
  const emptyCell = (ref, styleId) => `<c r="${ref}" s="${styleId}"/>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="15"/><color rgb="FF000000"/><name val="TH Niramit AS"/></font>
    <font><b/><sz val="15"/><color rgb="FF000000"/><name val="TH Niramit AS"/></font>
    <font><b/><sz val="18"/><color rgb="FF000000"/><name val="TH Niramit AS"/></font>
    <font><b/><sz val="16"/><color rgb="FF000000"/><name val="TH Niramit AS"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
  </fills>
  <borders count="10">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border>
    <border><left/><right/><top style="medium"><color rgb="FF000000"/></top><bottom/><diagonal/></border>
    <border><left/><right/><top/><bottom style="medium"><color rgb="FF000000"/></bottom><diagonal/></border>
    <border><left style="medium"><color rgb="FF000000"/></left><right/><top/><bottom/><diagonal/></border>
    <border><left/><right style="medium"><color rgb="FF000000"/></right><top/><bottom/><diagonal/></border>
    <border><left style="medium"><color rgb="FF000000"/></left><right/><top style="medium"><color rgb="FF000000"/></top><bottom/><diagonal/></border>
    <border><left/><right style="medium"><color rgb="FF000000"/></right><top style="medium"><color rgb="FF000000"/></top><bottom/><diagonal/></border>
    <border><left style="medium"><color rgb="FF000000"/></left><right/><top/><bottom style="medium"><color rgb="FF000000"/></bottom><diagonal/></border>
    <border><left/><right style="medium"><color rgb="FF000000"/></right><top/><bottom style="medium"><color rgb="FF000000"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="19">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="4" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="3" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="4" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="5" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="6" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="7" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="8" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="9" xfId="0" applyBorder="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  <cols>
    <col min="1" max="1" width="3" customWidth="1"/>
    <col min="2" max="2" width="3" customWidth="1"/>
    <col min="3" max="3" width="18" customWidth="1"/>
    <col min="4" max="4" width="18" customWidth="1"/>
    <col min="5" max="5" width="15" customWidth="1"/>
    <col min="6" max="6" width="21" customWidth="1"/>
    <col min="7" max="7" width="18" customWidth="1"/>
    <col min="8" max="8" width="16" customWidth="1"/>
    <col min="9" max="9" width="20" customWidth="1"/>
    <col min="10" max="10" width="3" customWidth="1"/>
  </cols>
  <sheetData>
    <row r="1" ht="14" customHeight="1"/>
    <row r="2" ht="14" customHeight="1"/>
    <row r="3" ht="14" customHeight="1">
      ${emptyCell('B3', 15)}${emptyCell('C3', 11)}${emptyCell('D3', 11)}${emptyCell('E3', 11)}${emptyCell('F3', 11)}${emptyCell('G3', 11)}${emptyCell('H3', 11)}${emptyCell('I3', 11)}${emptyCell('J3', 16)}
    </row>
    <row r="4" ht="34" customHeight="1">
      ${emptyCell('B4', 13)}${inlineStrCell('D4', 1, f.headingText)}${emptyCell('J4', 14)}
    </row>
    <row r="5" ht="30" customHeight="1">
      ${emptyCell('B5', 13)}${inlineStrCell('D5', 2, 'ประมูลวันที่ ' + f.auctionDateThai)}${emptyCell('J5', 14)}
    </row>
    <row r="6" ht="18" customHeight="1">
      ${emptyCell('B6', 13)}${emptyCell('J6', 14)}
    </row>
    <row r="7" ht="28" customHeight="1">
      ${emptyCell('B7', 13)}${inlineStrCell('C7', 3, 'วันส่งมอบยาง')}${inlineStrCell('D7', 3, 'น้ำหนักยาง')}${inlineStrCell('E7', 3, 'ราคาประมูล')}${inlineStrCell('F7', 3, 'จำนวนเงิน')}${inlineStrCell('G7', 3, 'จำนวนสมาชิก')}${inlineStrCell('H7', 3, 'เวลาชั่งยาง')}${inlineStrCell('I7', 3, 'หมายเหตุ')}${emptyCell('J7', 14)}
    </row>
    <row r="8" ht="28" customHeight="1">
      ${emptyCell('B8', 13)}${inlineStrCell('C8', 4, f.deliveryDateThai)}${numCell('D8', 5, s.totalWeight.toFixed(2))}${numCell('E8', 5, s.avgAuctionPrice.toFixed(2))}${numCell('F8', 5, s.totalGrossAmount.toFixed(2), s.isUniformRate ? 'ROUND(D8*E8,2)' : null)}${numCell('G8', 6, s.uniqueMemberCount)}${inlineStrCell('H8', 4, f.weighTime)}${inlineStrCell('I8', 4, f.note)}${emptyCell('J8', 14)}
    </row>
    <row r="9" ht="26" customHeight="1">
      ${emptyCell('B9', 13)}${emptyCell('C9', 7)}${emptyCell('D9', 7)}${emptyCell('E9', 7)}${emptyCell('F9', 7)}${emptyCell('G9', 7)}${emptyCell('H9', 7)}${emptyCell('I9', 7)}${emptyCell('J9', 14)}
    </row>
    <row r="10" ht="20" customHeight="1">
      ${emptyCell('B10', 13)}${emptyCell('J10', 14)}
    </row>
    <row r="11" ht="26" customHeight="1">
      ${emptyCell('B11', 13)}${inlineStrCell('F11', 8, '(ลงชื่อ)')}${inlineStrCell('G11', 9, '........................................')}${emptyCell('J11', 14)}
    </row>
    <row r="12" ht="26" customHeight="1">
      ${emptyCell('B12', 13)}${inlineStrCell('G12', 9, '( ........................................ )')}${inlineStrCell('I12', 10, 'ประธานฯ/ตัวแทน')}${emptyCell('J12', 14)}
    </row>
    <row r="13" ht="14" customHeight="1">
      ${emptyCell('B13', 17)}${emptyCell('C13', 12)}${emptyCell('D13', 12)}${emptyCell('E13', 12)}${emptyCell('F13', 12)}${emptyCell('G13', 12)}${emptyCell('H13', 12)}${emptyCell('I13', 12)}${emptyCell('J13', 18)}
    </row>
  </sheetData>
  <mergeCells count="4">
    <mergeCell ref="D4:I4"/>
    <mergeCell ref="D5:I5"/>
    <mergeCell ref="G11:H11"/>
    <mergeCell ref="G12:H12"/>
  </mergeCells>
  <pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
  <pageSetup paperSize="9" orientation="landscape"/>
  ${hasLogo ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${hasLogo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="แจ้งน้ำหนักส่งมอบยาง" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
  ];

  if (hasLogo) {
    const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>2</xdr:col>
      <xdr:colOff>190500</xdr:colOff>
      <xdr:row>3</xdr:row>
      <xdr:rowOff>28575</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="685800" cy="695550"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="2" name="RAOT Logo"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="rId1"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="685800" cy="695550"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>
</xdr:wsDr>`;

    const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;

    entries.push(
      { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRelsXml },
      { name: 'xl/drawings/drawing1.xml', data: drawingXml },
      { name: 'xl/drawings/_rels/drawing1.xml.rels', data: drawingRelsXml },
      { name: 'xl/media/image1.png', data: logoPngBytes }
    );
  }

  return createZipStore(entries);
}

async function openMarketDeliveryModal(roundId = null) {
  showLoading();
  try {
    if (typeof window.loadScriptOnce === 'function') {
      try { await window.loadScriptOnce('js/raot-logo.js?v=1.3.33e', () => typeof window.RAOT_LOGO_BASE64 !== 'undefined'); } catch (e) {}
    }
    let round = currentReportRound;
    let transactions = currentReportTxList;

    if (roundId && (!round || String(round.id) !== String(roundId))) {
      round = null;
      transactions = [];
      if (isDesktopApp()) {
        const r = await window.desktopDB.query(
          'SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?',
          [roundId, String(roundId)]
        );
        if (r && r.length > 0) round = r[0];
        if (!round && sb && !isAppOffline()) {
          try {
            const { data: cloudR } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
            if (cloudR) round = cloudR;
          } catch (e) {}
        }
        transactions = await window.desktopDB.query(
          "SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != '') ORDER BY sequence_no ASC, id ASC",
          [String(roundId), String(round?.supabase_id || roundId), String(roundId), roundId]
        ) || [];
        if ((!transactions || transactions.length === 0) && sb && !isAppOffline() && round) {
          try {
            const targetRId = round.supabase_id || round.id;
            const { data: txList } = await fetchAllSupabaseRows(() =>
              sb.from('transactions').select('*').eq('round_id', targetRId).order('created_at', { ascending: true })
            );
            if (txList && txList.length > 0) transactions = txList;
          } catch (e) {}
        }
      } else if (sb && !isAppOffline()) {
        const { data: rData } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
        round = rData;
        const { data: txList } = await fetchAllSupabaseRows(() =>
          sb.from('transactions').select('*').eq('round_id', roundId).order('created_at', { ascending: true })
        );
        transactions = txList || [];
      }
    }

    if (!round) {
      showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
      hideLoading();
      return;
    }

    const txList = transactions || [];

    // Compute exact real totals from every transaction in this round (gross auction value before 0.50 yard fee)
    let totalWeight = 0;
    let totalGrossAmount = 0;
    const uniqueMembers = new Set();
    const distinctAuctionRates = new Set();

    txList.forEach(t => {
      const wt = Number(t.final_weight || t.net_weight || 0);
      const netRate = Number(t.price_per_kg || 0);
      const yardFeeRate = (t.yard_fee !== undefined && t.yard_fee !== null && !isNaN(Number(t.yard_fee)))
        ? Number(t.yard_fee)
        : (cachedSettings?.yard_fee !== undefined ? Number(cachedSettings.yard_fee) : 0.50);
      const auctionRate = (t.auction_price !== undefined && t.auction_price !== null && !isNaN(Number(t.auction_price)) && Number(t.auction_price) > 0)
        ? Number(t.auction_price)
        : (netRate + yardFeeRate);
      const grossAmt = Math.round((wt * auctionRate) * 100) / 100;

      totalWeight += wt;
      totalGrossAmount += grossAmt;
      if (auctionRate > 0) distinctAuctionRates.add(Math.round(auctionRate * 100) / 100);
      const memberKey = String(t.member_code || t.member_name || '').trim();
      if (memberKey) uniqueMembers.add(memberKey);
    });

    totalWeight = Math.round(totalWeight * 100) / 100;
    totalGrossAmount = Math.round(totalGrossAmount * 100) / 100;
    const avgAuctionPrice = totalWeight > 0
      ? Math.round((totalGrossAmount / totalWeight) * 100) / 100
      : 0;
    const isUniformRate = distinctAuctionRates.size <= 1
      && Math.abs(totalGrossAmount - Math.round(totalWeight * avgAuctionPrice * 100) / 100) <= 0.05;

    // Default delivery date: first transaction date or round start_date; auction date = 1 day prior
    const baseDeliveryISO = toLocalISODate(txList.length > 0 ? (txList[0].date || round.start_date) : round.start_date);
    const auctionDtObj = new Date(baseDeliveryISO + 'T00:00:00');
    auctionDtObj.setDate(auctionDtObj.getDate() - 1);
    const baseAuctionISO = toLocalISODate(auctionDtObj);

    const savedHeading = localStorage.getItem('market_notice_heading_text') || DEFAULT_MARKET_DELIVERY_HEADING;
    const savedWeighTime = localStorage.getItem('market_notice_weigh_time') || '07:00:00';

    marketDeliveryState = {
      round,
      totalWeight,
      avgAuctionPrice,
      totalGrossAmount,
      isUniformRate,
      uniqueMemberCount: uniqueMembers.size,
      billCount: txList.length
    };

    const roundTitleEl = document.getElementById('md-round-title');
    if (roundTitleEl) roundTitleEl.textContent = round.title || '-';
    const headingInput = document.getElementById('md-heading-text');
    if (headingInput) headingInput.value = savedHeading;
    const auctionInput = document.getElementById('md-auction-date');
    if (auctionInput) auctionInput.value = baseAuctionISO;
    const deliveryInput = document.getElementById('md-delivery-date');
    if (deliveryInput) deliveryInput.value = baseDeliveryISO;
    const weighTimeInput = document.getElementById('md-weigh-time');
    if (weighTimeInput) weighTimeInput.value = savedWeighTime;
    const noteInput = document.getElementById('md-note');
    if (noteInput) noteInput.value = '';

    // Update logo in preview if available
    const logoSrc = getCurrentGroupLogoSrc();
    const logoWrap = document.getElementById('md-preview-logo-wrap');
    const logoImg = document.getElementById('md-preview-logo');
    if (logoWrap && logoImg) {
      if (logoSrc) {
        logoImg.src = logoSrc;
        logoWrap.style.display = 'block';
      } else {
        logoWrap.style.display = 'none';
      }
    }

    updateMarketDeliveryPreview();
    document.getElementById('market-delivery-modal').classList.add('show');
  } catch (err) {
    showToast('เปิดรายงานแจ้งน้ำหนักส่งมอบยางไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

function closeMarketDeliveryModal() {
  const modal = document.getElementById('market-delivery-modal');
  if (modal) modal.classList.remove('show');
}

function getMarketDeliveryFormData() {
  const headingText = (document.getElementById('md-heading-text')?.value || '').trim() || DEFAULT_MARKET_DELIVERY_HEADING;
  const auctionDateISO = document.getElementById('md-auction-date')?.value || '';
  const deliveryDateISO = document.getElementById('md-delivery-date')?.value || '';
  const weighTime = (document.getElementById('md-weigh-time')?.value || '07:00:00').trim() || '07:00:00';
  const note = (document.getElementById('md-note')?.value || '').trim();

  return {
    headingText,
    auctionDateISO,
    auctionDateThai: formatThaiSlashDate(auctionDateISO),
    deliveryDateISO,
    deliveryDateThai: formatThaiSlashDate(deliveryDateISO),
    weighTime,
    note
  };
}

function onMarketDeliveryDateChange() {
  const delInput = document.getElementById('md-delivery-date');
  const aucInput = document.getElementById('md-auction-date');
  if (delInput && delInput.value && aucInput) {
    const dt = new Date(delInput.value + 'T00:00:00');
    if (!isNaN(dt.getTime())) {
      dt.setDate(dt.getDate() - 1);
      aucInput.value = toLocalISODate(dt);
    }
  }
  updateMarketDeliveryPreview();
}

function updateMarketDeliveryPreview() {
  if (!marketDeliveryState) return;
  const f = getMarketDeliveryFormData();
  const s = marketDeliveryState;

  const setEl = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setEl('md-preview-title', f.headingText);
  setEl('md-preview-auction', `ประมูลวันที่ ${f.auctionDateThai}`);
  setEl('md-preview-delivery-date', f.deliveryDateThai);
  setEl('md-preview-weight', formatNumber(s.totalWeight));
  setEl('md-preview-price', formatNumber(s.avgAuctionPrice));
  setEl('md-preview-amount', formatNumber(s.totalGrossAmount));
  setEl('md-preview-members', String(s.uniqueMemberCount));
  setEl('md-preview-time', f.weighTime);
  setEl('md-preview-note', f.note);
  setEl('md-preview-bill-meta', `สรุปจากบิลขายจริงในรอบนี้: ${s.billCount} บิล (สมาชิกไม่ซ้ำ ${s.uniqueMemberCount} คน) • ส่วนลงชื่อเว้นว่างไว้สำหรับเซ็นเอง`);
}

function exportMarketDeliveryExcel() {
  if (!marketDeliveryState) {
    showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
    return;
  }

  try {
    const f = getMarketDeliveryFormData();
    const s = marketDeliveryState;

    localStorage.setItem('market_notice_heading_text', f.headingText);
    localStorage.setItem('market_notice_weigh_time', f.weighTime);

    const logoBytes = (typeof window !== 'undefined' && window.RAOT_LOGO_BASE64)
      ? base64ToUint8Array(window.RAOT_LOGO_BASE64)
      : null;

    const xlsxBytes = buildMarketDeliveryXlsxBytes(f, s, logoBytes);
    const safeTitle = (s.round.title || f.deliveryDateISO || 'round').replace(/[\\/:*?"<>|\s]+/g, '_');
    const fileName = `รายงานน้ำหนักส่งมอบยาง_${safeTitle}.xlsx`;
    const blob = new Blob([xlsxBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const link = document.createElement('a');
    const objUrl = URL.createObjectURL(blob);
    link.href = objUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) {} }, 1500);

    showToast('ดาวน์โหลดรายงานน้ำหนักส่งมอบยาง (.xlsx) พร้อมโลโก้ กยท. สำเร็จ!');
  } catch (err) {
    showToast('สร้างไฟล์ Excel ไม่สำเร็จ: ' + err.message, 'error');
  }
}

function printMarketDeliveryForm() {
  if (!marketDeliveryState) return;
  const f = getMarketDeliveryFormData();
  const s = marketDeliveryState;
  const logoSrc = getCurrentGroupLogoSrc();

  localStorage.setItem('market_notice_heading_text', f.headingText);
  localStorage.setItem('market_notice_weigh_time', f.weighTime);

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    showToast('เบราว์เซอร์บล็อกป๊อปอัพ กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์', 'error');
    return;
  }

  const html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>รายงานน้ำหนักส่งมอบยาง - ${escapeHTML(s.round.title || '')}</title>
      <style>
        @page { size: A4 landscape; margin: 16mm 14mm; }
        body { font-family: 'TH Niramit AS', 'TH Sarabun New', 'Sarabun', Tahoma, sans-serif; color: #000; background: #fff; margin: 0; padding: 12px; }
        .outer-box { border: 2px solid #000; padding: 24px 22px 30px 22px; }
        .head-wrap { display: flex; align-items: center; justify-content: center; position: relative; min-height: 76px; margin-bottom: 18px; }
        .head-logo { position: absolute; left: 10px; top: 0; width: 74px; height: 75px; object-fit: contain; }
        .head-text { text-align: center; padding: 0 92px; }
        .doc-title { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
        .doc-sub { font-size: 20px; font-weight: 700; }
        table.data-grid { width: 100%; border-collapse: collapse; font-size: 17px; margin-bottom: 34px; }
        table.data-grid th, table.data-grid td { border: 1px solid #000; padding: 9px 10px; text-align: center; font-weight: 700; }
        table.data-grid th { background: #fff; }
        table.data-grid td.num { text-align: right; }
        table.data-grid tr.empty-row td { height: 28px; font-weight: 400; }
        .sign-wrap { display: flex; justify-content: flex-end; padding-right: 28px; }
        table.sign-grid { border-collapse: collapse; border: none; font-size: 17px; }
        table.sign-grid td { border: none; padding: 4px 6px; white-space: nowrap; }
      </style>
    </head>
    <body>
      <div class="outer-box">
        <div class="head-wrap">
          ${logoSrc ? `<img class="head-logo" src="${logoSrc}" alt="โลโก้ กยท.">` : ''}
          <div class="head-text">
            <div class="doc-title">${escapeHTML(f.headingText)}</div>
            <div class="doc-sub">ประมูลวันที่ ${escapeHTML(f.auctionDateThai)}</div>
          </div>
        </div>
        <table class="data-grid">
          <thead>
            <tr>
              <th>วันส่งมอบยาง</th>
              <th>น้ำหนักยาง</th>
              <th>ราคาประมูล</th>
              <th>จำนวนเงิน</th>
              <th>จำนวนสมาชิก</th>
              <th>เวลาชั่งยาง</th>
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${escapeHTML(f.deliveryDateThai)}</td>
              <td class="num">${formatNumber(s.totalWeight)}</td>
              <td class="num">${formatNumber(s.avgAuctionPrice)}</td>
              <td class="num">${formatNumber(s.totalGrossAmount)}</td>
              <td>${s.uniqueMemberCount}</td>
              <td>${escapeHTML(f.weighTime)}</td>
              <td>${escapeHTML(f.note)}</td>
            </tr>
            <tr class="empty-row">
              <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
            </tr>
          </tbody>
        </table>
        <div class="sign-wrap">
          <table class="sign-grid">
            <tr>
              <td style="text-align:right;">(ลงชื่อ)</td>
              <td style="text-align:center;">........................................</td>
              <td style="text-align:left;"></td>
            </tr>
            <tr>
              <td style="text-align:right;"></td>
              <td style="text-align:center;">( ........................................ )</td>
              <td style="text-align:left;">ประธานฯ/ตัวแทน</td>
            </tr>
          </table>
        </div>
      </div>
    </body>
    </html>
  `;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 300);
}

// ========== MEMBER WEIGHT SHEET (ใบจดน้ำหนักสมาชิก แยกครั้งที่ 1-5 ตลาดกลางเชียงราย) ==========
let memberWeightSheetState = null;

const DEFAULT_MWS_MARKET_TITLE = 'แบบบันทึกน้ำหนักสมาชิกผู้ขายยางผ่านสำนักงานตลาดกลางยางพาราจังหวัดเชียงราย';
const DEFAULT_MWS_GROUP_TITLE = 'ใบจดน้ำหนักสมาชิก กลุ่ม  เกษตรกรชาวสวนยาง กยท.ท่าสะแก';

function getChiangRaiMarketLogoSrc() {
  if (typeof window !== 'undefined' && window.CM_CHIANGRAI_LOGO_BASE64) {
    return 'data:image/png;base64,' + window.CM_CHIANGRAI_LOGO_BASE64;
  }
  return 'assets/cm-chiangrai-logo.png';
}

function colIndexToLetter(colNum) {
  let s = '';
  let n = colNum;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function splitMemberFirstLastName(fullName) {
  const clean = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { firstName: '-', lastName: '' };
  const parts = clean.split(' ');
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  // Handle Thai title prefixes typed with a space (e.g. "นาย หมู่ จันทะคุณ" -> "นายหมู่" | "จันทะคุณ")
  const thaiPrefixRe = /^(นาย|นางสาว|นาง|น\.ส\.|นส\.|ด\.ช\.|ด\.ญ\.|ดช\.|ดญ\.|คุณ|ว่าที่ร้อยตรี|ว่าที่|ร\.ต\.ต\.|ร\.ต\.ท\.|ร\.ต\.อ\.|ร\.ต\.|จ\.ส\.อ\.|จ\.ส\.ต\.|ส\.อ\.|ด\.ต\.|พ\.ต\.ต\.|พ\.ต\.ท\.|พ\.ต\.อ\.|พระ|แม่ชี)\.?$/;
  if (thaiPrefixRe.test(parts[0]) && parts.length >= 2) {
    return {
      firstName: parts[0] + parts[1],
      lastName: parts.slice(2).join(' ')
    };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' ')
  };
}

function extractRealTripWeights(t) {
  const finalWt = Math.round(Number(t.final_weight || t.net_weight || 0) * 100) / 100;
  const netWt = Math.round(Number(t.net_weight || t.final_weight || 0) * 100) / 100;
  const dedPct = Number(t.deduction_percent || 0);

  const parseArr = (raw) => {
    if (!raw) return null;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : null;
      } catch (e) {
        return null;
      }
    }
    return null;
  };

  let truckTrips = null;
  if (typeof t.truck_number === 'string' && t.truck_number.includes('__TRIPS__:')) {
    truckTrips = parseArr(t.truck_number.split('__TRIPS__:')[1]);
  }

  const candidates = [parseArr(t.trips), parseArr(t.trips_detail), truckTrips]
    .filter(arr => arr && arr.length > 0);

  // 1. Prefer candidate whose trip net weights sum directly to finalWt
  for (const cand of candidates) {
    const weights = cand.map(x => Math.round(Number(x.net_weight ?? x.net ?? x.weight ?? 0) * 100) / 100);
    const sum = Math.round(weights.reduce((acc, w) => acc + w, 0) * 100) / 100;
    if (Math.abs(sum - finalWt) <= 0.05) {
      if (sum !== finalWt && weights.length > 0) {
        weights[weights.length - 1] = Math.round((weights[weights.length - 1] + (finalWt - sum)) * 100) / 100;
      }
      return weights;
    }
  }

  // 2. If deduction_percent was applied (overnight rubber), scale trip weights proportionally so sum === finalWt
  if (dedPct > 0 && netWt > 0) {
    for (const cand of candidates) {
      const rawWeights = cand.map(x => Number(x.net_weight ?? x.net ?? x.weight ?? 0));
      const rawSum = Math.round(rawWeights.reduce((acc, w) => acc + w, 0) * 100) / 100;
      if (Math.abs(rawSum - netWt) <= 0.05) {
        const factor = finalWt / rawSum;
        const scaled = rawWeights.map(w => Math.round(w * factor * 100) / 100);
        const scaledSum = Math.round(scaled.reduce((acc, w) => acc + w, 0) * 100) / 100;
        if (scaledSum !== finalWt && scaled.length > 0) {
          scaled[scaled.length - 1] = Math.round((scaled[scaled.length - 1] + (finalWt - scaledSum)) * 100) / 100;
        }
        return scaled;
      }
    }
  }

  // 3. Fallback: single entry equal to bill's finalWt
  return [finalWt];
}

function buildMemberWeightRowsFromTxs(transactions, splitMode = 'trip') {
  const sortedTxs = [...(transactions || [])].sort((a, b) => {
    const seqA = (a.sequence_no !== undefined && a.sequence_no !== null && !isNaN(Number(a.sequence_no)) && Number(a.sequence_no) > 0) ? Number(a.sequence_no) : null;
    const seqB = (b.sequence_no !== undefined && b.sequence_no !== null && !isNaN(Number(b.sequence_no)) && Number(b.sequence_no) > 0) ? Number(b.sequence_no) : null;
    if (seqA !== null && seqB !== null) return seqA - seqB;
    if (seqA !== null) return -1;
    if (seqB !== null) return 1;
    const timeA = new Date(a.date || a.created_at || 0).getTime();
    const timeB = new Date(b.date || b.created_at || 0).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  const memberOrder = [];
  const memberMap = {};

  sortedTxs.forEach(t => {
    const key = String(t.member_code || t.member_name || '').trim() || `TX_${t.id}`;
    const billWt = Math.round(Number(t.final_weight || t.net_weight || 0) * 100) / 100;
    const entryWeights = (splitMode === 'bill') ? [billWt] : extractRealTripWeights(t);

    if (!memberMap[key]) {
      const { firstName, lastName } = splitMemberFirstLastName(t.member_name);
      memberMap[key] = {
        code: t.member_code || '',
        fullName: t.member_name || '-',
        firstName,
        lastName,
        bills: [],
        totalWeight: 0,
        note: ''
      };
      memberOrder.push(memberMap[key]);
    }
    entryWeights.forEach(w => memberMap[key].bills.push(w));
    memberMap[key].totalWeight = Math.round((memberMap[key].totalWeight + billWt) * 100) / 100;
  });

  let maxBills = 5;
  let grandTotalWeight = 0;
  let totalWeighCount = 0;
  memberOrder.forEach(m => {
    if (m.bills.length > maxBills) maxBills = m.bills.length;
    grandTotalWeight += m.totalWeight;
    totalWeighCount += m.bills.length;
  });
  grandTotalWeight = Math.round(grandTotalWeight * 100) / 100;

  return {
    rows: memberOrder,
    maxBills,
    grandTotalWeight,
    billCount: sortedTxs.length,
    totalWeighCount,
    splitMode,
    sortedTxs
  };
}

async function openMemberWeightSheetModal(roundId = null) {
  showLoading();
  try {
    if (typeof window.loadScriptOnce === 'function') {
      try { await window.loadScriptOnce('js/cm-chiangrai-logo.js?v=1.3.33e', () => typeof window.CM_CHIANGRAI_LOGO_BASE64 !== 'undefined'); } catch (e) {}
    }
    let round = currentReportRound;
    let transactions = currentReportTxList;

    if (roundId && (!round || String(round.id) !== String(roundId))) {
      round = null;
      transactions = [];
      if (isDesktopApp()) {
        const r = await window.desktopDB.query(
          'SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?',
          [roundId, String(roundId)]
        );
        if (r && r.length > 0) round = r[0];
        if (!round && sb && !isAppOffline()) {
          try {
            const { data: cloudR } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
            if (cloudR) round = cloudR;
          } catch (e) {}
        }
        transactions = await window.desktopDB.query(
          "SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != '') ORDER BY sequence_no ASC, id ASC",
          [String(roundId), String(round?.supabase_id || roundId), String(roundId), roundId]
        ) || [];
        if ((!transactions || transactions.length === 0) && sb && !isAppOffline() && round) {
          try {
            const targetRId = round.supabase_id || round.id;
            const { data: txList } = await fetchAllSupabaseRows(() =>
              sb.from('transactions').select('*').eq('round_id', targetRId).order('created_at', { ascending: true })
            );
            if (txList && txList.length > 0) transactions = txList;
          } catch (e) {}
        }
      } else if (sb && !isAppOffline()) {
        const { data: rData } = await sb.from('purchase_rounds').select('*').eq('id', roundId).maybeSingle();
        round = rData;
        const { data: txList } = await fetchAllSupabaseRows(() =>
          sb.from('transactions').select('*').eq('round_id', roundId).order('created_at', { ascending: true })
        );
        transactions = txList || [];
      }
    }

    if (!round) {
      showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
      hideLoading();
      return;
    }

    const savedSplitMode = localStorage.getItem('mws_split_mode') || 'trip';
    const rawTxs = transactions || [];
    const built = buildMemberWeightRowsFromTxs(rawTxs, savedSplitMode);
    const baseDeliveryISO = toLocalISODate(built.sortedTxs.length > 0 ? (built.sortedTxs[0].date || round.start_date) : round.start_date);
    const aucDt = new Date(baseDeliveryISO + 'T00:00:00');
    aucDt.setDate(aucDt.getDate() - 1);
    const baseAuctionISO = toLocalISODate(aucDt);

    memberWeightSheetState = {
      round,
      rawTxs,
      rows: built.rows,
      maxBills: built.maxBills,
      grandTotalWeight: built.grandTotalWeight,
      billCount: built.billCount,
      totalWeighCount: built.totalWeighCount,
      splitMode: savedSplitMode
    };

    const savedMarketTitle = localStorage.getItem('mws_market_title') || DEFAULT_MWS_MARKET_TITLE;
    const savedGroupTitle = localStorage.getItem('mws_group_title') || DEFAULT_MWS_GROUP_TITLE;

    const roundTitleEl = document.getElementById('mws-round-title');
    if (roundTitleEl) roundTitleEl.textContent = round.title || '-';
    const marketInput = document.getElementById('mws-market-title');
    if (marketInput) marketInput.value = savedMarketTitle;
    const groupInput = document.getElementById('mws-group-title');
    if (groupInput) groupInput.value = savedGroupTitle;
    const deliveryInput = document.getElementById('mws-delivery-date');
    if (deliveryInput) deliveryInput.value = baseDeliveryISO;
    const auctionInput = document.getElementById('mws-auction-date');
    if (auctionInput) auctionInput.value = baseAuctionISO;
    const splitSelect = document.getElementById('mws-split-mode');
    if (splitSelect) splitSelect.value = savedSplitMode;

    const logoImg = document.getElementById('mws-preview-logo');
    if (logoImg) logoImg.src = getChiangRaiMarketLogoSrc();

    updateMemberWeightSheetPreview();
    document.getElementById('member-weight-sheet-modal').classList.add('show');
  } catch (err) {
    showToast('เปิดใบจดน้ำหนักสมาชิกไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

function closeMemberWeightSheetModal() {
  const modal = document.getElementById('member-weight-sheet-modal');
  if (modal) modal.classList.remove('show');
}

function onMemberSheetDeliveryDateChange() {
  const delInput = document.getElementById('mws-delivery-date');
  const aucInput = document.getElementById('mws-auction-date');
  if (delInput && delInput.value && aucInput) {
    const dt = new Date(delInput.value + 'T00:00:00');
    if (!isNaN(dt.getTime())) {
      dt.setDate(dt.getDate() - 1);
      aucInput.value = toLocalISODate(dt);
    }
  }
  updateMemberWeightSheetPreview();
}

function onMemberSheetSplitModeChange() {
  if (!memberWeightSheetState) return;
  const splitMode = document.getElementById('mws-split-mode')?.value || 'trip';
  localStorage.setItem('mws_split_mode', splitMode);
  const built = buildMemberWeightRowsFromTxs(memberWeightSheetState.rawTxs || [], splitMode);
  memberWeightSheetState.rows = built.rows;
  memberWeightSheetState.maxBills = built.maxBills;
  memberWeightSheetState.grandTotalWeight = built.grandTotalWeight;
  memberWeightSheetState.billCount = built.billCount;
  memberWeightSheetState.totalWeighCount = built.totalWeighCount;
  memberWeightSheetState.splitMode = splitMode;
  updateMemberWeightSheetPreview();
}

function getMemberWeightSheetFormData() {
  const marketTitle = (document.getElementById('mws-market-title')?.value || '').trim() || DEFAULT_MWS_MARKET_TITLE;
  const groupTitle = (document.getElementById('mws-group-title')?.value || '').trim() || DEFAULT_MWS_GROUP_TITLE;
  const auctionDateISO = document.getElementById('mws-auction-date')?.value || '';
  const deliveryDateISO = document.getElementById('mws-delivery-date')?.value || '';
  return {
    marketTitle,
    groupTitle,
    auctionDateISO,
    auctionDateThai: formatThaiSlashDate(auctionDateISO),
    deliveryDateISO,
    deliveryDateThai: formatThaiSlashDate(deliveryDateISO)
  };
}

function updateMemberWeightSheetPreview() {
  if (!memberWeightSheetState) return;
  const f = getMemberWeightSheetFormData();
  const s = memberWeightSheetState;

  const setEl = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setEl('mws-preview-line1', f.marketTitle);
  setEl('mws-preview-line2', f.groupTitle);
  setEl('mws-preview-auction', `ประมูลวันที่  ${f.auctionDateThai}`);
  setEl('mws-preview-delivery', `วันส่งมอบวันที่  ${f.deliveryDateThai}`);
  const modeLabel = s.splitMode === 'bill' ? 'แยกตามบิล' : 'แยกตามเที่ยวชั่งจริง';
  setEl('mws-preview-meta', `โหมด: ${modeLabel} • สมาชิกทั้งหมด ${s.rows.length} คน (${s.billCount} บิล / ${s.totalWeighCount || s.billCount} เที่ยว • ${s.maxBills} ช่องชั่ง • น้ำหนักรวม ${formatNumber(s.grandTotalWeight)} กก.)`);

  const wrap = document.getElementById('mws-preview-table-wrap');
  if (!wrap) return;

  let billHeadCols = '';
  for (let i = 1; i <= s.maxBills; i++) {
    billHeadCols += `<th style="border:1px solid #000; padding:5px 6px; min-width:68px;">ครั้งที่ ${i}</th>`;
  }

  const rowsHtml = s.rows.length === 0
    ? `<tr><td colspan="${s.maxBills + 5}" style="border:1px solid #000; padding:16px; text-align:center; color:#64748b;">ไม่มีรายการในรอบนี้</td></tr>`
    : s.rows.map((m, idx) => {
        let billCells = '';
        for (let i = 0; i < s.maxBills; i++) {
          const val = m.bills[i];
          billCells += `<td style="border:1px solid #000; padding:4px 6px; text-align:right;">${val !== undefined ? formatNumber(val) : ''}</td>`;
        }
        return `
          <tr>
            <td style="border:1px solid #000; padding:4px 6px; text-align:center;">${idx + 1}</td>
            <td style="border:1px solid #000; padding:4px 6px; text-align:left; white-space:nowrap;">${escapeHTML(m.firstName)}</td>
            <td style="border:1px solid #000; padding:4px 6px; text-align:left; white-space:nowrap;">${escapeHTML(m.lastName)}</td>
            ${billCells}
            <td style="border:1px solid #000; padding:4px 6px; text-align:right; font-weight:700;">${formatNumber(m.totalWeight)}</td>
            <td style="border:1px solid #000; padding:4px 6px;"></td>
          </tr>
        `;
      }).join('');

  wrap.innerHTML = `
    <table style="width:100%; border-collapse:collapse; font-size:0.86rem; color:#000;">
      <thead>
        <tr>
          <th rowspan="2" style="border:1px solid #000; padding:6px; width:48px;">ลำดับ</th>
          <th rowspan="2" colspan="2" style="border:1px solid #000; padding:6px;">ชื่อ - สกุล</th>
          <th colspan="${s.maxBills}" style="border:1px solid #000; padding:5px;">ชั่งน้ำหนัก</th>
          <th rowspan="2" style="border:1px solid #000; padding:6px; min-width:95px;">น้ำหนักรวม<br>(ก.ก)</th>
          <th rowspan="2" style="border:1px solid #000; padding:6px; min-width:75px;">หมายเหตุ</th>
        </tr>
        <tr>
          ${billHeadCols}
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr style="background:#f8fafc; font-weight:700;">
          <td colspan="3" style="border:1px solid #000; padding:6px; text-align:center;">รวม</td>
          ${'<td style="border:1px solid #000;"></td>'.repeat(s.maxBills)}
          <td style="border:1px solid #000; padding:6px; text-align:right;">${formatNumber(s.grandTotalWeight)}</td>
          <td style="border:1px solid #000;"></td>
        </tr>
      </tbody>
    </table>
  `;
}

function buildMemberWeightSheetXlsxBytes(f, s, logoPngBytes) {
  const hasLogo = logoPngBytes && logoPngBytes.length > 0;
  const maxBills = Math.max(5, s.maxBills || 5);
  const firstBillColIdx = 4; // D
  const lastBillColIdx = firstBillColIdx + maxBills - 1; // H when 5 bills
  const totalColIdx = lastBillColIdx + 1; // I when 5 bills
  const noteColIdx = totalColIdx + 1; // J when 5 bills

  const firstBillCol = colIndexToLetter(firstBillColIdx);
  const lastBillCol = colIndexToLetter(lastBillColIdx);
  const totalCol = colIndexToLetter(totalColIdx);
  const noteCol = colIndexToLetter(noteColIdx);

  const inlineStrCell = (ref, styleId, text) =>
    `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlStr(text)}</t></is></c>`;
  const numCell = (ref, styleId, val, formula = null) =>
    formula
      ? `<c r="${ref}" s="${styleId}"><f>${escapeXmlStr(formula)}</f><v>${val}</v></c>`
      : `<c r="${ref}" s="${styleId}"><v>${val}</v></c>`;
  const emptyCell = (ref, styleId) => `<c r="${ref}" s="${styleId}"/>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="15"/><color rgb="FF000000"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="15"/><color rgb="FF000000"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FF000000"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="17"/><color rgb="FF000000"/><name val="TH Sarabun New"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="10">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="3" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="49" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="4" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="4" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  // Column widths
  let colsXml = `
    <col min="1" max="1" width="8" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="18" customWidth="1"/>`;
  for (let i = 0; i < maxBills; i++) {
    const cNum = firstBillColIdx + i;
    colsXml += `\n    <col min="${cNum}" max="${cNum}" width="13" customWidth="1"/>`;
  }
  colsXml += `
    <col min="${totalColIdx}" max="${totalColIdx}" width="16" customWidth="1"/>
    <col min="${noteColIdx}" max="${noteColIdx}" width="14" customWidth="1"/>`;

  // Header Row 5 & Row 6
  let row5Cells = `${inlineStrCell('A5', 3, 'ลำดับ')}${inlineStrCell('B5', 3, 'ชื่อ - สกุล')}${emptyCell('C5', 3)}${inlineStrCell(`${firstBillCol}5`, 3, 'ชั่งน้ำหนัก')}`;
  for (let i = 1; i < maxBills; i++) {
    row5Cells += emptyCell(`${colIndexToLetter(firstBillColIdx + i)}5`, 3);
  }
  row5Cells += `${inlineStrCell(`${totalCol}5`, 3, 'น้ำหนักรวม\n(ก.ก)')}${inlineStrCell(`${noteCol}5`, 3, 'หมายเหตุ')}`;

  let row6Cells = `${emptyCell('A6', 3)}${emptyCell('B6', 3)}${emptyCell('C6', 3)}`;
  for (let i = 0; i < maxBills; i++) {
    row6Cells += inlineStrCell(`${colIndexToLetter(firstBillColIdx + i)}6`, 3, `ครั้งที่ ${i + 1}`);
  }
  row6Cells += `${emptyCell(`${totalCol}6`, 3)}${emptyCell(`${noteCol}6`, 3)}`;

  // Data Rows (starting Row 7)
  let dataRowsXml = '';
  const startDataRow = 7;
  s.rows.forEach((m, idx) => {
    const r = startDataRow + idx;
    let cells = `${numCell(`A${r}`, 4, idx + 1)}${inlineStrCell(`B${r}`, 5, m.firstName)}${inlineStrCell(`C${r}`, 5, m.lastName)}`;
    for (let i = 0; i < maxBills; i++) {
      const colL = colIndexToLetter(firstBillColIdx + i);
      const val = m.bills[i];
      cells += (val !== undefined) ? numCell(`${colL}${r}`, 6, val.toFixed(2)) : emptyCell(`${colL}${r}`, 9);
    }
    cells += numCell(`${totalCol}${r}`, 7, m.totalWeight.toFixed(2), `SUM(${firstBillCol}${r}:${lastBillCol}${r})`);
    cells += inlineStrCell(`${noteCol}${r}`, 5, m.note || '');
    dataRowsXml += `\n    <row r="${r}" ht="25" customHeight="1">${cells}</row>`;
  });

  // Grand Total Row
  const lastDataRow = startDataRow + s.rows.length - 1;
  const totalRow = Math.max(startDataRow, lastDataRow + 1);
  let totalRowCells = `${inlineStrCell(`A${totalRow}`, 8, 'รวม')}${emptyCell(`B${totalRow}`, 8)}${emptyCell(`C${totalRow}`, 8)}`;
  for (let i = 0; i < maxBills; i++) {
    totalRowCells += emptyCell(`${colIndexToLetter(firstBillColIdx + i)}${totalRow}`, 9);
  }
  const totalFormula = s.rows.length > 0 ? `SUM(${totalCol}${startDataRow}:${totalCol}${lastDataRow})` : null;
  totalRowCells += numCell(`${totalCol}${totalRow}`, 7, s.grandTotalWeight.toFixed(2), totalFormula);
  totalRowCells += emptyCell(`${noteCol}${totalRow}`, 9);

  const merges = [
    `C1:${noteCol}1`,
    `C2:${noteCol}2`,
    `C3:${noteCol}3`,
    `C4:${noteCol}4`,
    'A5:A6',
    'B5:C6',
    `${firstBillCol}5:${lastBillCol}5`,
    `${totalCol}5:${totalCol}6`,
    `${noteCol}5:${noteCol}6`,
    `A${totalRow}:C${totalRow}`
  ];

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  <cols>${colsXml}
  </cols>
  <sheetData>
    <row r="1" ht="28" customHeight="1">${inlineStrCell('C1', 1, f.marketTitle)}</row>
    <row r="2" ht="26" customHeight="1">${inlineStrCell('C2', 2, f.groupTitle)}</row>
    <row r="3" ht="24" customHeight="1">${inlineStrCell('C3', 2, 'ประมูลวันที่  ' + f.auctionDateThai)}</row>
    <row r="4" ht="26" customHeight="1">${inlineStrCell('C4', 2, 'วันส่งมอบวันที่  ' + f.deliveryDateThai)}</row>
    <row r="5" ht="34" customHeight="1">${row5Cells}</row>
    <row r="6" ht="28" customHeight="1">${row6Cells}</row>${dataRowsXml}
    <row r="${totalRow}" ht="28" customHeight="1">${totalRowCells}</row>
  </sheetData>
  <mergeCells count="${merges.length}">
    ${merges.map(ref => `<mergeCell ref="${ref}"/>`).join('\n    ')}
  </mergeCells>
  <pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
  ${hasLogo ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${hasLogo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="ใบจดน้ำหนักสมาชิก" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
  ];

  if (hasLogo) {
    const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

    // Portrait oval logo 128x224 -> cx=627017 (~66px), cy=1097280 (~115px), anchored cleanly in Col B Rows 1-4
    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>1</xdr:col>
      <xdr:colOff>228600</xdr:colOff>
      <xdr:row>0</xdr:row>
      <xdr:rowOff>45720</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="627017" cy="1097280"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="2" name="Chiang Rai Market Logo"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="rId1"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="627017" cy="1097280"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>
</xdr:wsDr>`;

    const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;

    entries.push(
      { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: sheetRelsXml },
      { name: 'xl/drawings/drawing1.xml', data: drawingXml },
      { name: 'xl/drawings/_rels/drawing1.xml.rels', data: drawingRelsXml },
      { name: 'xl/media/image1.png', data: logoPngBytes }
    );
  }

  return createZipStore(entries);
}

function exportMemberWeightSheetExcel() {
  if (!memberWeightSheetState) {
    showToast('ไม่พบข้อมูลรอบส่งมอบยาง', 'error');
    return;
  }

  try {
    const f = getMemberWeightSheetFormData();
    const s = memberWeightSheetState;

    localStorage.setItem('mws_market_title', f.marketTitle);
    localStorage.setItem('mws_group_title', f.groupTitle);

    const logoBytes = (typeof window !== 'undefined' && window.CM_CHIANGRAI_LOGO_BASE64)
      ? base64ToUint8Array(window.CM_CHIANGRAI_LOGO_BASE64)
      : null;

    const xlsxBytes = buildMemberWeightSheetXlsxBytes(f, s, logoBytes);
    const safeTitle = (s.round.title || f.deliveryDateISO || 'round').replace(/[\\/:*?"<>|\s]+/g, '_');
    const fileName = `ใบจดน้ำหนักสมาชิก_${safeTitle}.xlsx`;
    const blob = new Blob([xlsxBytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const link = document.createElement('a');
    const objUrl = URL.createObjectURL(blob);
    link.href = objUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) {} }, 1500);

    showToast('ดาวน์โหลดใบจดน้ำหนักสมาชิก (.xlsx) พร้อมโลโก้สำเร็จ!');
  } catch (err) {
    showToast('สร้างไฟล์ Excel ไม่สำเร็จ: ' + err.message, 'error');
  }
}

function printMemberWeightSheet() {
  if (!memberWeightSheetState) return;
  const f = getMemberWeightSheetFormData();
  const s = memberWeightSheetState;
  const logoSrc = getChiangRaiMarketLogoSrc();

  localStorage.setItem('mws_market_title', f.marketTitle);
  localStorage.setItem('mws_group_title', f.groupTitle);

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    showToast('เบราว์เซอร์บล็อกป๊อปอัพ กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์', 'error');
    return;
  }

  let billHeadCols = '';
  for (let i = 1; i <= s.maxBills; i++) {
    billHeadCols += `<th>ครั้งที่ ${i}</th>`;
  }

  const rowsHtml = s.rows.map((m, idx) => {
    let billCells = '';
    for (let i = 0; i < s.maxBills; i++) {
      const val = m.bills[i];
      billCells += `<td class="num">${val !== undefined ? formatNumber(val) : ''}</td>`;
    }
    return `
      <tr>
        <td class="center">${idx + 1}</td>
        <td class="left">${escapeHTML(m.firstName)}</td>
        <td class="left">${escapeHTML(m.lastName)}</td>
        ${billCells}
        <td class="num bold">${formatNumber(m.totalWeight)}</td>
        <td></td>
      </tr>
    `;
  }).join('');

  const html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>ใบจดน้ำหนักสมาชิก - ${escapeHTML(s.round.title || '')}</title>
      <style>
        @page { size: A4 portrait; margin: 10mm 8mm; }
        body { font-family: 'TH Sarabun New', 'Sarabun', Tahoma, sans-serif; color: #000; background: #fff; margin: 0; padding: 0; font-size: 13px; }
        .head-wrap { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
        .head-logo { width: 58px; height: 102px; object-fit: contain; flex-shrink: 0; }
        .head-text { flex: 1; text-align: center; line-height: 1.4; }
        .head-text .l1 { font-size: 16px; font-weight: 700; }
        .head-text .l2 { font-size: 15px; font-weight: 700; }
        .head-text .l3 { font-size: 14px; font-weight: 700; }
        table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        th, td { border: 1px solid #000; padding: 3px 5px; }
        th { text-align: center; font-weight: 700; background: #fff; }
        td.center { text-align: center; }
        td.left { text-align: left; }
        td.num { text-align: right; }
        td.bold { font-weight: 700; }
        tr.total-row td { font-weight: 700; background: #f8fafc; }
      </style>
    </head>
    <body>
      <div class="head-wrap">
        ${logoSrc ? `<img class="head-logo" src="${logoSrc}" alt="โลโก้">` : ''}
        <div class="head-text">
          <div class="l1">${escapeHTML(f.marketTitle)}</div>
          <div class="l2">${escapeHTML(f.groupTitle)}</div>
          <div class="l3">ประมูลวันที่  ${escapeHTML(f.auctionDateThai)}</div>
          <div class="l3">วันส่งมอบวันที่  ${escapeHTML(f.deliveryDateThai)}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th rowspan="2" style="width:36px;">ลำดับ</th>
            <th rowspan="2" colspan="2">ชื่อ - สกุล</th>
            <th colspan="${s.maxBills}">ชั่งน้ำหนัก</th>
            <th rowspan="2" style="width:82px;">น้ำหนักรวม<br>(ก.ก)</th>
            <th rowspan="2" style="width:65px;">หมายเหตุ</th>
          </tr>
          <tr>${billHeadCols}</tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="3" class="center">รวม</td>
            ${'<td></td>'.repeat(s.maxBills)}
            <td class="num">${formatNumber(s.grandTotalWeight)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
    </body>
    </html>
  `;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 300);
}

  // Export functions to window
  window.loadCurrentRound = loadCurrentRound;
  window.updateRoundBanner = updateRoundBanner;
  window.openStartRoundModal = openStartRoundModal;
  window.closeStartRoundModal = closeStartRoundModal;
  window.saveStartNewRound = saveStartNewRound;
  window.confirmCloseRound = confirmCloseRound;
  window.closeRound = closeRound;
  window.renderRounds = renderRounds;
  window.showRoundReport = showRoundReport;
  window.switchRoundReportView = switchRoundReportView;
  window.renderRoundReportContent = renderRoundReportContent;
  window.closeRoundReportModal = closeRoundReportModal;
  window.exportRoundToExcel = exportRoundToExcel;
  window.printRoundReport = printRoundReport;
  window.openMarketDeliveryModal = openMarketDeliveryModal;
  window.closeMarketDeliveryModal = closeMarketDeliveryModal;
  window.onMarketDeliveryDateChange = onMarketDeliveryDateChange;
  window.updateMarketDeliveryPreview = updateMarketDeliveryPreview;
  window.exportMarketDeliveryExcel = exportMarketDeliveryExcel;
  window.printMarketDeliveryForm = printMarketDeliveryForm;
  window.openMemberWeightSheetModal = openMemberWeightSheetModal;
  window.closeMemberWeightSheetModal = closeMemberWeightSheetModal;
  window.onMemberSheetDeliveryDateChange = onMemberSheetDeliveryDateChange;
  window.onMemberSheetSplitModeChange = onMemberSheetSplitModeChange;
  window.updateMemberWeightSheetPreview = updateMemberWeightSheetPreview;
  window.exportMemberWeightSheetExcel = exportMemberWeightSheetExcel;
  window.printMemberWeightSheet = printMemberWeightSheet;
  window.confirmDeleteRound = confirmDeleteRound;
  window.deleteRound = deleteRound;
  window.saveOfflineRound = saveOfflineRound;

})(window);
