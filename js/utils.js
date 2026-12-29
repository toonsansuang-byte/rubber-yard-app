/**
 * ========================================================
 * 🛠️ UTILITIES & SECURITY LAYER (js/utils.js)
 * Community Rubber Plantation System (ลานยางพาราชุมชน)
 * ========================================================
 */

// Secret Salt for Password Hashing (App-Level Pepper)
const APP_SECRET_SALT = 'RUBBER_YARD_SECURE_SALT_v1_2026';

// Rubber Types Mapping
const RUBBER_TYPES_MAP = {
  cup: 'ยางก้อนถ้วย',
  overnight: 'ยางพักคืน',
  sheet: 'ยางแผ่น',
  latex: 'น้ำยางสด'
};

// ========================================================
// 1. UI FEEDBACK HELPERS
// ========================================================

/**
 * แสดง Overlay โหลดข้อมูล
 */
function showLoading() {
  const el = document.getElementById('loading-overlay');
  if (el) el.classList.add('show');
}

/**
 * ซ่อน Overlay โหลดข้อมูล
 */
function hideLoading() {
  const el = document.getElementById('loading-overlay');
  if (el) el.classList.remove('show');
}

// ========================================================
// 0. OFFLINE LUCIDE SVG ICON REGISTRY (No AI Slop / Zero Emoji)
// ========================================================
const LUCIDE_ICON_PATHS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  chart: '<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>',
  fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect width="12" height="8" x="6" y="14"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  dot: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>'
};

function uiIcon(name, extraClass = '') {
  const pathStr = LUCIDE_ICON_PATHS[name] || LUCIDE_ICON_PATHS.info;
  return `<svg class="lucide${extraClass ? ' ' + extraClass : ''}" viewBox="0 0 24 24">${pathStr}</svg>`;
}

/**
 * แสดงข้อความแจ้งเตือน Toast Notification
 * @param {string} message - ข้อความที่ต้องการแสดง
 * @param {'success'|'error'|'info'|'warning'} type - ประเภทของข้อความ
 */
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const iconColors = {
    success: '#34D399',
    error: '#F87171',
    info: '#60A5FA',
    warning: '#FBBF24'
  };
  const iconNames = {
    success: 'check',
    error: 'xCircle',
    info: 'info',
    warning: 'alert'
  };
  const iconColor = iconColors[type] || '#60A5FA';
  const iconSvg = uiIcon(iconNames[type] || 'info', 'lucide-sm');
  toast.innerHTML = `<span class="toast-icon" style="color:${iconColor}; display:inline-flex; align-items:center;">${iconSvg}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

// ========================================================
// 2. STRING & FORMATTING HELPERS
// ========================================================

/**
 * ป้องกัน XSS Injection โดยแปลงอักขระพิเศษเป็น HTML Entity
 */
function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Cached Intl Formatters (20x-50x faster than recreating toLocaleString/toLocaleDateString per table row)
const TH_NUMBER_FMT = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TH_INT_FMT = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });
const TH_DATE_FMT = new Intl.DateTimeFormat('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
const TH_TIME_FMT = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit' });

/**
 * จัดรูปแบบตัวเลข ทศนิยม 2 ตำแหน่ง พร้อมใส่ลูกน้ำจุลภาค
 * @param {number|string} num 
 * @returns {string} เช่น "1,234.50"
 */
function formatNumber(num) {
  const n = Number(num || 0);
  return TH_NUMBER_FMT.format(Number.isFinite(n) ? n : 0);
}

/**
 * จัดรูปแบบวันที่เป็นภาษาไทย (เช่น 27 ก.ย. 2569)
 */
function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return TH_DATE_FMT.format(d);
}

/**
 * จัดรูปแบบเวลา (เช่น 14:30)
 */
function formatTime(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return TH_TIME_FMT.format(d);
}

/**
 * จัดรูปแบบวันและเวลาต่อกัน (เช่น 27 ก.ย. 2569 14:30) — แปลง Date แค่ครั้งเดียว
 */
function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  return TH_DATE_FMT.format(d) + ' ' + TH_TIME_FMT.format(d);
}

// ========================================================
// 2.5 ON-DEMAND LAZY SCRIPT LOADER (100% Offline-Safe)
// ========================================================
const _lazyScriptPromises = {};
function loadScriptOnce(src, checkLoadedFn) {
  try {
    if (typeof checkLoadedFn === 'function' && checkLoadedFn()) {
      return Promise.resolve(true);
    }
  } catch (e) {}
  if (_lazyScriptPromises[src]) return _lazyScriptPromises[src];
  _lazyScriptPromises[src] = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      delete _lazyScriptPromises[src];
      reject(new Error(`โหลดไฟล์ ${src} ไม่สำเร็จ`));
    };
    document.head.appendChild(s);
  });
  return _lazyScriptPromises[src];
}

function ensureXlsxLoaded() {
  return loadScriptOnce('libs/xlsx.full.min.js', () => typeof window.XLSX !== 'undefined');
}

/**
 * สร้าง HTML Badge สำหรับประเภทยาง
 */
function getRubberTypeBadge(type) {
  const classes = { cup: 'badge-gold', overnight: 'badge-blue', sheet: 'badge-green', latex: 'badge-blue' };
  const label = RUBBER_TYPES_MAP[type] || type || 'ยางก้อนถ้วย';
  return `<span class="badge ${classes[type] || 'badge-blue'}">${label}</span>`;
}

/**
 * จัดการแปลงรหัสสมาชิกให้เป็นตัวเลข 3 หลักเสมอ (เช่น '1' -> '001', 'ก00089' -> '089')
 */
function normalizeMemberCodeStr(codeRaw) {
  if (!codeRaw) return '';
  let str = String(codeRaw).trim();
  const digits = str.replace(/\D/g, '');
  if (digits) {
    const num = parseInt(digits, 10);
    if (!isNaN(num)) {
      return String(num).padStart(3, '0');
    }
    return digits.padStart(3, '0');
  }
  return str;
}

/**
 * ป้องกันอักขระพิเศษในค่าที่ส่งเข้า PostgREST .or(...) filter
 */
function escapePostgrestVal(val) {
  const s = String(val ?? '').trim();
  if (!s) return '""';
  if (/[,"()\\:]/.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return s;
}

// ========================================================
// 3. SECURITY & PROGRESSIVE PASSWORD HASHING
// ========================================================

/**
 * แฮชรหัสผ่านแบบเดิม (SHA-256 ไม่มี Salt) เพื่อตรวจสอบข้อมูลประวัติเดิม
 * @param {string} text - รหัสผ่านตัวเปล่า
 * @returns {Promise<string>} Hex string ของ SHA-256
 */
async function hashPasswordLegacy(text) {
  if (!text) return '';
  const msgUint8 = new TextEncoder().encode(String(text));
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * แฮชรหัสผ่านเวอร์ชันใหม่แบบใช้ Salt (App Secret + Unique Identifier)
 * ป้องกัน Rainbow Table Attack และการชนกันของรหัสผ่าน
 * @param {string} text - รหัสผ่าน
 * @param {string} identifier - ค่าเอกลักษณ์คงที่ เช่น username หรือ member code (ห้ามใช้เบอร์โทร)
 * @returns {Promise<string>} Salted SHA-256 Hex String
 */
async function hashPassword(text, identifier = '') {
  const cleanText = String(text || '').trim();
  if (!cleanText) return '';
  const normalizedId = String(identifier || '').trim().toLowerCase();
  const saltedPayload = `${APP_SECRET_SALT}::${normalizedId}::${cleanText}`;
  
  const msgUint8 = new TextEncoder().encode(saltedPayload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * ตรวจสอบรหัสผ่านแบบ Progressive Migration (Backward Compatibility)
 * ตรวจทั้งแบบ Salted และ Legacy หากตรงกับแบบเดิม จะแจ้งเตือนให้แอปอัปเดต Hash ลง DB อัตโนมัติ
 * 
 * @param {string} inputPassword - รหัสผ่านที่ผู้ใช้พิมพ์เข้ามา
 * @param {string} storedHash - ค่าที่เก็บอยู่ใน Database
 * @param {string} identifier - username หรือ member code
 * @returns {Promise<{ isValid: boolean, needsRehash: boolean, newHash: string|null }>}
 */
async function verifyPassword(inputPassword, storedHash, identifier = '') {
  if (!inputPassword || !storedHash) {
    return { isValid: false, needsRehash: false, newHash: null };
  }

  const rawInput = String(inputPassword).trim();
  const currentHash = String(storedHash).trim();
  const normalizedId = String(identifier || '').trim().toLowerCase();

  // 1. ตรวจสอบแบบ Salted Hash เวอร์ชันใหม่ก่อน (Priority 1)
  const calculatedSaltedHash = await hashPassword(rawInput, normalizedId);
  if (calculatedSaltedHash === currentHash) {
    return { isValid: true, needsRehash: false, newHash: null };
  }

  // 2. ตรวจสอบแบบ Legacy Hash เดิม (SHA-256 เพียวๆ)
  const calculatedLegacyHash = await hashPasswordLegacy(rawInput);
  if (calculatedLegacyHash === currentHash) {
    return { 
      isValid: true, 
      needsRehash: true, 
      newHash: calculatedSaltedHash // ส่งค่า Salted Hash ใหม่กลับไปเพื่อบันทึกลง DB
    };
  }

  // 3. ตรวจสอบแบบ Plaintext (สำหรับผู้ใช้เริ่มต้นที่ยังไม่เคยผ่านการแฮช เช่น password == code)
  if (rawInput === currentHash) {
    return { 
      isValid: true, 
      needsRehash: true, 
      newHash: calculatedSaltedHash 
    };
  }

  // ไม่ผ่านทุกเงื่อนไข
  return { isValid: false, needsRehash: false, newHash: null };
}

// ========================================================
// GLOBAL EXPORT (สำหรับ Vanilla JS และ HTML onclick)
// ========================================================
window.APP_SECRET_SALT = APP_SECRET_SALT;
window.RUBBER_TYPES_MAP = RUBBER_TYPES_MAP;
window.uiIcon = uiIcon;
window.showLoading = showLoading;
window.hideLoading = hideLoading;
window.showToast = showToast;
window.escapeHTML = escapeHTML;
window.formatNumber = formatNumber;
window.formatDate = formatDate;
window.formatTime = formatTime;
window.formatDateTime = formatDateTime;
window.getRubberTypeBadge = getRubberTypeBadge;
window.normalizeMemberCodeStr = normalizeMemberCodeStr;
window.escapePostgrestVal = escapePostgrestVal;
window.TH_INT_FMT = TH_INT_FMT;
window.loadScriptOnce = loadScriptOnce;
window.ensureXlsxLoaded = ensureXlsxLoaded;
window.hashPasswordLegacy = hashPasswordLegacy;
window.hashPassword = hashPassword;
window.verifyPassword = verifyPassword;
