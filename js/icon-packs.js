/**
 * js/icon-packs.js - Per-User Personal Icon Packs (6 Original Copyright-Free SVG Packs)
 * กลุ่มเกษตรกรทำสวนยางพาราท่าสะแก
 * - Saved independently per username in localStorage (`user_icon_pack_<username>`)
 * - Zero database schema changes, 100% offline-ready, 100% print-safe
 */
(function (window) {
  'use strict';

  const PACKS = {
    pro: {
      key: 'pro',
      name: '1. ทางการ (Pro)',
      desc: 'เส้นคมเรียบหรูมาตรฐานบัญชี เหมาะกับผู้ใหญ่และกรรมการ',
      badge: 'มาตรฐาน',
      mascot: '',
      icons: {
        dashboard: '<svg class="lucide" viewBox="0 0 24 24"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>',
        purchase: '<svg class="lucide" viewBox="0 0 24 24"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>',
        rounds: '<svg class="lucide" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
        'truck-weights': '<svg class="lucide" viewBox="0 0 24 24"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
        history: '<svg class="lucide" viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>',
        members: '<svg class="lucide" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        'store-inventory': '<svg class="lucide" viewBox="0 0 24 24"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>',
        profile: '<svg class="lucide" viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        users: '<svg class="lucide" viewBox="0 0 24 24"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>',
        settings: '<svg class="lucide" viewBox="0 0 24 24"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>'
      }
    },

    bear: {
      key: 'bear',
      name: '2. น้องหมีชาวสวน',
      desc: 'มาสคอตน้องหมีแก้มชมพูโทนอบอุ่น น่ารักสบายตา',
      badge: 'น่ารัก',
      mascot: '<svg class="ip-mascot-svg" viewBox="0 0 36 36"><circle cx="9.5" cy="10" r="5" fill="#B47B48" stroke="#5C3A1E" stroke-width="1.8"/><circle cx="26.5" cy="10" r="5" fill="#B47B48" stroke="#5C3A1E" stroke-width="1.8"/><circle cx="9.5" cy="10" r="2.5" fill="#F2C6A0"/><circle cx="26.5" cy="10" r="2.5" fill="#F2C6A0"/><circle cx="18" cy="19.5" r="11.5" fill="#C98E59" stroke="#5C3A1E" stroke-width="1.8"/><ellipse cx="18" cy="22.5" rx="5.2" ry="3.8" fill="#FCE5CD"/><circle cx="13.5" cy="17.5" r="1.5" fill="#3B2314"/><circle cx="22.5" cy="17.5" r="1.5" fill="#3B2314"/><ellipse cx="10.8" cy="20.5" rx="2.1" ry="1.3" fill="#FDA4AF" opacity="0.85"/><ellipse cx="25.2" cy="20.5" rx="2.1" ry="1.3" fill="#FDA4AF" opacity="0.85"/><ellipse cx="18" cy="21" rx="1.8" ry="1.2" fill="#3B2314"/><path d="M16 23.2q2 1.8 4 0" fill="none" stroke="#3B2314" stroke-width="1.5" stroke-linecap="round"/><path d="M21 7.5c2.5-2.2 6-1.8 6.5 1.2-2.8 1.5-5.5.8-6.5-1.2Z" fill="#22C55E" stroke="#166534" stroke-width="1.2"/></svg>',
      icons: {
        dashboard: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="4" width="22" height="20" rx="5" fill="#FEF3C7" stroke="#92400E" stroke-width="1.6"/><rect x="7" y="14" width="3.5" height="6" rx="1.2" fill="#F59E0B"/><rect x="12.2" y="10" width="3.5" height="10" rx="1.2" fill="#10B981"/><rect x="17.5" y="12.5" width="3.5" height="7.5" rx="1.2" fill="#38BDF8"/></svg>',
        purchase: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="8" cy="8" r="3.2" fill="#B47B48" stroke="#5C3A1E" stroke-width="1.5"/><circle cx="20" cy="8" r="3.2" fill="#B47B48" stroke="#5C3A1E" stroke-width="1.5"/><circle cx="14" cy="15.5" r="8.5" fill="#C98E59" stroke="#5C3A1E" stroke-width="1.6"/><ellipse cx="14" cy="18" rx="4" ry="2.8" fill="#FCE5CD"/><circle cx="10.8" cy="14.2" r="1.2" fill="#3B2314"/><circle cx="17.2" cy="14.2" r="1.2" fill="#3B2314"/><circle cx="8.6" cy="16.5" r="1.5" fill="#FDA4AF"/><circle cx="19.4" cy="16.5" r="1.5" fill="#FDA4AF"/><path d="M12.5 18.6q1.5 1.4 3 0" fill="none" stroke="#3B2314" stroke-width="1.3" stroke-linecap="round"/></svg>',
        rounds: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="5" fill="#DCFCE7" stroke="#166534" stroke-width="1.6"/><path d="M4 11.5h20" stroke="#166534" stroke-width="1.5"/><circle cx="11" cy="16" r="1.1" fill="#166534"/><circle cx="17" cy="16" r="1.1" fill="#166534"/><path d="M12.2 19q1.8 1.5 3.6 0" fill="none" stroke="#166534" stroke-width="1.4" stroke-linecap="round"/></svg>',
        'truck-weights': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="8" width="14" height="11" rx="3" fill="#BAE6FD" stroke="#0369A1" stroke-width="1.6"/><path d="M17 11h4.5l3 3.5V19H17V11Z" fill="#FEF08A" stroke="#0369A1" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="20.5" r="2.6" fill="#334155"/><circle cx="20.5" cy="20.5" r="2.6" fill="#334155"/></svg>',
        history: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="3.5" width="18" height="21" rx="4" fill="#FFF7ED" stroke="#9A3412" stroke-width="1.6"/><path d="M9 9.5h10M9 13.5h10M9 17.5h6" stroke="#EA580C" stroke-width="1.7" stroke-linecap="round"/><circle cx="18.5" cy="18.5" r="2.2" fill="#FDA4AF"/></svg>',
        members: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M5 12.5c2-4.5 16-4.5 18 0H5Z" fill="#FDE047" stroke="#854D0E" stroke-width="1.5"/><circle cx="14" cy="16.5" r="6.8" fill="#FDE6D0" stroke="#78350F" stroke-width="1.5"/><circle cx="11.5" cy="16" r="1.1" fill="#3B2314"/><circle cx="16.5" cy="16" r="1.1" fill="#3B2314"/><path d="M12.5 19q1.5 1.3 3 0" fill="none" stroke="#78350F" stroke-width="1.3" stroke-linecap="round"/></svg>',
        'store-inventory': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M4 11l2-6h16l2 6H4Z" fill="#FBCFE8" stroke="#9D174D" stroke-width="1.6" stroke-linejoin="round"/><rect x="5.5" y="11" width="17" height="12" rx="3" fill="#FFFFFF" stroke="#9D174D" stroke-width="1.6"/><circle cx="11.5" cy="16" r="1.1" fill="#9D174D"/><circle cx="16.5" cy="16" r="1.1" fill="#9D174D"/><path d="M12.5 18.5q1.5 1.4 3 0" fill="none" stroke="#9D174D" stroke-width="1.3" stroke-linecap="round"/></svg>',
        profile: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10" fill="#E0E7FF" stroke="#3730A3" stroke-width="1.6"/><circle cx="14" cy="11.5" r="3.5" fill="#FDE6D0" stroke="#3730A3" stroke-width="1.4"/><path d="M8.5 20.5c1.2-3 9.8-3 11 0" fill="#818CF8" stroke="#3730A3" stroke-width="1.4"/></svg>',
        users: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 3.5l8 3.2v6.8c0 5-3.4 8.5-8 10.5-4.6-2-8-5.5-8-10.5V6.7l8-3.2Z" fill="#DCFCE7" stroke="#166534" stroke-width="1.6"/><circle cx="11.5" cy="13" r="1.1" fill="#166534"/><circle cx="16.5" cy="13" r="1.1" fill="#166534"/><path d="M12.2 16q1.8 1.6 3.6 0" fill="none" stroke="#166534" stroke-width="1.4" stroke-linecap="round"/></svg>',
        settings: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FCE7F3" stroke="#BE185D" stroke-width="1.6"/><circle cx="14" cy="14" r="4.5" fill="#FDE047" stroke="#BE185D" stroke-width="1.5"/></svg>'
      }
    },

    chibi: {
      key: 'chibi',
      name: '3. เด็กน้อยแก้มป่อง',
      desc: 'การ์ตูนญี่ปุ่นคิ้วหนาแก้มยุ้ยกวนๆ น่ารักสดใส ต้นฉบับ 100%',
      badge: 'ยอดนิยม',
      mascot: '<svg class="ip-mascot-svg" viewBox="0 0 38 38"><path d="M8 15c0-6.5 4.8-10.5 11-10.5S30 8.5 30 15v2H8v-2Z" fill="#1E293B"/><ellipse cx="19" cy="21" rx="11.5" ry="10.2" fill="#FFE0C2" stroke="#1E293B" stroke-width="1.8"/><ellipse cx="26" cy="23.5" rx="4.5" ry="3.8" fill="#FFE0C2" stroke="#1E293B" stroke-width="1.8"/><path d="M7.5 15c2-4.8 6-6.5 11.5-6.5s9.5 1.8 11.5 6.5c-4-2-7-2.4-11.5-2.4S11.5 13 7.5 15Z" fill="#1E293B"/><rect x="10.5" y="14.2" width="5.8" height="2.4" rx="1.2" fill="#1E293B"/><rect x="20.5" y="14.2" width="5.8" height="2.4" rx="1.2" fill="#1E293B"/><circle cx="13.5" cy="19.8" r="2.2" fill="#1E293B"/><circle cx="23.2" cy="19.8" r="2.2" fill="#1E293B"/><circle cx="14.2" cy="19.1" r="0.7" fill="#FFFFFF"/><circle cx="23.9" cy="19.1" r="0.7" fill="#FFFFFF"/><ellipse cx="11.2" cy="24" rx="2.5" ry="1.6" fill="#FB7185" opacity="0.65"/><ellipse cx="25.5" cy="24" rx="2.5" ry="1.6" fill="#FB7185" opacity="0.65"/><circle cx="18.2" cy="25.8" r="2.1" fill="#F43F5E" stroke="#1E293B" stroke-width="1.2"/></svg>',
      icons: {
        dashboard: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="4" width="22" height="20" rx="5" fill="#FFE4E6" stroke="#BE123C" stroke-width="1.6"/><rect x="7" y="15" width="3.5" height="5.5" rx="1" fill="#F43F5E"/><rect x="12.2" y="11" width="3.5" height="9.5" rx="1" fill="#F59E0B"/><rect x="17.5" y="8" width="3.5" height="12.5" rx="1" fill="#10B981"/></svg>',
        purchase: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><ellipse cx="14" cy="15.5" rx="9" ry="8.2" fill="#FFE0C2" stroke="#1E293B" stroke-width="1.6"/><path d="M5.5 12c1.5-5 4.8-7 8.5-7s7 2 8.5 7c-3-1.5-5.5-1.8-8.5-1.8S8.5 10.5 5.5 12Z" fill="#1E293B"/><rect x="8.2" y="11.4" width="4.4" height="1.8" rx="0.9" fill="#1E293B"/><rect x="15.4" y="11.4" width="4.4" height="1.8" rx="0.9" fill="#1E293B"/><circle cx="10.4" cy="15.6" r="1.5" fill="#1E293B"/><circle cx="17.6" cy="15.6" r="1.5" fill="#1E293B"/><circle cx="8.2" cy="18.4" r="1.7" fill="#FB7185" opacity="0.7"/><circle cx="19.8" cy="18.4" r="1.7" fill="#FB7185" opacity="0.7"/><circle cx="14" cy="19.8" r="1.7" fill="#F43F5E" stroke="#1E293B" stroke-width="1"/></svg>',
        rounds: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="5" fill="#FEF08A" stroke="#A16207" stroke-width="1.6"/><rect x="4" y="6" width="20" height="5.5" rx="2.5" fill="#F43F5E" stroke="#A16207" stroke-width="1.4"/><circle cx="10.5" cy="16" r="1.3" fill="#1E293B"/><circle cx="17.5" cy="16" r="1.3" fill="#1E293B"/><path d="M11.5 19.2q2.5 2 5 0" fill="none" stroke="#1E293B" stroke-width="1.5" stroke-linecap="round"/></svg>',
        'truck-weights': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="8" width="14" height="11" rx="3" fill="#FDE047" stroke="#1E293B" stroke-width="1.6"/><path d="M17 11h4.5l3 3.5V19H17V11Z" fill="#FB7185" stroke="#1E293B" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="20.5" r="2.7" fill="#1E293B"/><circle cx="20.5" cy="20.5" r="2.7" fill="#1E293B"/></svg>',
        history: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="3.5" width="18" height="21" rx="4" fill="#E0F2FE" stroke="#0369A1" stroke-width="1.6"/><path d="M9 9.5h10M9 13.5h10M9 17.5h6" stroke="#0284C7" stroke-width="1.8" stroke-linecap="round"/><circle cx="19" cy="18.5" r="2.5" fill="#FDE047" stroke="#A16207" stroke-width="1.2"/></svg>',
        members: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="10.5" cy="15" r="6.5" fill="#FFE0C2" stroke="#1E293B" stroke-width="1.5"/><circle cx="18.5" cy="16" r="5.8" fill="#FFE0C2" stroke="#1E293B" stroke-width="1.5"/><circle cx="8.5" cy="15" r="1" fill="#1E293B"/><circle cx="12.5" cy="15" r="1" fill="#1E293B"/><circle cx="17" cy="15.5" r="1" fill="#1E293B"/><circle cx="20.5" cy="15.5" r="1" fill="#1E293B"/></svg>',
        'store-inventory': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="8" width="18" height="15" rx="4" fill="#DCFCE7" stroke="#15803D" stroke-width="1.6"/><path d="M9 8V6a5 5 0 0 1 10 0v2" fill="none" stroke="#15803D" stroke-width="1.6"/><circle cx="11.2" cy="14.8" r="1.2" fill="#15803D"/><circle cx="16.8" cy="14.8" r="1.2" fill="#15803D"/><path d="M12 17.8q2 1.6 4 0" fill="none" stroke="#15803D" stroke-width="1.4" stroke-linecap="round"/></svg>',
        profile: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10" fill="#FEF3C7" stroke="#B45309" stroke-width="1.6"/><circle cx="11" cy="12.5" r="1.3" fill="#1E293B"/><circle cx="17" cy="12.5" r="1.3" fill="#1E293B"/><path d="M11.5 16.8q2.5 2 5 0" fill="none" stroke="#1E293B" stroke-width="1.4" stroke-linecap="round"/></svg>',
        users: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 3.5l8 3.2v6.8c0 5-3.4 8.5-8 10.5-4.6-2-8-5.5-8-10.5V6.7l8-3.2Z" fill="#FEF08A" stroke="#1E293B" stroke-width="1.6"/><circle cx="11.2" cy="14" r="1.1" fill="#1E293B"/><circle cx="16.8" cy="14" r="1.1" fill="#1E293B"/><path d="M12 17q2 1.5 4 0" fill="none" stroke="#1E293B" stroke-width="1.3" stroke-linecap="round"/></svg>',
        settings: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FED7AA" stroke="#C2410C" stroke-width="1.6"/><circle cx="14" cy="14" r="4.8" fill="#FFFFFF" stroke="#C2410C" stroke-width="1.5"/></svg>'
      }
    },

    cat: {
      key: 'cat',
      name: '4. น้องแมวส้มเหมียว',
      desc: 'น้องแมวส้มหูตั้งหนวดจิ๋ว & อุ้งเท้าสีชมพูสุดละมุน',
      badge: 'ใหม่',
      mascot: '<svg class="ip-mascot-svg" viewBox="0 0 38 38"><path d="M8 17L7 7l8.5 5.5L8 17Z" fill="#FB923C" stroke="#7C2D12" stroke-width="1.7" stroke-linejoin="round"/><path d="M30 17l1-10-8.5 5.5L30 17Z" fill="#FB923C" stroke="#7C2D12" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 14L9 9.5l4.2 2.7" fill="#FBCFE8"/><path d="M28.5 14l.5-4.5-4.2 2.7" fill="#FBCFE8"/><ellipse cx="19" cy="21.5" rx="12" ry="10.2" fill="#FDBA74" stroke="#7C2D12" stroke-width="1.7"/><path d="M16 11.6v3M19 11.3v3.5M22 11.6v3" stroke="#EA580C" stroke-width="1.6" stroke-linecap="round"/><circle cx="14" cy="20" r="1.8" fill="#1E293B"/><circle cx="24" cy="20" r="1.8" fill="#1E293B"/><circle cx="14.6" cy="19.3" r="0.6" fill="#FFFFFF"/><circle cx="24.6" cy="19.3" r="0.6" fill="#FFFFFF"/><ellipse cx="10.8" cy="23" rx="2.1" ry="1.3" fill="#FDA4AF" opacity="0.85"/><ellipse cx="27.2" cy="23" rx="2.1" ry="1.3" fill="#FDA4AF" opacity="0.85"/><path d="M17.8 22.3h2.4l-1.2 1.4Z" fill="#F43F5E"/><path d="M16.2 24.4q1.4 1.5 2.8 0q1.4 1.5 2.8 0" fill="none" stroke="#7C2D12" stroke-width="1.4" stroke-linecap="round"/><path d="M4.5 20.5h4.5M4.5 23.2h4.2M29 20.5h4.5M29.3 23.2h4.2" stroke="#7C2D12" stroke-width="1.2" stroke-linecap="round"/></svg>',
      icons: {
        dashboard: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="4" width="22" height="20" rx="5" fill="#FFEDD5" stroke="#9A3412" stroke-width="1.6"/><rect x="7" y="14" width="3.5" height="6" rx="1.2" fill="#FB923C"/><rect x="12.2" y="10" width="3.5" height="10" rx="1.2" fill="#F472B6"/><rect x="17.5" y="12" width="3.5" height="8" rx="1.2" fill="#34D399"/></svg>',
        purchase: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M6 12L5.5 5.5 11.5 9.2" fill="#FB923C" stroke="#7C2D12" stroke-width="1.4" stroke-linejoin="round"/><path d="M22 12l.5-6.5-6 3.7" fill="#FB923C" stroke="#7C2D12" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="14" cy="16" rx="8.8" ry="7.6" fill="#FDBA74" stroke="#7C2D12" stroke-width="1.6"/><circle cx="10.8" cy="15.2" r="1.3" fill="#1E293B"/><circle cx="17.2" cy="15.2" r="1.3" fill="#1E293B"/><circle cx="8.5" cy="17.5" r="1.5" fill="#FDA4AF"/><circle cx="19.5" cy="17.5" r="1.5" fill="#FDA4AF"/><path d="M12.2 18.2q.9 1.1 1.8 0q.9 1.1 1.8 0" fill="none" stroke="#7C2D12" stroke-width="1.3" stroke-linecap="round"/></svg>',
        rounds: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M6.5 9L7 4.5l4 3" fill="#FBCFE8" stroke="#9D174D" stroke-width="1.4"/><path d="M21.5 9L21 4.5l-4 3" fill="#FBCFE8" stroke="#9D174D" stroke-width="1.4"/><rect x="4.5" y="7.5" width="19" height="16.5" rx="4.5" fill="#FFF1F2" stroke="#9D174D" stroke-width="1.6"/><circle cx="10.8" cy="15.5" r="1.2" fill="#9D174D"/><circle cx="17.2" cy="15.5" r="1.2" fill="#9D174D"/><path d="M12.2 18.2q.9 1.1 1.8 0q.9 1.1 1.8 0" fill="none" stroke="#9D174D" stroke-width="1.3" stroke-linecap="round"/></svg>',
        'truck-weights': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="8" width="14" height="11" rx="3" fill="#FED7AA" stroke="#9A3412" stroke-width="1.6"/><path d="M17 11h4.5l3 3.5V19H17V11Z" fill="#FBCFE8" stroke="#9A3412" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="20.5" r="2.6" fill="#7C2D12"/><circle cx="20.5" cy="20.5" r="2.6" fill="#7C2D12"/><circle cx="8.5" cy="13.5" r="1.1" fill="#7C2D12"/><circle cx="12.5" cy="13.5" r="1.1" fill="#7C2D12"/></svg>',
        history: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="3.5" width="18" height="21" rx="4" fill="#FFFBEB" stroke="#B45309" stroke-width="1.6"/><path d="M9 9.5h10M9 13.5h10" stroke="#F59E0B" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="14" cy="19.2" rx="3.2" ry="2.2" fill="#FDA4AF"/><circle cx="11.2" cy="16.8" r="1.1" fill="#FDA4AF"/><circle cx="14" cy="16" r="1.1" fill="#FDA4AF"/><circle cx="16.8" cy="16.8" r="1.1" fill="#FDA4AF"/></svg>',
        members: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M6 12L6 6.5l4.5 3" fill="#FDBA74" stroke="#7C2D12" stroke-width="1.3"/><path d="M22 12l0-5.5-4.5 3" fill="#FDE68A" stroke="#7C2D12" stroke-width="1.3"/><circle cx="10.5" cy="16" r="6" fill="#FDBA74" stroke="#7C2D12" stroke-width="1.5"/><circle cx="18" cy="16.5" r="5.5" fill="#FEF3C7" stroke="#7C2D12" stroke-width="1.5"/><circle cx="9" cy="15.8" r="1" fill="#1E293B"/><circle cx="12.2" cy="15.8" r="1" fill="#1E293B"/><circle cx="16.8" cy="16.2" r="1" fill="#1E293B"/><circle cx="19.8" cy="16.2" r="1" fill="#1E293B"/></svg>',
        'store-inventory': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="4.5" y="9" width="19" height="14" rx="4" fill="#FFEDD5" stroke="#9A3412" stroke-width="1.6"/><path d="M9 9V6.5a5 5 0 0 1 10 0V9" fill="none" stroke="#9A3412" stroke-width="1.6"/><ellipse cx="14" cy="16" rx="4.5" ry="2.6" fill="#38BDF8" stroke="#0369A1" stroke-width="1.2"/><path d="M18.2 16l2.6-2v4l-2.6-2Z" fill="#38BDF8" stroke="#0369A1" stroke-width="1.2"/></svg>',
        profile: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10" fill="#FFE4E6" stroke="#BE123C" stroke-width="1.6"/><ellipse cx="14" cy="16.5" rx="4" ry="3" fill="#FB7185"/><circle cx="10" cy="12" r="1.6" fill="#FB7185"/><circle cx="14" cy="10.5" r="1.6" fill="#FB7185"/><circle cx="18" cy="12" r="1.6" fill="#FB7185"/></svg>',
        users: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 3.5l8 3.2v6.8c0 5-3.4 8.5-8 10.5-4.6-2-8-5.5-8-10.5V6.7l8-3.2Z" fill="#FFEDD5" stroke="#9A3412" stroke-width="1.6"/><ellipse cx="14" cy="15.5" rx="3.4" ry="2.5" fill="#FB923C"/><circle cx="11" cy="11.8" r="1.3" fill="#FB923C"/><circle cx="14" cy="10.6" r="1.3" fill="#FB923C"/><circle cx="17" cy="11.8" r="1.3" fill="#FB923C"/></svg>',
        settings: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.6"/><ellipse cx="14" cy="16.2" rx="3.8" ry="2.8" fill="#FDA4AF"/><circle cx="10.5" cy="12" r="1.5" fill="#FDA4AF"/><circle cx="14" cy="10.6" r="1.5" fill="#FDA4AF"/><circle cx="17.5" cy="12" r="1.5" fill="#FDA4AF"/></svg>'
      }
    },

    shiba: {
      key: 'shiba',
      name: '5. น้องหมาชิบะ',
      desc: 'ชิบะอินุคิ้วกลมยิ้มแฉ่ง ร่าเริงสดใส',
      badge: 'ใหม่',
      mascot: '<svg class="ip-mascot-svg" viewBox="0 0 38 38"><path d="M7.5 16L8 7.5 15 12" fill="#D97706" stroke="#78350F" stroke-width="1.7" stroke-linejoin="round"/><path d="M30.5 16L30 7.5 23 12" fill="#D97706" stroke="#78350F" stroke-width="1.7" stroke-linejoin="round"/><ellipse cx="19" cy="21" rx="12" ry="10.4" fill="#F59E0B" stroke="#78350F" stroke-width="1.7"/><path d="M9 22.5c0-4 3.5-5.5 6.5-4.5c2 .6 2.5 2.5 3.5 2.5s1.5-1.9 3.5-2.5c3-1 6.5.5 6.5 4.5c0 4.8-4.5 8.5-10 8.5s-10-3.7-10-8.5Z" fill="#FFFBEB"/><ellipse cx="14.2" cy="16" rx="1.9" ry="1.1" fill="#FFFBEB"/><ellipse cx="23.8" cy="16" rx="1.9" ry="1.1" fill="#FFFBEB"/><circle cx="13.8" cy="19.8" r="1.7" fill="#1E293B"/><circle cx="24.2" cy="19.8" r="1.7" fill="#1E293B"/><ellipse cx="19" cy="22.4" rx="2.1" ry="1.4" fill="#1E293B"/><path d="M16.5 24.8q2.5 2.2 5 0" fill="none" stroke="#78350F" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="11" cy="23.2" rx="2" ry="1.2" fill="#FDA4AF" opacity="0.8"/><ellipse cx="27" cy="23.2" rx="2" ry="1.2" fill="#FDA4AF" opacity="0.8"/></svg>',
      icons: {
        dashboard: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="4" width="22" height="20" rx="5" fill="#FEF9C3" stroke="#854D0E" stroke-width="1.6"/><rect x="7" y="13.5" width="3.5" height="6.5" rx="1.2" fill="#D97706"/><rect x="12.2" y="9" width="3.5" height="11" rx="1.2" fill="#059669"/><rect x="17.5" y="12" width="3.5" height="8" rx="1.2" fill="#0284C7"/></svg>',
        purchase: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M6 12L6.5 6l5 3.2" fill="#D97706" stroke="#78350F" stroke-width="1.4" stroke-linejoin="round"/><path d="M22 12L21.5 6l-5 3.2" fill="#D97706" stroke="#78350F" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="14" cy="16" rx="8.8" ry="7.8" fill="#F59E0B" stroke="#78350F" stroke-width="1.6"/><ellipse cx="14" cy="18.8" rx="6.6" ry="4.6" fill="#FFFBEB"/><circle cx="10.8" cy="15.2" r="1.3" fill="#1E293B"/><circle cx="17.2" cy="15.2" r="1.3" fill="#1E293B"/><circle cx="11.2" cy="12.4" r="1" fill="#FFFBEB"/><circle cx="16.8" cy="12.4" r="1" fill="#FFFBEB"/><ellipse cx="14" cy="17.3" rx="1.5" ry="1" fill="#1E293B"/><path d="M12.2 19.2q1.8 1.6 3.6 0" fill="none" stroke="#78350F" stroke-width="1.3" stroke-linecap="round"/></svg>',
        rounds: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="5" fill="#FEF3C7" stroke="#92400E" stroke-width="1.6"/><rect x="4" y="6" width="20" height="5.5" rx="2.5" fill="#F59E0B" stroke="#92400E" stroke-width="1.4"/><path d="M10 17.5h8" stroke="#92400E" stroke-width="2" stroke-linecap="round"/><circle cx="9.5" cy="16.5" r="1.6" fill="#FFFFFF" stroke="#92400E" stroke-width="1.2"/><circle cx="18.5" cy="16.5" r="1.6" fill="#FFFFFF" stroke="#92400E" stroke-width="1.2"/></svg>',
        'truck-weights': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="8" width="14" height="11" rx="3" fill="#FDE68A" stroke="#92400E" stroke-width="1.6"/><path d="M17 11h4.5l3 3.5V19H17V11Z" fill="#A7F3D0" stroke="#065F46" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="20.5" r="2.6" fill="#78350F"/><circle cx="20.5" cy="20.5" r="2.6" fill="#78350F"/><circle cx="8.5" cy="13.5" r="1.1" fill="#78350F"/><circle cx="12.5" cy="13.5" r="1.1" fill="#78350F"/></svg>',
        history: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="3.5" width="18" height="21" rx="4" fill="#FEFCE8" stroke="#854D0E" stroke-width="1.6"/><path d="M9 9.5h10M9 13.5h10M9 17.5h6" stroke="#CA8A04" stroke-width="1.7" stroke-linecap="round"/><circle cx="18.5" cy="18.5" r="2.2" fill="#F59E0B"/></svg>',
        members: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="10.5" cy="15.5" r="6.2" fill="#F59E0B" stroke="#78350F" stroke-width="1.5"/><circle cx="10.5" cy="17.5" r="4" fill="#FFFBEB"/><circle cx="18.5" cy="16" r="5.5" fill="#FBBF24" stroke="#78350F" stroke-width="1.5"/><circle cx="18.5" cy="17.8" r="3.4" fill="#FFFBEB"/><circle cx="8.8" cy="15" r="1" fill="#1E293B"/><circle cx="12.2" cy="15" r="1" fill="#1E293B"/><circle cx="17" cy="15.5" r="1" fill="#1E293B"/><circle cx="20" cy="15.5" r="1" fill="#1E293B"/></svg>',
        'store-inventory': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M4 11l2-6h16l2 6H4Z" fill="#FDE047" stroke="#854D0E" stroke-width="1.6" stroke-linejoin="round"/><rect x="5.5" y="11" width="17" height="12" rx="3" fill="#FFFBEB" stroke="#854D0E" stroke-width="1.6"/><circle cx="11.2" cy="16" r="1.2" fill="#78350F"/><circle cx="16.8" cy="16" r="1.2" fill="#78350F"/><path d="M12.2 18.5q1.8 1.5 3.6 0" fill="none" stroke="#78350F" stroke-width="1.4" stroke-linecap="round"/></svg>',
        profile: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10" fill="#FEF3C7" stroke="#92400E" stroke-width="1.6"/><circle cx="11" cy="13" r="1.3" fill="#1E293B"/><circle cx="17" cy="13" r="1.3" fill="#1E293B"/><ellipse cx="14" cy="15.5" rx="1.6" ry="1.1" fill="#1E293B"/><path d="M11.8 17.5q2.2 1.8 4.4 0" fill="none" stroke="#78350F" stroke-width="1.4" stroke-linecap="round"/></svg>',
        users: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 3.5l8 3.2v6.8c0 5-3.4 8.5-8 10.5-4.6-2-8-5.5-8-10.5V6.7l8-3.2Z" fill="#FEF3C7" stroke="#92400E" stroke-width="1.6"/><circle cx="11.2" cy="13" r="1.1" fill="#78350F"/><circle cx="16.8" cy="13" r="1.1" fill="#78350F"/><path d="M12 16q2 1.6 4 0" fill="none" stroke="#78350F" stroke-width="1.4" stroke-linecap="round"/></svg>',
        settings: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FEF9C3" stroke="#A16207" stroke-width="1.6"/><circle cx="14" cy="14" r="4.6" fill="#F59E0B" stroke="#A16207" stroke-width="1.5"/></svg>'
      }
    },

    garden: {
      key: 'garden',
      name: '6. สวนยางสดใส',
      desc: 'พาสเทลใบไม้ยิ้ม ดอกทานตะวัน ก้อนเมฆสุดคิ้วท์',
      badge: 'ใหม่',
      mascot: '<svg class="ip-mascot-svg" viewBox="0 0 38 38"><path d="M19 6C10.5 6 7 13.5 7 20.5C7 27.5 12.2 31.5 19 31.5C25.8 31.5 31 27.5 31 20.5C31 13.5 27.5 6 19 6Z" fill="#4ADE80" stroke="#166534" stroke-width="1.8"/><path d="M19 6v4" stroke="#166534" stroke-width="2" stroke-linecap="round"/><circle cx="14.2" cy="19.5" r="1.7" fill="#14532D"/><circle cx="23.8" cy="19.5" r="1.7" fill="#14532D"/><circle cx="14.8" cy="18.8" r="0.6" fill="#FFFFFF"/><circle cx="24.4" cy="18.8" r="0.6" fill="#FFFFFF"/><ellipse cx="11.2" cy="22.5" rx="2.2" ry="1.3" fill="#FDA4AF" opacity="0.9"/><ellipse cx="26.8" cy="22.5" rx="2.2" ry="1.3" fill="#FDA4AF" opacity="0.9"/><path d="M16.2 22.8q2.8 2.4 5.6 0" fill="none" stroke="#14532D" stroke-width="1.6" stroke-linecap="round"/><circle cx="27.5" cy="11" r="3.2" fill="#FDE047" stroke="#A16207" stroke-width="1.3"/></svg>',
      icons: {
        dashboard: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/><circle cx="11" cy="13.2" r="1.2" fill="#854D0E"/><circle cx="17" cy="13.2" r="1.2" fill="#854D0E"/><circle cx="8.8" cy="15.5" r="1.4" fill="#FDA4AF"/><circle cx="19.2" cy="15.5" r="1.4" fill="#FDA4AF"/><path d="M11.8 16.5q2.2 1.8 4.4 0" fill="none" stroke="#854D0E" stroke-width="1.4" stroke-linecap="round"/></svg>',
        purchase: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 4.5C8 4.5 5.5 10 5.5 15.5C5.5 20.8 9.2 23.5 14 23.5C18.8 23.5 22.5 20.8 22.5 15.5C22.5 10 20 4.5 14 4.5Z" fill="#4ADE80" stroke="#166534" stroke-width="1.6"/><circle cx="10.8" cy="14.8" r="1.2" fill="#14532D"/><circle cx="17.2" cy="14.8" r="1.2" fill="#14532D"/><circle cx="8.8" cy="17" r="1.4" fill="#FDA4AF"/><circle cx="19.2" cy="17" r="1.4" fill="#FDA4AF"/><path d="M12 17.5q2 1.6 4 0" fill="none" stroke="#14532D" stroke-width="1.4" stroke-linecap="round"/></svg>',
        rounds: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M7.5 21h13a4.5 4.5 0 0 0 .8-8.9A6 6 0 0 0 9.6 10.5A4.8 4.8 0 0 0 7.5 21Z" fill="#BAE6FD" stroke="#0369A1" stroke-width="1.6"/><circle cx="11.5" cy="15.5" r="1.1" fill="#0369A1"/><circle cx="16.5" cy="15.5" r="1.1" fill="#0369A1"/><path d="M12.5 17.8q1.5 1.3 3 0" fill="none" stroke="#0369A1" stroke-width="1.3" stroke-linecap="round"/></svg>',
        'truck-weights': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="3" y="8" width="14" height="11" rx="3" fill="#A7F3D0" stroke="#047857" stroke-width="1.6"/><path d="M17 11h4.5l3 3.5V19H17V11Z" fill="#FDE047" stroke="#047857" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="20.5" r="2.6" fill="#065F46"/><circle cx="20.5" cy="20.5" r="2.6" fill="#065F46"/></svg>',
        history: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><rect x="5" y="3.5" width="18" height="21" rx="4" fill="#ECFDF5" stroke="#047857" stroke-width="1.6"/><path d="M9 9.5h10M9 13.5h10M9 17.5h6" stroke="#10B981" stroke-width="1.7" stroke-linecap="round"/><circle cx="18.5" cy="18.5" r="2.3" fill="#FDE047" stroke="#A16207" stroke-width="1.1"/></svg>',
        members: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#FDE047" stroke="#CA8A04" stroke-width="1.5" stroke-dasharray="4 2"/><circle cx="14" cy="14" r="6.2" fill="#FDE68A" stroke="#92400E" stroke-width="1.5"/><circle cx="11.8" cy="13.5" r="1.1" fill="#78350F"/><circle cx="16.2" cy="13.5" r="1.1" fill="#78350F"/><path d="M12.2 16q1.8 1.5 3.6 0" fill="none" stroke="#78350F" stroke-width="1.3" stroke-linecap="round"/></svg>',
        'store-inventory': '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M4 11l2-6h16l2 6H4Z" fill="#86EFAC" stroke="#15803D" stroke-width="1.6" stroke-linejoin="round"/><rect x="5.5" y="11" width="17" height="12" rx="3" fill="#FFFFFF" stroke="#15803D" stroke-width="1.6"/><circle cx="11.5" cy="16" r="1.1" fill="#15803D"/><circle cx="16.5" cy="16" r="1.1" fill="#15803D"/><path d="M12.5 18.5q1.5 1.4 3 0" fill="none" stroke="#15803D" stroke-width="1.3" stroke-linecap="round"/></svg>',
        profile: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10" fill="#FCE7F3" stroke="#BE185D" stroke-width="1.6"/><circle cx="14" cy="14" r="4.5" fill="#FDE047" stroke="#BE185D" stroke-width="1.4"/></svg>',
        users: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><path d="M14 3.5l8 3.2v6.8c0 5-3.4 8.5-8 10.5-4.6-2-8-5.5-8-10.5V6.7l8-3.2Z" fill="#D1FAE5" stroke="#047857" stroke-width="1.6"/><path d="M14 9.5c-2.5 0-4 2-4 4.5s1.8 4 4 4s4-1.5 4-4s-1.5-4.5-4-4.5Z" fill="#34D399"/></svg>',
        settings: '<svg class="ip-cute-svg" viewBox="0 0 28 28"><circle cx="14" cy="14" r="9.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/><circle cx="14" cy="14" r="4.5" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.5"/></svg>'
      }
    }
  };

  const PACK_ORDER = ['pro', 'bear', 'chibi', 'cat', 'shiba', 'garden'];
  const NAV_KEYS = [
    'dashboard', 'purchase', 'rounds', 'truck-weights', 'history',
    'members', 'store-inventory', 'profile', 'users', 'settings'
  ];
  const MOBILE_NAV_MAP = {
    'mnav-dashboard': 'dashboard',
    'mnav-purchase': 'purchase',
    'mnav-history': 'history',
    'mnav-store-inventory': 'store-inventory'
  };

  function getActiveUserKey() {
    const uname = String(window.currentUser?.username || '').trim().toLowerCase();
    return uname || 'default';
  }

  function getStorageKey(userKey) {
    return `user_icon_pack_${userKey || getActiveUserKey()}`;
  }

  function hasPack(key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(PACKS, key);
  }

  function getCurrentUserIconPackKey() {
    try {
      const saved = localStorage.getItem(getStorageKey());
      if (hasPack(saved)) return saved;
    } catch (e) {}
    return 'pro';
  }

  function applyUserIconPack(overridePackKey = null) {
    const key = hasPack(overridePackKey) ? overridePackKey : getCurrentUserIconPackKey();
    const pack = PACKS[key] || PACKS.pro;

    // 1. Update Left Sidebar Navigation Icons (preserve text, id, onclick 100%)
    NAV_KEYS.forEach(navKey => {
      const linkEl = document.getElementById(`nav-${navKey}`);
      if (!linkEl) return;
      const iconSpan = linkEl.querySelector('.nav-icon');
      if (iconSpan && pack.icons[navKey]) {
        iconSpan.innerHTML = pack.icons[navKey];
      }
    });

    // 2. Update Mobile Bottom Navigation Icons
    Object.entries(MOBILE_NAV_MAP).forEach(([btnId, navKey]) => {
      const btn = document.getElementById(btnId);
      if (!btn || !pack.icons[navKey]) return;
      const oldSvg = btn.querySelector('svg');
      if (oldSvg) {
        const temp = document.createElement('div');
        temp.innerHTML = pack.icons[navKey];
        const newSvg = temp.firstElementChild;
        if (newSvg) oldSvg.replaceWith(newSvg);
      }
    });

    // 3. Update Sidebar User Avatar (mascot on cute packs, initial letter on Pro)
    const avatarEl = document.getElementById('sidebar-user-avatar');
    if (avatarEl) {
      if (!avatarEl.dataset.origInitial && avatarEl.textContent && avatarEl.textContent.trim().length <= 2) {
        avatarEl.dataset.origInitial = avatarEl.textContent.trim();
      }
      const fallbackInit = (window.currentUser?.display_name || window.currentUser?.username || avatarEl.dataset.origInitial || '?').charAt(0).toUpperCase();
      if (pack.mascot && key !== 'pro') {
        avatarEl.innerHTML = pack.mascot;
        avatarEl.classList.add('has-cute-mascot');
      } else {
        avatarEl.textContent = fallbackInit;
        avatarEl.classList.remove('has-cute-mascot');
      }
    }

    document.documentElement.setAttribute('data-icon-pack', key);
  }

  function renderIconPackPickerUI() {
    const activeKey = getCurrentUserIconPackKey();
    const userLabel = window.currentUser?.display_name || window.currentUser?.username || 'บัญชีปัจจุบัน';
    const esc = typeof window.escapeHTML === 'function' ? window.escapeHTML : (v => String(v ?? ''));
    const sampleKeys = ['purchase', 'rounds', 'truck-weights', 'members', 'store-inventory'];

    const cardsHtml = PACK_ORDER.map(pKey => {
      const p = PACKS[pKey];
      const isAct = pKey === activeKey;
      const samples = sampleKeys.map(sk => p.icons[sk] || '').join('');
      return `
        <button type="button" class="ip-pack-card ${isAct ? 'active' : ''}" data-pack-key="${pKey}" onclick="setCurrentUserIconPack('${pKey}')">
          <div class="ip-pack-top">
            <span class="ip-pack-name">${esc(p.name)}</span>
            <span class="ip-pack-check">${isAct ? 'กำลังใช้งาน' : 'เลือก'}</span>
          </div>
          <div class="ip-pack-desc">${esc(p.desc)}</div>
          <div class="ip-pack-samples">${samples}</div>
        </button>
      `;
    }).join('');

    const fullHtml = `
      <div class="ip-picker-header">
        <span class="ip-user-badge">บันทึกเฉพาะบัญชี: <strong>${esc(userLabel)}</strong></span>
        <span class="ip-print-note">แสดงเฉพาะหน้าจอ ไม่กระทบใบเสร็จพิมพ์ A4</span>
      </div>
      <div class="ip-pack-grid">${cardsHtml}</div>
    `;

    ['settings-icon-pack-picker', 'profile-icon-pack-picker'].forEach(containerId => {
      const el = document.getElementById(containerId);
      if (el) el.innerHTML = fullHtml;
    });
  }

  function setCurrentUserIconPack(packKey) {
    if (!hasPack(packKey)) return;
    try {
      localStorage.setItem(getStorageKey(), packKey);
    } catch (e) {}
    applyUserIconPack(packKey);
    renderIconPackPickerUI();
    if (typeof window.showToast === 'function') {
      window.showToast(`เปลี่ยนชุดไอคอนเป็น "${PACKS[packKey].name}" สำหรับบัญชีนี้แล้ว!`, 'success');
    }
  }

  window.ICON_PACKS = PACKS;
  window.getCurrentUserIconPackKey = getCurrentUserIconPackKey;
  window.applyUserIconPack = applyUserIconPack;
  window.setCurrentUserIconPack = setCurrentUserIconPack;
  window.renderIconPackPickerUI = renderIconPackPickerUI;
})(window);
