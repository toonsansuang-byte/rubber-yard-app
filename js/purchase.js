/**
 * js/purchase.js - Rubber Purchase, Multi-Trip Scale, Truck Selection & Receipts
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * Version: 2.0 (Phase 2 Part 2 Refactoring)
 */

(function (window) {
  'use strict';

  // ========== GLOBAL STATE REFS ==========
  window.selectedMember = window.selectedMember || null;
  window.trips = window.trips || [];
  window.editingTransaction = window.editingTransaction || null;
  window.cachedSettings = window.cachedSettings || null;
  window.RUBBER_TYPES = window.RUBBER_TYPES || {
    cup: 'ยางก้อนถ้วย',
    overnight: 'ยางพักคืน',
    sheet: 'ยางแผ่นดิบ',
    latex: 'น้ำยางสด'
  };

// ========== CROSS-DEVICE FAILSAFE TRIP ENCODING HELPER ==========
function encodeTripsIntoTruckNumber(truckNum, tripDetails) {
  const baseTruck = (truckNum || '').split('__TRIPS__')[0].trim();
  if (Array.isArray(tripDetails) && tripDetails.length > 0) {
    try {
      const jsonStr = JSON.stringify(tripDetails);
      return `${baseTruck}__TRIPS__:${jsonStr}`;
    } catch (e) {
      return baseTruck;
    }
  }
  return baseTruck;
}

function extractCleanTruckNumber(truckNumStr) {
  if (!truckNumStr || typeof truckNumStr !== 'string') return truckNumStr || '';
  const idx = truckNumStr.indexOf('__TRIPS__:');
  return idx >= 0 ? truckNumStr.slice(0, idx).trim() : truckNumStr.trim();
}
window.extractCleanTruckNumber = extractCleanTruckNumber;

function decodeTripsFromTruckNumber(truckNumStr) {
  if (!truckNumStr || typeof truckNumStr !== 'string') {
    return { cleanTruckNumber: truckNumStr || '', extractedTrips: null };
  }
  const idx = truckNumStr.indexOf('__TRIPS__:');
  if (idx >= 0) {
    const cleanTruckNumber = truckNumStr.slice(0, idx).trim();
    try {
      const extractedTrips = JSON.parse(truckNumStr.slice(idx + 10));
      return { cleanTruckNumber, extractedTrips };
    } catch (e) {
      return { cleanTruckNumber, extractedTrips: null };
    }
  }
  return { cleanTruckNumber: truckNumStr, extractedTrips: null };
}

// Inline Lucide SVG icon helpers (100% offline, display-only — no emoji clutter)
const UI_ICON_SAVE = '<svg class="lucide lucide-lg" viewBox="0 0 24 24"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/></svg>';
const UI_ICON_EDIT = '<svg class="lucide lucide-lg" viewBox="0 0 24 24"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>';
const UI_ICON_CHECK = '<svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
const UI_ICON_ALERT = '<svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
const UI_ICON_TRASH = '<svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';

async function initPurchase(forceReset = false) {
  if (editingTransaction && !forceReset) {
    return;
  }

  editingTransaction = null;
  const banner = document.getElementById('purchase-edit-banner');
  const saveBtn = document.getElementById('save-transaction-btn');
  if (banner) banner.style.display = 'none';
  if (saveBtn) {
    saveBtn.innerHTML = `${UI_ICON_SAVE} <span>บันทึกธุรกรรม (Ctrl+Enter)</span>`;
    saveBtn.style.background = '';
    saveBtn.style.borderColor = '';
  }

  await loadCurrentRound();
  clearSelectedMember();
  document.getElementById('purchase-member-search').value = '';
  document.getElementById('purchase-member-list').innerHTML = '';

  // Preserve previously selected rubber type (Sticky Rubber Type)
  const preservedRubberType = document.getElementById('rubber-type')?.value || localStorage.getItem('last_selected_rubber_type') || 'cup';

  if (!cachedSettings) await loadSettings();

  document.getElementById('cart-weight').value = cachedSettings?.default_cart_weight || '';
  selectRubberType(preservedRubberType);

  const truckSelect = document.getElementById('purchase-truck-number');
  const trailerSelect = document.getElementById('purchase-trailer-type');

  // Preserve previously selected truck & trailer
  const savedTruck = truckSelect ? truckSelect.value : '';
  const savedTrailer = trailerSelect ? trailerSelect.value : 'head';

  await populatePurchaseTruckOptions(savedTruck, currentRound ? currentRound.id : null);

  if (trailerSelect && savedTrailer) {
    trailerSelect.value = savedTrailer;
  }

  // Attach keyboard event listener to member search input if needed
  const searchInput = document.getElementById('purchase-member-search');
  if (searchInput && !searchInput.dataset.hasKeydownListener) {
    searchInput.dataset.hasKeydownListener = 'true';
    searchInput.addEventListener('keydown', handlePurchaseMemberKeydown);
  }

  // Start with one trip
  trips = [{ grossWeight: 0 }];
  renderTrips();
  calculatePrice();
  updatePurchaseTruckIndicator();
}

async function populatePurchaseTruckOptions(selectedTruckVal = '', targetRoundId = null) {
  const truckSelect = document.getElementById('purchase-truck-number');
  if (!truckSelect) return;

  try {
    let existingTrucks = [];
    const roundIdToQuery = targetRoundId || (currentRound ? currentRound.id : null);
    if (isDesktopApp()) {
      let rows = [];
      if (roundIdToQuery) {
        rows = await window.desktopDB.query(
          'SELECT DISTINCT truck_number FROM transactions WHERE (round_id = ? OR round_id = (SELECT supabase_id FROM purchase_rounds WHERE id = ?) OR round_id = (SELECT id FROM purchase_rounds WHERE supabase_id = ?)) AND truck_number != ""',
          [roundIdToQuery, roundIdToQuery, String(roundIdToQuery)]
        );
      } else {
        rows = await window.desktopDB.query('SELECT DISTINCT truck_number FROM transactions WHERE truck_number != "" ORDER BY id DESC LIMIT 100');
      }
      existingTrucks = Array.from(new Set((rows || []).map(t => decodeTripsFromTruckNumber(t.truck_number).cleanTruckNumber).filter(Boolean)));
    } else if (sb && !isAppOffline()) {
      let query = sb.from('transactions').select('truck_number').neq('truck_number', '');
      if (roundIdToQuery) query = query.eq('round_id', roundIdToQuery);
      const { data: tData } = await query;
      existingTrucks = Array.from(new Set((tData || []).map(t => decodeTripsFromTruckNumber(t.truck_number).cleanTruckNumber).filter(Boolean)));
    }

    const validExistingTrucks = existingTrucks.filter(t => t && t !== 'NEW');

    let maxTruckNo = 3;
    for (const t of validExistingTrucks) {
      const m = t.match(/คันที่\s*(\d+)/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxTruckNo) maxTruckNo = n;
      }
    }

    const targetLimit = Math.max(5, maxTruckNo + 1);
    const truckList = [];
    for (let i = 1; i <= targetLimit; i++) {
      truckList.push(`คันที่ ${i}`);
    }
    for (const t of validExistingTrucks) {
      if (!truckList.includes(t)) {
        truckList.push(t);
      }
    }

    const cleanSelected = (selectedTruckVal && selectedTruckVal !== 'NEW')
      ? decodeTripsFromTruckNumber(selectedTruckVal).cleanTruckNumber
      : '';
    if (cleanSelected && cleanSelected !== 'NEW' && !truckList.includes(cleanSelected)) {
      truckList.push(cleanSelected);
    }

    truckSelect.innerHTML = '<option value="">-- ไม่ระบุ --</option>' +
      truckList.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('') +
      '<option value="NEW">+ เพิ่มรถคันใหม่...</option>';

    if (cleanSelected && cleanSelected !== 'NEW') {
      truckSelect.value = cleanSelected;
      truckSelect.dataset.prevTruck = cleanSelected;
    } else {
      truckSelect.value = '';
      truckSelect.dataset.prevTruck = '';
    }
  } catch (e) {
    console.warn('Populate truck options error:', e);
  }
}

function updatePurchaseTruckIndicator() {
  const truckNum = document.getElementById('purchase-truck-number')?.value;
  const trailerType = document.getElementById('purchase-trailer-type')?.value;
  const indicatorEl = document.getElementById('purchase-truck-indicator');

  if (!indicatorEl) return;

  if (truckNum && truckNum !== 'NEW') {
    const trailerText = trailerType === 'trailer' ? 'ตัวลูก' : 'ตัวแม่';
    indicatorEl.innerHTML = `<span class="badge badge-green" style="font-size:0.78rem; padding:3px 9px;">${UI_ICON_CHECK} ระบุรถแล้ว: ${escapeHTML(truckNum)} (${trailerText})</span>`;
  } else {
    indicatorEl.innerHTML = `<span class="badge badge-warning" style="font-size:0.78rem; padding:3px 9px;">${UI_ICON_ALERT} ยังไม่ได้เลือกรถ</span>`;
  }
}

function openAddTruckModal() {
  const selectEl = document.getElementById('purchase-truck-number');
  const modal = document.getElementById('add-truck-modal');
  const input = document.getElementById('new-truck-input');

  if (!modal || !selectEl) return;

  // Calculate next suggested truck number from select options
  let maxNo = 3;
  for (const opt of selectEl.options) {
    const m = opt.value.match(/คันที่\s*(\d+)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNo) maxNo = n;
    }
  }
  const nextSuggested = `คันที่ ${maxNo + 1}`;

  if (input) {
    input.value = nextSuggested;
  }

  modal.classList.add('show');
  setTimeout(() => {
    if (input) {
      input.focus();
      input.select();
    }
  }, 100);
}

function closeAddTruckModal() {
  const modal = document.getElementById('add-truck-modal');
  if (modal) modal.classList.remove('show');

  const selectEl = document.getElementById('purchase-truck-number');
  if (selectEl && selectEl.value === 'NEW') {
    selectEl.value = selectEl.dataset.prevTruck || '';
    updatePurchaseTruckIndicator();
  }
}

function confirmAddTruck() {
  const input = document.getElementById('new-truck-input');
  const name = (input?.value || '').trim();
  const selectEl = document.getElementById('purchase-truck-number');

  if (!name || name === 'NEW') {
    showToast('กรุณาระบุชื่อหรือหมายเลขรถ', 'warning');
    return;
  }

  if (selectEl) {
    let existingOpt = Array.from(selectEl.options).find(o => o.value === name);
    if (!existingOpt) {
      existingOpt = document.createElement('option');
      existingOpt.value = name;
      existingOpt.textContent = name;
      selectEl.insertBefore(existingOpt, selectEl.lastElementChild);
    }
    existingOpt.selected = true;
    selectEl.value = name;
    selectEl.dataset.prevTruck = name;
  }

  closeAddTruckModal();
  updatePurchaseTruckIndicator();
  showToast(`เพิ่มและเลือก "${name}" เรียบร้อยแล้ว`, 'success');
}

function onPurchaseTruckSelect(val) {
  const selectEl = document.getElementById('purchase-truck-number');
  if (val === 'NEW') {
    openAddTruckModal();
  } else {
    if (selectEl) selectEl.dataset.prevTruck = val;
    updatePurchaseTruckIndicator();
  }
}

function addTrip() {
  trips.push({ grossWeight: 0 });
  renderTrips();
  calculatePrice();
  setTimeout(() => {
    const inputs = document.querySelectorAll('.trip-gross-input');
    if (inputs.length > 0) {
      inputs[inputs.length - 1].focus();
      inputs[inputs.length - 1].select();
    }
  }, 100);
}

function removeTrip(index) {
  if (trips.length <= 1) return;
  trips.splice(index, 1);
  renderTrips();
  calculatePrice();
}

function onTripGrossKeydown(e, index) {
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (index === trips.length - 1) {
      addTrip();
    } else {
      const inputs = document.querySelectorAll('.trip-gross-input');
      if (inputs[index + 1]) {
        inputs[index + 1].focus();
        inputs[index + 1].select();
      }
    }
  }
}

function renderTrips() {
  const container = document.getElementById('trips-container');
  const cartWeight = Math.max(0, parseFloat(document.getElementById('cart-weight')?.value) || 0);

  container.innerHTML = trips.map((trip, i) => {
    const isDirectRubber = trip.grossWeight > 0 && trip.grossWeight <= cartWeight;
    const net = isDirectRubber ? trip.grossWeight : Math.max(0, trip.grossWeight - cartWeight);

    return `
      <div class="trip-item ${isDirectRubber ? 'trip-item-direct' : ''}" id="trip-item-${i}">
        <div class="trip-inputs trip-row-compact">
          <span class="trip-number">เที่ยวที่ ${i + 1}</span>
          <div class="trip-input-wrap">
            <input type="number" class="form-input trip-gross-input" data-index="${i}"
                   placeholder="น้ำหนักชั่งได้ (กก.)" step="0.01" min="0"
                   value="${trip.grossWeight || ''}"
                   oninput="onTripInput(${i}, this.value)"
                   onkeydown="onTripGrossKeydown(event, ${i})">
          </div>
          <div class="trip-net ${isDirectRubber ? 'direct-net' : ''}" id="trip-net-${i}">
            ${isDirectRubber 
              ? `สุทธิ: ${formatNumber(net)} กก. (ชั่งเฉพาะยาง)` 
              : `สุทธิ: ${formatNumber(net)} กก.`}
          </div>
          <div class="trip-del-slot">
            ${trips.length > 1 ? `<button type="button" class="btn btn-danger btn-icon btn-sm" onclick="removeTrip(${i})" title="ลบเที่ยวนี้">${UI_ICON_TRASH}</button>` : ''}
          </div>
        </div>
        <div class="trip-info-box" id="trip-direct-box-${i}" style="display: ${isDirectRubber ? 'block' : 'none'}; padding: 6px 10px; font-size: 0.78rem; margin-top: 6px;">
          ${UI_ICON_ALERT} <strong>ชั่งเฉพาะยาง / เศษยาง:</strong> น้ำหนักชั่ง (${formatNumber(trip.grossWeight)} กก.) น้อยกว่ารถเข็น (${formatNumber(cartWeight)} กก.) ระบบจึงคิดสุทธิ <strong>${formatNumber(net)} กก.</strong> โดยไม่หักรถเข็น
        </div>
      </div>
    `;
  }).join('');
}

function onTripInput(index, value) {
  const grossVal = parseFloat(value) || 0;
  trips[index].grossWeight = grossVal;

  // Live-update direct-rubber alert card without re-rendering <input> so cursor focus is preserved
  const cartWeight = Math.max(0, parseFloat(document.getElementById('cart-weight')?.value) || 0);
  const isDirectRubber = grossVal > 0 && cartWeight > 0 && grossVal <= cartWeight;
  const net = isDirectRubber ? grossVal : Math.max(0, Math.round((grossVal - cartWeight) * 100) / 100);

  const itemEl = document.getElementById(`trip-item-${index}`);
  if (itemEl) itemEl.classList.toggle('trip-item-direct', isDirectRubber);
  const netEl = document.getElementById(`trip-net-${index}`);
  if (netEl) {
    netEl.classList.toggle('direct-net', isDirectRubber);
    netEl.textContent = isDirectRubber
      ? `สุทธิ: ${formatNumber(net)} กก. (ชั่งเฉพาะยาง)`
      : `สุทธิ: ${formatNumber(net)} กก.`;
  }
  const boxEl = document.getElementById(`trip-direct-box-${index}`);
  if (boxEl) {
    boxEl.style.display = isDirectRubber ? 'block' : 'none';
    if (isDirectRubber) {
      boxEl.innerHTML = `${UI_ICON_ALERT} <strong>ชั่งเฉพาะยาง / เศษยาง (ไม่หักรถเข็น):</strong> น้ำหนักชั่ง (${formatNumber(grossVal)} กก.) น้อยกว่าหรือเท่ารถเข็น (${formatNumber(cartWeight)} กก.) ระบบจึงคิดสุทธิ <strong>${formatNumber(net)} กก.</strong> — ตรวจสอบว่าไม่ได้พิมพ์ตกเลข 0`;
    }
  }

  calculatePrice();
}

let searchTimeout;
let currentSearchMembersResults = [];
let focusedMemberIndex = -1;
let _purchaseSearchSeq = 0;

async function executeSearchPurchaseMember(q) {
  const reqSeq = ++_purchaseSearchSeq;
  const listEl = document.getElementById('purchase-member-list');
  focusedMemberIndex = -1;
  currentSearchMembersResults = [];

  if (!q) {
    if (listEl) listEl.innerHTML = '';
    return;
  }

  try {
    let members = [];
    if (isDesktopApp()) {
      const qNorm = q.padStart(3, '0');
      const qStrip = q.replace(/^0+/, '');
      
      const res = await window.desktopDB.query(
        "SELECT * FROM members WHERE code LIKE ? OR code LIKE ? OR code LIKE ? OR name LIKE ? ORDER BY code LIMIT 8",
        [`%${q}%`, `%${qNorm}%`, `%${qStrip}%`, `%${q}%`]
      );
      members = res || [];

      // If SQLite is empty, auto-seed and retry
      if (members.length === 0 && typeof SEED_MEMBERS !== 'undefined') {
        const count = await window.desktopDB.count('members');
        if (count === 0) {
          for (const sm of SEED_MEMBERS) {
            await window.desktopDB.insert('members', sm);
          }
          const retry = await window.desktopDB.query(
            "SELECT * FROM members WHERE code LIKE ? OR code LIKE ? OR code LIKE ? OR name LIKE ? ORDER BY code LIMIT 8",
            [`%${q}%`, `%${qNorm}%`, `%${qStrip}%`, `%${q}%`]
          );
          members = retry || [];
        }
      }
    } else if (sb && !isAppOffline()) {
      // Fast RAM search via getCachedWebMembers() (0ms network latency after first load!)
      if (typeof getCachedWebMembers === 'function') {
        const allWebM = await getCachedWebMembers(false);
        const qLower = q.toLowerCase();
        const qNorm = q.padStart(3, '0');
        const qStrip = q.replace(/^0+/, '');
        members = (allWebM || []).filter(m => {
          const c = String(m.code || '');
          const n = String(m.name || '').toLowerCase();
          return c.includes(q) || c.includes(qNorm) || (qStrip && c.includes(qStrip)) || n.includes(qLower);
        }).slice(0, 8);
      } else {
        const escLike = window.escapePostgrestVal ? window.escapePostgrestVal(`%${q}%`) : `%${q}%`;
        const { data } = await sb.from('members')
          .select('*')
          .or(`code.ilike.${escLike},name.ilike.${escLike}`)
          .order('code')
          .limit(8);
        members = data || [];
      }
    }

    // Ignore stale async response if user already typed a newer query
    if (reqSeq !== _purchaseSearchSeq) return;

    // Always fallback to memory SEED_MEMBERS if still not found
    if ((!members || members.length === 0) && typeof SEED_MEMBERS !== 'undefined') {
      const qLower = q.toLowerCase();
      const qNorm = q.padStart(3, '0');
      const qStrip = q.replace(/^0+/, '');
      members = SEED_MEMBERS.filter(m => 
        m.code.includes(q) || m.code.includes(qNorm) || m.code.includes(qStrip) || (m.name && m.name.toLowerCase().includes(qLower))
      ).slice(0, 8);
    }

    currentSearchMembersResults = members || [];

    if (members.length === 0) {
      listEl.innerHTML = '<div style="padding:12px;color:var(--text-muted);font-size:0.85rem;">ไม่พบสมาชิก</div>';
      return;
    }

    focusedMemberIndex = 0; // Default highlight first candidate!

    listEl.innerHTML = members.map((m, idx) => `
      <div class="member-search-item ${idx === 0 ? 'keyboard-focused' : ''}" data-index="${idx}" onclick='selectPurchaseMember(${JSON.stringify(m).replace(/'/g, "&#39;")})'>
        <span class="member-code-badge">${m.code}</span>
        <span>${m.name}</span>
      </div>
    `).join('');
  } catch (err) {
    console.error('searchPurchaseMember error:', err);
    listEl.innerHTML = '<div style="padding:12px;color:var(--danger);font-size:0.85rem;">เกิดข้อผิดพลาด</div>';
  }
}

function searchPurchaseMember(query) {
  clearTimeout(searchTimeout);

  const listEl = document.getElementById('purchase-member-list');
  const q = (query || '').trim();

  // If query is empty, clear results immediately without waiting 300ms
  if (!q) {
    if (listEl) listEl.innerHTML = '';
    focusedMemberIndex = -1;
    currentSearchMembersResults = [];
    return;
  }

  // Debounce 300ms before querying the database
  searchTimeout = setTimeout(() => {
    executeSearchPurchaseMember(q);
  }, 300);
}

async function handlePurchaseMemberKeydown(e) {
  const listEl = document.getElementById('purchase-member-list');
  const items = listEl ? listEl.querySelectorAll('.member-search-item') : [];

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (items.length === 0) return;
    focusedMemberIndex = (focusedMemberIndex + 1) % items.length;
    updateMemberKeyboardFocus(items);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (items.length === 0) return;
    focusedMemberIndex = (focusedMemberIndex - 1 + items.length) % items.length;
    updateMemberKeyboardFocus(items);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (searchTimeout) {
      clearTimeout(searchTimeout);
      if (currentSearchMembersResults.length === 0) {
        const searchInput = document.getElementById('purchase-member-search');
        if (searchInput && searchInput.value.trim()) {
          await executeSearchPurchaseMember(searchInput.value.trim());
        }
      }
    }
    if (currentSearchMembersResults.length === 0) return;

    const targetIndex = (focusedMemberIndex >= 0 && focusedMemberIndex < currentSearchMembersResults.length)
      ? focusedMemberIndex
      : 0;

    selectPurchaseMember(currentSearchMembersResults[targetIndex]);
  } else if (e.key === 'Escape') {
    listEl.innerHTML = '';
    focusedMemberIndex = -1;
  }
}

function updateMemberKeyboardFocus(items) {
  items.forEach((item, idx) => {
    if (idx === focusedMemberIndex) {
      item.classList.add('keyboard-focused');
      item.scrollIntoView({ block: 'nearest' });
    } else {
      item.classList.remove('keyboard-focused');
    }
  });
}

function selectPurchaseMember(member) {
  selectedMember = member;
  document.getElementById('purchase-member-search').value = '';
  document.getElementById('purchase-member-list').innerHTML = '';
  currentSearchMembersResults = [];
  focusedMemberIndex = -1;

  const card = document.getElementById('selected-member-info');
  card.classList.add('show');
  document.getElementById('selected-member-avatar').textContent = member.name.charAt(0);
  document.getElementById('selected-member-name').textContent = member.name;
  document.getElementById('selected-member-code').textContent = `รหัส: ${member.code}`;

  // AUTO FOCUS TRANSFER: Focus on weight input immediately!
  setTimeout(() => {
    const inputs = document.querySelectorAll('.trip-gross-input');
    if (inputs.length > 0) {
      inputs[0].focus();
      inputs[0].select();
    }
  }, 100);
}

function clearSelectedMember() {
  selectedMember = null;
  document.getElementById('selected-member-info').classList.remove('show');
}

function selectRubberType(type, savePreference = true) {
  const hiddenInput = document.getElementById('rubber-type');
  if (hiddenInput) hiddenInput.value = type;
  if (savePreference && !window.editingTransaction) {
    try { localStorage.setItem('last_selected_rubber_type', type); } catch (e) {}
  }

  const btnCup = document.getElementById('btn-type-cup');
  const btnOvernight = document.getElementById('btn-type-overnight');
  const indicator = document.getElementById('rubber-type-badge-indicator');

  if (type === 'overnight') {
    if (btnCup) {
      btnCup.className = 'btn btn-secondary rubber-type-btn';
      btnCup.style.boxShadow = '';
      btnCup.style.background = '';
      btnCup.style.borderColor = '';
      btnCup.style.color = '';
    }
    if (btnOvernight) {
      btnOvernight.className = 'btn btn-primary rubber-type-btn';
      btnOvernight.style.background = '';
      btnOvernight.style.borderColor = '';
      btnOvernight.style.color = '';
      btnOvernight.style.boxShadow = '';
    }
    if (indicator) {
      indicator.className = 'badge badge-neutral';
      indicator.textContent = 'ยางพักคืน';
    }
  } else {
    // Default to cup lump
    if (btnCup) {
      btnCup.className = 'btn btn-primary rubber-type-btn';
      btnCup.style.boxShadow = '';
      btnCup.style.background = '';
      btnCup.style.borderColor = '';
      btnCup.style.color = '';
    }
    if (btnOvernight) {
      btnOvernight.className = 'btn btn-secondary rubber-type-btn';
      btnOvernight.style.boxShadow = '';
      btnOvernight.style.background = '';
      btnOvernight.style.borderColor = '';
      btnOvernight.style.color = '';
    }
    if (indicator) {
      indicator.className = 'badge badge-neutral';
      indicator.textContent = 'ยางก้อนถ้วย';
    }
  }

  // Update starting auction price if not editing an existing transaction (clear if target type's price is 0 so stale price never lingers!)
  if (!window.editingTransaction && cachedSettings) {
    const priceEl = document.getElementById('price-per-kg');
    if (priceEl) {
      if (type === 'overnight') {
        const pOvernight = Number(cachedSettings.price_overnight);
        priceEl.value = (!isNaN(pOvernight) && pOvernight > 0) ? pOvernight : '';
      } else if (type === 'cup') {
        const pCup = Number(cachedSettings.price_cup);
        priceEl.value = (!isNaN(pCup) && pCup > 0) ? pCup : '';
      }
    }
  }

  calculatePrice();
}
window.selectRubberType = selectRubberType;

function calculatePrice() {
  const cartWeight = Math.max(0, parseFloat(document.getElementById('cart-weight').value) || 0);
  const auctionPrice = parseFloat(document.getElementById('price-per-kg').value) || 0;
  let yardFee = (cachedSettings && cachedSettings.yard_fee !== undefined && cachedSettings.yard_fee !== null && !isNaN(Number(cachedSettings.yard_fee)))
    ? Number(cachedSettings.yard_fee)
    : 0.50;
  if (editingTransaction && editingTransaction.yard_fee !== undefined && editingTransaction.yard_fee !== null && !isNaN(Number(editingTransaction.yard_fee))) {
    yardFee = parseFloat(editingTransaction.yard_fee);
  }
  const netPricePerKg = Math.round(Math.max(0, auctionPrice - yardFee) * 100) / 100;

  const netHint = document.getElementById('net-price-hint');
  if (netHint) {
    if (auctionPrice > 0 && auctionPrice <= yardFee) {
      netHint.innerHTML = `<span style="color:var(--danger);font-weight:700;">${UI_ICON_ALERT} คำเตือน: ราคาประมูล (${formatNumber(auctionPrice)} บาท) น้อยกว่าหรือเท่ากับค่าบริหารจัดการ (${formatNumber(yardFee)} บาท)!</span>`;
    } else {
      netHint.innerHTML = `<span>ราคาหลังหักค่าบริหารจัดการ (หัก -${formatNumber(yardFee)} บาท/กก.)</span> <strong>${formatNumber(netPricePerKg)} บาท/กก.</strong>`;
    }
  }

  let deductionPercent = cachedSettings?.deduction_percent || 0;
  if (editingTransaction && editingTransaction.deduction_percent !== undefined && editingTransaction.deduction_percent !== null && !isNaN(Number(editingTransaction.deduction_percent))) {
    deductionPercent = parseFloat(editingTransaction.deduction_percent);
  }

  let totalNet = 0;
  const detailHtml = [];

  trips.forEach((trip, i) => {
    if (trip.grossWeight > 0) {
      const isDirectRubber = cartWeight > 0 && trip.grossWeight <= cartWeight;
      const net = isDirectRubber ? trip.grossWeight : Math.round(Math.max(0, trip.grossWeight - cartWeight) * 100) / 100;
      trip.netWeight = net;
      totalNet = Math.round((totalNet + net) * 100) / 100;

      const netEl = document.getElementById(`trip-net-${i}`);
      if (netEl) {
        netEl.textContent = isDirectRubber 
          ? `สุทธิ: ${formatNumber(net)} กก. (ชั่งเฉพาะยาง)` 
          : `สุทธิ: ${formatNumber(net)} กก.`;
      }

      detailHtml.push(`
        <div class="calc-row" style="font-size:0.85rem;">
          <span class="label">เที่ยวที่ ${i + 1}: ${isDirectRubber ? `${formatNumber(trip.grossWeight)} กก. (ชั่งเฉพาะยาง ไม่หักรถเข็น)` : `${formatNumber(trip.grossWeight)} - ${formatNumber(cartWeight)}`}</span>
          <span class="value">${formatNumber(net)} กก.</span>
        </div>
      `);
    } else {
      trip.netWeight = 0;
      const netEl = document.getElementById(`trip-net-${i}`);
      if (netEl) {
        netEl.classList.remove('direct-net');
        netEl.textContent = 'สุทธิ: 0.00 กก.';
      }
    }
  });

  const deductionAmount = Math.round((totalNet * deductionPercent / 100) * 100) / 100;
  const finalWeight = Math.round(Math.max(0, totalNet - deductionAmount) * 100) / 100;
  const totalPrice = Math.round((finalWeight * netPricePerKg) * 100) / 100;

  const tripsDetailEl = document.getElementById('calc-trips-detail');
  if (tripsDetailEl) {
    tripsDetailEl.innerHTML = detailHtml.join('');
    tripsDetailEl.scrollTop = tripsDetailEl.scrollHeight;
  }
  document.getElementById('calc-total-net').textContent = `${formatNumber(totalNet)} กก.`;
  document.getElementById('calc-final-weight').textContent = `${formatNumber(finalWeight)} กก.`;
  document.getElementById('calc-total-price').textContent = `${formatNumber(totalPrice)} บาท`;

  document.getElementById('calc-deduction-pct').textContent = deductionPercent;
  document.getElementById('calc-deduction-amount').textContent = `- ${formatNumber(deductionAmount)} กก.`;
  document.getElementById('calc-price-per-kg').textContent = `${formatNumber(netPricePerKg)} บาท (${formatNumber(auctionPrice)} - ${formatNumber(yardFee)})`;

  const deductRow = document.getElementById('calc-deduction-row');
  if (deductRow) deductRow.style.display = deductionPercent > 0 ? 'flex' : 'none';
}

let isSavingTransaction = false;

async function saveTransaction(confirmOpts = {}) {
  if (typeof window.checkLicenseWriteAllowed === 'function' && !window.checkLicenseWriteAllowed()) return;
  if (isSavingTransaction) return;
  // Normalize backwards-compatible boolean flag vs independent warning/truck flags
  const opts = (confirmOpts === true)
    ? { skipWarnings: true, skipTruckCheck: true }
    : (confirmOpts && typeof confirmOpts === 'object' ? confirmOpts : {});

  if (!currentRound && !editingTransaction) {
    showToast('ยังไม่ได้เปิดรอบการรับซื้อ กรุณาเปิดรอบการรับซื้อก่อนทำรายการ', 'error');
    return;
  }
  if (!selectedMember) { showToast('กรุณาเลือกสมาชิก', 'error'); return; }

  const cartWeight = Math.max(0, parseFloat(document.getElementById('cart-weight').value) || 0);
  const auctionPrice = parseFloat(document.getElementById('price-per-kg').value) || 0;
  let yardFee = (cachedSettings && cachedSettings.yard_fee !== undefined && cachedSettings.yard_fee !== null && !isNaN(Number(cachedSettings.yard_fee)))
    ? Number(cachedSettings.yard_fee)
    : 0.50;
  if (editingTransaction && editingTransaction.yard_fee !== undefined && editingTransaction.yard_fee !== null && !isNaN(Number(editingTransaction.yard_fee))) {
    yardFee = parseFloat(editingTransaction.yard_fee);
  }
  const netPricePerKg = Math.round(Math.max(0, auctionPrice - yardFee) * 100) / 100;
  const rubberType = document.getElementById('rubber-type').value;
  let deductionPercent = cachedSettings?.deduction_percent || 0;
  if (editingTransaction && editingTransaction.deduction_percent !== undefined && editingTransaction.deduction_percent !== null && !isNaN(Number(editingTransaction.deduction_percent))) {
    deductionPercent = parseFloat(editingTransaction.deduction_percent);
  }

  // Direct DOM trip input reading to guarantee all on-screen trip boxes are captured
  const tripInputEls = document.querySelectorAll('.trip-gross-input');
  const domTrips = [];
  tripInputEls.forEach((inputEl) => {
    const val = parseFloat(inputEl.value) || 0;
    if (val > 0) {
      domTrips.push({ grossWeight: val });
    }
  });

  const activeTrips = domTrips.length > 0 ? domTrips : trips.filter(t => t.grossWeight > 0);
  if (activeTrips.length === 0) { showToast('กรุณากรอกน้ำหนักอย่างน้อย 1 เที่ยว', 'error'); return; }
  if (auctionPrice <= 0) { showToast('กรุณากรอกราคาประมูลต่อ กก.', 'error'); return; }

  // Check warnings: (1) low auction price, (2) direct rubber <= cartWeight (typo risk e.g. missing trailing 0), (3) outlier trip weight > 3,000 kg
  const warnings = [];
  if (auctionPrice > 0 && auctionPrice <= yardFee) {
    warnings.push(`<strong>ราคาประมูล:</strong> ราคาประมูล (${formatNumber(auctionPrice)} บาท) น้อยกว่าหรือเท่ากับค่าบริหารจัดการ (${formatNumber(yardFee)} บาท)`);
  }
  activeTrips.forEach((t, idx) => {
    if (cartWeight > 0 && t.grossWeight <= cartWeight) {
      warnings.push(`<strong>เที่ยวที่ ${idx + 1} (${formatNumber(t.grossWeight)} กก.):</strong> น้อยกว่าหรือเท่ารถเข็น (${formatNumber(cartWeight)} กก.) ระบบจะ<strong>ไม่หักน้ำหนักรถเข็น</strong> — ยืนยันว่าชั่งเฉพาะยาง (ไม่ได้พิมพ์ตกเลข 0) ใช่หรือไม่?`);
    }
    if (t.grossWeight > 3000) {
      warnings.push(`<strong>เที่ยวที่ ${idx + 1} (${formatNumber(t.grossWeight)} กก.):</strong> น้ำหนักต่อเที่ยวสูงเกิน 3,000 กก. — กรุณาตรวจสอบว่าไม่ได้พิมพ์เลขเบิ้ลหลัก`);
    }
  });

  if (warnings.length > 0 && !opts.skipWarnings) {
    openWeightWarningModal(warnings, () => saveTransaction({ ...opts, skipWarnings: true }));
    return;
  }

  let truckNumber = document.getElementById('purchase-truck-number')?.value || '';
  if (truckNumber === 'NEW') {
    truckNumber = '';
  }
  const trailerType = document.getElementById('purchase-trailer-type')?.value || 'head';

  if (!truckNumber && !opts.skipTruckCheck) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-message').innerHTML = `
      <span class="confirm-icon" style="color:var(--warning);"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
      <strong style="font-size:1.05rem;">ยังไม่ได้เลือก "รถพ่วงที่จะจัดส่งมอบ"</strong><br><br>
      รายการนี้จะถูกบันทึกโดย <strong>"ไม่ได้ระบุรถพ่วง"</strong><br>
      <small style="color:var(--text-muted);">หากต้องการจัดขึ้นรถพ่วง ให้ย้อนกลับไปเลือกรถคันที่ก่อนครับ</small>
    `;
    const actionBtn = document.getElementById('confirm-action-btn');
    actionBtn.textContent = 'ยืนยันบันทึก (ไม่ระบุรถพ่วง)';
    actionBtn.onclick = () => {
      closeConfirmModal();
      saveTransaction({ ...opts, skipTruckCheck: true });
    };
    modal.classList.add('show');
    return;
  }

  isSavingTransaction = true;
  try {
  const tripDetails = activeTrips.map((t, i) => {
    const isDirectRubber = cartWeight > 0 && t.grossWeight <= cartWeight;
    const appliedCart = isDirectRubber ? 0 : cartWeight;
    const net = isDirectRubber ? t.grossWeight : Math.round(Math.max(0, t.grossWeight - cartWeight) * 100) / 100;

    return {
      trip: i + 1,
      gross_weight: Math.round(t.grossWeight * 100) / 100,
      cart_weight: Math.round(appliedCart * 100) / 100,
      net_weight: Math.round(net * 100) / 100,
      is_direct_rubber: isDirectRubber
    };
  });

  const totalGross = Math.round(tripDetails.reduce((s, t) => s + t.gross_weight, 0) * 100) / 100;
  const totalCart = Math.round(tripDetails.reduce((s, t) => s + t.cart_weight, 0) * 100) / 100;
  const totalNet = Math.round(tripDetails.reduce((s, t) => s + t.net_weight, 0) * 100) / 100;
  const deductionAmount = Math.round((totalNet * deductionPercent / 100) * 100) / 100;
  const finalWeight = Math.round(Math.max(0, totalNet - deductionAmount) * 100) / 100;
  const totalPrice = Math.round((finalWeight * netPricePerKg) * 100) / 100;

  const encodedTruckNumber = encodeTripsIntoTruckNumber(truckNumber, tripDetails);

  showLoading();

  if (editingTransaction) {
    const editorName = currentUser?.display_name || currentUser?.username || 'ผู้ดูแลระบบ';
    const editTimestamp = formatDateTime(new Date().toISOString());
    const editorLabel = `${editorName} (${editTimestamp})`;
    // Preserve the bill's ORIGINAL frozen merchant name (never overwrite past bills with newer global setting!)
    const historicalBuyer = String(editingTransaction.auction_buyer || editingTransaction.buyer_name || '').trim();
    const tripsJsonStr = JSON.stringify(tripDetails);

    const updateDataSQLite = {
      rubber_type: rubberType,
      gross_weight: totalGross,
      cart_weight: totalCart,
      net_weight: totalNet,
      deduction_percent: deductionPercent,
      final_weight: finalWeight,
      auction_price: auctionPrice,
      yard_fee: yardFee,
      price_per_kg: netPricePerKg,
      total_price: totalPrice,
      trip_count: tripDetails.length,
      trips: tripsJsonStr,
      trips_detail: tripsJsonStr,
      member_code: selectedMember.code,
      member_name: selectedMember.name,
      member_account_no: selectedMember.account_no || '',
      buyer_name: historicalBuyer,
      auction_buyer: historicalBuyer,
      truck_number: encodedTruckNumber,
      trailer_type: trailerType,
      confirmed_by_display_name: editorLabel
    };

    // Clean cloud payload: include trips & frozen auction_buyer (graceful column-retry strips if missing on legacy DB)
    const updateDataCloud = {
      rubber_type: rubberType,
      gross_weight: totalGross,
      cart_weight: totalCart,
      net_weight: totalNet,
      deduction_percent: deductionPercent,
      final_weight: finalWeight,
      auction_price: auctionPrice,
      yard_fee: yardFee,
      price_per_kg: netPricePerKg,
      total_price: totalPrice,
      trip_count: tripDetails.length,
      trips: tripsJsonStr,
      member_code: selectedMember.code,
      member_name: selectedMember.name,
      member_account_no: selectedMember.account_no || '',
      auction_buyer: historicalBuyer,
      truck_number: encodedTruckNumber,
      trailer_type: trailerType,
      confirmed_by_display_name: editorLabel
    };

    const runCloudUpdateWithRetry = async (targetId, payloadObj) => {
      const cleanPayload = { ...payloadObj };
      let res = await sb.from('transactions').update(cleanPayload).eq('id', targetId).select();
      while (res && res.error && res.error.message && res.error.message.includes('column')) {
        const match = res.error.message.match(/Could not find the '([^']+)' column/);
        if (match && match[1] && cleanPayload[match[1]] !== undefined) {
          delete cleanPayload[match[1]];
          res = await sb.from('transactions').update(cleanPayload).eq('id', targetId).select();
        } else {
          break;
        }
      }
      return res;
    };

    try {
      const wasReturnToHistory = Boolean(window.returnToHistoryAfterEdit);
      const originalEditingTx = editingTransaction;

      if (isDesktopApp()) {
        await window.desktopDB.update('transactions', { ...updateDataSQLite, synced: 0 }, { id: originalEditingTx.id });

        const isUUID = (s) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
        let targetCloudId = isUUID(originalEditingTx.supabase_id) ? originalEditingTx.supabase_id : (isUUID(originalEditingTx.id) ? originalEditingTx.id : '');
        // Re-check latest supabase_id from SQLite in case background sync populated it while user was editing
        if (!targetCloudId && originalEditingTx.id) {
          try {
            const freshRow = await window.desktopDB.query('SELECT supabase_id FROM transactions WHERE id = ? LIMIT 1', [originalEditingTx.id]);
            if (freshRow && freshRow[0] && isUUID(freshRow[0].supabase_id)) {
              targetCloudId = freshRow[0].supabase_id;
            }
          } catch (e) {}
        }
        let cloudUpdated = false;

        if (sb && !isAppOffline()) {
          try {
            if (!targetCloudId && originalEditingTx.member_code && originalEditingTx.date) {
              // Strictly match by original member_code + date range + latest created_at order (safe for members with >20 bills)
              const txDatePrefix = String(originalEditingTx.date).slice(0, 19);
              const txTimeMs = new Date(originalEditingTx.date).getTime();
              let q = sb.from('transactions').select('id, date').eq('member_code', originalEditingTx.member_code);
              if (!isNaN(txTimeMs)) {
                const winStart = new Date(txTimeMs - 86400000).toISOString();
                const winEnd = new Date(txTimeMs + 86400000).toISOString();
                q = q.gte('date', winStart).lte('date', winEnd);
              }
              const { data: matchTxs } = await q.order('created_at', { ascending: false }).limit(50);
              const exactMatch = (matchTxs || []).find(t => {
                if (!t.date) return false;
                if (String(t.date).slice(0, 19) === txDatePrefix) return true;
                const dMs = new Date(t.date).getTime();
                return !isNaN(txTimeMs) && !isNaN(dMs) && Math.abs(dMs - txTimeMs) <= 2000;
              });
              if (exactMatch && isUUID(exactMatch.id)) {
                targetCloudId = exactMatch.id;
                await window.desktopDB.update('transactions', { supabase_id: targetCloudId }, { id: originalEditingTx.id });
              }
            }

            if (targetCloudId) {
              const res = await runCloudUpdateWithRetry(targetCloudId, updateDataCloud);
              if (!res.error && res.data && res.data.length > 0) {
                cloudUpdated = true;
                await window.desktopDB.update('transactions', { synced: 1, supabase_id: targetCloudId }, { id: originalEditingTx.id });
                await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND action = "UPDATE" AND local_id = ?', [originalEditingTx.id]);
              } else if (res.error) {
                console.warn('Direct cloud update tx error:', res.error);
              }
            }
          } catch (e) {
            console.warn('Direct cloud update tx error:', e);
          }
        }

        if (!cloudUpdated) {
          // If an unsynced INSERT for this local_id already exists in sync_queue, update that INSERT payload instead of adding a conflicting UPDATE
          const pendingInsert = await window.desktopDB.query(
            'SELECT id, row_data FROM sync_queue WHERE table_name = "transactions" AND action = "INSERT" AND local_id = ? LIMIT 1',
            [originalEditingTx.id]
          );
          if (pendingInsert && pendingInsert.length > 0) {
            let existingPayload = {};
            try { existingPayload = JSON.parse(pendingInsert[0].row_data || '{}'); } catch (e) {}
            const mergedInsert = { ...existingPayload, ...updateDataCloud };
            await window.desktopDB.update('sync_queue', { row_data: JSON.stringify(mergedInsert), retry_count: 0 }, { id: pendingInsert[0].id });
          } else {
            await window.desktopDB.run('DELETE FROM sync_queue WHERE table_name = "transactions" AND action = "UPDATE" AND local_id = ?', [originalEditingTx.id]);
            await window.desktopDB.insert('sync_queue', {
              table_name: 'transactions',
              action: 'UPDATE',
              row_data: JSON.stringify({
                ...originalEditingTx,
                ...updateDataCloud,
                orig_member_code: originalEditingTx.member_code,
                orig_date: originalEditingTx.date,
                supabase_id: targetCloudId,
                id: targetCloudId || originalEditingTx.id
              }),
              local_id: originalEditingTx.id
            });
          }
        }
      } else if (sb && !isAppOffline()) {
        const res = await runCloudUpdateWithRetry(originalEditingTx.id, updateDataCloud);
        if (res.error) throw res.error;
      } else {
        throw new Error('ไม่สามารถบันทึกการแก้ไขได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่');
      }

      const receiptObj = {
        ...originalEditingTx,
        ...updateDataSQLite
      };

      // Update local memory trips cache
      if (!window._transactionTripsCache) window._transactionTripsCache = {};
      if (receiptObj.id) window._transactionTripsCache[String(receiptObj.id)] = tripDetails;

      // Reset edit mode & clear form cleanly so stale edited data (cart_weight/price/rubber_type) never lingers on Purchase screen
      editingTransaction = null;
      const banner = document.getElementById('purchase-edit-banner');
      const saveBtn = document.getElementById('save-transaction-btn');
      if (banner) banner.style.display = 'none';
      if (saveBtn) {
        saveBtn.innerHTML = `${UI_ICON_SAVE} <span>บันทึกธุรกรรม (Ctrl+Enter)</span>`;
        saveBtn.style.background = '';
        saveBtn.style.borderColor = '';
      }
      clearSelectedMember();
      const cartEl = document.getElementById('cart-weight');
      if (cartEl) cartEl.value = cachedSettings?.default_cart_weight || '';
      const stickyRubberType = localStorage.getItem('last_selected_rubber_type') || 'cup';
      selectRubberType(stickyRubberType, false);
      const truckResetEl = document.getElementById('purchase-truck-number');
      if (truckResetEl) {
        truckResetEl.value = '';
        truckResetEl.dataset.prevTruck = '';
      }
      const trailerResetEl = document.getElementById('purchase-trailer-type');
      if (trailerResetEl) trailerResetEl.value = 'head';
      trips = [{ grossWeight: 0 }];
      renderTrips();
      calculatePrice();
      updatePurchaseTruckIndicator();

      if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
      hideLoading();
      showToast('บันทึกการแก้ไขธุรกรรมสำเร็จ!', 'success');
      showReceipt(receiptObj, wasReturnToHistory ? 'history' : 'purchase');
      return;
    } catch (updateErr) {
      hideLoading();
      console.error('Save edited transaction error:', updateErr);
      showToast('เกิดข้อผิดพลาดในการบันทึกการแก้ไข: ' + updateErr.message, 'error');
      return;
    }
  }

  const currentAuctionBuyer = cachedSettings?.auction_buyer || localStorage.getItem('setting_auction_buyer') || 'เฮียต้อม ยางพารา';

  // Guard Web App offline BEFORE creating sequence/payload so it NEVER fakes a success toast
  if (!isDesktopApp() && (!sb || isAppOffline())) {
    hideLoading();
    showToast('ไม่สามารถบันทึกได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง', 'error');
    return;
  }

  let nextSeqNo = 1;
  try {
    const targetRoundId = currentRound ? currentRound.id : null;
    if (isDesktopApp()) {
      const seqRows = targetRoundId
        ? await window.desktopDB.query(
            'SELECT MAX(COALESCE(sequence_no, 0)) as max_seq, COUNT(*) as cnt FROM transactions WHERE round_id = ? OR round_id = ?',
            [targetRoundId, currentRound?.supabase_id || String(targetRoundId)]
          )
        : await window.desktopDB.query('SELECT MAX(COALESCE(sequence_no, 0)) as max_seq, COUNT(*) as cnt FROM transactions');
      const r0 = (seqRows && seqRows[0]) ? seqRows[0] : {};
      nextSeqNo = Math.max(Number(r0.max_seq || 0), Number(r0.cnt || 0)) + 1;
    } else if (sb && !isAppOffline()) {
      let maxSeq = 0;
      try {
        let qMax = sb.from('transactions').select('sequence_no').order('sequence_no', { ascending: false, nullsFirst: false }).limit(1);
        if (targetRoundId) qMax = qMax.eq('round_id', targetRoundId);
        const { data: maxRows, error: maxErr } = await qMax;
        if (!maxErr && maxRows && maxRows.length > 0) {
          maxSeq = Number(maxRows[0].sequence_no || 0);
        }
      } catch (e) {}
      let seqQuery = sb.from('transactions').select('id', { count: 'exact', head: true });
      if (targetRoundId) seqQuery = seqQuery.eq('round_id', targetRoundId);
      const { count } = await seqQuery;
      nextSeqNo = Math.max(maxSeq, Number(count || 0)) + 1;
    }
  } catch (e) {
    nextSeqNo = 1;
  }

  try {
    // Save directly to SQLite / Supabase & Print immediately
    const payload = {
        member_code: selectedMember.code,
        member_name: selectedMember.name,
        member_account_no: selectedMember.account_no || '',
        rubber_type: rubberType,
        gross_weight: totalGross,
        cart_weight: totalCart,
        net_weight: totalNet,
        deduction_percent: deductionPercent,
        final_weight: finalWeight,
        auction_price: auctionPrice,
        yard_fee: yardFee,
        price_per_kg: netPricePerKg,
        total_price: totalPrice,
        buyer_name: currentAuctionBuyer,
        auction_buyer: currentAuctionBuyer,
        sequence_no: nextSeqNo,
        seq_no: nextSeqNo,
        queue_no: 0,
        trips: tripDetails,
        trips_detail: tripDetails,
        trip_count: tripDetails.length,
        round_id: currentRound ? currentRound.id : null,
        truck_number: encodedTruckNumber,
        trailer_type: trailerType,
        created_by_name: currentUser ? currentUser.display_name : 'ผู้ดูแลระบบ',
        created_by_display_name: currentUser ? currentUser.display_name : 'ผู้ดูแลระบบ',
        confirmed_by_display_name: '',
        date: new Date().toISOString()
      };

      let data, error;
      if (isDesktopApp()) {
        try {
          payload.sequence_no = nextSeqNo;
          payload.seq_no = nextSeqNo;

          let cloudSaved = false;
          let supabaseId = null;

          // If online, insert directly to Supabase so Machine 2 sees it via Realtime immediately!
          if (sb && !isAppOffline()) {
            try {
              const cloudPayload = { ...payload };
              if (cloudPayload.round_id && typeof cloudPayload.round_id === 'number') {
                const r = await window.desktopDB.select('purchase_rounds', ['supabase_id'], { id: cloudPayload.round_id });
                if (r && r[0] && r[0].supabase_id) cloudPayload.round_id = r[0].supabase_id;
              }
              delete cloudPayload.id;
              delete cloudPayload.trips_detail;
              delete cloudPayload.seq_no;
              delete cloudPayload.queue_no;
              delete cloudPayload.buyer_name;
              // Keep cloudPayload.auction_buyer so merchant name is frozen per bill on Cloud too!
              if (typeof cloudPayload.trips !== 'string') {
                cloudPayload.trips = JSON.stringify(cloudPayload.trips || []);
              }
              let res = await sb.from('transactions').insert(cloudPayload).select().single();
              while (res && res.error && res.error.message && res.error.message.includes('column')) {
                const match = res.error.message.match(/Could not find the '([^']+)' column/);
                if (match && match[1] && cloudPayload[match[1]] !== undefined) {
                  delete cloudPayload[match[1]];
                  res = await sb.from('transactions').insert(cloudPayload).select().single();
                } else {
                  break;
                }
              }
              if (!res.error && res.data) {
                cloudSaved = true;
                supabaseId = res.data.id;
              } else {
                console.warn('Direct Supabase insert error, fallback to local queue:', res.error);
              }
            } catch (cloudErr) {
              console.warn('Direct Supabase insert network error, fallback to local queue:', cloudErr);
            }
          }

          if (cloudSaved && supabaseId) {
            // Save to SQLite as synced — guard against Realtime racing ahead and inserting the same supabase_id first!
            const localPayload = { ...payload };
            delete localPayload.id;
            const normTripsStr = typeof payload.trips === 'string' ? payload.trips : JSON.stringify(payload.trips || []);
            const normTripsDetailStr = typeof payload.trips_detail === 'string' ? payload.trips_detail : JSON.stringify(payload.trips_detail || []);

            const existingByCloud = await window.desktopDB.query(
              'SELECT id FROM transactions WHERE supabase_id = ? LIMIT 1',
              [String(supabaseId)]
            );
            if (existingByCloud && existingByCloud.length > 0) {
              const existId = existingByCloud[0].id;
              await window.desktopDB.update('transactions', {
                sequence_no: payload.sequence_no,
                seq_no: payload.seq_no,
                buyer_name: payload.buyer_name || '',
                auction_buyer: payload.auction_buyer || '',
                trips: normTripsStr,
                trips_detail: normTripsDetailStr,
                synced: 1
              }, { id: existId });
              data = { ...payload, id: existId, supabase_id: supabaseId };
            } else {
              try {
                const inserted = await window.desktopDB.insert('transactions', {
                  ...localPayload,
                  trips: normTripsStr,
                  trips_detail: normTripsDetailStr,
                  synced: 1,
                  supabase_id: String(supabaseId)
                });
                data = { ...payload, id: inserted.id, supabase_id: supabaseId };
              } catch (insErr) {
                // Re-check if Realtime inserted this exact supabase_id concurrently (Unique Constraint race)
                const raced = await window.desktopDB.query(
                  'SELECT id FROM transactions WHERE supabase_id = ? LIMIT 1',
                  [String(supabaseId)]
                );
                if (raced && raced.length > 0) {
                  const racedId = raced[0].id;
                  await window.desktopDB.update('transactions', {
                    sequence_no: payload.sequence_no,
                    seq_no: payload.seq_no,
                    buyer_name: payload.buyer_name || '',
                    auction_buyer: payload.auction_buyer || '',
                    trips: normTripsStr,
                    trips_detail: normTripsDetailStr,
                    synced: 1
                  }, { id: racedId });
                  data = { ...payload, id: racedId, supabase_id: supabaseId };
                } else {
                  throw insErr;
                }
              }
            }
          } else {
            // Offline or network error during push -> save to SQLite & sync_queue (Failsafe guarantee!)
            data = await saveOfflineTransaction(payload);
            if (!isAppOffline()) {
              window.desktopDB.syncUpload().catch(() => {});
            }
          }
        } catch (err) {
          console.error('Desktop transaction save error, emergency fallback:', err);
          data = await saveOfflineTransaction(payload);
        }
      } else if (isAppOffline() || !sb) {
        throw new Error('ไม่สามารถบันทึกได้ขณะออฟไลน์บนเว็บแอพ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่');
      } else {
        try {
          // Strip ONLY local-only Desktop columns (preserve trips, cart_weight, auction_price, yard_fee, sequence_no!)
          const webCloudPayload = { ...payload };
          delete webCloudPayload.id;
          delete webCloudPayload.trips_detail;
          delete webCloudPayload.seq_no;
          delete webCloudPayload.queue_no;
          delete webCloudPayload.buyer_name;
          // Keep webCloudPayload.auction_buyer so Web App bills freeze merchant name permanently!
          if (typeof webCloudPayload.trips !== 'string') {
            webCloudPayload.trips = JSON.stringify(webCloudPayload.trips || []);
          }

          let res = await sb.from('transactions').insert(webCloudPayload).select().single();
          while (res && res.error && res.error.message && res.error.message.includes('column')) {
            const match = res.error.message.match(/Could not find the '([^']+)' column/);
            if (match && match[1] && webCloudPayload[match[1]] !== undefined) {
              delete webCloudPayload[match[1]];
              res = await sb.from('transactions').insert(webCloudPayload).select().single();
            } else {
              break;
            }
          }
          data = res.data;
          error = res.error;
        } catch (fetchErr) {
          error = new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกบิลได้: ' + (fetchErr.message || fetchErr));
        }
      }

      if (error) throw error;

      if (typeof window.invalidateWebCache === 'function') window.invalidateWebCache('transactions');
      const receiptObj = {
        ...(data || payload),
        buyer_name: currentAuctionBuyer,
        auction_buyer: currentAuctionBuyer,
        sequence_no: nextSeqNo,
        seq_no: nextSeqNo,
        queue_no: 0,
        trips: tripDetails,
        trips_detail: tripDetails,
        gross_weight: totalGross,
        cart_weight: totalCart,
        net_weight: totalNet,
        final_weight: finalWeight,
        price_per_kg: netPricePerKg,
        total_price: totalPrice,
        auction_price: auctionPrice,
        yard_fee: yardFee
      };

      // Save to local memory trips cache
      if (!window._transactionTripsCache) window._transactionTripsCache = {};
      if (receiptObj.id) {
        window._transactionTripsCache[String(receiptObj.id)] = tripDetails;
      }
      if (receiptObj.member_code && receiptObj.date) {
        window._transactionTripsCache[`${receiptObj.member_code}_${receiptObj.date}`] = tripDetails;
      }

      showToast(`บันทึกธุรกรรมสำเร็จ! ${tripDetails.length} เที่ยว ยอดเงิน ${formatNumber(totalPrice)} บาท`);
      showReceipt(receiptObj);
      await initPurchase();
  } catch (err) {
    showToast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
  }
  hideLoading();
  } finally {
    isSavingTransaction = false;
  }
}

function openWeightWarningModal(warnings, onConfirm) {
  const modal = document.getElementById('weight-warning-modal');
  const listEl = document.getElementById('weight-warning-list');
  const confirmBtn = document.getElementById('weight-warning-confirm-btn');

  if (listEl) {
    listEl.innerHTML = warnings.map(w => `<div style="margin-bottom:8px;"><svg class="lucide lucide-sm" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg> ${w}</div>`).join('');
  }

  if (confirmBtn) {
    confirmBtn.onclick = () => {
      closeWeightWarningModal();
      onConfirm();
    };
  }

  if (modal) modal.classList.add('show');
}

function closeWeightWarningModal() {
  const modal = document.getElementById('weight-warning-modal');
  if (modal) modal.classList.remove('show');
}

// ========== RECEIPT (100% IDENTICAL DUAL COPIES ON SINGLE PAGE) ==========
function resolveReceiptAuctionBuyer(tx) {
  const frozen = String(tx?.auction_buyer || tx?.buyer_name || '').trim();
  if (frozen) return frozen;
  // Legacy bill without frozen auction_buyer on Cloud:
  // ONLY fallback to current Settings if this bill belongs to the currently OPEN round —
  // NEVER overwrite past closed-round receipts with a newer round's merchant name!
  const txRoundId = tx?.round_id != null ? String(tx.round_id) : '';
  const openLocalId = currentRound?.id != null ? String(currentRound.id) : '';
  const openCloudId = currentRound?.supabase_id != null ? String(currentRound.supabase_id) : '';
  const isCurrentOpenRound = txRoundId && (txRoundId === openLocalId || (openCloudId && txRoundId === openCloudId));
  if (isCurrentOpenRound) {
    return String(cachedSettings?.auction_buyer || localStorage.getItem('setting_auction_buyer') || '').trim() || '-';
  }
  return '-';
}

function buildReceiptCopyHTML(tx, plantName) {
  const plantAddress = cachedSettings?.plantation_address || localStorage.getItem('setting_plantation_address') || 'เลขที่ 127 หมู่7 ต.ท่าสะแก อ.ชาติตระการ จ.พิษณุโลก';
  
  // 1. Resolve Frozen Buyer Name (Immune to future settings modification)
  const auctionBuyer = resolveReceiptAuctionBuyer(tx);

  // Format date: e.g. "9 มิ.ย. 69"
  const d = new Date(tx.date || Date.now());
  const monthNamesShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const day = d.getDate();
  const month = monthNamesShort[d.getMonth()];
  const yearShort = (d.getFullYear() + 543).toString().substring(2);
  const dateFormattedStr = `${day} ${month} ${yearShort}`;

  // Member Code format: e.g. ก00089 if code is 89
  let memberCodeFormatted = String(tx.member_code || '');
  if (!memberCodeFormatted.startsWith('ก')) {
    memberCodeFormatted = 'ก' + memberCodeFormatted.padStart(5, '0');
  }

  // Sequence No & Queue No (Per round sequence)
  let sequenceNo = tx.sequence_no || tx.seq_no || tx.queue_no || tx.sequence_number;
  if (!sequenceNo || Number(sequenceNo) === 0) {
    if (typeof currentFilteredHistory !== 'undefined' && Array.isArray(currentFilteredHistory) && currentFilteredHistory.length > 0) {
      const sameRoundTxs = currentFilteredHistory
        .filter(t => String(t.round_id || '') === String(tx.round_id || ''))
        .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
      const idx = sameRoundTxs.findIndex(t => String(t.id) === String(tx.id) || (t.member_code === tx.member_code && t.date === tx.date));
      if (idx !== -1) {
        sequenceNo = idx + 1;
      }
    }
  }
  if (!sequenceNo || Number(sequenceNo) === 0) {
    if (typeof currentMemberPortalTxList !== 'undefined' && Array.isArray(currentMemberPortalTxList) && currentMemberPortalTxList.length > 0) {
      const sameRoundTxs = currentMemberPortalTxList
        .filter(t => String(t.round_id || '') === String(tx.round_id || ''))
        .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
      const idx = sameRoundTxs.findIndex(t => String(t.id) === String(tx.id));
      if (idx !== -1) {
        sequenceNo = idx + 1;
      }
    }
  }
  if (!sequenceNo || Number(sequenceNo) === 0) {
    sequenceNo = 1;
  }
  const queueNo = 0;

  // Trips calculation (8 grid boxes matching paper form)
  let tripsArr = [];
  try {
    // Priority 1: Extract real trips embedded in truck_number column (Single Source of Truth across all devices)
    if (tx.truck_number) {
      const decoded = decodeTripsFromTruckNumber(tx.truck_number);
      if (Array.isArray(decoded.extractedTrips) && decoded.extractedTrips.length > 0) {
        tripsArr = decoded.extractedTrips;
      }
    }

    // Priority 2: Direct transaction trips array or JSON string
    if (!tripsArr || tripsArr.length === 0) {
      if (Array.isArray(tx.trips) && tx.trips.length > 0) {
        tripsArr = tx.trips;
      } else if (typeof tx.trips === 'string' && tx.trips.trim().startsWith('[') && tx.trips.trim() !== '[]') {
        tripsArr = JSON.parse(tx.trips);
      } else if (Array.isArray(tx.trips_detail) && tx.trips_detail.length > 0) {
        tripsArr = tx.trips_detail;
      } else if (typeof tx.trips_detail === 'string' && tx.trips_detail.trim().startsWith('[') && tx.trips_detail.trim() !== '[]') {
        tripsArr = JSON.parse(tx.trips_detail);
      } else if (typeof tx.trip_details === 'string' && tx.trip_details.trim().startsWith('[') && tx.trip_details.trim() !== '[]') {
        tripsArr = JSON.parse(tx.trip_details);
      }
    }

    // Priority 3: Fallback by ID/memory
    if ((!tripsArr || tripsArr.length === 0) && tx.id) {
      try {
        const cached = window._transactionTripsCache && window._transactionTripsCache[String(tx.id)];
        if (Array.isArray(cached) && cached.length > 0) tripsArr = cached;
      } catch (e) {}
    }
  } catch (e) {
    tripsArr = [];
  }

  if (!Array.isArray(tripsArr) || tripsArr.length === 0) {
    tripsArr = [{ gross_weight: tx.gross_weight || tx.net_weight, cart_weight: tx.cart_weight || 0, net_weight: tx.net_weight }];
  }

  const extractTripVal = (trip) => {
    if (typeof trip === 'number') return trip;
    if (typeof trip === 'string' && !isNaN(parseFloat(trip))) return parseFloat(trip);
    if (trip && typeof trip === 'object') {
      return trip.gross_weight !== undefined ? trip.gross_weight :
            (trip.grossWeight !== undefined ? trip.grossWeight :
            (trip.gross !== undefined ? trip.gross :
            (trip.net_weight !== undefined ? trip.net_weight : trip.netWeight)));
    }
    return undefined;
  };
  let tripGridCellsHtml = '';
  const maxBoxes = 8;
  for (let i = 0; i < maxBoxes; i++) {
    let displayVal = '-';
    if (i === maxBoxes - 1 && tripsArr.length > maxBoxes) {
      // Combine trips 8..N into the 8th cell so printed breakdown ALWAYS adds up to totalGross!
      const extraCount = tripsArr.length - (maxBoxes - 1);
      const extraSum = tripsArr.slice(maxBoxes - 1).reduce((s, t) => s + (Number(extractTripVal(t)) || 0), 0);
      displayVal = `${formatNumber(extraSum)}<div style="font-size:9px;font-weight:normal;">(รวม ${extraCount} เที่ยว)</div>`;
    } else {
      const val = extractTripVal(tripsArr[i]);
      if (val !== undefined && Number(val) > 0) displayVal = formatNumber(val);
    }
    tripGridCellsHtml += `<td style="border:1px solid #000; padding:3px 2px; width:12.5%; text-align:center; font-size:13px; font-weight:bold;">${displayVal}</td>`;
  }

  const totalGross = tripsArr.reduce((s, t) => {
    if (typeof t === 'number') return s + (isNaN(t) ? 0 : t);
    if (typeof t === 'string') return s + (parseFloat(t) || 0);
    if (t && typeof t === 'object') return s + Number(t.gross_weight ?? t.grossWeight ?? t.gross ?? t.net_weight ?? t.netWeight ?? 0);
    return s;
  }, 0);
  const sumTripCart = tripsArr.reduce((s, t) => s + ((t && typeof t === 'object') ? Number(t.cart_weight || 0) : 0), 0);
  const totalCart = (sumTripCart === 0 && Number(tx.cart_weight || 0) > 0) ? Number(tx.cart_weight) : sumTripCart;
  const finalNetWeight = Number(tx.final_weight !== undefined && tx.final_weight !== null ? tx.final_weight : (tx.net_weight !== undefined && tx.net_weight !== null ? tx.net_weight : Math.max(0, totalGross - totalCart)));

  const showPayer = cachedSettings?.show_payer_name !== false;

  let payerName = '..................................';
  if (showPayer) {
    payerName = tx.confirmed_by_display_name || tx.created_by_name || tx.created_by_display_name || currentUser?.display_name || 'ผู้ดูแลระบบ';
  }

  let creatorName = tx.created_by_display_name || tx.created_by_name || 'ผู้ดูแลระบบ';

  const _esc = typeof escapeHTML === 'function' ? escapeHTML : (v => String(v ?? ''));
  return `
    <div class="receipt-single-copy" style="font-family:'Sarabun','TH Sarabun New',sans-serif; color:#000; padding:8px 14px; background:#fff; font-size:13px; line-height:1.35; border:1px solid #000; margin-bottom:4px; box-sizing:border-box;">
      <!-- Header -->
      <div style="text-align:center; margin-bottom:6px; border-bottom:1.5px solid #000; padding-bottom:4px;">
        <div style="font-size:17px; font-weight:900; color:#000; letter-spacing:0.5px;">${_esc(plantName)}</div>
        <div style="font-size:12px; color:#111; margin-top:2px;">${_esc(plantAddress)}</div>
      </div>

      <!-- Main Form Table -->
      <table style="width:100%; border-collapse:collapse; font-size:13.5px;">
        <tr>
          <td style="width:145px; font-weight:bold; padding:2px 0;">วันที่ขายยาง</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc(dateFormattedStr)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ผู้ประมูล</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc(auctionBuyer)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ลำดับที่</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc(sequenceNo)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">เลขที่บิล/คิว</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc(queueNo)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">รหัสสมาชิก</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:15px; text-align:center; color:#000;">${_esc(memberCodeFormatted)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ชื่อสมาชิก</td>
          <td style="border-bottom:1px dotted #000; font-weight:900; font-size:15px; text-align:center;">${_esc(tx.member_name || '')}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ชื่อคนกรีด</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc(tx.member_name || '')}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ประเภทยาง</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${_esc((window.RUBBER_TYPES_MAP && window.RUBBER_TYPES_MAP[tx.rubber_type]) || (tx.rubber_type === 'overnight' ? 'ยางพักคืน' : 'ยางก้อนถ้วย'))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:3px 0; vertical-align:middle;">น้ำหนักชั่งแต่ละครั้ง</td>
          <td style="padding:2px 0;">
            <table style="width:100%; border-collapse:collapse;">
              <tr>
                ${tripGridCellsHtml}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">น้ำหนักยางรวมรถ</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${formatNumber(totalGross)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">น้ำหนักรวมรถเข็น</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${formatNumber(totalCart)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">น้ำหนักยางสุทธิ</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${formatNumber(finalNetWeight)}</td>
        </tr>
        <tr>
          <td style="font-weight:bold; padding:2px 0;">ราคา / กิโลกรัม</td>
          <td style="border-bottom:1px dotted #000; font-weight:bold; font-size:14px; text-align:center;">${formatNumber(tx.price_per_kg)}</td>
        </tr>
        <tr>
          <td style="font-weight:900; padding:4px 0; font-size:15px;">จำนวนเงิน</td>
          <td style="border-bottom:2px solid #000; font-weight:900; text-align:center; font-size:18px; color:#000;">${formatNumber(tx.total_price)} บาท</td>
        </tr>
      </table>

      <!-- Signatures Footer -->
      <div style="margin-top:14px; display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; text-align:center; font-size:11.5px;">
        <div>
          <div style="border-bottom:1px solid #000; height:18px;"></div>
          <div style="font-weight:bold; margin-top:2px;">ผู้จัดทำ</div>
        </div>
        <div>
          <div style="border-bottom:1px solid #000; height:18px;"></div>
          <div style="font-weight:bold; margin-top:2px;">ผู้จ่ายเงิน</div>
        </div>
        <div>
          <div style="border-bottom:1px solid #000; height:18px;"></div>
          <div style="font-weight:bold; margin-top:2px;">ผู้รับเงิน</div>
        </div>
      </div>
    </div>
  `;
}

let currentReceiptTx = null;
let receiptSourceSection = 'purchase';

function showReceipt(tx, source = null) {
  currentReceiptTx = tx;
  receiptSourceSection = source || currentSection || 'purchase';
  renderReceiptContent();
  document.getElementById('receipt-modal').classList.add('show');
}

function buildMobileReceiptSlipHTML(tx, plantName) {
  const _esc = typeof escapeHTML === 'function' ? escapeHTML : (v => String(v ?? ''));
  const plantAddress = cachedSettings?.plantation_address || 'ตำบลท่าสะแก อำเภอชาติตระการ จังหวัดพิษณุโลก';
  const auctionBuyer = resolveReceiptAuctionBuyer(tx);
  const d = new Date(tx.date || Date.now());
  const dateFormattedStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear() + 543} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  let memberCodeFormatted = String(tx.member_code || '');
  if (memberCodeFormatted && !memberCodeFormatted.startsWith('ก')) {
    memberCodeFormatted = 'ก' + memberCodeFormatted.padStart(5, '0');
  }

  let tripsArr = [];
  if (Array.isArray(tx.trips_detail) && tx.trips_detail.length > 0) tripsArr = tx.trips_detail;
  else if (Array.isArray(tx.trips) && tx.trips.length > 0) tripsArr = tx.trips;
  else if (typeof tx.trips === 'string' && tx.trips.startsWith('[')) {
    try { tripsArr = JSON.parse(tx.trips); } catch (e) {}
  } else if (tx.truck_number) {
    const decoded = decodeTripsFromTruckNumber(tx.truck_number);
    if (decoded.extractedTrips && decoded.extractedTrips.length > 0) tripsArr = decoded.extractedTrips;
  }

  const tripChipsHtml = tripsArr.length > 0
    ? tripsArr.map((t, idx) => {
        let v = 0;
        if (typeof t === 'number') v = isNaN(t) ? 0 : t;
        else if (typeof t === 'string') v = parseFloat(t) || 0;
        else if (t && typeof t === 'object') v = Number(t.gross_weight ?? t.grossWeight ?? t.gross ?? t.net_weight ?? t.netWeight ?? 0);
        return `<div class="m-slip-chip"><span>เที่ยว ${idx + 1}</span><strong>${formatNumber(v)} กก.</strong></div>`;
      }).join('')
    : `<div class="m-slip-chip"><span>น้ำหนักชั่ง</span><strong>${formatNumber(tx.gross_weight || tx.net_weight || 0)} กก.</strong></div>`;

  const rubberLabel = (window.RUBBER_TYPES_MAP && window.RUBBER_TYPES_MAP[tx.rubber_type]) || (tx.rubber_type === 'overnight' ? 'ยางพักคืน' : 'ยางก้อนถ้วย');
  const netWt = Number(tx.final_weight ?? tx.net_weight ?? 0);
  const pricePerKg = Number(tx.price_per_kg || 0);
  const totalPrice = Number(tx.total_price || 0);
  const totalCart = Number(tx.cart_weight || 0);
  const totalGross = Number(tx.gross_weight || (netWt + totalCart));

  return `
    <div class="m-digital-slip">
      <div class="m-slip-header">
        <div class="m-slip-plant">${_esc(plantName)}</div>
        <div class="m-slip-addr">${_esc(plantAddress)}</div>
        <div class="m-slip-badge">ใบเสร็จรับซื้อยางพารา</div>
      </div>

      <div class="m-slip-hero">
        <div class="m-slip-hero-label">ยอดเงินจ่ายสุทธิ</div>
        <div class="m-slip-hero-amount">${formatNumber(totalPrice)} <span>บาท</span></div>
        <div class="m-slip-hero-sub">${formatNumber(netWt)} กก. × ${formatNumber(pricePerKg)} บาท/กก.</div>
      </div>

      <div class="m-slip-rows">
        <div class="m-slip-row"><span>วันที่ขาย</span><strong>${_esc(dateFormattedStr)}</strong></div>
        <div class="m-slip-row"><span>สมาชิก</span><strong>${_esc(memberCodeFormatted)} ${_esc(tx.member_name || '')}</strong></div>
        <div class="m-slip-row"><span>ประเภทยาง</span><strong>${_esc(rubberLabel)}</strong></div>
        <div class="m-slip-row"><span>ผู้ประมูล</span><strong>${_esc(auctionBuyer)}</strong></div>
        <div class="m-slip-row"><span>น้ำหนักชั่งรวม</span><strong>${formatNumber(totalGross)} กก.</strong></div>
        <div class="m-slip-row"><span>หักน้ำหนักรถเข็น</span><strong>-${formatNumber(totalCart)} กก.</strong></div>
        <div class="m-slip-row"><span>น้ำหนักสุทธิ</span><strong class="m-slip-accent">${formatNumber(netWt)} กก.</strong></div>
      </div>

      <div class="m-slip-trips-box">
        <div class="m-slip-trips-title">รายละเอียดน้ำหนักแต่ละเที่ยว (${tripsArr.length || tx.trip_count || 1} เที่ยว)</div>
        <div class="m-slip-trips-grid">${tripChipsHtml}</div>
      </div>
    </div>
  `;
}

function renderReceiptContent() {
  if (!currentReceiptTx) return;
  const plantName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
  const copy1 = buildReceiptCopyHTML(currentReceiptTx, plantName);
  const copy2 = buildReceiptCopyHTML(currentReceiptTx, plantName);
  const cutLine = `<div class="receipt-cut-line" style="text-align:center; font-size:11px; margin:4px 0; color:#222; font-weight:bold;">----------------------------------------------------------------------------------------------------</div>`;

  // Always show the OFFICIAL full Committee A4 receipt form on BOTH Desktop & Mobile (no stripped text-only slip!)
  document.getElementById('receipt-content').innerHTML = `
    <div class="receipt-a4-view">
      <div class="receipt-copy-primary">${copy1}</div>
      <div class="receipt-copy-secondary">
        ${cutLine}
        ${copy2}
      </div>
    </div>
  `;
}

function closeReceiptModal() {
  document.getElementById('receipt-modal').classList.remove('show');
  if (window.returnToHistoryAfterEdit) {
    window.returnToHistoryAfterEdit = false;
    // navigateTo('history') already runs renderHistory() -> filterHistory() cleanly once
    navigateTo('history');
    return;
  }
  if (receiptSourceSection === 'purchase') {
    // navigateTo('purchase') already calls initPurchase() once cleanly — avoid duplicate overlapping calls!
    navigateTo('purchase');
    setTimeout(() => {
      const memberSearchInput = document.getElementById('purchase-member-search');
      if (memberSearchInput) memberSearchInput.focus();
    }, 220);
  }
}

function printReceipt() {
  if (!currentReceiptTx) return;

  const plantName = cachedSettings?.plantation_name || 'กลุ่มเกษตรกรชาวสวนยาง กยท.ท่าสะแก';
  const copy1 = buildReceiptCopyHTML(currentReceiptTx, plantName);
  const copy2 = buildReceiptCopyHTML(currentReceiptTx, plantName);

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <title>ใบเสร็จรับเงิน - ${currentReceiptTx.member_name}</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 4mm 6mm;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        html, body {
          width: 100%;
          margin: 0;
          padding: 0;
          background: #fff;
          font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
        }
        .page-container {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          height: 280mm;
          max-height: 282mm;
          padding: 1mm;
          box-sizing: border-box;
        }
        .receipt-single-copy {
          height: 48.5%;
          border: 1.5px solid #000;
          padding: 10px 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          box-sizing: border-box;
          background: #fff;
        }
        .receipt-cut-line {
          text-align: center;
          font-size: 11px;
          font-weight: bold;
          color: #000;
          letter-spacing: 2px;
          margin: 2px 0;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;
        }
        td {
          padding: 2.5px 0;
        }
      </style>
    </head>
    <body>
      <div class="page-container">
        ${copy1}
        <div class="receipt-cut-line">----------------------------------------------------------------------------------------------------</div>
        ${copy2}
      </div>
    </body>
    </html>
  `;

  // Hidden iframe to prevent any popup windows from sticking around
  let printFrame = document.getElementById('receipt-print-iframe');
  if (!printFrame) {
    printFrame = document.createElement('iframe');
    printFrame.id = 'receipt-print-iframe';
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
  frameDoc.write(htmlContent);
  frameDoc.close();

  // Close receipt modal immediately (handles returning to history or single clean purchase reset)
  closeReceiptModal();

  // Trigger print via iframe without popup window
  setTimeout(() => {
    printFrame.contentWindow.focus();
    printFrame.contentWindow.print();
  }, 200);
}



async function editTransactionOnPurchasePage(txId) {
  if (!txId) return;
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
      hideLoading();
      return;
    }

    editingTransaction = tx;
    window.returnToHistoryAfterEdit = true;

    // Navigate to purchase page
    navigateTo('purchase');

    // Populate Member
    selectedMember = {
      id: tx.member_id || tx.id,
      code: tx.member_code,
      name: tx.member_name,
      account_no: tx.member_account_no || ''
    };

    const searchInput = document.getElementById('purchase-member-search');
    const searchList = document.getElementById('purchase-member-list');
    if (searchInput) searchInput.value = '';
    if (searchList) searchList.innerHTML = '';

    const selInfo = document.getElementById('selected-member-info');
    const selName = document.getElementById('selected-member-name');
    const selCode = document.getElementById('selected-member-code');
    const selAvatar = document.getElementById('selected-member-avatar');
    if (selInfo) selInfo.classList.add('show');
    if (selName) selName.textContent = tx.member_name || '-';
    if (selCode) selCode.textContent = `รหัส: ${tx.member_code || '-'}`;
    if (selAvatar) selAvatar.textContent = (tx.member_name || '?').charAt(0);

    // FIX C5+H3: Use HISTORICAL yard_fee from the transaction, not current settings
    const yardFee = (tx.yard_fee !== undefined && tx.yard_fee !== null && !isNaN(Number(tx.yard_fee))) ? parseFloat(tx.yard_fee) : (cachedSettings && cachedSettings.yard_fee !== undefined ? parseFloat(cachedSettings.yard_fee) : 0.50);
    const cartEl = document.getElementById('cart-weight');
    const priceEl = document.getElementById('price-per-kg');
    // Use tx.auction_price if available, otherwise reconstruct from price_per_kg + yard_fee
    if (priceEl) priceEl.value = tx.auction_price ? Number(tx.auction_price).toFixed(2) : (Number(tx.price_per_kg || 0) + yardFee).toFixed(2);

    // Set rubber_type to match original transaction WITHOUT overwriting sticky localStorage preference
    selectRubberType(tx.rubber_type || 'cup', false);

    // Decode trips from trips/trips_detail fields FIRST (scale source of truth)
    let tripsArr = [];
    let hasDecodedTrips = false;
    try {
      if (tx.trips && typeof tx.trips === 'string' && tx.trips.trim().startsWith('[') && tx.trips.trim() !== '[]') tripsArr = JSON.parse(tx.trips);
      else if (tx.trips_detail && typeof tx.trips_detail === 'string' && tx.trips_detail.trim().startsWith('[') && tx.trips_detail.trim() !== '[]') tripsArr = JSON.parse(tx.trips_detail);
      else if (Array.isArray(tx.trips) && tx.trips.length > 0) tripsArr = tx.trips;
      else if (Array.isArray(tx.trips_detail) && tx.trips_detail.length > 0) tripsArr = tx.trips_detail;

      // Fallback: Decode from truck_number if trips was empty
      if (tripsArr.length === 0 && tx.truck_number && typeof decodeTripsFromTruckNumber === 'function') {
        const decoded = decodeTripsFromTruckNumber(tx.truck_number);
        const extracted = decoded.extractedTrips || decoded.trips;
        if (Array.isArray(extracted) && extracted.length > 0) {
          tripsArr = extracted;
        }
      }
      if (Array.isArray(tripsArr) && tripsArr.length > 0) {
        hasDecodedTrips = true;
      }
    } catch (e) {}

    // Calculate exact PER-TRIP cart weight & reconstruct full trip slots when JSON trips is missing!
    const tripCount = Math.max(1, Number(tx.trip_count) || (Array.isArray(tripsArr) && tripsArr.length > 0 ? tripsArr.length : 1));
    let perTripCart = 0;
    const deductedTrips = hasDecodedTrips
      ? tripsArr.filter(t => !t.is_direct_rubber && Number(t.cart_weight || 0) > 0)
      : [];

    if (deductedTrips.length > 0) {
      // Read exact per-trip cart weight from a non-direct trip (avoids distortion when some trips had cart_weight = 0)
      perTripCart = Math.round(Number(deductedTrips[0].cart_weight) * 100) / 100;
    } else if (tx.cart_weight !== undefined && tx.cart_weight !== null && !isNaN(Number(tx.cart_weight))) {
      perTripCart = tripCount > 0 ? Math.round((Number(tx.cart_weight) / tripCount) * 100) / 100 : Number(tx.cart_weight);
    } else {
      perTripCart = cachedSettings?.default_cart_weight || 0;
    }

    if (!hasDecodedTrips) {
      const totalCartVal = (tx.cart_weight !== undefined && tx.cart_weight !== null && !isNaN(Number(tx.cart_weight))) ? Number(tx.cart_weight) : 0;
      const storedNet = Number(tx.net_weight || tx.final_weight || 0);
      const storedGross = Number(tx.gross_weight || 0) > 0 ? Number(tx.gross_weight) : Math.round((storedNet + totalCartVal) * 100) / 100;

      if (tripCount > 1 && totalCartVal > 0 && storedGross > totalCartVal) {
        // Reconstruct all tripCount rows so perTripCart * tripCount === totalCartVal and total net === storedNet 100%
        const netPerTrip = Math.floor((storedNet / tripCount) * 100) / 100;
        const reconstructed = [];
        let accNet = 0;
        for (let i = 0; i < tripCount; i++) {
          const thisNet = (i === tripCount - 1)
            ? Math.round((storedNet - accNet) * 100) / 100
            : netPerTrip;
          accNet = Math.round((accNet + thisNet) * 100) / 100;
          reconstructed.push({
            gross_weight: Math.round((thisNet + perTripCart) * 100) / 100,
            cart_weight: perTripCart
          });
        }
        tripsArr = reconstructed;
      } else {
        // Single trip or no cart deduction: keep exact total cart weight on that single slot
        perTripCart = totalCartVal;
        tripsArr = [{ gross_weight: storedGross, cart_weight: totalCartVal }];
      }
    }
    if (cartEl) cartEl.value = perTripCart;

    trips = tripsArr.map(t => {
      if (typeof t === 'number') return { grossWeight: isNaN(t) ? 0 : t };
      if (typeof t === 'string') return { grossWeight: parseFloat(t) || 0 };
      return { grossWeight: Number(t?.gross_weight ?? t?.grossWeight ?? t?.gross ?? t?.net_weight ?? t?.netWeight ?? 0) };
    });

    renderTrips();
    calculatePrice();

    // Populate Truck & Trailer dropdown options FIRST so selecting cleanTruck never silently becomes empty!
    const cleanTruck = tx.truck_number ? decodeTripsFromTruckNumber(tx.truck_number).cleanTruckNumber : '';
    await populatePurchaseTruckOptions(cleanTruck, tx.round_id);

    const trailerSelect = document.getElementById('purchase-trailer-type');
    if (trailerSelect) {
      trailerSelect.value = tx.trailer_type || 'head';
    }
    updatePurchaseTruckIndicator();

    // Update Banner and Save Button UI
    const banner = document.getElementById('purchase-edit-banner');
    const desc = document.getElementById('purchase-edit-banner-desc');
    const saveBtn = document.getElementById('save-transaction-btn');

    if (banner) banner.style.display = 'flex';
    if (desc) desc.textContent = `สมาชิก: [${tx.member_code}] ${tx.member_name} | บันทึกเมื่อ: ${formatDateTime(tx.date || tx.created_at)}`;
    if (saveBtn) {
      saveBtn.innerHTML = `${UI_ICON_EDIT} <span>บันทึกการแก้ไขธุรกรรม (Ctrl+Enter)</span>`;
      saveBtn.style.background = '';
      saveBtn.style.borderColor = '';
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`เข้าสู่โหมดแก้ไขรายการของ ${tx.member_name}`, 'info');
  } catch (err) {
    console.error('editTransactionOnPurchasePage error:', err);
    showToast('ไม่สามารถเปิดแก้ไขรายการได้: ' + err.message, 'error');
  } finally {
    hideLoading();
  }
}

function resetPurchaseStateOnLeave() {
  if (!editingTransaction) return;
  editingTransaction = null;
  window.returnToHistoryAfterEdit = false;
  const banner = document.getElementById('purchase-edit-banner');
  const saveBtn = document.getElementById('save-transaction-btn');
  if (banner) banner.style.display = 'none';
  if (saveBtn) {
    saveBtn.innerHTML = `${UI_ICON_SAVE} <span>บันทึกธุรกรรม (Ctrl+Enter)</span>`;
    saveBtn.style.background = '';
    saveBtn.style.borderColor = '';
  }
  clearSelectedMember();
  const cartEl = document.getElementById('cart-weight');
  if (cartEl) cartEl.value = cachedSettings?.default_cart_weight || '';
  const stickyRubberType = localStorage.getItem('last_selected_rubber_type') || 'cup';
  selectRubberType(stickyRubberType, false);
  const truckEl = document.getElementById('purchase-truck-number');
  if (truckEl) {
    truckEl.value = '';
    truckEl.dataset.prevTruck = '';
  }
  const trailerEl = document.getElementById('purchase-trailer-type');
  if (trailerEl) trailerEl.value = 'head';
  trips = [{ grossWeight: 0 }];
  renderTrips();
  calculatePrice();
  updatePurchaseTruckIndicator();
}

function cancelEditTransaction() {
  editingTransaction = null;
  window.returnToHistoryAfterEdit = false;
  const banner = document.getElementById('purchase-edit-banner');
  const saveBtn = document.getElementById('save-transaction-btn');
  if (banner) banner.style.display = 'none';
  if (saveBtn) {
    saveBtn.innerHTML = `${UI_ICON_SAVE} <span>บันทึกธุรกรรม (Ctrl+Enter)</span>`;
    saveBtn.style.background = '';
    saveBtn.style.borderColor = '';
  }
  // Reset DOM fields BEFORE initPurchase(true) so stale edited rubber-type & truck never persist
  const rubberTypeEl = document.getElementById('rubber-type');
  if (rubberTypeEl) rubberTypeEl.value = localStorage.getItem('last_selected_rubber_type') || 'cup';
  const truckEl = document.getElementById('purchase-truck-number');
  if (truckEl) {
    truckEl.value = '';
    truckEl.dataset.prevTruck = '';
  }
  const trailerEl = document.getElementById('purchase-trailer-type');
  if (trailerEl) trailerEl.value = 'head';
  initPurchase(true);
  navigateTo('history');
  showToast('ยกเลิกการแก้ไขรายการแล้ว');
}

async function showReceiptFromHistory(txId) {
  try {
    let tx = null;
    if (isDesktopApp()) {
      const res = await window.desktopDB.query('SELECT * FROM transactions WHERE id = ? OR supabase_id = ?', [txId, String(txId)]);
      tx = res && res.length > 0 ? res[0] : null;
    } else if (sb && !isAppOffline()) {
      const { data } = await sb.from('transactions').select('*').eq('id', txId).single();
      tx = data;
    }
    if (tx) showReceipt(tx, 'history');
  } catch (err) {
    showToast('โหลดใบเสร็จไม่สำเร็จ', 'error');
  }
}



  // Export functions to window
  window.encodeTripsIntoTruckNumber = encodeTripsIntoTruckNumber;
  window.decodeTripsFromTruckNumber = decodeTripsFromTruckNumber;
  window.initPurchase = initPurchase;
  window.updatePurchaseTruckIndicator = updatePurchaseTruckIndicator;
  window.openAddTruckModal = openAddTruckModal;
  window.closeAddTruckModal = closeAddTruckModal;
  window.confirmAddTruck = confirmAddTruck;
  window.onPurchaseTruckSelect = onPurchaseTruckSelect;
  window.addTrip = addTrip;
  window.removeTrip = removeTrip;
  window.onTripGrossKeydown = onTripGrossKeydown;
  window.renderTrips = renderTrips;
  window.onTripInput = onTripInput;
  window.executeSearchPurchaseMember = executeSearchPurchaseMember;
  window.searchPurchaseMember = searchPurchaseMember;
  window.handlePurchaseMemberKeydown = handlePurchaseMemberKeydown;
  window.updateMemberKeyboardFocus = updateMemberKeyboardFocus;
  window.selectPurchaseMember = selectPurchaseMember;
  window.clearSelectedMember = clearSelectedMember;
  window.calculatePrice = calculatePrice;
  window.saveTransaction = saveTransaction;
  window.openWeightWarningModal = openWeightWarningModal;
  window.closeWeightWarningModal = closeWeightWarningModal;
  window.buildReceiptCopyHTML = buildReceiptCopyHTML;
  window.showReceipt = showReceipt;
  window.renderReceiptContent = renderReceiptContent;
  window.closeReceiptModal = closeReceiptModal;
  window.printReceipt = printReceipt;
  window.editTransactionOnPurchasePage = editTransactionOnPurchasePage;
  window.resetPurchaseStateOnLeave = resetPurchaseStateOnLeave;
  window.cancelEditTransaction = cancelEditTransaction;
  window.showReceiptFromHistory = showReceiptFromHistory;

})(window);
