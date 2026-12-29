/**
 * js/history.js - Transaction History, Batch Operations, Truck Weights & Quick Assign
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * Version: 2.0 (Phase 3 Part 1 Refactoring)
 */

(function (window) {
  'use strict';

  // State Variables
  window.historyCurrentPage = window.historyCurrentPage || 1;
  window.HISTORY_PAGE_SIZE = window.HISTORY_PAGE_SIZE || 100;
  window.historyShowAll = window.historyShowAll || false;
  window.currentHistoryDisplayList = window.currentHistoryDisplayList || [];
  window.currentFilteredHistory = window.currentFilteredHistory || [];
  window.currentTruckWeightsRoundId = window.currentTruckWeightsRoundId || null;
  window.historyFilterOnlyUnassigned = window.historyFilterOnlyUnassigned || false;
  window.quickAssignTargetTxId = window.quickAssignTargetTxId || null;

// ========== HISTORY PAGINATION & EXPAND CONTROLS ==========
// State synced directly on window.* (declared above) so cross-module readers like buildReceiptCopyHTML see live data.

function renderHistoryRows() {
  const tbody = document.getElementById('history-table-body');
  const emptyState = document.getElementById('history-empty');
  if (!tbody) return;

  // Reset select all checkbox
  const selectAllCb = document.getElementById('history-select-all');
  if (selectAllCb) selectAllCb.checked = false;
  if (typeof updateHistoryBatchDeleteUI === 'function') updateHistoryBatchDeleteUI();

  const displayList = currentHistoryDisplayList || [];
  const totalCount = displayList.length;
  const mobileCardsEl = document.getElementById('history-mobile-cards');

  if (totalCount === 0) {
    tbody.innerHTML = '';
    if (mobileCardsEl) mobileCardsEl.innerHTML = '';
    if (emptyState) emptyState.style.display = 'block';
    if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'none';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';
  if (tbody.closest('.table-container')) tbody.closest('.table-container').style.display = 'block';

  const totalPages = Math.ceil(totalCount / HISTORY_PAGE_SIZE) || 1;
  if (historyCurrentPage > totalPages) historyCurrentPage = 1;

  let paginatedList = [];
  let startItem = 1;
  let endItem = totalCount;

  if (historyShowAll) {
    paginatedList = displayList;
    startItem = 1;
    endItem = totalCount;
  } else {
    const startIndex = (historyCurrentPage - 1) * HISTORY_PAGE_SIZE;
    paginatedList = displayList.slice(startIndex, startIndex + HISTORY_PAGE_SIZE);
    startItem = startIndex + 1;
    endItem = Math.min(startIndex + HISTORY_PAGE_SIZE, totalCount);
  }

  const isMobileViewport = window.innerWidth <= 768;
  window._lastHistoryRenderIsMobile = isMobileViewport;

  if (!isMobileViewport) {
  let rowsHtml = paginatedList.map(t => {
    const isSynced = isDesktopApp() ? (t.synced === 1) : Boolean(t.id);
    const statusBadge = isSynced
      ? `<span class="badge" style="background:rgba(34, 197, 94, 0.15); color:#4ade80; border:1px solid rgba(34, 197, 94, 0.3); font-size:0.75rem; padding:3px 8px; font-weight:500; display:inline-flex; align-items:center; gap:5px; border-radius:12px;"><span style="width:6px; height:6px; border-radius:50%; background:#22c55e; display:inline-block;"></span>ซิงค์แล้ว</span>`
      : `<span class="badge" style="background:rgba(245, 158, 11, 0.15); color:#fbbf24; border:1px solid rgba(245, 158, 11, 0.3); font-size:0.75rem; padding:3px 8px; font-weight:500; display:inline-flex; align-items:center; gap:5px; border-radius:12px;"><span style="width:6px; height:6px; border-radius:50%; background:#f59e0b; display:inline-block;"></span>รอซิงค์</span>`;

    const createdBy = t.created_by_display_name || t.created_by_name || 'ผู้ดูแลระบบ';
    const rawConfirmed = (t.confirmed_by_display_name || '').trim();
    const isEdited = rawConfirmed && rawConfirmed.includes('(');
    const authorHtml = isEdited
      ? `<div style="display:inline-flex; flex-direction:column; align-items:flex-start; gap:3px;">
           <span class="badge badge-gray" style="font-size:0.8rem;">${createdBy}</span>
           <span style="font-size:0.72rem; color:#d97706; font-weight:500; display:inline-flex; align-items:center; gap:2px; background:rgba(245,158,11,0.12); padding:2px 6px; border-radius:4px; border:1px solid rgba(245,158,11,0.25);" title="แก้ไขโดย: ${rawConfirmed}">
             ${rawConfirmed}
           </span>
         </div>`
      : `<span class="badge badge-gray" style="font-size:0.8rem;">${createdBy}</span>`;

    const rawTruck = (t.truck_number || '').trim();
    const cleanTruck = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;
    const isUnassignedTruck = !cleanTruck || cleanTruck === '-- ไม่ระบุ --' || cleanTruck === 'NEW';

    const truckBadge = isUnassignedTruck
      ? `<span class="badge-no-truck" style="margin-left:6px; cursor:pointer;" onclick="openQuickAssignTruckModal('${t.id}')" title="คลิกเพื่อระบุรถพ่วง"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg> ยังไม่ระบุรถ (คลิกเลือกรถ) <svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg></span>`
      : `<span class="badge" style="background:rgba(16,185,129,0.12); color:#34d399; border:1px solid rgba(16,185,129,0.25); font-size:0.75rem; padding:2px 6px; border-radius:8px; margin-left:6px; cursor:pointer;" onclick="openQuickAssignTruckModal('${t.id}')" title="คลิกเพื่อเปลี่ยนรถพ่วง"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ${escapeHTML(cleanTruck)}</span>`;

    return `
    <tr class="${isUnassignedTruck ? 'row-no-truck' : ''}">
      <td style="text-align:center;">
        <input type="checkbox" class="history-row-cb" value="${t.id}" onchange="updateHistoryBatchDeleteUI()">
      </td>
      <td>${formatDateTime(t.date)}</td>
      <td><span class="badge badge-green">${t.member_code}</span></td>
      <td>
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:4px;">
          <strong>${escapeHTML(t.member_name)}</strong>
          ${truckBadge}
        </div>
      </td>
      <td>${getRubberTypeBadge(t.rubber_type)}</td>
      <td>${t.trip_count || 1}</td>
      <td>${formatNumber(t.net_weight)} กก.</td>
      <td style="font-weight:600;color:var(--text-accent);">${formatNumber(t.final_weight || t.net_weight)} กก.</td>
      <td>${formatNumber(t.price_per_kg)}</td>
      <td style="font-weight:600;color:var(--gold);">${formatNumber(t.total_price)} ฿</td>
      <td>${authorHtml}</td>
      <td style="text-align:center;">${statusBadge}</td>
      <td style="text-align:right; white-space:nowrap;">
        <div class="row-actions-inline">
          <button type="button" class="btn btn-secondary btn-sm btn-receipt-quick" onclick="showReceiptFromHistory('${t.id}')" title="ดู / พิมพ์ใบเสร็จ">
            ${window.uiIcon('receipt', 'lucide-sm')} <span>ใบเสร็จ</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm btn-kebab-trigger" onclick="openHistoryRowMenu(event, '${t.id}')" title="ตัวเลือกเพิ่มเติม" aria-label="ตัวเลือกเพิ่มเติม">
            ${window.uiIcon('more', 'lucide-sm')}
          </button>
        </div>
      </td>
    </tr>
  `;
  }).join('');

  // แถบควบคุม Pagination และปุ่มแสดงทั้งหมด ท้ายตาราง
  if (totalCount > HISTORY_PAGE_SIZE) {
    let pageButtonsHtml = '';
    for (let p = 1; p <= totalPages; p++) {
      const isCurrent = !historyShowAll && p === historyCurrentPage;
      pageButtonsHtml += `
        <button type="button" class="btn btn-sm ${isCurrent ? 'btn-primary' : 'btn-secondary'}" 
                onclick="setHistoryPage(${p})" 
                style="min-width:36px; padding:3px 8px; font-weight:${isCurrent ? '700' : 'normal'};">
          ${p}
        </button>
      `;
    }

    rowsHtml += `
      <tr>
        <td colspan="13" style="text-align:center; padding:14px 18px; background:rgba(59, 130, 246, 0.08); border-top:1px solid var(--border);">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <div style="color:var(--text-accent, #60a5fa); font-size:0.88rem; font-weight:500;">
              ${window.uiIcon('info', 'lucide-sm')} แสดงรายการที่ <strong>${startItem} - ${endItem}</strong> จากทั้งหมด <strong>${totalCount}</strong> รายการ
            </div>
            <div style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" 
                      onclick="setHistoryPage(${Math.max(1, historyCurrentPage - 1)})" 
                      ${historyCurrentPage === 1 || historyShowAll ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>
                ${window.uiIcon('chevronLeft', 'lucide-sm')} ก่อนหน้า
              </button>
              ${pageButtonsHtml}
              <button type="button" class="btn btn-secondary btn-sm" 
                      onclick="setHistoryPage(${Math.min(totalPages, historyCurrentPage + 1)})" 
                      ${historyCurrentPage === totalPages || historyShowAll ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}>
                ถัดไป ${window.uiIcon('chevronRight', 'lucide-sm')}
              </button>
              <button type="button" class="btn ${historyShowAll ? 'btn-warning' : 'btn-primary'} btn-sm" 
                      onclick="toggleHistoryShowAll()" 
                      style="margin-left:8px; font-weight:600; cursor:pointer;">
                ${historyShowAll ? 'ย่อแสดงหน้าละ 100' : `แสดงทั้งหมด (${totalCount} รายการ)`}
              </button>
            </div>
          </div>
        </td>
      </tr>
    `;
  }

  tbody.innerHTML = rowsHtml;
  if (mobileCardsEl) mobileCardsEl.innerHTML = '';
  } else if (mobileCardsEl) {
    tbody.innerHTML = '';
    // Clean Ledger Mobile Cards (built ONLY when viewport <= 768px — cuts DOM work in half!)
    let cardsHtml = paginatedList.map(t => {
      const isSynced = isDesktopApp() ? (t.synced === 1) : Boolean(t.id);
      const rawTruck = (t.truck_number || '').trim();
      const cleanTruck = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;
      const isUnassignedTruck = !cleanTruck || cleanTruck === '-- ไม่ระบุ --' || cleanTruck === 'NEW';
      const statusChip = isSynced
        ? `<span class="m-chip m-chip-green">ซิงค์แล้ว</span>`
        : `<span class="m-chip m-chip-amber">รอซิงค์</span>`;
      const truckChip = isUnassignedTruck
        ? `<button type="button" class="m-chip m-chip-amber" onclick="openQuickAssignTruckModal('${t.id}')">ยังไม่ระบุรถ</button>`
        : `<button type="button" class="m-chip m-chip-green" onclick="openQuickAssignTruckModal('${t.id}')">${escapeHTML(cleanTruck)}</button>`;
      const netWt = formatNumber(t.final_weight || t.net_weight);
      const priceStr = formatNumber(t.total_price);
      const rateStr = formatNumber(t.price_per_kg);
      const safeId = String(t.id || '').replace(/'/g, "\\'");

      return `
        <article class="m-ledger-card ${isUnassignedTruck ? 'm-card-unassigned' : ''}">
          <div class="m-card-top">
            <div class="m-card-member">
              <span class="badge badge-green m-code-pill">${escapeHTML(t.member_code || '-')}</span>
              <strong class="m-member-name">${escapeHTML(t.member_name || '-')}</strong>
            </div>
            <div class="m-card-chips">${statusChip}</div>
          </div>
          <div class="m-card-meta">
            <span>${formatDateTime(t.date)}</span>
            <span>•</span>
            <span>${getRubberTypeBadge(t.rubber_type)}</span>
            ${truckChip}
          </div>
          <div class="m-card-numbers">
            <div>
              <div class="m-num-label">น้ำหนักสุทธิ (${t.trip_count || 1} เที่ยว)</div>
              <div class="m-num-val">${netWt} <span class="m-num-unit">กก.</span></div>
              <div class="m-num-sub">@ ${rateStr} ฿/กก.</div>
            </div>
            <div class="m-num-right">
              <div class="m-num-label">ยอดจ่ายสุทธิ</div>
              <div class="m-num-price">${priceStr} <span class="m-num-unit">฿</span></div>
            </div>
          </div>
          <div class="m-card-actions">
            <button type="button" class="btn btn-secondary btn-sm" onclick="showReceiptFromHistory('${safeId}')">
              ${window.uiIcon('receipt', 'lucide-sm')} ใบเสร็จ
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="openQuickAssignTruckModal('${safeId}')">
              ${window.uiIcon('truck', 'lucide-sm')} ระบุรถ
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="openHistoryRowMenu(event, '${safeId}')">
              ${window.uiIcon('more', 'lucide-sm')} เพิ่มเติม
            </button>
          </div>
        </article>
      `;
    }).join('');

    if (totalCount > HISTORY_PAGE_SIZE) {
      cardsHtml += `
        <div class="m-pagination-bar">
          <div class="m-pagination-info">แสดง ${startItem}–${endItem} จาก ${totalCount} รายการ</div>
          <div class="m-pagination-btns">
            <button type="button" class="btn btn-secondary btn-sm" onclick="setHistoryPage(${Math.max(1, historyCurrentPage - 1)})" ${historyCurrentPage === 1 || historyShowAll ? 'disabled' : ''}>ก่อนหน้า</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="setHistoryPage(${Math.min(totalPages, historyCurrentPage + 1)})" ${historyCurrentPage === totalPages || historyShowAll ? 'disabled' : ''}>ถัดไป</button>
            <button type="button" class="btn ${historyShowAll ? 'btn-warning' : 'btn-primary'} btn-sm" onclick="toggleHistoryShowAll()">${historyShowAll ? 'ย่อหน้า' : 'ทั้งหมด'}</button>
          </div>
        </div>
      `;
    }
    mobileCardsEl.innerHTML = cardsHtml;
  }
}

// Floating Action Menu for History Table Rows (Option 2: Quick Receipt + Kebab Dropdown)
let _activeHistoryMenuTrigger = null;

function getHistoryFloatingMenuEl() {
  let menu = document.getElementById('history-floating-action-menu');
  if (!menu) {
    menu = document.createElement('div');
    menu.id = 'history-floating-action-menu';
    menu.className = 'floating-action-menu';
    document.body.appendChild(menu);

    document.addEventListener('click', (ev) => {
      if (!menu.contains(ev.target) && ev.target !== _activeHistoryMenuTrigger && !(_activeHistoryMenuTrigger && _activeHistoryMenuTrigger.contains(ev.target))) {
        closeHistoryRowMenu();
      }
    });
    window.addEventListener('scroll', () => {
      if (!menu.classList.contains('mobile-sheet')) closeHistoryRowMenu();
    }, true);
    window.addEventListener('resize', closeHistoryRowMenu);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') closeHistoryRowMenu();
    });
  }
  return menu;
}

function getHistorySheetBackdropEl() {
  let bd = document.getElementById('history-sheet-backdrop');
  if (!bd) {
    bd = document.createElement('div');
    bd.id = 'history-sheet-backdrop';
    bd.className = 'history-sheet-backdrop';
    bd.addEventListener('click', closeHistoryRowMenu);
    document.body.appendChild(bd);
  }
  return bd;
}

function closeHistoryRowMenu() {
  const menu = document.getElementById('history-floating-action-menu');
  if (menu) {
    menu.classList.remove('open', 'mobile-sheet');
  }
  const bd = document.getElementById('history-sheet-backdrop');
  if (bd) bd.classList.remove('show');
  _activeHistoryMenuTrigger = null;
}

function openHistoryRowMenu(event, txId) {
  if (event) event.stopPropagation();
  const trigger = event?.currentTarget || null;
  const menu = getHistoryFloatingMenuEl();

  if (_activeHistoryMenuTrigger === trigger && menu.classList.contains('open')) {
    closeHistoryRowMenu();
    return;
  }
  _activeHistoryMenuTrigger = trigger;

  const isMobileSheet = window.innerWidth <= 768;
  const safeId = String(txId).replace(/'/g, "\\'");
  menu.innerHTML = `
    ${isMobileSheet ? '<div class="mobile-sheet-handle"></div><div class="mobile-sheet-title">ตัวเลือกจัดการรายการ</div>' : ''}
    <button type="button" class="floating-action-item" onclick="closeHistoryRowMenu(); openQuickAssignTruckModal('${safeId}')">
      ${window.uiIcon('truck', 'lucide-sm')}
      <span>ระบุ / เปลี่ยนรถพ่วง</span>
    </button>
    <button type="button" class="floating-action-item" onclick="closeHistoryRowMenu(); editTransactionOnPurchasePage('${safeId}')">
      ${window.uiIcon('edit', 'lucide-sm')}
      <span>แก้ไขรายการ</span>
    </button>
    <div class="floating-action-divider"></div>
    <button type="button" class="floating-action-item danger" onclick="closeHistoryRowMenu(); confirmDeleteTransaction('${safeId}')">
      ${window.uiIcon('trash', 'lucide-sm')}
      <span>ลบรายการ</span>
    </button>
    ${isMobileSheet ? '<button type="button" class="floating-action-item mobile-sheet-cancel" onclick="closeHistoryRowMenu()"><span>ยกเลิก</span></button>' : ''}
  `;

  if (isMobileSheet) {
    menu.style.left = '';
    menu.style.top = '';
    menu.classList.add('mobile-sheet', 'open');
    getHistorySheetBackdropEl().classList.add('show');
  } else {
    menu.classList.remove('mobile-sheet');
    const bd = document.getElementById('history-sheet-backdrop');
    if (bd) bd.classList.remove('show');
    menu.classList.add('open');
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      const menuW = menu.offsetWidth || 196;
      const menuH = menu.offsetHeight || 136;
      const left = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 8));
      const openUp = (rect.bottom + menuH + 8) > window.innerHeight;
      const top = openUp ? Math.max(8, rect.top - menuH - 4) : (rect.bottom + 4);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }
  }
}
window.openHistoryRowMenu = openHistoryRowMenu;
window.closeHistoryRowMenu = closeHistoryRowMenu;

function scrollHistoryToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const mainContent = document.getElementById('main-content');
  if (mainContent && typeof mainContent.scrollTo === 'function') {
    mainContent.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const tableContainer = document.querySelector('#section-history .table-container');
  if (tableContainer && typeof tableContainer.scrollTo === 'function') {
    tableContainer.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function setHistoryPage(page) {
  historyCurrentPage = page;
  historyShowAll = false;
  renderHistoryRows();
  scrollHistoryToTop();
}

function toggleHistoryShowAll() {
  historyShowAll = !historyShowAll;
  if (!historyShowAll) historyCurrentPage = 1;
  renderHistoryRows();
  scrollHistoryToTop();
}


// ========== HISTORY ==========
async function renderHistory(skipFilter = false) {
  // Populate round filter & member filter (Instant local SQLite on Desktop, parallel cached fetch on Web)
  try {
    let rounds = [];
    let members = [];
    if (isDesktopApp()) {
      const [rRows, mRows] = await Promise.all([
        window.desktopDB.query('SELECT id, title, status, supabase_id FROM purchase_rounds ORDER BY created_at DESC'),
        window.desktopDB.query('SELECT code, name FROM members ORDER BY code')
      ]);
      rounds = rRows || [];
      members = mRows || [];
    } else if (sb && !isAppOffline()) {
      const [rRows, mRows] = await Promise.all([
        typeof getCachedWebRounds === 'function'
          ? getCachedWebRounds()
          : sb.from('purchase_rounds').select('id, title, status').order('created_at', { ascending: false }).then(res => res.data || []),
        typeof getCachedWebMembers === 'function'
          ? getCachedWebMembers()
          : sb.from('members').select('code, name').order('code').then(res => res.data || [])
      ]);
      rounds = rRows || [];
      members = mRows || [];
    }

    const roundFilter = document.getElementById('history-round-filter');
    const currentRoundVal = roundFilter ? roundFilter.value : '';
    if (roundFilter) {
      roundFilter.innerHTML = '<option value="">ทุกรอบการรับซื้อ</option>' +
        (rounds || []).map(r => {
          const val = r.supabase_id || r.id;
          return `<option value="${val}" ${String(val) === String(currentRoundVal) || String(r.id) === String(currentRoundVal) ? 'selected' : ''}>${r.title} (${r.status === 'open' ? 'เปิดอยู่' : 'ปิดแล้ว'})</option>`;
        }).join('');
    }

    const memberFilter = document.getElementById('history-member-filter');
    const currentMemberVal = memberFilter ? memberFilter.value : '';
    if (memberFilter) {
      memberFilter.innerHTML = '<option value="">สมาชิกทั้งหมด</option>' +
        (members || []).map(m => `<option value="${m.code}" ${String(m.code) === String(currentMemberVal) ? 'selected' : ''}>${m.code} - ${m.name}</option>`).join('');
    }
  } catch (err) { /* ignore */ }

  if (!skipFilter) {
    await filterHistory();
  }
}

// Re-render History table/cards cleanly only when crossing the 768px Desktop/Mobile breakpoint
let _histResizeTimer = null;
window.addEventListener('resize', () => {
  const nowMob = window.innerWidth <= 768;
  if (typeof window._lastHistoryRenderIsMobile === 'boolean' && window._lastHistoryRenderIsMobile !== nowMob) {
    clearTimeout(_histResizeTimer);
    _histResizeTimer = setTimeout(() => {
      const sec = document.getElementById('section-history');
      if (sec && sec.classList.contains('active') && Array.isArray(currentDisplayHistory) && currentDisplayHistory.length > 0) {
        renderHistoryRows();
      }
    }, 150);
  }
});

async function filterHistory(silent = false) {
  const webCacheWarm = !isDesktopApp() && window.__webCache && Array.isArray(window.__webCache.transactions) && (Date.now() - (window.__webCache.ts?.transactions || 0)) < 120000;
  const shouldShowSpinner = !silent && !isDesktopApp() && !webCacheWarm;
  if (shouldShowSpinner) showLoading();
  try {
    const roundId = document.getElementById('history-round-filter')?.value;
    const dateFrom = document.getElementById('history-date-from')?.value;
    const dateTo = document.getElementById('history-date-to')?.value;
    const memberCode = document.getElementById('history-member-filter')?.value;
    const rubberTypeFilter = document.getElementById('history-rubber-type-filter')?.value;

    let filtered = [];

    // Convert Thai local date (UTC+7) bounds to UTC ISO strings so early-morning bills (00:00–06:59 ICT) are never missed
    const dateFromUtc = dateFrom ? new Date(`${dateFrom}T00:00:00+07:00`).toISOString() : '';
    const dateToUtc = dateTo ? new Date(`${dateTo}T23:59:59.999+07:00`).toISOString() : '';

    if (isDesktopApp()) {
      let sql = 'SELECT * FROM transactions WHERE 1=1';
      const params = [];
      if (roundId) {
        sql += " AND (round_id = ? OR round_id = (SELECT id FROM purchase_rounds WHERE (supabase_id IS NOT NULL AND supabase_id != '' AND supabase_id = ?) OR id = ?) OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id IS NOT NULL AND supabase_id != ''))";
        params.push(roundId, roundId, roundId, roundId);
      }
      if (dateFromUtc) { sql += ' AND date >= ?'; params.push(dateFromUtc); }
      if (dateToUtc) { sql += ' AND date <= ?'; params.push(dateToUtc); }
      if (memberCode) { sql += ' AND member_code = ?'; params.push(memberCode); }
      if (rubberTypeFilter) { sql += ' AND rubber_type = ?'; params.push(rubberTypeFilter); }
      sql += ' ORDER BY date DESC, id DESC';
      filtered = await window.desktopDB.query(sql, params);
    } else if (sb && !isAppOffline()) {
      // Use smart RAM cache on Web App so switching/filtering 1,700+ rows is instant (< 5ms)
      const allCloudTx = typeof getCachedWebTransactions === 'function'
        ? await getCachedWebTransactions(false)
        : (await fetchAllSupabaseRows(() => sb.from('transactions').select('*').order('date', { ascending: false }).order('id', { ascending: false }))).data || [];
      filtered = (allCloudTx || []).filter(t => {
        if (roundId && String(t.round_id || '') !== String(roundId)) return false;
        if (dateFromUtc && String(t.date || '') < dateFromUtc) return false;
        if (dateToUtc && String(t.date || '') > dateToUtc) return false;
        if (memberCode && String(t.member_code || '') !== String(memberCode)) return false;
        if (rubberTypeFilter && String(t.rubber_type || '') !== String(rubberTypeFilter)) return false;
        return true;
      });
    } else {
      filtered = [];
    }

    currentFilteredHistory = filtered || [];

    // Count unassigned transactions across current filtered set (fast string slice — zero JSON.parse!)
    const unassignedCount = (filtered || []).filter(t => {
      const rawTruck = (t.truck_number || '').trim();
      const clean = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;
      return !clean || clean === '-- ไม่ระบุ --' || clean === 'NEW';
    }).length;

    const unassignedCountBadge = document.getElementById('history-unassigned-truck-count');
    if (unassignedCountBadge) unassignedCountBadge.textContent = unassignedCount;

    let displayList = filtered || [];
    if (window.historyFilterOnlyUnassigned) {
      displayList = displayList.filter(t => {
        const rawTruck = (t.truck_number || '').trim();
        const clean = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;
        return !clean || clean === '-- ไม่ระบุ --' || clean === 'NEW';
      });
    }

    const totalCount = displayList.length;
    const syncedCount = displayList.filter(t => isDesktopApp() ? (t.synced === 1) : Boolean(t.id)).length;
    const pendingCount = totalCount - syncedCount;
    const totalWeight = Math.round(displayList.reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0) * 100) / 100;
    const totalAmount = Math.round(displayList.reduce((s, t) => s + (Math.round(Number(t.total_price || 0) * 100) / 100), 0) * 100) / 100;

    const countSummaryEl = document.getElementById('summary-count');
    if (countSummaryEl) {
      const filterNote = window.historyFilterOnlyUnassigned ? ' <span style="color:#d97706; font-weight:700;">(เฉพาะยังไม่ระบุรถ)</span>' : '';
      countSummaryEl.innerHTML = `${totalCount}${filterNote} <span style="font-size:0.8rem; font-weight:400; color:var(--text-muted); display:block; margin-top:2px;">(ซิงค์แล้ว ${syncedCount} | รอซิงค์ ${pendingCount})</span>`;
    }
    document.getElementById('summary-weight').innerHTML = `${formatNumber(totalWeight)} <span class="unit">กก.</span>`;
    document.getElementById('summary-amount').innerHTML = `${formatNumber(totalAmount)} <span class="unit">บาท</span>`;

    // Admin Delete All button visibility
    const deleteAllBtn = document.getElementById('history-delete-all-btn');
    const totalBadge = document.getElementById('history-total-count-badge');
    if (deleteAllBtn) {
      if (currentUser?.role === 'admin' && displayList.length > 0) {
        deleteAllBtn.style.display = 'inline-flex';
        if (totalBadge) totalBadge.textContent = totalCount;
      } else {
        deleteAllBtn.style.display = 'none';
      }
    }

    // Store display list and render with pagination / show-all support
    currentHistoryDisplayList = displayList || [];
    historyCurrentPage = 1;
    historyShowAll = false;
    renderHistoryRows();
  } catch (err) {
    showToast('โหลดประวัติไม่สำเร็จ: ' + err.message, 'error');
  }
  if (shouldShowSpinner) hideLoading();
}

function toggleSelectAllHistory(isChecked) {
  const checkboxes = document.querySelectorAll('.history-row-cb');
  checkboxes.forEach(cb => cb.checked = isChecked);
  updateHistoryBatchDeleteUI();
}

function deselectAllHistory() {
  const selectAllCb = document.getElementById('history-select-all');
  if (selectAllCb) selectAllCb.checked = false;
  toggleSelectAllHistory(false);
}

function getSelectedHistoryIds() {
  const checkboxes = document.querySelectorAll('.history-row-cb:checked');
  return Array.from(checkboxes).map(cb => cb.value);
}

function updateHistoryBatchDeleteUI() {
  const selectedIds = getSelectedHistoryIds();
  const bar = document.getElementById('history-batch-action-bar');
  const countEl = document.getElementById('history-selected-count');
  const btnCountEl = document.getElementById('history-btn-count');

  if (bar) {
    if (selectedIds.length > 0) {
      bar.style.display = 'flex';
      if (countEl) countEl.textContent = selectedIds.length;
      if (btnCountEl) btnCountEl.textContent = selectedIds.length;
    } else {
      bar.style.display = 'none';
    }
  }
}

function confirmDeleteSelectedHistory() {
  const selectedIds = getSelectedHistoryIds();
  if (selectedIds.length === 0) return;

  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-message').innerHTML = `
    <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></span>
    คุณต้องการ <strong>ลบประวัติธุรกรรมที่เลือกทั้งหมด ${selectedIds.length} รายการ</strong> ใช่หรือไม่?<br>
    <small style="color:var(--danger);"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg> การลบนี้จะไม่สามารถกู้คืนกลับมาได้</small>
  `;
  document.getElementById('confirm-action-btn').onclick = () => deleteSelectedHistory(selectedIds);
  modal.classList.add('show');
}

async function deleteSelectedHistory(ids) {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  if (!ids || ids.length === 0) return;
  showLoading();
  try {
    if (isDesktopApp()) {
      const txRows = [];
      for (let i = 0; i < ids.length; i += 400) {
        const chunk = ids.slice(i, i + 400);
        const ph = chunk.map(() => '?').join(', ');
        const rows = await window.desktopDB.query(`SELECT * FROM transactions WHERE id IN (${ph})`, chunk) || [];
        txRows.push(...rows);
        await window.desktopDB.run(`DELETE FROM transactions WHERE id IN (${ph})`, chunk);
        await window.desktopDB.run(`DELETE FROM sync_queue WHERE table_name = 'transactions' AND local_id IN (${ph})`, chunk);
      }

      if (sb && !isAppOffline() && txRows.length > 0) {
        let cloudDelFailed = false;
        try {
          const cloudIds = txRows.map(r => r.supabase_id).filter(Boolean);
          for (let i = 0; i < cloudIds.length; i += 100) {
            const cChunk = cloudIds.slice(i, i + 100);
            const { error: cErr } = await sb.from('transactions').delete().in('id', cChunk);
            if (cErr) {
              console.warn('Cloud batch delete error:', cErr);
              cloudDelFailed = true;
            }
          }
          for (const tx of txRows) {
            if (!tx.supabase_id && tx.member_code && tx.total_price && tx.date) {
              await sb.from('transactions').delete().match({
                member_code: tx.member_code,
                total_price: tx.total_price,
                date: tx.date
              });
            }
          }
        } catch (cloudErr) {
          console.warn('Cloud batch delete error:', cloudErr);
          cloudDelFailed = true;
        }
        if (cloudDelFailed) {
          for (const tx of txRows) {
            if (tx.supabase_id) {
              try {
                await window.desktopDB.insert('sync_queue', {
                  table_name: 'transactions',
                  local_id: tx.id,
                  action: 'DELETE',
                  row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
                  retry_count: 0,
                  created_at: new Date().toISOString()
                });
              } catch (qErr) {}
            }
          }
        }
      } else if (txRows.length > 0) {
        // Queue offline / no-sb deletes so bills do NOT resurrect when back online
        for (const tx of txRows) {
          if (tx.supabase_id) {
            try {
              await window.desktopDB.insert('sync_queue', {
                table_name: 'transactions',
                local_id: tx.id,
                action: 'DELETE',
                row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
                retry_count: 0,
                created_at: new Date().toISOString()
              });
            } catch (qErr) {}
          }
        }
      }
    } else if (sb && !isAppOffline()) {
      let deletedChunks = 0;
      try {
        for (let i = 0; i < ids.length; i += 100) {
          const cChunk = ids.slice(i, i + 100);
          const { error } = await sb.from('transactions').delete().in('id', cChunk);
          if (error) throw error;
          deletedChunks++;
        }
      } catch (chunkErr) {
        if (deletedChunks > 0) {
          if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
          closeConfirmModal();
          await filterHistory();
        }
        throw chunkErr;
      }
    } else {
      throw new Error('ไม่สามารถลบรายการได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
    closeConfirmModal();
    await filterHistory();
    showToast(`ลบธุรกรรมที่เลือกเรียบร้อยแล้ว (${ids.length} รายการ)`);
  } catch (err) {
    showToast('ลบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

function confirmDeleteAllFilteredHistory() {
  if (currentUser?.role !== 'admin') {
    showToast('เฉพาะแอดมินเท่านั้นที่สามารถลบประวัติทั้งหมดได้', 'error');
    return;
  }

  const targetList = currentHistoryDisplayList || [];
  const count = targetList.length;
  if (count === 0) return;

  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-message').innerHTML = `
    <span class="confirm-icon" style="color:var(--danger);"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
    <strong style="color:var(--danger); font-size:1.1rem;">คำเตือนสำคัญมาก!</strong><br><br>
    คุณกำลังจะ <strong>ลบประวัติธุรกรรมทั้งหมดตามตัวกรองนี้ (${count} รายการ)</strong><br>
    <small style="color:var(--text-muted);">ข้อมูลทั้งหมดจะถูกลบออกจากฐานข้อมูลและไม่สามารถกู้คืนได้</small>
  `;
  document.getElementById('confirm-action-btn').onclick = () => deleteAllFilteredHistory();
  modal.classList.add('show');
}

async function deleteAllFilteredHistory() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  const ids = (currentHistoryDisplayList || []).map(t => t.id);
  if (ids.length === 0) return;

  showLoading();
  try {
    if (isDesktopApp()) {
      const txRows = [];
      for (let i = 0; i < ids.length; i += 400) {
        const chunk = ids.slice(i, i + 400);
        const ph = chunk.map(() => '?').join(', ');
        const rows = await window.desktopDB.query(`SELECT * FROM transactions WHERE id IN (${ph})`, chunk) || [];
        txRows.push(...rows);
        await window.desktopDB.run(`DELETE FROM transactions WHERE id IN (${ph})`, chunk);
        await window.desktopDB.run(`DELETE FROM sync_queue WHERE table_name = 'transactions' AND local_id IN (${ph})`, chunk);
      }

      if (sb && !isAppOffline() && txRows.length > 0) {
        let cloudDelFailed = false;
        try {
          const cloudIds = txRows.map(r => r.supabase_id).filter(Boolean);
          for (let i = 0; i < cloudIds.length; i += 100) {
            const cChunk = cloudIds.slice(i, i + 100);
            const { error: cErr } = await sb.from('transactions').delete().in('id', cChunk);
            if (cErr) {
              console.warn('Cloud deleteAllFilteredHistory error:', cErr);
              cloudDelFailed = true;
            }
          }
          for (const tx of txRows) {
            if (!tx.supabase_id && tx.member_code && tx.total_price && tx.date) {
              await sb.from('transactions').delete().match({
                member_code: tx.member_code,
                total_price: tx.total_price,
                date: tx.date
              });
            }
          }
        } catch (cloudErr) {
          console.warn('Cloud deleteAllFilteredHistory error:', cloudErr);
          cloudDelFailed = true;
        }
        if (cloudDelFailed) {
          for (const tx of txRows) {
            if (tx.supabase_id) {
              try {
                await window.desktopDB.insert('sync_queue', {
                  table_name: 'transactions',
                  local_id: tx.id,
                  action: 'DELETE',
                  row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
                  retry_count: 0,
                  created_at: new Date().toISOString()
                });
              } catch (qErr) {}
            }
          }
        }
      } else if (txRows.length > 0) {
        for (const tx of txRows) {
          if (tx.supabase_id) {
            try {
              await window.desktopDB.insert('sync_queue', {
                table_name: 'transactions',
                local_id: tx.id,
                action: 'DELETE',
                row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
                retry_count: 0,
                created_at: new Date().toISOString()
              });
            } catch (qErr) {}
          }
        }
      }
    } else if (sb && !isAppOffline()) {
      let deletedChunks = 0;
      try {
        for (let i = 0; i < ids.length; i += 100) {
          const cChunk = ids.slice(i, i + 100);
          const { error } = await sb.from('transactions').delete().in('id', cChunk);
          if (error) throw error;
          deletedChunks++;
        }
      } catch (chunkErr) {
        if (deletedChunks > 0) {
          if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
          closeConfirmModal();
          await filterHistory();
        }
        throw chunkErr;
      }
    } else {
      throw new Error('ไม่สามารถลบรายการได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
    closeConfirmModal();
    await filterHistory();
    showToast(`ลบประวัติทั้งหมดในตัวกรองสำเร็จ (${ids.length} รายการ)`);
  } catch (err) {
    showToast('ลบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

// ========== TRUCK WEIGHTS (ข้อมูลน้ำหนักรถพ่วง อัตโนมัติ 100%) ==========

async function renderTruckWeights(targetRoundId = null) {
  await loadCurrentRound();
  
  const titleEl = document.getElementById('tw-round-title');
  const tbody = document.getElementById('tw-table-body');
  const emptyState = document.getElementById('tw-empty-state');
  const filterEl = document.getElementById('tw-round-filter');

  const isDesk = isDesktopApp();
  const hasWarmWebCache = !isDesk && Array.isArray(window.__webCache?.transactions) && Array.isArray(window.__webCache?.rounds) && (Date.now() - (window.__webCache?.ts?.transactions || 0)) < 45000;
  const shouldShowSpinner = !isDesk && !hasWarmWebCache;
  if (shouldShowSpinner) showLoading();
  try {
    // 1. Load round options into dropdown
    let roundsList = [];
    if (isDesk) {
      roundsList = await window.desktopDB.query('SELECT * FROM purchase_rounds ORDER BY created_at DESC') || [];
    } else if (sb && !isAppOffline()) {
      if (typeof getCachedWebRounds === 'function') {
        roundsList = await getCachedWebRounds();
      } else {
        const { data: rounds } = await sb.from('purchase_rounds').select('*').order('created_at', { ascending: false });
        roundsList = rounds || [];
      }
    }

    let selectedRoundId = targetRoundId;
    if (!selectedRoundId && filterEl && filterEl.value) {
      selectedRoundId = filterEl.value;
    }

    if (filterEl) {
      filterEl.innerHTML = `
        ${roundsList.map(r => `<option value="${r.id}">${r.status === 'active' || r.status === 'open' ? '(กำลังเปิด) ' : '(ปิดรอบแล้ว) '} ${r.title}</option>`).join('')}
        <option value="all">ทุกรอบส่งมอบยาง (รวมทั้งหมด)</option>
      `;

      if (selectedRoundId) {
        filterEl.value = selectedRoundId;
      } else if (currentRound) {
        filterEl.value = currentRound.id;
      } else if (roundsList.length > 0) {
        filterEl.value = roundsList[0].id;
      }
      selectedRoundId = filterEl.value;
    }

    currentTruckWeightsRoundId = selectedRoundId;

    // 2. Fetch the target round details
    let activeRoundObj = null;
    if (selectedRoundId && selectedRoundId !== 'all') {
      activeRoundObj = (roundsList || []).find(r => String(r.id) === String(selectedRoundId));
    }

    if (titleEl) {
      if (activeRoundObj) {
        const statusTag = activeRoundObj.status === 'active' || activeRoundObj.status === 'open' ? 'กำลังเปิดรับซื้อ' : 'ปิดรอบส่งมอบแล้ว';
        titleEl.innerHTML = `${window.uiIcon('truck', 'lucide-sm')} ข้อมูลน้ำหนักรถพ่วงประจำรอบ — <strong>${activeRoundObj.title}</strong> <small style="font-size:0.85rem; font-weight:normal; opacity:0.9;">(${statusTag})</small>`;
      } else {
        titleEl.textContent = 'ข้อมูลน้ำหนักรถพ่วง — สรุปรวมทุกรอบส่งมอบยาง';
      }
    }

    // 3. Query all transactions for selected round or all
    let txArr = [];
    if (isDesk) {
      if (selectedRoundId && selectedRoundId !== 'all') {
        const rObj = (roundsList || []).find(r => String(r.id) === String(selectedRoundId) || String(r.supabase_id) === String(selectedRoundId));
        const sId = rObj?.supabase_id || null;
        const localId = rObj?.id || null;
        txArr = await window.desktopDB.query(
          'SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = ? OR round_id = ? ORDER BY date DESC',
          [String(localId), String(sId), String(selectedRoundId), selectedRoundId]
        ) || [];
      } else {
        txArr = await window.desktopDB.query('SELECT * FROM transactions ORDER BY date DESC') || [];
      }
    } else if (sb && !isAppOffline()) {
      const rObj = (selectedRoundId && selectedRoundId !== 'all')
        ? (roundsList || []).find(r => String(r.id) === String(selectedRoundId) || String(r.supabase_id) === String(selectedRoundId))
        : null;
      const targetId = rObj?.supabase_id || rObj?.id || selectedRoundId;
      if (typeof getCachedWebTransactions === 'function') {
        const allWebTx = await getCachedWebTransactions();
        if (selectedRoundId && selectedRoundId !== 'all') {
          txArr = (allWebTx || []).filter(t => String(t.round_id) === String(targetId) || String(t.round_id) === String(selectedRoundId));
        } else {
          txArr = allWebTx || [];
        }
      } else {
        const { data: roundTx, error: txErr } = await fetchAllSupabaseRows(() => {
          let query = sb.from('transactions').select('*').order('date', { ascending: false });
          if (selectedRoundId && selectedRoundId !== 'all') {
            query = query.or(`round_id.eq.${targetId},round_id.eq.${selectedRoundId}`);
          }
          return query;
        });
        if (txErr) throw txErr;
        txArr = roundTx || [];
      }
    }
    const totalPurchasedWeight = txArr.reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0);
    const totalPurchasedAmount = txArr.reduce((s, t) => s + Number(t.total_price || 0), 0);

    // Group transactions by truck_number
    const truckGroups = {};
    let unassignedWeight = 0;

    txArr.forEach(t => {
      const wt = Number(t.final_weight || t.net_weight || 0);
      const rawTruck = (t.truck_number || '').trim();
      const cleanTruckNum = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;

      if (!cleanTruckNum || cleanTruckNum === '-- ไม่ระบุ --' || cleanTruckNum === 'NEW') {
        unassignedWeight += wt;
      } else {
        if (!truckGroups[cleanTruckNum]) {
          truckGroups[cleanTruckNum] = {
            truck_number: cleanTruckNum,
            head_weight: 0,
            trailer_weight: 0,
            total_weight: 0,
            tx_count: 0,
            members: new Set(),
            tx_list: []
          };
        }
        const grp = truckGroups[cleanTruckNum];
        const trailer = String(t.trailer_type || 'head').trim().toLowerCase();
        if (trailer === 'trailer' || trailer === 'ลูก' || trailer === 'ตัวลูก') {
          grp.trailer_weight += wt;
        } else {
          grp.head_weight += wt;
        }
        grp.total_weight += wt;
        grp.tx_count += 1;
        grp.members.add(t.member_name);
        grp.tx_list.push(t);
      }
    });

    const truckList = Object.values(truckGroups).sort((a, b) => String(a.truck_number || '').localeCompare(String(b.truck_number || ''), 'th', { numeric: true }));
    const sumHeadWeight = truckList.reduce((s, t) => s + t.head_weight, 0);
    const sumTrailerWeight = truckList.reduce((s, t) => s + t.trailer_weight, 0);
    const sumTotalTruckWeight = truckList.reduce((s, t) => s + t.total_weight, 0);
    const discrepancy = unassignedWeight;

    // Update summary metrics
    const totalPurchasedEl = document.getElementById('tw-total-purchased');
    const totalAmountEl = document.getElementById('tw-total-amount');
    const totalTrucksEl = document.getElementById('tw-total-trucks');
    const truckBreakdownEl = document.getElementById('tw-truck-breakdown');

    if (totalPurchasedEl) totalPurchasedEl.textContent = `${formatNumber(totalPurchasedWeight)} กก.`;
    if (totalAmountEl) totalAmountEl.textContent = `${formatNumber(totalPurchasedAmount)} บาท`;

    if (totalTrucksEl) totalTrucksEl.textContent = `${formatNumber(sumTotalTruckWeight)} กก.`;
    if (truckBreakdownEl) truckBreakdownEl.textContent = `ตัวแม่: ${formatNumber(sumHeadWeight)} | ตัวลูก: ${formatNumber(sumTrailerWeight)}`;

    const discrepancyBadge = document.getElementById('tw-discrepancy-badge');
    const discrepancyText = document.getElementById('tw-discrepancy-text');
    const discrepancyWeight = document.getElementById('tw-discrepancy-weight');
    const discrepancySubtext = document.getElementById('tw-discrepancy-subtext');

    if (Math.abs(discrepancy) < 0.01) {
      if (discrepancyBadge) discrepancyBadge.innerHTML = '<span class="badge badge-green"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#10B981" stroke="none"/></svg> ยอดตรงกัน 100%</span>';
      if (discrepancyText) discrepancyText.textContent = 'ยางรับซื้อจากสมาชิกจัดขึ้นรถพ่วงครบถ้วนแล้วทุกรายการ';
      if (discrepancyWeight) { discrepancyWeight.textContent = '0.00 กก.'; discrepancyWeight.style.color = 'var(--green)'; }
      if (discrepancySubtext) discrepancySubtext.textContent = 'ไม่มีคงเหลือในลาน';
    } else {
      if (discrepancyBadge) discrepancyBadge.innerHTML = '<span class="badge badge-warning"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#F59E0B" stroke="none"/></svg> ยางคงเหลือในลาน</span>';
      if (discrepancyText) discrepancyText.innerHTML = `ยางรับซื้อคงเหลือในลานยังไม่ได้ติดป้ายขึ้นรถอีก <strong>${formatNumber(discrepancy)} กก.</strong> <button class="btn btn-warning btn-sm" onclick="goToHistoryForUnassignedTruck('${escapeHTML(selectedRoundId)}')" style="margin-left:8px; padding:2px 10px; font-size:0.75rem; font-weight:600;"> ดูรายการ & แก้ไข</button>`;
      if (discrepancyWeight) { discrepancyWeight.textContent = `${formatNumber(discrepancy)} กก.`; discrepancyWeight.style.color = 'var(--warning)'; }
      if (discrepancySubtext) discrepancySubtext.innerHTML = `ยางที่ชั่งแล้วแต่ยังไม่ระบุรถ <a href="javascript:void(0)" onclick="goToHistoryForUnassignedTruck('${escapeHTML(selectedRoundId)}')" style="color:#f59e0b; text-decoration:underline; font-weight:600; margin-left:4px;">(คลิกดูรายการ)</a>`;
    }

    // Populate table
    if (truckList.length === 0) {
      if (tbody) tbody.innerHTML = '';
      if (emptyState) emptyState.style.display = 'block';
      if (tbody) tbody.closest('.table-container').style.display = 'none';
    } else {
      if (emptyState) emptyState.style.display = 'none';
      if (tbody) tbody.closest('.table-container').style.display = 'block';
      if (tbody) {
        tbody.innerHTML = truckList.map(t => `
          <tr>
            <td><strong style="color:var(--gold); font-size:1rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ${escapeHTML(t.truck_number)}</strong></td>
            <td>${formatNumber(t.head_weight)} กก.</td>
            <td>${formatNumber(t.trailer_weight)} กก.</td>
            <td style="font-weight:700; color:var(--green); font-size:1rem;">${formatNumber(t.total_weight)} กก.</td>
            <td><span class="badge badge-info">${t.tx_count} เที่ยว (${t.members.size} ราย)</span></td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="showTruckMembersModal('${escapeHTML(t.truck_number)}')"> ดูรายชื่อสมาชิกในรถคันนี้</button>
            </td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    showToast('โหลดข้อมูลน้ำหนักรถพ่วงไม่สำเร็จ: ' + err.message, 'error');
  }
  if (shouldShowSpinner) hideLoading();
}

async function showTruckMembersModal(truckNum) {
  const cleanTruckNum = decodeTripsFromTruckNumber(truckNum).cleanTruckNumber;
  showLoading();
  try {
    let list = [];
    if (isDesktopApp()) {
      const pattern = `${cleanTruckNum}%`;
      if (currentTruckWeightsRoundId && currentTruckWeightsRoundId !== 'all') {
        const rObj = (await window.desktopDB.query('SELECT * FROM purchase_rounds WHERE id = ? OR supabase_id = ?', [currentTruckWeightsRoundId, String(currentTruckWeightsRoundId)]))?.[0];
        const sId = rObj?.supabase_id || null;
        const localId = rObj?.id || null;
        list = await window.desktopDB.query(
          'SELECT * FROM transactions WHERE truck_number LIKE ? AND (round_id = ? OR round_id = ? OR round_id = ? OR round_id = ?) ORDER BY date DESC',
          [pattern, String(localId), String(sId), String(currentTruckWeightsRoundId), currentTruckWeightsRoundId]
        ) || [];
      } else {
        list = await window.desktopDB.query('SELECT * FROM transactions WHERE truck_number LIKE ? ORDER BY date DESC', [pattern]) || [];
      }
    } else if (sb && !isAppOffline()) {
      let targetId = currentTruckWeightsRoundId;
      if (currentTruckWeightsRoundId && currentTruckWeightsRoundId !== 'all') {
        const { data: rList } = await sb.from('purchase_rounds').select('*');
        const rObj = (rList || []).find(r => String(r.id) === String(currentTruckWeightsRoundId) || String(r.supabase_id) === String(currentTruckWeightsRoundId));
        targetId = rObj?.supabase_id || rObj?.id || currentTruckWeightsRoundId;
      }
      const { data, error } = await fetchAllSupabaseRows(() => {
        let query = sb.from('transactions').select('*').ilike('truck_number', `${cleanTruckNum}%`).order('date', { ascending: false });
        if (currentTruckWeightsRoundId && currentTruckWeightsRoundId !== 'all') {
          query = query.or(`round_id.eq.${targetId},round_id.eq.${currentTruckWeightsRoundId}`);
        }
        return query;
      });
      if (error) throw error;
      list = data || [];
    }

    // กรองชื่อรถแบบตรงตัว (Exact Match) เพื่อไม่ให้ "คันที่ 1" ไปติด "คันที่ 10" หรือ "คันที่ 11"
    list = (list || []).filter(t => decodeTripsFromTruckNumber((t.truck_number || '').trim()).cleanTruckNumber === cleanTruckNum);

    hideLoading();
    const modal = document.getElementById('truck-members-modal');
    const title = document.getElementById('truck-members-modal-title');
    const body = document.getElementById('truck-members-modal-body');

    if (title) title.textContent = `รายการสมาชิกใน ${cleanTruckNum} (รวม ${list.length} รายการ)`;
    
    if (body) {
      body.innerHTML = `
        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>วันเวลา</th>
                <th>รหัสสมาชิก</th>
                <th>ชื่อสมาชิก</th>
                <th>ลักษณะพ่วง</th>
                <th>น้ำหนักสุทธิ</th>
                <th>ผู้บันทึก/ผู้ชั่ง</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(t => `
                <tr>
                  <td>${formatDateTime(t.date)}</td>
                  <td><span class="badge badge-green">${escapeHTML(t.member_code)}</span></td>
                  <td><strong>${escapeHTML(t.member_name)}</strong></td>
                  <td>
                    ${t.trailer_type === 'trailer' 
                      ? '<span class="badge badge-warning" style="font-size:0.8rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ตัวลูก</span>' 
                      : '<span class="badge badge-info" style="font-size:0.8rem;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg> ตัวแม่</span>'}
                  </td>
                  <td style="font-weight:700; color:var(--gold); font-size:0.95rem;">${formatNumber(t.final_weight || t.net_weight)} กก.</td>
                  <td>${escapeHTML(t.created_by_name || 'ผู้ดูแลระบบ')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    if (modal) modal.classList.add('show');
  } catch (err) {
    hideLoading();
    showToast('โหลดข้อมูลไม่สำเร็จ: ' + err.message, 'error');
  }
}

function closeTruckMembersModal() {
  const modal = document.getElementById('truck-members-modal');
  if (modal) modal.classList.remove('show');
}

function closeEditTruckDeliveryModal() {
  const modal = document.getElementById('edit-truck-delivery-modal');
  if (modal) modal.classList.remove('show');
}

function saveEditTruckDelivery() {
  showToast('ระบบรวบรวมน้ำหนักรถพ่วงแบบคำนวณให้อัตโนมัติ 100% จากใบเสร็จรับซื้อของสมาชิกแล้วครับ');
  closeEditTruckDeliveryModal();
}

function closeTruckDetailModal() {
  const modal = document.getElementById('truck-detail-modal');
  if (modal) modal.classList.remove('show');
}

async function printTruckWeightsReport() {
  showLoading();
  try {
    let targetRoundId = currentTruckWeightsRoundId || currentRound?.id || 'all';
    let roundObj = null;
    let txArr = [];

    if (isDesktopApp()) {
      const allRounds = await window.desktopDB.query('SELECT * FROM purchase_rounds ORDER BY created_at DESC') || [];
      if (targetRoundId && targetRoundId !== 'all') {
        roundObj = allRounds.find(r => String(r.id) === String(targetRoundId) || String(r.supabase_id) === String(targetRoundId));
      }
      if (!roundObj && allRounds.length > 0 && targetRoundId !== 'all') {
        roundObj = allRounds[0];
      }

      if (roundObj && roundObj.id !== 'all') {
        const sId = roundObj.supabase_id || null;
        const localId = roundObj.id || null;
        txArr = await window.desktopDB.query(
          'SELECT * FROM transactions WHERE round_id = ? OR round_id = ? OR round_id = ? OR round_id = ? ORDER BY date DESC',
          [String(localId), String(sId), String(targetRoundId), targetRoundId]
        ) || [];
      } else {
        txArr = await window.desktopDB.query('SELECT * FROM transactions ORDER BY date DESC') || [];
        roundObj = { id: 'all', title: 'ทุกรอบส่งมอบยาง (รวมทั้งหมด)', start_date: new Date().toISOString() };
      }
    } else if (sb && !isAppOffline()) {
      const { data: allRounds } = await sb.from('purchase_rounds').select('*').order('created_at', { ascending: false });
      if (targetRoundId && targetRoundId !== 'all') {
        roundObj = (allRounds || []).find(r => String(r.id) === String(targetRoundId) || String(r.supabase_id) === String(targetRoundId));
      }
      if (!roundObj && allRounds && allRounds.length > 0 && targetRoundId !== 'all') {
        roundObj = allRounds[0];
      }

      const { data: roundTx } = await fetchAllSupabaseRows(() => {
        let query = sb.from('transactions').select('*').order('date', { ascending: false });
        if (roundObj && roundObj.id !== 'all') {
          const targetId = roundObj.supabase_id || roundObj.id;
          query = query.or(`round_id.eq.${targetId},round_id.eq.${roundObj.id}`);
        }
        return query;
      });
      txArr = roundTx || [];
      if (!roundObj) {
        roundObj = { id: 'all', title: 'ทุกรอบส่งมอบยาง (รวมทั้งหมด)', start_date: new Date().toISOString() };
      }
    } else {
      showToast('ไม่สามารถโหลดรายงานขณะออฟไลน์บนเว็บแอพได้ กรุณาเชื่อมต่ออินเทอร์เน็ต', 'error');
      hideLoading();
      return;
    }

    if (!roundObj) {
      roundObj = { id: 'all', title: 'ทุกรอบส่งมอบยาง (รวมทั้งหมด)', start_date: new Date().toISOString() };
    }

    const plantName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
    const totalPurchasedWeight = txArr.reduce((s, t) => s + Number(t.final_weight || t.net_weight || 0), 0);
    const totalPurchasedAmount = txArr.reduce((s, t) => s + Number(t.total_price || 0), 0);

    // Group transactions by truck_number
    const truckGroups = {};
    let unassignedWeight = 0;

    txArr.forEach(t => {
      const wt = Number(t.final_weight || t.net_weight || 0);
      const rawTruck = (t.truck_number || '').trim();
      const cleanTruckNum = typeof extractCleanTruckNumber === 'function' ? extractCleanTruckNumber(rawTruck) : decodeTripsFromTruckNumber(rawTruck).cleanTruckNumber;

      if (!cleanTruckNum || cleanTruckNum === '-- ไม่ระบุ --' || cleanTruckNum === 'NEW') {
        unassignedWeight += wt;
      } else {
        if (!truckGroups[cleanTruckNum]) {
          truckGroups[cleanTruckNum] = {
            truck_number: cleanTruckNum,
            head_weight: 0,
            trailer_weight: 0,
            total_weight: 0,
            tx_count: 0
          };
        }
        const grp = truckGroups[cleanTruckNum];
        if (t.trailer_type === 'trailer') {
          grp.trailer_weight += wt;
        } else {
          grp.head_weight += wt;
        }
        grp.total_weight += wt;
        grp.tx_count += 1;
      }
    });

    const truckList = Object.values(truckGroups).sort((a, b) => String(a.truck_number || '').localeCompare(String(b.truck_number || ''), 'th', { numeric: true }));
    const sumHeadWeight = truckList.reduce((s, t) => s + t.head_weight, 0);
    const sumTrailerWeight = truckList.reduce((s, t) => s + t.trailer_weight, 0);
    const sumTotalTruckWeight = truckList.reduce((s, t) => s + t.total_weight, 0);
    const discrepancy = unassignedWeight;

    // 2. Resolve President name for dynamic signature (with offline Desktop SQLite fallback)
    let presidentName = '';
    try {
      if (sb && !isAppOffline()) {
        const { data: users } = await sb.from('app_users').select('display_name, position').order('created_at');
        if (users && users.length > 0) {
          const presUser = users.find(u => u.position && u.position.includes('ประธาน'));
          presidentName = presUser ? presUser.display_name : users[0].display_name;
        }
      }
      if (!presidentName && isDesktopApp() && window.desktopDB) {
        const localUsers = await window.desktopDB.query('SELECT display_name, position FROM app_users ORDER BY created_at ASC');
        if (localUsers && localUsers.length > 0) {
          const presUser = localUsers.find(u => u.position && u.position.includes('ประธาน'));
          presidentName = presUser ? presUser.display_name : (localUsers[0].display_name || '');
        }
      }
    } catch (e) { /* ignore */ }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('เบราว์เซอร์บล็อกป๊อปอัพ กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์', 'error');
      hideLoading();
      return;
    }

    const printDateStr = formatDateTime(new Date());

    const tableRowsHtml = truckList.length === 0
      ? `<tr><td colspan="6" style="text-align:center; padding:15px; color:#666;">ยังไม่มีการติดป้ายรถพ่วงให้รายการรับซื้อในรอบนี้</td></tr>`
      : truckList.map((t, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHTML(t.truck_number)}</strong></td>
            <td style="text-align:right;">${formatNumber(t.head_weight)} กก.</td>
            <td style="text-align:right;">${formatNumber(t.trailer_weight)} กก.</td>
            <td style="text-align:right; font-weight:bold;">${formatNumber(t.total_weight)} กก.</td>
            <td style="text-align:center;">${t.tx_count} รายการ</td>
          </tr>
        `).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="th">
      <head>
        <meta charset="UTF-8">
        <title>เอกสารสรุปน้ำหนักรถพ่วง - ${roundObj.title}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body {
            font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
            font-size: 14px;
            color: #000;
            margin: 0;
            padding: 0;
            background: #fff;
          }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .header h2 { margin: 0 0 5px 0; font-size: 20px; }
          .header h3 { margin: 0 0 5px 0; font-size: 16px; font-weight: normal; }
          .header p { margin: 0; font-size: 13px; color: #333; }

          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
          th, td { border: 1px solid #000; padding: 8px 10px; }
          th { background-color: #f0f0f0; text-align: center; font-weight: bold; }
          tr.total-row td { font-weight: bold; background-color: #f9f9f9; }

          .signatures {
            margin-top: 40px;
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 15px;
            text-align: center;
            page-break-inside: avoid;
          }
          .sig-box { border: 1px solid #ccc; padding: 15px 10px; border-radius: 4px; }
          .sig-line { margin-top: 35px; border-bottom: 1px dotted #000; display: inline-block; width: 80%; }
          .sig-name { margin-top: 6px; font-size: 12px; }
          .sig-role { font-size: 12px; font-weight: bold; margin-bottom: 4px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>${plantName}</h2>
          <h3>เอกสารสรุปน้ำหนักจัดส่งมอบยางขึ้นรถพ่วง</h3>
          <p><strong>รอบส่งมอบยาง:</strong> ${roundObj.title} | <strong>วันที่พิมพ์:</strong> ${printDateStr}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:40px;">#</th>
              <th>รถคันที่ / ทะเบียนรถ</th>
              <th style="width:120px;">พ่วงตัวแม่</th>
              <th style="width:120px;">พ่วงตัวลูก</th>
              <th style="width:130px;">รวมทั้งคัน</th>
              <th style="width:110px;">จำนวนรายการ</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
            <tr class="total-row">
              <td colspan="2" style="text-align:center;">รวมทั้งสิ้น (ทุกคันในรอบ)</td>
              <td style="text-align:right;">${formatNumber(sumHeadWeight)} กก.</td>
              <td style="text-align:right;">${formatNumber(sumTrailerWeight)} กก.</td>
              <td style="text-align:right;">${formatNumber(sumTotalTruckWeight)} กก.</td>
              <td style="text-align:center;">-</td>
            </tr>
          </tbody>
        </table>

        <div class="signatures">
          <div class="sig-box">
            <div class="sig-role">ผู้จัดทำเอกสาร / พนักงานชั่ง</div>
            <div class="sig-line"></div>
            <div class="sig-name">(${currentUser ? currentUser.display_name : '..................................'})</div>
          </div>
          <div class="sig-box">
            <div class="sig-role">พนักงานขับรถ / ผู้รับมอบ</div>
            <div class="sig-line"></div>
            <div class="sig-name">(..................................)</div>
          </div>
          <div class="sig-box">
            <div class="sig-role">ประธานกรรมการ</div>
            <div class="sig-line"></div>
            <div class="sig-name">(${presidentName || '..................................'})</div>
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
    }, 400);

  } catch (err) {
    showToast('สร้างเอกสารพิมพ์ไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}

function toggleHistoryOnlyUnassignedTruck() {
  window.historyFilterOnlyUnassigned = !window.historyFilterOnlyUnassigned;
  const btn = document.getElementById('history-unassigned-truck-btn');
  if (btn) {
    if (window.historyFilterOnlyUnassigned) {
      btn.className = 'btn btn-warning';
      btn.style.background = '#f59e0b';
      btn.style.color = '#000';
      btn.style.fontWeight = '700';
    } else {
      btn.className = 'btn btn-secondary';
      btn.style.background = '';
      btn.style.color = '';
      btn.style.fontWeight = 'normal';
    }
  }
  filterHistory();
}

async function goToHistoryForUnassignedTruck(roundId) {
  // เปลี่ยนหน้าแล้วรอ renderHistory() เติม option ใน #history-round-filter ให้เสร็จก่อนค่อยตั้งค่ารอบและกรอง
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('section-history');
  if (target) target.classList.add('active');
  document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
  const link = document.getElementById('nav-history');
  if (link) link.classList.add('active');
  if (typeof window.currentSection !== 'undefined') window.currentSection = 'history';

  // Reset stale date/member/rubber-type filters BEFORE renderHistory so we never run a wasted query!
  const df = document.getElementById('history-date-from');
  const dt = document.getElementById('history-date-to');
  const mf = document.getElementById('history-member-filter');
  const rf = document.getElementById('history-rubber-type-filter');
  if (df) df.value = '';
  if (dt) dt.value = '';
  if (mf) mf.value = '';
  if (rf) rf.value = '';

  await renderHistory(true);

  const mobTitle = document.getElementById('mobile-top-title');
  if (mobTitle) mobTitle.textContent = 'ประวัติธุรกรรม';
  document.querySelectorAll('#mobile-bottom-nav .mobile-tab-item').forEach(b => b.classList.remove('active'));
  const mobHistTab = document.getElementById('mnav-history');
  if (mobHistTab) mobHistTab.classList.add('active');

  const roundSelect = document.getElementById('history-round-filter');
  if (roundId && roundId !== 'all') {
    if (roundSelect) {
      let matchedVal = '';
      // Match directly or resolve local id -> supabase_id on Desktop
      if (Array.from(roundSelect.options).some(o => String(o.value) === String(roundId))) {
        matchedVal = String(roundId);
      } else if (isDesktopApp()) {
        try {
          const rRows = await window.desktopDB.query('SELECT id, supabase_id FROM purchase_rounds WHERE id = ? OR supabase_id = ? LIMIT 1', [roundId, String(roundId)]);
          if (rRows && rRows[0]) {
            const candidate = String(rRows[0].supabase_id || rRows[0].id);
            if (Array.from(roundSelect.options).some(o => String(o.value) === candidate)) {
              matchedVal = candidate;
            }
          }
        } catch (e) {}
      }
      roundSelect.value = matchedVal || '';
    }
  } else if (roundSelect) {
    roundSelect.value = '';
  }
  window.historyFilterOnlyUnassigned = true;
  const btn = document.getElementById('history-unassigned-truck-btn');
  if (btn) {
    btn.className = 'btn btn-warning';
    btn.style.background = '#f59e0b';
    btn.style.color = '#000';
    btn.style.fontWeight = '700';
  }
  await filterHistory();
}

function clearHistoryFilter() {
  document.getElementById('history-round-filter').value = '';
  document.getElementById('history-date-from').value = '';
  document.getElementById('history-date-to').value = '';
  document.getElementById('history-member-filter').value = '';
  const rubberTypeFilterEl = document.getElementById('history-rubber-type-filter');
  if (rubberTypeFilterEl) rubberTypeFilterEl.value = '';
  window.historyFilterOnlyUnassigned = false;
  const unassignedBtn = document.getElementById('history-unassigned-truck-btn');
  if (unassignedBtn) {
    unassignedBtn.className = 'btn btn-secondary';
    unassignedBtn.style.background = '';
    unassignedBtn.style.color = '';
    unassignedBtn.style.fontWeight = 'normal';
  }
  filterHistory();
}

// ========== QUICK ASSIGN TRUCK (MODAL IN HISTORY) ==========
async function openQuickAssignTruckModal(txId) {
  if (!txId) return;
  window.quickAssignTargetTxId = txId;
  showLoading();
  try {
    let tx = null;
    if (isDesktopApp()) {
      const res = await window.desktopDB.select('transactions', ['*'], { id: txId });
      tx = res && res.length > 0 ? res[0] : null;
    } else if (sb && !isAppOffline()) {
      const { data } = await sb.from('transactions').select('*').eq('id', txId).single();
      tx = data;
    }
    if (!tx) {
      showToast('ไม่พบข้อมูลรายการนี้', 'error');
      return;
    }

    const nameEl = document.getElementById('qat-member-name');
    const detailsEl = document.getElementById('qat-tx-details');
    if (nameEl) nameEl.textContent = `[${tx.member_code}] ${tx.member_name}`;
    if (detailsEl) detailsEl.textContent = `น้ำหนักสุทธิ: ${formatNumber(tx.final_weight || tx.net_weight)} กก. | ยอดเงิน: ${formatNumber(tx.total_price)} บาท`;

    const truckSelect = document.getElementById('qat-truck-number');
    const trailerSelect = document.getElementById('qat-trailer-type');

    // Populate truck options (Desktop + Web App custom trucks!)
    let trucks = ['คันที่ 1', 'คันที่ 2', 'คันที่ 3', 'คันที่ 4', 'คันที่ 5'];
    if (tx.round_id) {
      try {
        if (isDesktopApp()) {
          const rows = await window.desktopDB.query(
            'SELECT DISTINCT truck_number FROM transactions WHERE (round_id = ? OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ? AND supabase_id != "") OR round_id = (SELECT CAST(id AS TEXT) FROM purchase_rounds WHERE supabase_id = ?)) AND truck_number != ""',
            [tx.round_id, tx.round_id, String(tx.round_id)]
          );
          const existing = (rows || []).map(r => decodeTripsFromTruckNumber(r.truck_number).cleanTruckNumber).filter(Boolean);
          trucks = Array.from(new Set([...trucks, ...existing])).filter(t => t !== 'NEW');
        } else if (sb && !isAppOffline()) {
          const { data: rows } = await sb.from('transactions').select('truck_number').eq('round_id', tx.round_id).neq('truck_number', '');
          const existing = (rows || []).map(r => decodeTripsFromTruckNumber(r.truck_number).cleanTruckNumber).filter(Boolean);
          trucks = Array.from(new Set([...trucks, ...existing])).filter(t => t !== 'NEW');
        }
      } catch (e) {}
    }
    const currentClean = decodeTripsFromTruckNumber(tx.truck_number).cleanTruckNumber;
    if (currentClean && currentClean !== 'NEW' && !trucks.includes(currentClean)) {
      trucks.push(currentClean);
    }
    if (truckSelect) {
      truckSelect.innerHTML = trucks.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
      if (currentClean && currentClean !== 'NEW' && trucks.includes(currentClean)) {
        truckSelect.value = currentClean;
      } else {
        truckSelect.value = trucks[0] || 'คันที่ 1';
      }
    }

    if (trailerSelect) {
      trailerSelect.value = tx.trailer_type || 'head';
    }

    document.getElementById('quick-assign-truck-modal').classList.add('show');
  } catch (err) {
    console.error('openQuickAssignTruckModal error:', err);
    showToast('เกิดข้อผิดพลาด: ' + err.message, 'error');
  } finally {
    hideLoading();
  }
}

function closeQuickAssignTruckModal() {
  const modal = document.getElementById('quick-assign-truck-modal');
  if (modal) modal.classList.remove('show');
  window.quickAssignTargetTxId = null;
}

async function confirmQuickAssignTruck() {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  if (!window.quickAssignTargetTxId) return;
  const truckSelect = document.getElementById('qat-truck-number');
  const trailerSelect = document.getElementById('qat-trailer-type');
  const chosenTruck = truckSelect?.value?.trim();
  const chosenTrailer = trailerSelect?.value || 'head';

  if (!chosenTruck) {
    showToast('กรุณาเลือกรถพ่วง', 'warning');
    return;
  }

  showLoading();
  try {
    let tx = null;
    if (isDesktopApp()) {
      const res = await window.desktopDB.select('transactions', ['*'], { id: window.quickAssignTargetTxId });
      tx = res && res.length > 0 ? res[0] : null;
    } else if (sb && !isAppOffline()) {
      const { data } = await sb.from('transactions').select('*').eq('id', window.quickAssignTargetTxId).single();
      tx = data;
    }
    if (!tx) throw new Error('ไม่พบข้อมูลรายการ');

    // Decode trips from existing truck_number or parse trips
    let tripsArr = [];
    if (tx.truck_number) {
      const decoded = decodeTripsFromTruckNumber(tx.truck_number);
      if (decoded.extractedTrips && decoded.extractedTrips.length > 0) {
        tripsArr = decoded.extractedTrips;
      }
    }
    if (tripsArr.length === 0 && tx.trips_detail) {
      try { tripsArr = typeof tx.trips_detail === 'string' ? JSON.parse(tx.trips_detail) : tx.trips_detail; } catch(e){}
    }
    if (tripsArr.length === 0 && tx.trips) {
      try { tripsArr = typeof tx.trips === 'string' ? JSON.parse(tx.trips) : tx.trips; } catch(e){}
    }

    const newEncodedTruck = encodeTripsIntoTruckNumber(chosenTruck, tripsArr);
    const editorName = currentUser?.display_name || currentUser?.username || 'admin';
    const editorLabel = `${editorName} (${formatDateTime(new Date().toISOString())})`;

    if (isDesktopApp()) {
      await window.desktopDB.update('transactions', {
        truck_number: newEncodedTruck,
        trailer_type: chosenTrailer,
        confirmed_by_display_name: editorLabel,
        synced: 0
      }, { id: tx.id });

      const isUUID = (s) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
      const targetCloudId = isUUID(tx.supabase_id) ? tx.supabase_id : (isUUID(tx.id) ? tx.id : '');
      let cloudUpdated = false;

      if (sb && !isAppOffline() && targetCloudId) {
        try {
          const { error: qErr } = await sb.from('transactions').update({
            truck_number: newEncodedTruck,
            trailer_type: chosenTrailer,
            confirmed_by_display_name: editorLabel
          }).eq('id', targetCloudId);
          if (!qErr) {
            cloudUpdated = true;
            await window.desktopDB.update('transactions', { synced: 1 }, { id: tx.id });
            await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND action = "UPDATE" AND local_id = ?', [tx.id]);
          }
        } catch (e) {
          console.warn('Supabase cloud update quick truck failed:', e);
        }
      }

      if (!cloudUpdated) {
        const pendingInsert = await window.desktopDB.query(
          'SELECT id, row_data FROM sync_queue WHERE table_name = "transactions" AND action = "INSERT" AND local_id = ? LIMIT 1',
          [tx.id]
        );
        if (pendingInsert && pendingInsert.length > 0) {
          let existingPayload = {};
          try { existingPayload = JSON.parse(pendingInsert[0].row_data || '{}'); } catch (e) {}
          await window.desktopDB.update('sync_queue', {
            row_data: JSON.stringify({ ...existingPayload, truck_number: newEncodedTruck, trailer_type: chosenTrailer, confirmed_by_display_name: editorLabel })
          }, { id: pendingInsert[0].id });
        } else {
          await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND action = "UPDATE" AND local_id = ?', [tx.id]);
          await window.desktopDB.insert('sync_queue', {
            table_name: 'transactions',
            action: 'UPDATE',
            row_data: JSON.stringify({
              ...tx,
              truck_number: newEncodedTruck,
              trailer_type: chosenTrailer,
              confirmed_by_display_name: editorLabel,
              orig_member_code: tx.member_code,
              orig_date: tx.date,
              supabase_id: targetCloudId,
              id: targetCloudId || tx.id
            }),
            local_id: tx.id
          });
        }
      }
    } else if (sb && !isAppOffline()) {
      const { error: webUpdErr } = await sb.from('transactions').update({
        truck_number: newEncodedTruck,
        trailer_type: chosenTrailer,
        confirmed_by_display_name: editorLabel
      }).eq('id', tx.id);
      if (webUpdErr) throw webUpdErr;
    } else {
      throw new Error('ไม่สามารถเปลี่ยนรถพ่วงได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
    closeQuickAssignTruckModal();
    showToast(`ระบุ "${chosenTruck}" ให้คุณ ${tx.member_name} เรียบร้อยแล้ว!`, 'success');
    await filterHistory();
  } catch (err) {
    console.error('confirmQuickAssignTruck error:', err);
    showToast('เกิดข้อผิดพลาดในการบันทึก: ' + err.message, 'error');
  } finally {
    hideLoading();
  }
}

// ========== EDIT TRANSACTION ON PURCHASE PAGE ==========
// ========== TRANSACTION EDIT & HISTORY RECEIPT (MOVED TO js/purchase.js) ==========
// editingTransaction, editTransactionOnPurchasePage, cancelEditTransaction,
// showReceiptFromHistory are now in js/purchase.js

function confirmDeleteTransaction(id) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-message').innerHTML = `
    <span class="confirm-icon"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
    ต้องการลบธุรกรรมนี้ใช่หรือไม่?<br>
    <span style="font-size:0.85rem;color:var(--text-muted);">การลบจะไม่สามารถกู้คืนได้</span>
  `;
  document.getElementById('confirm-action-btn').onclick = () => deleteTransaction(id);
  modal.classList.add('show');
}

async function deleteTransaction(id) {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  if (!id) return;
  showLoading();
  try {
    if (isDesktopApp()) {
      const txRows = await window.desktopDB.select('transactions', ['*'], { id });
      const tx = (txRows && txRows.length > 0) ? txRows[0] : null;

      await window.desktopDB.delete('transactions', { id });
      await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND local_id = ?', [id]);

      if (sb && !isAppOffline() && tx) {
        let cloudDelFailed = false;
        try {
          const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          if (tx.supabase_id) {
            const { error: cErr } = await sb.from('transactions').delete().eq('id', tx.supabase_id);
            if (cErr) cloudDelFailed = true;
          } else if (tx.id && uuidRe.test(String(tx.id))) {
            await sb.from('transactions').delete().eq('id', tx.id);
          } else if (tx.member_code && tx.total_price && tx.date) {
            await sb.from('transactions').delete().match({
              member_code: tx.member_code,
              total_price: tx.total_price,
              date: tx.date
            });
          }
        } catch (cloudErr) {
          console.warn('Cloud deleteTransaction error:', cloudErr);
          cloudDelFailed = true;
        }
        if (cloudDelFailed && tx.supabase_id) {
          try {
            await window.desktopDB.insert('sync_queue', {
              table_name: 'transactions',
              local_id: id,
              action: 'DELETE',
              row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
              retry_count: 0,
              created_at: new Date().toISOString()
            });
          } catch (qErr) {}
        }
      } else if (tx && tx.supabase_id) {
        // FIX C2: Queue DELETE for cloud sync when back online (prevent resurrection)
        try {
          await window.desktopDB.insert('sync_queue', {
            table_name: 'transactions',
            local_id: id,
            action: 'DELETE',
            row_data: JSON.stringify({ supabase_id: tx.supabase_id, member_code: tx.member_code, date: tx.date, total_price: tx.total_price }),
            retry_count: 0,
            created_at: new Date().toISOString()
          });
        } catch (qErr) {
          console.warn('Failed to queue offline delete:', qErr);
        }
      }
    } else if (sb && !isAppOffline()) {
      const { data, error } = await sb.from('transactions').delete().eq('id', id).select();
      if (error) throw error;
    } else {
      throw new Error('ไม่สามารถลบรายการได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ต');
    }

    if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
    closeConfirmModal();
    await filterHistory();
    showToast('ลบธุรกรรมสำเร็จ!');
  } catch (err) {
    showToast('ลบไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
}


  // Export functions to window
  window.renderHistoryRows = renderHistoryRows;
  window.scrollHistoryToTop = scrollHistoryToTop;
  window.setHistoryPage = setHistoryPage;
  window.toggleHistoryShowAll = toggleHistoryShowAll;
  window.renderHistory = renderHistory;
  window.filterHistory = filterHistory;
  window.toggleSelectAllHistory = toggleSelectAllHistory;
  window.deselectAllHistory = deselectAllHistory;
  window.getSelectedHistoryIds = getSelectedHistoryIds;
  window.updateHistoryBatchDeleteUI = updateHistoryBatchDeleteUI;
  window.confirmDeleteSelectedHistory = confirmDeleteSelectedHistory;
  window.deleteSelectedHistory = deleteSelectedHistory;
  window.confirmDeleteAllFilteredHistory = confirmDeleteAllFilteredHistory;
  window.deleteAllFilteredHistory = deleteAllFilteredHistory;
  window.renderTruckWeights = renderTruckWeights;
  window.showTruckMembersModal = showTruckMembersModal;
  window.closeTruckMembersModal = closeTruckMembersModal;
  window.closeEditTruckDeliveryModal = closeEditTruckDeliveryModal;
  window.saveEditTruckDelivery = saveEditTruckDelivery;
  window.closeTruckDetailModal = closeTruckDetailModal;
  window.printTruckWeightsReport = printTruckWeightsReport;
  window.toggleHistoryOnlyUnassignedTruck = toggleHistoryOnlyUnassignedTruck;
  window.goToHistoryForUnassignedTruck = goToHistoryForUnassignedTruck;
  window.clearHistoryFilter = clearHistoryFilter;
  window.openQuickAssignTruckModal = openQuickAssignTruckModal;
  window.closeQuickAssignTruckModal = closeQuickAssignTruckModal;
  window.confirmQuickAssignTruck = confirmQuickAssignTruck;
  window.confirmDeleteTransaction = confirmDeleteTransaction;
  window.deleteTransaction = deleteTransaction;

})(window);
