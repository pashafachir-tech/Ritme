/* Ritme – antarmuka PWA (demo prototipe). Data disimpan di localStorage perangkat. */
(() => {
  'use strict';
  const E = window.Engine;
  const MIN = E.MIN, DAYMS = E.DAY;
  const KEY = 'ritme.v1';
  const PALETTE = ['#c7bafc', '#ffdc8f', '#a9ecd2', '#ffc0aa', '#bcd3ff', '#f2bff4'];
  const PX15 = 22; // tinggi piksel untuk 15 menit (44px per slot 30 menit)
  const DAYNAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MONTHNAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const uid = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const escapeHtml = esc;
  const pad = (n) => String(n).padStart(2, '0');

  const I = (p) => `<span class="ic"><svg viewBox="0 0 24 24">${p}</svg></span>`;
  const ICON = {
    home: I('<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>'),
    cal: I('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    list: I('<path d="M9 7h10M9 12h10M9 17h10"/><circle cx="5" cy="7" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17" r="1"/>'),
    cog: I('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
    bell: I('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    lock: I('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>'),
    spark: I('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>'),
    back: I('<path d="M15 18l-6-6 6-6"/>'),
  };

  /* ================= data ================= */
  const defaults = () => ({
    v: 1,
    schemaVersion: E.CURRENT_SCHEMA || 2,
    settings: { dayStart: '00:00', dayEnd: '24:00', goodStart: '08:00', goodEnd: '21:00', leadMin: 30, scoreMode: 'sisa', calMode: 'simple', calView: 'list', theme: 'auto', planBQuota: 3, jedaQuota: 1, blockMin: 30, maxTaskMinPerDay: 120, maxDayMin: 360, bufferMin: 60, studyWindows: [{ start: '19:00', end: '21:00' }] },
    fixed: [], tasks: [], blocks: [], log: [], checkin: {}, ui: {}, jeda: {}, test: null, onboarded: false, createdAt: Date.now(),
  });
  const mkTask = (o) => ({ id: uid(), name: '', course: '', deadline: 0, durationMin: 60, fullDurationMin: 60, weight: 2, type: 'tugas', gradePct: null,
    blockMin: 30, minPct: 0.5, planB: false, archived: false, createdAt: Date.now(), ...o });

  function seed() {
    const s = defaults();
    const base = E.dayStart(Date.now());
    const d = (n, h, m = 0) => { const x = new Date(E.addDays(base, n)); x.setHours(h, m, 0, 0); return x.getTime(); };
    s.fixed = [
      { id: uid(), name: 'Kuliah Basis Data', type: 'kuliah', days: [1, 3], start: '08:00', end: '09:40' },
      { id: uid(), name: 'Kuliah Statistika', type: 'kuliah', days: [2, 4], start: '10:00', end: '11:40' },
      { id: uid(), name: 'Praktikum Web', type: 'kuliah', days: [3], start: '13:00', end: '15:00' },
      { id: uid(), name: 'Makan siang', type: 'rutin', days: [0, 1, 2, 3, 4, 5, 6], start: '12:00', end: '12:45' },
      { id: uid(), name: 'Olahraga', type: 'rutin', days: [2, 4], start: '16:00', end: '17:00' },
    ];
    s.tasks = [
      mkTask({ name: 'Laporan Basis Data', course: 'Basis Data', deadline: d(3, 23), durationMin: 120, fullDurationMin: 120, weight: 3, type: 'tugas', gradePct: 15 }),
      mkTask({ name: 'Kuis Statistika', course: 'Statistika', deadline: d(2, 9), durationMin: 60, fullDurationMin: 60, weight: 2, type: 'kuis' }),
      mkTask({ name: 'Proyek Akhir Web', course: 'Pemrograman Web', deadline: d(7, 23), durationMin: 240, fullDurationMin: 240, weight: 3, type: 'proyek', gradePct: 30 }),
      mkTask({ name: 'Esai Etika Profesi', course: 'Etika Profesi', deadline: d(5, 23), durationMin: 60, fullDurationMin: 60, weight: 1, type: 'tugas' }),
    ];
    s.blocks = E.replan(s, Date.now(), uid).blocks;
    s.onboarded = true;
    return s;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return E.migrateState(raw, defaults);
    } catch (e) {
      return null;
    }
  }
  let S = load() || defaults();
  normalize();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Penyimpanan penuh atau diblokir browser.'); } };
  save();

  const UI = { tab: 'today', calDay: E.dayStart(Date.now()), openTask: null, sheet: null, reflect: null, session: null, addDraft: null, monthOpen: false, monthCursor: null, scrollToMin: null, justDoneId: null, justPlanB: false };
  const now = () => Date.now();
  const getTask = (id) => S.tasks.find((t) => t.id === id);
  const getBlock = (id) => S.blocks.find((b) => b.id === id);
  const colorOf = (taskId) => PALETTE[Math.max(0, S.tasks.findIndex((t) => t.id === taskId)) % PALETTE.length];
  const log = (type, data) => { S.log.push({ t: now(), type, ...(data || {}) }); if (S.log.length > 2000) S.log.shift(); };
  const minOfDay = (ts) => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };

  /* undo */
  const history = [];
  function act(label, fn) {
    history.push({ label, json: JSON.stringify({ tasks: S.tasks, blocks: S.blocks, checkin: S.checkin }) });
    if (history.length > 30) history.shift();
    fn();
    save(); render();
    toast(label, true);
  }
  function undo() {
    const h = history.pop();
    if (!h) return toast('Tidak ada yang bisa dibatalkan.');
    const d = JSON.parse(h.json); S.tasks = d.tasks; S.blocks = d.blocks; S.checkin = d.checkin;
    log('undo', { label: h.label }); save(); render(); toast('Dibatalkan: ' + h.label);
  }

  /* ================= util tampilan ================= */
  const fmtT = E.fmtTime, fmtDur = E.fmtDur;
  const range = (b) => fmtT(b.start) + '–' + fmtT(b.start + b.dur * MIN);
  const inputDT = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const parseLocalInputDT = (str) => {
    const ts = E.parseLocalDT(str);
    return Number.isFinite(ts) ? ts : NaN;
  };
  const weekdayDate = (ts) => new Date(ts).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const initials = (s) => (s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const bebanOf = (t) => E.beban(t, S.blocks, now(), S.settings.scoreMode);
  const activeTasks = () => S.tasks.filter((t) => !t.archived);
  const alertTasks = () => activeTasks().filter((t) => !E.isTaskDone(t, S.blocks) && bebanOf(t).level !== 'ringan')
    .sort((a, b) => bebanOf(b).score - bebanOf(a).score);

  function blockSeqInfo(b) {
    const list = S.blocks.filter((x) => x.taskId === b.taskId).slice().sort((a, c) => a.start - c.start || (a.id < c.id ? -1 : 1));
    const idx = list.findIndex((x) => x.id === b.id);
    return { idx: idx >= 0 ? idx + 1 : 1, total: Math.max(1, list.length) };
  }
  const isOutsideRoutine = (b) => !E.isInStudyWindow(b.start, b.dur, S.settings);

  function unscheduledBank() {
    const items = [];
    for (const t of activeTasks()) {
      const rem = E.remainingMin(t, S.blocks);
      const undoneSched = S.blocks.filter((b) => b.taskId === t.id && !b.done).reduce((s, b) => s + b.dur, 0);
      const missing = Math.max(0, Math.round(rem - undoneSched));
      if (missing > 0) {
        const blocks = E.splitDuration(missing, t.blockMin || S.settings.blockMin);
        if (blocks.length) items.push({ task: t, missing, blocks });
      }
    }
    return items;
  }

  /* ---------- manajemen history & tombol Back ---------- */
  let skipNextPop = 0;
  try {
    if (!history.state || !history.state.ritme) history.replaceState({ ritme: 'root', tab: 'today' }, '');
  } catch (e) { /* abaikan */ }

  function pushNavHistory(layer, extra) {
    try {
      history.pushState({ ritme: layer, tab: UI.tab, ...(extra || {}) }, '');
    } catch (e) { /* abaikan */ }
  }

  /* ---------- pembersih paksa drag pill / ghost ---------- */
  let activeDragAbort = null;
  function cleanupDragUI() {
    if (typeof activeDragAbort === 'function') {
      const fn = activeDragAbort;
      activeDragAbort = null;
      fn();
    }
    document.querySelectorAll('.tip, .slotghost').forEach((n) => n.remove());
    document.querySelectorAll('.blk.dragging').forEach((n) => {
      n.classList.remove('dragging');
      n.style.transform = '';
      n.style.transition = '';
    });
    document.querySelectorAll('.daychip.drop').forEach((c) => c.classList.remove('drop'));
  }

  let toastTimer;
  function toast(msg, withUndo) {
    const el = document.getElementById('toast');
    el.innerHTML = `<div><span>${esc(msg)}</span>${withUndo ? '<button data-act="undo">Urungkan</button>' : ''}</div>`;
    el.className = 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, withUndo ? 5200 : 3200);
  }

  /* ================= tampilan utama ================= */
  function restoreScroll(v, scroll, tScroll, winX, winY) {
    if (typeof v.scrollTo === 'function') {
      try { v.scrollTo({ top: scroll, behavior: 'instant' }); } catch (e) { v.scrollTop = scroll; }
    } else {
      v.scrollTop = scroll;
    }
    const ts = document.getElementById('timelineScroll');
    if (ts && tScroll != null) {
      if (typeof ts.scrollTo === 'function') {
        try { ts.scrollTo({ top: tScroll, behavior: 'instant' }); } catch (e) { ts.scrollTop = tScroll; }
      } else {
        ts.scrollTop = tScroll;
      }
    }
    if (window.scrollX !== winX || window.scrollY !== winY) {
      try { window.scrollTo({ left: winX, top: winY, behavior: 'instant' }); } catch (e) { window.scrollTo(winX, winY); }
    }
  }
  function render(opts) {
    cleanupDragUI();
    applyTheme();
    const v = document.getElementById('view');
    const prevTs = document.getElementById('timelineScroll');
    const scroll = v.scrollTop, tScroll = prevTs ? prevTs.scrollTop : 0, winX = window.scrollX, winY = window.scrollY;
    v.className = (UI.tab === 'cal' && calView() === 'grid') ? 'cal-grid-mode' : '';
    v.innerHTML = ({ today: viewToday, cal: viewCal, tasks: viewTasks, set: viewSettings })[UI.tab]();
    if (opts && opts.anim) {
      v.classList.remove('view-anim');
      void v.offsetWidth;
      v.classList.add('view-anim');
    }
    document.getElementById('nav').innerHTML = [
      ['today', ICON.home, 'Hari ini'], ['cal', ICON.cal, 'Kalender'], ['add', ICON.plus, 'Tambah tugas'], ['tasks', ICON.list, 'Tugas'], ['set', ICON.cog, 'Pengaturan'],
    ].map(([k, ic, lb]) => k === 'add'
      ? `<button class="fab" data-act="add" aria-label="${lb}">${ic}</button>`
      : `<button class="${UI.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}" aria-label="${lb}">${ic}</button>`).join('');
    restoreScroll(v, scroll, tScroll, winX, winY);
    if (UI.tab === 'cal') { afterCal(); }
    renderMonthModal(); renderSheet(); renderOnb(); renderTestbar();
    if (UI.justDoneId) setTimeout(() => { UI.justDoneId = null; }, 400);
    if (UI.justPlanB) setTimeout(() => { UI.justPlanB = false; }, 500);
  }

  const header = (title, sub, opts) => {
    const isSub = UI.tab !== 'today';
    const left = isSub
      ? `<div class="top-left"><button class="icon-btn" data-act="nav-back" aria-label="Kembali">${ICON.back}</button>${UI.tab === 'cal' ? `<button class="icon-btn" data-act="open-month" aria-label="Kalender bulanan">${ICON.cal}</button>` : ''}</div>`
      : `<button class="icon-btn" data-act="open-month" aria-label="Kalender bulanan">${ICON.cal}</button>`;
    const canMonth = UI.tab === 'today' || UI.tab === 'cal';
    const mid = canMonth
      ? `<button class="top-title top-btn" data-act="open-month" aria-label="Buka kalender bulanan">${esc(title)}${sub ? `<small>${esc(sub)} ▾</small>` : ''}</button>`
      : `<div class="top-title">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    const right = (opts && opts.right) || `<button class="icon-btn" data-act="alerts" aria-label="Perlu perhatian">${ICON.bell}${alertTasks().length ? '<i class="dot"></i>' : ''}</button>`;
    return `<header class="top">${left}${mid}${right}</header>`;
  };

  /* ---------- hari ini ---------- */
  const moodLabel = (m) => ({ normal: 'kondisi normal', lelah: 'kondisi lelah', bising: 'lingkungan bising' }[m] || 'kondisi belum diisi');

  function blockCard(b, next) {
    const t = getTask(b.taskId) || { name: '?', course: '' };
    const seq = blockSeqInfo(b);
    const outside = isOutsideRoutine(b);
    const pop = UI.justDoneId === b.id ? 'pop' : '';
    const planBFlash = (UI.justPlanB && t.planB) ? 'planb-flash' : '';
    return `<div class="bcard ${b.done ? 'done' : ''} ${next ? 'next' : ''} ${planBFlash}" data-act="open-block" data-id="${b.id}">
      <div class="head"><div class="bico" style="background:${colorOf(b.taskId)}">${esc(initials(t.name))}</div>
      <div class="bmid"><b>${esc(t.name)}</b><span>${range(b)} · ${fmtDur(b.dur)} · Blok ${seq.idx}/${seq.total}${t.course ? ' · ' + esc(t.course) : ''}</span>
      ${outside ? '<span class="out-badge">Di luar jam rutin</span>' : ''}</div>
      <button class="check ${b.done ? 'on' : ''} ${pop}" data-act="toggle-done" data-id="${b.id}" aria-label="Tandai selesai">${ICON.check}</button></div>
      ${!b.done ? `<div class="brow"><button class="btn sm org" data-act="start-block" data-id="${b.id}">Mulai</button><button class="btn sm ghost" data-act="postpone" data-id="${b.id}">Tunda</button></div>` : ''}</div>`;
  }

  /* ---------- kalender ---------- */
  function weekStart(ts) { const wd = (new Date(ts).getDay() + 6) % 7; return E.addDays(E.dayStart(ts), -wd); }
  const calMode = () => (S.settings.calMode === 'full' ? 'full' : 'simple');

  /* rentang jam penuh 24 jam (00:00–24:00 = 48 slot 30 menit) */
  function calRange() {
    return { hs: 0, he: 24 };
  }

  const calView = () => (S.settings.calView === 'grid' ? 'grid' : 'list');

  function emptyBlocksCardHtml() {
    return `<div class="empty-blocks">
      <div><b>Belum ada blok belajar di hari ini</b><p>Blok adalah potongan belajar 30 menit dari tugasmu agar lebih ringan dikerjakan.</p></div>
      <button class="btn sm org nowrap" data-act="add">+ Tambah Tugas</button>
    </div>`;
  }

  function rescuePanelHtml() {
    const bank = unscheduledBank();
    if (!bank.length) return '';
    const totalBlks = bank.reduce((s, x) => s + x.blocks.length, 0);
    return `<div class="rescue-panel">
      <div class="row" style="margin-bottom:4px"><b>Perlu Dijadwalkan</b><span class="sp"></span><span class="chip waspada">${totalBlks} blok</span></div>
      <p class="muted small" style="margin:0 0 8px">Slot sebelum tenggat penuh atau terlalu mepet. Pasang ke slot kosong terdekat:</p>
      ${bank.map((it) => `<div class="rescue-row">
        <div class="bmid"><b>${esc(it.task.name)}</b><span>${it.blocks.length} blok × ${it.blocks[0]} menit (${fmtDur(it.missing)})</span></div>
        <button class="btn sm org nowrap" data-act="rescue-place" data-id="${it.task.id}" data-dur="${it.blocks[0]}">Pasang ke Slot Kosong</button>
      </div>`).join('')}
    </div>`;
  }

  /* bagian atas kalender (dipakai kedua tampilan): judul, tanggal, pilihan tampilan */
  function calHead(dayBlocks, today) {
    const ws = weekStart(UI.calDay);
    const strip = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const d = E.addDays(ws, i), has = S.blocks.some((b) => E.dayStart(b.start) === d);
      return `<button class="daychip ${d === UI.calDay ? 'on' : ''} ${d === today ? 'today' : ''}" data-act="calday" data-date="${d}">${DAYNAMES[new Date(d).getDay()]}<b>${new Date(d).getDate()}</b><i class="pip ${has ? 'y' : ''}"></i></button>`;
    }).join('');
    const total = dayBlocks.reduce((s, b) => s + b.dur, 0), v = calView();
    return header('Kalender', weekdayDate(UI.calDay)) +
      `<div class="calbar"><button class="arrow" data-act="week" data-d="-7" aria-label="Minggu lalu">‹</button><div class="strip">${strip}</div><button class="arrow" data-act="week" data-d="7" aria-label="Minggu depan">›</button></div>
      <div class="cal-actions"><div class="seg"><button class="${v === 'list' ? 'on' : ''}" data-act="calview" data-v="list">Daftar</button><button class="${v === 'grid' ? 'on' : ''}" data-act="calview" data-v="grid">Jam</button></div><span class="sp"></span>
        ${UI.calDay !== today ? '<button class="btn sm ghost nowrap" data-act="today">Hari ini</button>' : ''}<button class="btn sm ghost nowrap" data-act="calmenu" aria-label="Opsi kalender">Opsi</button></div>`
      + (dayBlocks.length ? `<div class="muted" style="font-size:13px;margin:0 4px 8px">${dayBlocks.length} blok · ${fmtDur(total)}</div>` : emptyBlocksCardHtml())
      + rescuePanelHtml();
  }
  const coachHtml = (key, text) => S.ui[key] ? '' : `<div class="coach"><b>Cara memindahkan blok</b><p>${text}</p><button class="btn sm org" data-act="coach-ok" data-k="${key}">Mengerti</button></div>`;

  function viewCal() { return calView() === 'grid' ? viewCalGrid() : viewCalList(); }

  /* ---------- tampilan Daftar (utama): urutan kegiatan sepanjang hari ---------- */
  function viewCalList() {
    const today = E.dayStart(now()), mode = calMode(), day = UI.calDay, wd = new Date(day).getDay(), t0 = now();
    const dayBlocks = S.blocks.filter((b) => E.dayStart(b.start) === day).sort((a, b) => a.start - b.start);
    const items = dayBlocks.map((b) => ({ kind: 'blk', s: b.start, e: b.start + b.dur * MIN, b }))
      .concat(S.fixed.filter((f) => f.days.includes(wd)).map((f) => ({ kind: 'fx', s: E.atMin(day, E.toMin(f.start)), e: E.atMin(day, E.toMin(f.end)), f })))
      .sort((a, b) => a.s - b.s || a.e - b.e);
    const lo = E.atMin(day, 8 * 60), hi = E.atMin(day, 21 * 60);
    let html = '', cursor = Math.max(lo, day === today ? E.ceil5(t0) : lo);
    items.forEach((it) => {
      if (it.s - cursor >= 30 * MIN && cursor < hi) html += `<div class="gap">Kosong · ${fmtDur(Math.min(it.s, hi) - cursor > 0 ? (Math.min(it.s, hi) - cursor) / MIN : 0)}</div>`;
      if (it.kind === 'blk') {
        const b = it.b, t = getTask(b.taskId) || { name: '?', course: '' };
        const seq = blockSeqInfo(b), outside = isOutsideRoutine(b), pop = UI.justDoneId === b.id ? 'pop' : '';
        html += `<div class="li ${b.done ? 'done' : ''}" data-act="open-block" data-id="${b.id}"><div class="tm"><b>${fmtT(b.start)}</b><span>${fmtT(it.e)}</span></div>
          <div class="lc"><i class="dotc" style="background:${colorOf(b.taskId)}"></i><div class="bmid"><b>${esc(t.name)}</b><span>Blok ${seq.idx}/${seq.total} · ${fmtDur(b.dur)}${t.course ? ' · ' + esc(t.course) : ''}${b.locked ? ' · terkunci' : ''}</span>${outside ? '<span class="out-badge">Di luar jam rutin</span>' : ''}</div>
          <button class="check ${b.done ? 'on' : ''} ${pop}" data-act="toggle-done" data-id="${b.id}" aria-label="Tandai selesai">${ICON.check}</button></div></div>`;
      } else {
        const soft = it.f.type !== 'kuliah' && mode === 'simple';
        html += `<div class="li fixed ${soft ? 'soft' : ''}"><div class="tm"><b>${esc(it.f.start)}</b><span>${esc(it.f.end)}</span></div><div class="lc"><div class="bmid"><b>${esc(it.f.name)}</b><span>${it.f.type === 'kuliah' ? 'Kuliah' : 'Rutinitas'}</span></div></div></div>`;
      }
      cursor = Math.max(cursor, it.e);
    });
    if (!items.length) html = '<div class="muted small" style="text-align:center;padding:12px 0">Tidak ada kuliah atau rutinitas terjadwal di hari ini.</div>';
    return calHead(dayBlocks, today)
      + coachHtml('coachList', 'Ketuk sebuah blok untuk memindahkannya ke tempat kosong, menunda, atau menandainya selesai. Ingin menggeser dengan jari? Pilih tampilan <b>Jam</b>.')
      + `<div class="list">${html}</div>`;
  }

  /* ---------- tampilan Jam (pilihan): timeline 24 jam (48 slot 30 menit) ---------- */
  function viewCalGrid() {
    const today = E.dayStart(now()), mode = calMode();
    const { hs, he } = calRange(UI.calDay);
    const height = (he - hs) * 4 * PX15;
    let grid = '';
    for (let h = hs; h <= he; h++) {
      grid += `<div class="hr" style="top:${(h - hs) * 4 * PX15}px"><span>${pad(h)}:00</span></div>`;
      if (h < he) grid += `<div class="hr half" style="top:${((h - hs) * 4 + 2) * PX15}px"></div>`;
    }
    const wd = new Date(UI.calDay).getDay();
    S.fixed.filter((f) => f.days.includes(wd)).forEach((f) => {
      const s = E.toMin(f.start), e = E.toMin(f.end), soft = mode === 'simple' && f.type !== 'kuliah';
      grid += `<div class="fx ${soft ? 'soft' : ''}" style="top:${(s - hs * 60) / 15 * PX15}px;height:${Math.max(18, (e - s) / 15 * PX15 - 2)}px"><b>${esc(f.name)}</b>${soft ? '' : ' ' + esc(f.start) + '–' + esc(f.end)}</div>`;
    });
    const dayBlocks = S.blocks.filter((b) => E.dayStart(b.start) === UI.calDay);
    dayBlocks.forEach((b) => {
      const t = getTask(b.taskId) || { name: '?' };
      const seq = blockSeqInfo(b);
      const outside = isOutsideRoutine(b);
      const minStart = Math.max(0, Math.min(23 * 60 + 30, minOfDay(b.start)));
      const top = (minStart - hs * 60) / 15 * PX15;
      const hPx = Math.max(28, b.dur / 15 * PX15 - 2);
      const compact = b.dur <= 20;
      grid += `<div class="blk ${b.done ? 'done' : ''} ${compact ? 'one' : ''}" data-block="${b.id}" style="top:${top}px;height:${hPx}px;background:${colorOf(b.taskId)}">
        <span class="drag-handle" aria-label="Geser blok">⋮⋮</span>
        <div class="blk-body">
          <div class="blk-top"><b>${esc(t.name)}</b><span class="blk-seq">Blok ${seq.idx}/${seq.total}</span></div>
          ${compact ? '' : `<div class="blk-meta"><span>${range(b)}</span>${outside ? '<span class="blk-badge">Di luar jam rutin</span>' : ''}</div>`}
        </div>
        ${b.locked ? `<span class="lk ic sm">${ICON.lock}</span>` : ''}</div>`;
    });
    if (UI.calDay === today) {
      const m = minOfDay(now());
      if (m >= hs * 60 && m <= he * 60) grid += `<div class="nowline" style="top:${(m - hs * 60) / 15 * PX15}px"></div>`;
    }
    const head = `<div class="cal-sticky-head">${calHead(dayBlocks, today)}${coachHtml('coachGrid', 'Seret pegangan ⋮⋮ (atau tekan tahan balok di HP) untuk memindah jam. Jika slot terisi, balok otomatis menempel ke slot kosong terdekat.')}</div>`;
    return `<div class="cal-shell">${head}<div class="timeline-scroll" id="timelineScroll"><div class="grid" id="grid" data-hs="${hs}" data-he="${he}" style="height:${height + 16}px">${grid}</div></div></div>`;
  }
  function afterCal() {
    const v = document.getElementById('view'), ts = document.getElementById('timelineScroll'), grid = document.getElementById('grid');
    if (UI.calScrolled !== UI.calDay) {
      if (ts && grid) {
        const hs = Number(grid.dataset.hs);
        let targetMin;
        if (UI.scrollToMin != null) {
          targetMin = Math.max(0, UI.scrollToMin - 60);
          UI.scrollToMin = null;
        } else if (UI.calDay === E.dayStart(now())) {
          targetMin = Math.max(0, minOfDay(now()) - 60);
        } else if (S.settings.studyWindows && S.settings.studyWindows[0]) {
          targetMin = Math.max(0, E.toMin(S.settings.studyWindows[0].start) - 60);
        } else {
          targetMin = 7 * 60;
        }
        ts.scrollTop = Math.max(0, (targetMin - hs * 60) / 15 * PX15);
      } else {
        v.scrollTop = 0;
      }
      UI.calScrolled = UI.calDay;
    }
    document.querySelectorAll('.blk').forEach(attachDrag);
  }

  /* geser blok: pakai transform GPU (60fps), clamping ketat 00:00–23:30, dan auto-snap 30 menit saat bentrok */
  function attachDrag(el) {
    const id = el.dataset.block, grid = document.getElementById('grid'), scroller = document.getElementById('timelineScroll') || document.getElementById('view');
    const hs = Number(grid.dataset.hs), he = Number(grid.dataset.he);
    let down = false, dragging = false, sx = 0, sy = 0, sTop = 0, top0 = 0, target = null, over = null, ghost = null, tip = null, pid = null, holdTimer = null, snappedConflict = false;
    const cleanup = () => {
      clearTimeout(holdTimer); holdTimer = null;
      if (tip) { tip.remove(); tip = null; }
      if (ghost) { ghost.remove(); ghost = null; }
      el.classList.remove('dragging');
      el.style.transform = '';
      el.style.transition = '';
      document.querySelectorAll('.daychip.drop').forEach((c) => c.classList.remove('drop'));
    };
    const begin = () => {
      if (dragging) return;
      dragging = true;
      activeDragAbort = () => { down = false; dragging = false; cleanup(); };
      try { el.setPointerCapture(pid); } catch (e) { /* abaikan */ }
      el.classList.add('dragging');
      el.style.transform = 'translate3d(0,0,0) scale(1.03)';
      tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
      ghost = document.createElement('div'); ghost.className = 'slotghost'; ghost.style.height = el.style.height; grid.appendChild(ghost);
    };
    const updatePos = (clientX, clientY) => {
      const vr = scroller.getBoundingClientRect();
      if (clientY < vr.top + 60) scroller.scrollTop -= 12; else if (clientY > vr.bottom - 60) scroller.scrollTop += 12;
      const b = getBlock(id), t = b && getTask(b.taskId);
      const durMin = b ? b.dur : 30;
      const maxSlotMin = Math.min(23 * 60 + 30, 24 * 60 - durMin);
      const maxTop = Math.max(0, (maxSlotMin - hs * 60) / 15 * PX15);
      const rawTop = Math.max(0, Math.min(maxTop, top0 + (clientY - sy) + (scroller.scrollTop - sTop)));
      el.style.transform = 'translate3d(0,' + (rawTop - top0) + 'px,0) scale(1.03)';
      const wantMin = Math.min(maxSlotMin, Math.max(0, hs * 60 + rawTop / PX15 * 15));
      const under = document.elementFromPoint(clientX, clientY), chip = under && under.closest ? under.closest('.daychip') : null;
      document.querySelectorAll('.daychip.drop').forEach((c) => c.classList.remove('drop'));
      over = chip ? Number(chip.dataset.date) : null;
      if (chip && over !== UI.calDay) chip.classList.add('drop'); else over = null;
      const day = over || UI.calDay;
      const minBound = day === E.dayStart(now()) ? now() : 0;
      const limitTs = (t && t.deadline > now()) ? t.deadline : undefined;
      target = b ? E.findSlot(day, b.dur, wantMin, S, minBound, id, limitTs) : null;
      if (!target && b && limitTs) target = E.findSlot(day, b.dur, wantMin, S, minBound, id, undefined);
      const wantSnapTs = E.atMin(day, Math.min(maxSlotMin, Math.round(wantMin / 30) * 30));
      snappedConflict = !!(b && target && E.conflict(wantSnapTs, b.dur, S, id) && target !== wantSnapTs);
      if (target) {
        if (day === UI.calDay) {
          const gTop = Math.max(0, Math.min(maxTop, (minOfDay(target) - hs * 60) / 15 * PX15));
          ghost.style.display = 'block'; ghost.className = 'slotghost'; ghost.style.top = gTop + 'px';
        } else ghost.style.display = 'none';
        tip.className = 'tip'; tip.textContent = (day === UI.calDay ? '' : E.fmtDayShort(target) + ' · ') + fmtT(target);
      } else {
        ghost.style.display = 'block'; ghost.className = 'slotghost bad'; ghost.style.top = rawTop + 'px';
        tip.className = 'tip bad'; tip.textContent = 'Tidak ada ruang kosong';
      }
      const tipX = Math.min(window.innerWidth - 135, Math.max(8, clientX + 14));
      const tipY = Math.max(8, clientY - 40);
      tip.style.left = tipX + 'px'; tip.style.top = tipY + 'px';
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      down = true; dragging = false; pid = e.pointerId; sx = e.clientX; sy = e.clientY;
      sTop = scroller.scrollTop; top0 = parseFloat(el.style.top) || 0; target = null; over = null; snappedConflict = false;
      const onHandle = !!e.target.closest('.drag-handle');
      if (e.pointerType === 'touch' && !onHandle) {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => { if (down && !dragging) { begin(); updatePos(sx, sy); } }, 180);
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (!dragging) {
        const dist = Math.hypot(e.clientX - sx, e.clientY - sy);
        const onHandle = !!e.target.closest('.drag-handle');
        if (e.pointerType === 'touch' && !onHandle) {
          if (dist > 8) { down = false; clearTimeout(holdTimer); }
          return;
        }
        if (dist > 5) begin();
        if (!dragging) return;
      }
      e.preventDefault();
      updatePos(e.clientX, e.clientY);
    });
    const finish = (e, cancel) => {
      clearTimeout(holdTimer); holdTimer = null;
      if (!down) return;
      down = false;
      const was = dragging, tgt = target, sameDay = !over, conflictSnap = snappedConflict;
      dragging = false; activeDragAbort = null;
      if (tip) { tip.remove(); tip = null; }
      if (ghost) { ghost.remove(); ghost = null; }
      document.querySelectorAll('.daychip.drop').forEach((c) => c.classList.remove('drop'));
      el.classList.remove('dragging');
      if (cancel) { cleanup(); if (was) render(); return; }
      if (!was) { cleanup(); if (Math.hypot(e.clientX - sx, e.clientY - sy) < 8) openBlockSheet(id); return; }
      if (!tgt) { cleanup(); toast('Tidak ada ruang kosong di sana. Coba tempat lain.'); render(); return; }
      if (sameDay) {
        const b = getBlock(id), durMin = b ? b.dur : 30;
        const maxSlotMin = Math.min(23 * 60 + 30, 24 * 60 - durMin);
        const maxTop = Math.max(0, (maxSlotMin - hs * 60) / 15 * PX15);
        const snapTop = Math.max(0, Math.min(maxTop, (minOfDay(tgt) - hs * 60) / 15 * PX15));
        el.style.transition = 'transform .14s ease-out';
        el.style.transform = 'translate3d(0,' + (snapTop - top0) + 'px,0)';
        setTimeout(() => { cleanup(); moveBlock(id, tgt, 'geser', conflictSnap); }, 150);
      } else {
        cleanup();
        moveBlock(id, tgt, 'geser', conflictSnap);
      }
    };
    el.addEventListener('pointerup', (e) => finish(e, false));
    el.addEventListener('pointercancel', (e) => finish(e, true));
  }

  function moveBlock(id, newStart, how, snappedFromConflict) {
    const b = getBlock(id); if (!b) return;
    if (newStart === b.start) { render(); return; }
    let finalStart = newStart;
    let autoSnapped = !!snappedFromConflict;
    if (E.conflict(finalStart, b.dur, S, id)) {
      const day = E.dayStart(finalStart), t = getTask(b.taskId);
      const minBound = day === E.dayStart(now()) ? now() : 0;
      const limitTs = (t && t.deadline > now()) ? t.deadline : undefined;
      const alt = E.findSlot(day, b.dur, minOfDay(finalStart), S, minBound, id, limitTs)
        || E.findSlot(day, b.dur, minOfDay(finalStart), S, minBound, id, undefined);
      if (!alt) { toast('Slot penuh — tidak ada ruang kosong terdekat.'); render(); return; }
      finalStart = alt;
      autoSnapped = true;
    }
    const msg = autoSnapped
      ? 'Slot terisi — digeser otomatis ke ' + slotLabel(finalStart)
      : 'Blok dipindah ke ' + slotLabel(finalStart);
    act(msg, () => {
      b.start = finalStart; b.locked = true; b.moved = true;
      b.outsideRoutine = !E.isInStudyWindow(finalStart, b.dur, S.settings);
      log('move_block', { id, via: how || 'geser', autoSnap: autoSnapped });
    });
  }
  function slotLabel(ts) {
    const d = E.dayStart(ts), t0 = E.dayStart(now());
    const name = d === t0 ? 'Hari ini' : d === E.addDays(t0, 1) ? 'Besok' : E.fmtDayShort(ts);
    return name + ' ' + fmtT(ts);
  }
  /* saran tempat pindah (cukup ketuk, tanpa menggeser) */
  function moveSuggestions(b) {
    const t = getTask(b.taskId), t0 = now(), out = [], seen = new Set([b.start]);
    const add = (day, near) => {
      const s = E.findSlot(day, b.dur, near, S, t0, b.id, t ? t.deadline : undefined);
      if (s && !seen.has(s) && s > t0) { seen.add(s); out.push(s); }
    };
    const d0 = Math.max(E.dayStart(b.start), E.dayStart(t0)), m = minOfDay(b.start);
    add(d0, m + b.dur + 120);
    add(E.addDays(E.dayStart(b.start), 1), m);
    add(E.addDays(E.dayStart(b.start), 2), S.settings.studyWindows[0] ? E.toMin(S.settings.studyWindows[0].start) : m);
    return out.slice(0, 3);
  }

  /* ---------- tugas ---------- */
  function viewTasks() {
    const ts = activeTasks().sort((a, b) => a.deadline - b.deadline);
    const cards = ts.length ? ts.map((t) => {
      const bd = bebanOf(t), dn = E.doneMin(t, S.blocks), pct = Math.min(100, Math.round(dn / t.durationMin * 100));
      return `<div class="tcard" data-act="open-task" data-id="${t.id}"><div class="row"><div class="bico" style="background:${colorOf(t.id)};width:38px;height:38px;border-radius:13px">${esc(initials(t.name))}</div>
        <div class="bmid"><b>${esc(t.name)}</b><span>${esc(t.course)} · tenggat ${E.fmtDayShort(t.deadline)} ${fmtT(t.deadline)}</span></div>
        <span class="chip ${E.isTaskDone(t, S.blocks) ? 'ringan' : bd.level}">${E.isTaskDone(t, S.blocks) ? 'Selesai' : E.LEVEL_LABEL[bd.level]}</span></div>
        <div class="bar"><i style="transform:scaleX(${pct / 100})"></i></div><div class="muted" style="font-size:12px">${fmtDur(dn)} dari ${fmtDur(t.durationMin)}${t.planB ? ' · Plan B aktif' : ''}</div></div>`;
    }).join('') : '<div class="card empty">Belum ada tugas.<br><button class="btn sm org" data-act="add" style="margin-top:10px">+ Tambah Tugas</button></div>';
    return `<header class="top"><button class="icon-btn" data-act="nav-back" aria-label="Kembali">${ICON.back}</button><div class="top-title">Tugas<small>${ts.length} aktif</small></div><button class="icon-btn" data-act="add" aria-label="Tambah">${ICON.plus}</button></header>` + cards;
  }

  /* ---------- pengaturan ---------- */
  function metrics() {
    const L = S.log, c = (t) => L.filter((x) => x.type === t).length;
    const total = S.blocks.length, moved = S.blocks.filter((b) => b.moved).length;
    const postOpen = c('postpone_open'), postCancel = c('postpone_cancel');
    return [
      ['Blok terjadwal otomatis (aktif)', total], ['Blok dipertahankan (tidak digeser)', total ? Math.round((total - moved) / total * 100) + '%' : '–'],
      ['Geseran blok', c('move_block')], ['Pecah / gabung blok', c('split_block') + ' / ' + c('merge_block')],
      ['Penundaan dibuka → dibatalkan', postOpen + ' → ' + postCancel], ['Plan B diaktifkan', c('plan_b_on')],
      ['Check-in kondisi', c('checkin')], ['Blok selesai', S.blocks.filter((b) => b.done).length],
    ];
  }
  function viewSettings() {
    const s = S.settings;
    const fixedList = S.fixed.length ? S.fixed.map((f) => `<div class="list-line"><span><b>${esc(f.name)}</b><br><span class="muted">${f.days.slice().sort().map((d) => DAYNAMES[d]).join(', ')} · ${esc(f.start)}–${esc(f.end)} · ${f.type === 'kuliah' ? 'Kuliah' : 'Rutinitas'}</span></span><button class="btn sm ghost" data-act="del-fixed" data-id="${f.id}">Hapus</button></div>`).join('') : '<div class="muted" style="font-size:13px">Belum ada jadwal tetap.</div>';
    const win = s.studyWindows.map((w, i) => `<div class="win-card" data-act="edit-win" data-i="${i}" role="button" tabindex="0"><div><b>${esc(w.start)} – ${esc(w.end)}</b><small class="muted">Ketuk kartu untuk ubah jam belajar</small></div><button class="btn sm ghost" data-act="del-win" data-i="${i}">Hapus</button></div>`).join('') || '<div class="muted" style="font-size:13px">Belum ada. Mesin memakai jam kosong sebelum tenggat.</div>';
    const chip = (key, val, label) => `<span class="chip ${s[key] === val ? 'on' : ''}" data-act="set" data-key="${key}" data-val="${val}">${label}</span>`;
    return `<header class="top"><button class="icon-btn" data-act="nav-back" aria-label="Kembali">${ICON.back}</button><div class="top-title">Pengaturan<small>Ritme · demo prototipe</small></div><div style="width:46px"></div></header>
      <div class="card"><b>Jadwal tetap</b><div class="muted" style="font-size:12.5px;margin:2px 0 8px">Kuliah dan rutinitas harian. Mesin tidak menaruh blok belajar di sini.</div>${fixedList}
        <button class="btn org block" data-act="add-fixed" style="margin-top:12px">+ Tambah jadwal tetap</button></div>
      <div class="card"><b>Jam belajar rutin</b><div class="muted" style="font-size:12.5px;margin:2px 0 8px">Mesin memprioritaskan jam ini. Ketuk kartu jam untuk mengubah.</div>${win}
        <button class="btn ghost block" data-act="add-win" style="margin-top:10px">+ Tambah jam belajar</button></div>
      <div class="card"><b>Aturan penjadwalan</b>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Ukuran blok bawaan</label><div class="chips">${[15, 30, 45, 60].map((m) => chip('blockMin', m, m + ' menit')).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Maks. belajar per tugas per hari</label><div class="chips">${[60, 90, 120, 180].map((m) => chip('maxTaskMinPerDay', m, fmtDur(m))).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Maks. belajar per hari</label><div class="chips">${[180, 240, 360, 480].map((m) => chip('maxDayMin', m, fmtDur(m))).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Cadangan waktu sebelum tenggat</label><div class="chips">${[0, 60, 180, 720].map((m) => chip('bufferMin', m, m ? fmtDur(m) : 'Tanpa')).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Kuota Plan B per minggu</label><div class="chips">${[2, 3, 5].map((m) => chip('planBQuota', m, m + ' kali')).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Jeda hari per minggu</label><div class="chips">${[1, 2].map((m) => chip('jedaQuota', m, m + ' hari')).join('')}</div>
        <label class="muted" style="font-size:12.5px;display:block;margin:12px 0 6px">Cara menghitung Beban Tertinggal</label>
        <div class="chips"><span class="chip ${s.scoreMode !== 'tertinggal' ? 'on' : ''}" data-act="setstr" data-key="scoreMode" data-val="sisa">Sesuai laporan (blok tersisa)</span><span class="chip ${s.scoreMode === 'tertinggal' ? 'on' : ''}" data-act="setstr" data-key="scoreMode" data-val="tertinggal">Hanya yang tertinggal</span></div>
        <p class="muted" style="font-size:12px;margin:12px 0 0">Jam aktif ${s.dayStart}–${s.dayEnd}. Perubahan jadwal berlaku saat jadwal disusun ulang. Cara menghitung Beban bisa dibandingkan saat usability test.</p></div>
      <div class="card"><b>Tampilan</b><div class="chips" style="margin-top:10px">${[['auto', 'Otomatis'], ['light', 'Terang'], ['dark', 'Gelap']].map(([v, l]) => `<span class="chip ${(s.theme || 'auto') === v ? 'on' : ''}" data-act="setstr" data-key="theme" data-val="${v}">${l}</span>`).join('')}</div></div>
      <div class="card"><b>Mode uji (usability test)</b>
        <div class="muted" style="font-size:12.5px;margin:4px 0 10px">${S.test && S.test.active ? 'Sesi berjalan, kode ' + esc(S.test.code) + '.' : 'Skenario terpandu, pertanyaan singkat, dan berkas hasil untuk tim.'}</div>
        <div class="actions" style="margin-top:0">${S.test && S.test.active ? '<button class="btn org" data-act="test-hub">Buka sesi</button><button class="btn ghost" data-act="test-stop">Hentikan sesi</button>' : '<button class="btn org" data-act="test-consent">Mulai sesi uji</button>' + (S.test && S.test.scenarios ? '<button class="btn ghost" data-act="test-export">Unduh hasil terakhir</button>' : '')}</div>
        <div class="kv" style="margin-top:14px">${metrics().map(([k, v]) => `<span class="muted">${k}</span><b>${v}</b>`).join('')}</div></div>
      <div class="card"><b>Cadangan dan ekspor</b><div class="muted" style="font-size:12.5px;margin:4px 0 10px">Data hanya ada di perangkat ini. Unduh cadangan secara berkala.</div>
        <div class="actions" style="margin-top:0"><button class="btn ghost" data-act="export">Unduh data (JSON)</button><button class="btn ghost" data-act="import">Pulihkan dari berkas</button></div>
        <button class="btn ghost block" data-act="export-ics" style="margin-top:8px">Ekspor ke kalender HP (.ics)</button></div>
      <div class="card"><b>Data</b><div class="actions"><button class="btn ghost" data-act="seed">Muat data contoh</button><button class="btn ghost" data-act="wipe">Hapus semua</button></div>
        <p class="muted" style="font-size:12px;margin:12px 0 0">Semua data hanya tersimpan di perangkat ini (localStorage). Ringkasan Dampak dibuat dari template berdasarkan data jadwal, tanpa mengirim data ke server.</p></div>`;
  }

  /* ================= sheet ================= */
  let wasSheetOpen = false;
  function openSheet(html, opts) { UI.sheet = { html, ...(opts || {}) }; renderSheet(); }
  function closeSheet(fromPop) {
    UI.sheet = null; UI.reflect = null; clearInterval(UI.timer);
    renderSheet();
    if (!fromPop && history.state && history.state.ritme === 'sheet') {
      try { skipNextPop++; history.back(); } catch (e) { skipNextPop = Math.max(0, skipNextPop - 1); }
    }
  }
  function renderSheet() {
    const w = document.getElementById('sheetWrap');
    if (!UI.sheet) { wasSheetOpen = false; w.innerHTML = ''; w.removeAttribute('data-re'); return; }
    if (!wasSheetOpen) {
      wasSheetOpen = true;
      if (!history.state || history.state.ritme !== 'sheet') pushNavHistory('sheet');
    }
    const html = typeof UI.sheet.html === 'function' ? UI.sheet.html() : UI.sheet.html;
    const old = w.querySelector('.sheet'), sc = old ? old.scrollTop : 0;
    if (old) w.setAttribute('data-re', ''); else w.removeAttribute('data-re');
    const backBar = `<div class="sheet-bar"><button class="back-btn" data-act="back" aria-label="Kembali">${ICON.back}<span>Kembali</span></button></div>`;
    w.innerHTML = `<div class="backdrop" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true">${backBar}${html}</div>`;
    if (sc) w.querySelector('.sheet').scrollTop = sc;
  }
  const impactHtml = (t) => {
    const d = E.dampak(t, S, now());
    return `<div class="impact ${d.level}"><div class="tag">${ICON.spark.replace('class="ic"', 'class="ic sm"')} Ringkasan Dampak · ${d.label}</div>${d.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
      <p class="muted" style="font-size:11.5px">Dibuat otomatis dari data jadwalmu (template, bukan tebakan). Skor Beban ${d.score}.</p></div>`;
  };

  /* ---- blok ---- */
  function openBlockSheet(id) {
    UI.moreOpen = calMode() === 'full'; UI.why = false;
    UI.sheet = { html: () => {
      const b = getBlock(id); if (!b) return '<p>Blok tidak ditemukan.</p>';
      const t = getTask(b.taskId) || { name: '?', course: '' };
      const seq = blockSeqInfo(b);
      const outside = isOutsideRoutine(b);
      const next = S.blocks.find((x) => x.taskId === b.taskId && x.start === b.start + b.dur * MIN && !x.done);
      const sug = moveSuggestions(b);
      return `<h3>${esc(t.name)}</h3><div class="sub">${esc(t.course)} · Blok ${seq.idx}/${seq.total} · ${weekdayDate(b.start)} · ${range(b)} (${fmtDur(b.dur)})${b.locked ? ' · terkunci' : ''}</div>
        ${outside ? '<div style="margin:-6px 0 12px"><span class="out-badge">Di luar jam rutin</span></div>' : ''}
        <div class="actions" style="margin-top:0"><button class="btn org" data-act="start-block" data-id="${id}">Mulai sesi</button><button class="btn ${b.done ? 'ghost' : ''}" data-act="toggle-done" data-id="${id}">${b.done ? 'Batal selesai' : 'Tandai selesai'}</button></div>
        <button class="btn ghost block" data-act="postpone" data-id="${id}" style="margin-top:8px">Tunda</button>
        <label>Pindahkan ke…</label>
        <div class="chips">${sug.length ? sug.map((s) => `<span class="chip" data-act="move-to" data-id="${id}" data-ts="${s}" style="padding:10px 14px">${esc(slotLabel(s))}</span>`).join('') : '<span class="muted" style="font-size:13px">Belum ada tempat kosong yang cocok.</span>'}</div>
        <div class="muted" style="font-size:12px;margin-top:8px">Atau geser blok langsung di kalender.</div>
        ${UI.why ? `<div class="why">${E.explain(b, S, now()).map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
        <div class="row" style="margin-top:14px;gap:8px"><button class="btn sm ghost" data-act="why">${UI.why ? 'Sembunyikan alasan' : 'Kenapa di sini?'}</button><button class="btn sm ghost" data-act="more">${UI.moreOpen ? 'Sembunyikan' : 'Pilihan lain'} ${UI.moreOpen ? '▴' : '▾'}</button></div>
        ${UI.moreOpen ? `<div class="actions"><button class="btn ghost" data-act="split" data-id="${id}" ${b.dur < 10 ? 'disabled' : ''}>Pecah jadi 2</button><button class="btn ghost" data-act="merge" data-id="${id}" ${next ? '' : 'disabled'}>Gabung dengan berikutnya</button>
        <button class="btn ghost" data-act="lock" data-id="${id}">${b.locked ? 'Buka kunci' : 'Kunci blok'}</button><button class="btn ghost" data-act="open-task" data-id="${b.taskId}">Lihat tugas</button></div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">Blok yang kamu pindahkan otomatis terkunci, jadi tidak ikut berubah saat jadwal disusun ulang.</p>` : ''}`;
    } };
    renderSheet();
  }
  function openCalMenu() {
    UI.sheet = { html: () => {
      const full = calMode() === 'full';
      return `<h3>Pilihan kalender</h3><div class="sub">Atur seberapa banyak yang ingin kamu lihat.</div>
        <label>Tampilan</label><div class="chips"><span class="chip ${!full ? 'on' : ''}" data-act="calmode" data-v="simple">Sederhana</span><span class="chip ${full ? 'on' : ''}" data-act="calmode" data-v="full">Lengkap</span></div>
        <div class="muted" style="font-size:12px;margin-top:8px">Sederhana: rutinitas ditampilkan samar dan pilihan blok diringkas. Lengkap: semua pilihan terlihat.</div>
        <div class="actions"><button class="btn org" data-act="replan-close">Susun ulang otomatis</button><button class="btn ghost" data-act="undo-close">Urungkan terakhir</button></div>
        <button class="btn ghost block" data-act="export-ics" style="margin-top:8px">Ekspor ke kalender HP (.ics)</button>
        <p class="muted" style="font-size:12px;margin:10px 0 0">Susun ulang hanya memindahkan blok yang belum dikunci dan belum selesai.</p>`;
    } };
    renderSheet();
  }
  function startSession(id, minutes) {
    const b = getBlock(id); const t = getTask(b.taskId);
    const end = now() + (minutes || b.dur) * MIN;
    UI.session = { id, end };
    log('start_block', { id });
    UI.sheet = { html: () => {
      const left = Math.max(0, UI.session.end - now());
      const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
      return `<h3>Sesi belajar</h3><div class="sub">${esc(t.name)} · ${esc(t.course)}</div><div class="timer" id="timer">${pad(m)}:${pad(s)}</div>
        <div class="actions"><button class="btn org" data-act="finish-session" data-id="${id}">Selesai</button><button class="btn ghost" data-act="close">Berhenti dulu</button></div>`;
    } };
    renderSheet();
    clearInterval(UI.timer);
    UI.timer = setInterval(() => {
      const el = document.getElementById('timer'); if (!el) return clearInterval(UI.timer);
      const left = Math.max(0, UI.session.end - now());
      el.textContent = pad(Math.floor(left / 60000)) + ':' + pad(Math.floor(left % 60000 / 1000));
      if (left <= 0) { clearInterval(UI.timer); }
    }, 1000);
  }

  /* ---- Refleksi Tenggat (saat menekan Tunda) ---- */
  const REASONS = ['Lelah', 'Bising / terganggu', 'Malas mulai', 'Ada kegiatan lain', 'Tenggat masih lama', 'Lainnya'];
  function openReflect(id) {
    UI.reflect = { id, step: 1, reason: null };
    log('postpone_open', { id });
    UI.sheet = { html: reflectHtml }; renderSheet();
  }
  function nextSlotFor(b) {
    const t = getTask(b.taskId), t0 = now();
    for (let i = 0; i <= 14; i++) {
      const day = E.addDays(E.dayStart(t0), i);
      const near = i === 0 ? Math.ceil((minOfDay(t0) + 30) / 5) * 5 : (S.settings.studyWindows[0] ? E.toMin(S.settings.studyWindows[0].start) : 19 * 60);
      const slot = E.findSlot(day, b.dur, near, S, t0, b.id);
      if (slot && slot > t0 && slot !== b.start && (!t || slot + b.dur * MIN <= t.deadline)) return slot;
    }
    return null;
  }
  function reflectHtml() {
    const r = UI.reflect, b = getBlock(r.id); if (!b) return '<p>Blok tidak ditemukan.</p>';
    const t = getTask(b.taskId);
    if (r.step === 1) {
      return `<h3>Sebelum ditunda…</h3><div class="sub">Apa yang membuatmu ingin menunda <b>${esc(t.name)}</b>? Tidak ada jawaban yang salah.</div>
        <div class="chips">${REASONS.map((x) => `<span class="chip" data-act="reason" data-v="${esc(x)}" style="padding:12px 16px">${esc(x)}</span>`).join('')}</div>
        <div class="actions"><button class="btn ghost" data-act="close">Batal</button><button class="btn ghost" data-act="postpone-cancel" data-id="${b.id}">Ternyata mau mulai</button></div>`;
    }
    // langkah 2: visual sisa waktu + ringkasan dampak; langkah 3: kompromi
    const t0 = now(), rem = E.remainingMin(t, S.blocks), left = Math.max(0, t.deadline - t0);
    const days = []; for (let d = E.dayStart(t0); d <= E.dayStart(t.deadline) && days.length < 8; d = E.addDays(d, 1)) days.push(d);
    const loads = days.map((d) => S.blocks.filter((x) => x.taskId === t.id && !x.done && E.dayStart(x.start) === d).reduce((s, x) => s + x.dur, 0));
    const mx = Math.max(30, ...loads);
    const vis = `<div class="vis">${days.map((d, i) => `<div class="${d === E.dayStart(t.deadline) ? 'end' : ''}" style="height:${Math.max(6, loads[i] / mx * 100)}%"><small>${new Date(d).getDate()}</small></div>`).join('')}</div>`;
    const slot = nextSlotFor(b);
    const free = E.freeMinutes(E.ceil5(t0), t.deadline, S.settings, S.fixed, S.blocks.filter((x) => x.taskId !== t.id));
    return `<h3>Sisa waktumu</h3><div class="sub">Alasan: ${esc(r.reason || '–')}. Ini gambaran saja, keputusan tetap di tanganmu.</div>
      <div class="kv"><span class="muted">Sampai tenggat</span><b>${fmtDur(left / MIN)}</b><span class="muted">Belum dikerjakan</span><b>${fmtDur(rem)}</b><span class="muted">Waktu kosong tersedia</span><b>${fmtDur(free)}</b></div>
      ${vis}<div class="muted" style="font-size:11.5px;margin:20px 0 12px">Tinggi batang = menit belajar per tanggal; merah = hari tenggat.</div>
      ${impactHtml(t)}
      <button class="opt main" data-act="postpone-cancel" data-id="${b.id}"><b>Mulai 15 menit saja</b><span>Cukup pemanasan. Boleh berhenti setelahnya.</span></button>
      <button class="opt" data-act="planb-task" data-id="${t.id}"><b>Kerjakan versi minimum (Plan B)</b><span>Target dikecilkan, progres tetap tercatat.</span></button>
      <button class="opt" data-act="postpone-confirm" data-id="${b.id}" ${slot ? '' : 'disabled'}><b>${slot ? 'Geser ke ' + E.fmtDayShort(slot) + ' ' + fmtT(slot) : 'Tidak ada slot kosong sebelum tenggat'}</b><span>Tetap tunda, jadwalkan ulang otomatis.</span></button>`;
  }

  /* ---- tambah / ubah tugas ---- */
  function openAdd(editId, preset) {
    const t = editId ? getTask(editId) : null;
    const base = E.dayStart(now());
    const dl = new Date(E.addDays(base, 3)); dl.setHours(23, 0, 0, 0);
    UI.addDraft = t ? { ...t } : { name: '', course: '', deadline: dl.getTime(), durationMin: 120, weight: 2, type: 'tugas', blockMin: S.settings.blockMin, gradePct: '', ...(preset || {}) };
    UI.editId = editId || null;
    UI.sheet = { html: addHtml }; renderSheet();
    setTimeout(hintUpdate, 0);
  }
  function addHtml() {
    const d = UI.addDraft;
    const chips = (g, arr, cur, fmt) => `<div class="chips">${arr.map((v) => `<span class="chip ${cur === v ? 'on' : ''}" data-act="chip" data-g="${g}" data-v="${v}">${fmt ? fmt(v) : v}</span>`).join('')}</div>`;
    const courses = [...new Set(S.tasks.map((t) => t.course).filter(Boolean))];
    return `<h3>${UI.editId ? 'Ubah tugas' : 'Tambah tugas'}</h3><div class="sub">Isi tiga kolom utama. Mesin menyusun jadwalnya, lalu kamu bebas menggesernya.</div>
      ${UI.editId ? '' : `<label for="f-quick">Tulis cepat (opsional)</label><div class="row" style="gap:8px"><input type="text" id="f-quick" maxlength="160" value="${esc(d.quick || '')}" placeholder="mis. Laporan BD besok 20:00 2 jam (Basis Data)" autocomplete="off"><button class="btn sm org" data-act="quick-fill" style="flex:none">Isi</button></div>`}
      <label for="f-name">Nama tugas</label><input type="text" id="f-name" maxlength="120" value="${esc(d.name)}" placeholder="mis. Laporan Praktikum 3" autocomplete="off">
      <label for="f-course">Mata kuliah</label><input type="text" id="f-course" maxlength="120" list="courses" value="${esc(d.course)}" placeholder="mis. Basis Data" autocomplete="off"><datalist id="courses">${courses.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <label for="f-dl">Tenggat</label><input type="datetime-local" id="f-dl" value="${inputDT(d.deadline)}">
      <label>Perkiraan durasi pengerjaan (menit)</label>${chips('dur', [30, 60, 120, 180, 240], d.durationMin, (v) => fmtDur(v))}
      <input type="number" id="f-dur" min="15" max="1440" step="15" value="${d.durationMin}" style="margin-top:8px" aria-label="Durasi dalam menit">
      <div class="block-preview" id="hint"></div>
      <label>Ukuran blok</label>${chips('blk', [15, 30, 45, 60], d.blockMin, (v) => v + ' menit')}
      <label>Jenis dan bobot</label>${chips('type', ['tugas', 'kuis', 'ujian', 'proyek'], d.type, (v) => v[0].toUpperCase() + v.slice(1))}
      <div style="height:8px"></div>${chips('w', [1, 2, 3], d.weight, (v) => ({ 1: 'Ringan', 2: 'Sedang', 3: 'Berat' }[v]))}
      <label for="f-grade">Bobot nilai (%) — opsional</label><input type="number" id="f-grade" min="0" max="100" value="${d.gradePct || ''}" placeholder="dari silabus, boleh dikosongkan">
      <button class="btn org block" data-act="save-task" style="margin-top:18px">${UI.editId ? 'Simpan perubahan' : 'Susun jadwal otomatis'}</button>`;
  }
  function hintUpdate() {
    const el = document.getElementById('hint'); if (!el || !UI.addDraft) return;
    const dur = Math.min(1440, Math.max(0, Math.round(Number(UI.addDraft.durationMin) || 0)));
    const bm = Math.min(240, Math.max(5, Math.round(Number(UI.addDraft.blockMin) || 30)));
    const n = E.splitDuration(dur, bm).length;
    el.innerHTML = n > 0
      ? `Otomatis dipecah menjadi <b>${n} blok × ${bm} menit</b> di kalendermu.`
      : 'Masukkan durasi minimal 15 menit.';
  }
  function saveTask() {
    const d = UI.addDraft;
    d.name = document.getElementById('f-name').value.trim().slice(0, 120);
    d.course = document.getElementById('f-course').value.trim().slice(0, 120);
    const dlRaw = document.getElementById('f-dl').value;
    const dl = parseLocalInputDT(dlRaw);
    const rawDur = Number(document.getElementById('f-dur').value);
    if (!Number.isFinite(rawDur) || rawDur < 15) return toast('Durasi minimal 15 menit.');
    if (rawDur > 1440) return toast('Durasi maksimal 24 jam (1440 menit) per tugas.');
    d.durationMin = Math.min(1440, Math.max(15, Math.round(rawDur / 5) * 5));
    const g = Number(document.getElementById('f-grade').value);
    d.gradePct = Number.isFinite(g) && g > 0 ? Math.min(100, g) : null;
    if (!d.name) return toast('Nama tugas wajib diisi.');
    if (!d.course) return toast('Mata kuliah wajib diisi.');
    if (!Number.isFinite(dl) || isNaN(dl)) return toast('Tenggat belum valid.');
    if (dl <= now()) return toast('Tenggat harus di masa depan.');
    d.deadline = dl;
    if (UI.editId) {
      const t = getTask(UI.editId);
      act('Tugas diperbarui', () => {
        Object.assign(t, { name: d.name, course: d.course, deadline: d.deadline, weight: d.weight, type: d.type, gradePct: d.gradePct, blockMin: d.blockMin });
        t.fullDurationMin = d.durationMin; t.durationMin = t.planB ? Math.max(Math.ceil(d.durationMin * t.minPct / t.blockMin) * t.blockMin, E.doneMin(t, S.blocks)) : d.durationMin;
        S.blocks = E.replan(S, now(), uid, [t.id]).blocks; trim(t);
      });
      return closeSheet();
    }
    const t = mkTask({ name: d.name, course: d.course, deadline: d.deadline, durationMin: d.durationMin, fullDurationMin: d.durationMin, weight: d.weight, type: d.type, gradePct: d.gradePct, blockMin: d.blockMin });
    history.push({ label: 'Tugas ditambahkan', json: JSON.stringify({ tasks: S.tasks, blocks: S.blocks, checkin: S.checkin }) });
    S.tasks.push(t);
    S.onboarded = true;
    const res = E.schedule({ now: now(), tasks: [t], blocks: S.blocks, fixed: S.fixed, settings: S.settings, idGen: uid });
    S.blocks = S.blocks.concat(res.placed);
    log('add_task', { id: t.id, blocks: res.placed.length, unplaced: (res.unplaced || []).length }); log('auto_schedule', { id: t.id });
    save(); render();
    openResult(t.id, res);
  }
  function openResult(taskId, res) {
    UI.sheet = { html: () => {
      const t = getTask(taskId); const bl = S.blocks.filter((b) => b.taskId === taskId).sort((a, b) => a.start - b.start);
      const byDay = {}; bl.forEach((b) => { const k = E.dayStart(b.start); (byDay[k] = byDay[k] || []).push(b); });
      const unp = res && res.unplaced ? res.unplaced : [];
      const outsideCount = bl.filter((b) => b.outsideRoutine).length;
      const warn = (res.warnings || []).map((w) => ({
        kapasitas: unp.length ? `${unp.length} blok (${fmtDur(w.missing)}) belum muat sebelum tenggat dan masuk ke panel "Perlu Dijadwalkan" di Kalender.` : `Waktu kosong tidak cukup: kurang ${fmtDur(w.missing)}.`,
        lewat: 'Tenggat terlalu dekat; blok masuk ke panel "Perlu Dijadwalkan" agar tetap bisa dipasang.',
        tanpa_buffer: 'Tenggat mepet, blok dipasang langsung mendekati tenggat.',
      }[w.type])).filter(Boolean);
      return `<h3>Jadwal otomatis siap</h3><div class="sub">${esc(t.name)} · ${bl.length} blok terjadwal${outsideCount ? ` (${outsideCount} di luar jam rutin)` : ''}. Kamu bisa menggesernya di kalender.</div>
        ${Object.keys(byDay).map((k) => `<div class="list-line"><span><b>${weekdayDate(Number(k))}</b></span><span>${byDay[k].map((b) => range(b)).join(', ')}</span></div>`).join('')}
        ${warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('')}
        <div style="height:14px"></div><div class="h2" style="margin:0 0 8px">Risiko jika ditunda</div>${impactHtml(t)}
        <div class="actions"><button class="btn org" data-act="show-cal" data-date="${bl.length ? E.dayStart(bl[0].start) : E.dayStart(now())}">Lihat di kalender</button><button class="btn ghost" data-act="close">Selesai</button></div>`;
    } };
    renderSheet();
  }

  /* ---- detail tugas ---- */
  function openTaskSheet(id) {
    UI.sheet = { html: () => {
      const t = getTask(id); if (!t) return '<p>Tugas tidak ditemukan.</p>';
      const bd = bebanOf(t), bl = S.blocks.filter((b) => b.taskId === id), dn = E.doneMin(t, S.blocks);
      return `<h3>${esc(t.name)}</h3><div class="sub">${esc(t.course)} · tenggat ${weekdayDate(t.deadline)}, ${fmtT(t.deadline)}${t.gradePct ? ' · ' + t.gradePct + '% nilai' : ''}</div>
        <div class="stat"><div><b>${fmtDur(dn)}</b>selesai</div><div><b>${bl.filter((b) => !b.done).length}</b>blok tersisa</div><div><b>${bd.score}</b>Beban</div></div>
        <div style="height:14px"></div>${impactHtml(t)}
        <div class="actions"><button class="btn ${t.planB ? 'ghost' : 'org'}" data-act="planb-task" data-id="${id}">${t.planB ? 'Matikan Plan B' : 'Aktifkan Plan B'}</button><button class="btn ghost" data-act="replan-task" data-id="${id}">Susun ulang tugas ini</button>
        <button class="btn ghost" data-act="edit-task" data-id="${id}">Ubah</button><button class="btn ghost" data-act="del-task" data-id="${id}">Hapus</button></div>
        <label>Ukuran blok (membagi ulang blok yang belum dikunci)</label><div class="chips">${[15, 30, 45, 60].map((m) => `<span class="chip ${(t.blockMin || S.settings.blockMin) === m ? 'on' : ''}" data-act="resize" data-id="${id}" data-v="${m}">${m} menit</span>`).join('')}</div>`;
    } };
    renderSheet();
  }
  function openAlerts() {
    UI.sheet = { html: () => {
      const al = alertTasks();
      return `<h3>Perlu perhatian</h3><div class="sub">Tugas dengan Beban Tertinggal sedang sampai tinggi.</div>` +
        (al.length ? al.map((t) => { const d = E.dampak(t, S, now()); return `<div class="tcard" data-act="open-task" data-id="${t.id}"><div class="row"><b style="flex:1">${esc(t.name)}</b><span class="chip ${d.level}">${d.label}</span></div><div class="muted" style="font-size:13px;margin-top:6px">${esc(d.lines[0])}</div></div>`; }).join('')
          : '<div class="empty">Semua tugas aman. Kerja bagus.</div>');
    } };
    renderSheet();
  }

  /* ---- jadwal tetap ---- */
  function openFixed() {
    UI.fixedDraft = { name: '', type: 'kuliah', days: [1, 2, 3, 4, 5], start: '08:00', end: '09:40' };
    UI.sheet = { html: fixedHtml }; renderSheet();
  }
  function fixedHtml() {
    const d = UI.fixedDraft;
    return `<h3>Tambah jadwal tetap</h3><div class="sub">Berulang tiap minggu. Mesin tidak akan menjadwalkan belajar di sini.</div>
      <label for="x-name">Nama</label><input type="text" id="x-name" maxlength="120" value="${esc(d.name)}" placeholder="mis. Kuliah Basis Data / Tidur siang">
      <label>Jenis</label><div class="chips">${[['kuliah', 'Kuliah'], ['rutin', 'Rutinitas']].map(([v, l]) => `<span class="chip ${d.type === v ? 'on' : ''}" data-act="fx-type" data-v="${v}">${l}</span>`).join('')}</div>
      <label>Hari</label><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<span class="chip ${d.days.includes(i) ? 'on' : ''}" data-act="fx-day" data-v="${i}">${DAYNAMES[i]}</span>`).join('')}</div>
      <div class="row" style="gap:12px;margin-top:12px">
        <div class="time-card" data-act="pick-time" data-for="x-start" role="button" tabindex="0"><label for="x-start">Mulai</label><input type="time" id="x-start" value="${esc(d.start)}"></div>
        <div class="time-card" data-act="pick-time" data-for="x-end" role="button" tabindex="0"><label for="x-end">Selesai</label><input type="time" id="x-end" value="${esc(d.end)}"></div>
      </div>
      <button class="btn org block" data-act="save-fixed" style="margin-top:18px">Simpan</button>`;
  }
  function openWin(editIdx) {
    const idx = Number.isInteger(editIdx) ? editIdx : null;
    const cur = idx != null ? S.settings.studyWindows[idx] : null;
    UI.editWinIdx = cur ? idx : null;
    const sv = cur ? cur.start : '19:00', ev = cur ? cur.end : '21:00';
    UI.sheet = { html: () => `<h3>${cur ? 'Ubah jam belajar rutin' : 'Tambah jam belajar rutin'}</h3><div class="sub">Ketuk kartu waktu untuk memilih jam belajar tiap hari.</div>
      <div class="row" style="gap:12px;margin-top:12px">
        <div class="time-card" data-act="pick-time" data-for="w-start" role="button" tabindex="0"><label for="w-start">Mulai</label><input type="time" id="w-start" value="${esc(sv)}"></div>
        <div class="time-card" data-act="pick-time" data-for="w-end" role="button" tabindex="0"><label for="w-end">Selesai</label><input type="time" id="w-end" value="${esc(ev)}"></div>
      </div>
      <button class="btn org block" data-act="save-win" style="margin-top:18px">Simpan</button>` };
    renderSheet();
  }

  /* ================= aksi ================= */
  function trim(t) { // buang blok berlebih setelah durasi tugas diperkecil
    let sum = S.blocks.filter((b) => b.taskId === t.id).reduce((s, b) => s + b.dur, 0);
    const cand = S.blocks.filter((b) => b.taskId === t.id && !b.done).sort((a, b) => b.start - a.start);
    for (const b of cand) { if (sum <= t.durationMin) break; S.blocks = S.blocks.filter((x) => x.id !== b.id); sum -= b.dur; }
  }
  function togglePlanB(id, on) {
    const t = getTask(id); if (!t) return;
    if (on && !planBGuard(1)) return;
    const bm = t.blockMin || S.settings.blockMin;
    act(on ? 'Plan B aktif: target dikecilkan' : 'Plan B dimatikan', () => {
      if (on) { t.fullDurationMin = t.fullDurationMin || t.durationMin; t.durationMin = Math.max(Math.ceil(t.fullDurationMin * t.minPct / bm) * bm, E.doneMin(t, S.blocks)); t.planB = true; }
      else { t.durationMin = t.fullDurationMin; t.planB = false; }
      S.blocks = E.replan(S, now(), uid, [t.id]).blocks; trim(t);
      log(on ? 'plan_b_on' : 'plan_b_off', { id });
    });
  }
  function replanAll(onlyIds, label) {
    act(label || 'Jadwal disusun ulang', () => {
      const r = E.replan(S, now(), uid, onlyIds);
      S.blocks = r.blocks; log('replan', { missed: r.missed.length });
      if (r.warnings.some((w) => w.type === 'kapasitas')) setTimeout(() => toast('Ada tugas yang waktunya tidak cukup. Lihat tab Tugas.'), 400);
    });
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ritme-data-' + E.fmtLocalYMD(now()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ================= fitur tambahan ================= */
  const weekStartTs = (ts) => { const wd = (new Date(ts).getDay() + 6) % 7; return E.addDays(E.dayStart(ts), -wd); };

  /* ---------- tema terang/gelap ---------- */
  function applyTheme() {
    const m = S.settings.theme || 'auto';
    const dark = m === 'dark' || (m === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = dark ? '#1b1c25' : '#f2f1fb';
  }
  try { if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { /* abaikan */ }

  /* ---------- kuota Plan B, jeda, runtun ---------- */
  const planBUsed = () => { const ws = weekStartTs(now()); return S.log.filter((l) => l.type === 'plan_b_on' && l.t >= ws).length; };
  const jedaUsed = () => { const ws = weekStartTs(now()); return Object.keys(S.jeda).filter((k) => Number(k) >= ws).length; };
  function planBGuard(n) {
    const q = S.settings.planBQuota || 3, used = planBUsed();
    if (used + n <= q) return true;
    return confirm('Kuota Plan B minggu ini ' + q + ' kali (terpakai ' + used + '). Tetap aktifkan? Kalau sering terpakai, mungkin targetnya perlu disesuaikan.');
  }
  function streak() {
    const t0 = E.dayStart(now()), start = E.dayStart(S.createdAt || t0);
    let n = 0;
    for (let i = 0, d = t0; i < 90 && d >= start; i++, d = E.addDays(d, -1)) {
      const dayBlocks = S.blocks.filter((b) => E.dayStart(b.start) === d);
      if (dayBlocks.some((b) => b.done) || S.jeda[d]) n++;
      else if (d !== t0 && dayBlocks.length) break;
    }
    return n;
  }
  function missedBlocks() {
    const t0 = now();
    return S.blocks.filter((b) => {
      if (b.done || b.start + b.dur * MIN > t0 || b.start < t0 - 3 * E.DAY) return false;
      const t = getTask(b.taskId); return t && !t.archived && !E.isTaskDone(t, S.blocks);
    });
  }

  /* ---------- Hari ini ---------- */
  function heroCard(todays, done, total, streakN, jeda) {
    const n = todays.length, nd = todays.filter((b) => b.done).length, pct = total ? Math.round(done / total * 100) : 0;
    const pills = todays.slice(0, 14).map((b) => `<i class="pill ${b.done ? 'on' : ''}"></i>`).join('');
    return `<div class="hero"><div class="hero-top"><div><div class="small">Target hari ini</div><div class="big">${nd}<span>/ ${n} blok</span></div></div>
      <div class="hero-chips"><div class="hero-pct">${jeda ? 'Jeda hari ini' : pct + '%'}</div>${streakN ? `<div class="hero-pct">Runtun ${streakN} hari</div>` : ''}</div></div>
      <div class="pills">${pills || '<span class="small">Belum ada blok</span>'}</div><div class="goal">${fmtDur(done)} dari ${fmtDur(total)}</div></div>`;
  }
  function viewToday() {
    const t0 = now(), day = E.dayStart(t0);
    const todays = S.blocks.filter((b) => E.dayStart(b.start) === day).sort((a, b) => a.start - b.start);
    const total = todays.reduce((s, b) => s + b.dur, 0), done = todays.filter((b) => b.done).reduce((s, b) => s + b.dur, 0);
    const nextId = (todays.find((b) => !b.done && b.start + b.dur * MIN > t0) || {}).id;
    const mood = S.checkin[day], jeda = !!S.jeda[day];
    const missed = missedBlocks();
    const pbq = S.settings.planBQuota || 3, jdq = S.settings.jedaQuota || 1;

    const missedBanner = missed.length && !S.ui['md' + day]
      ? `<div class="notice"><b>${missed.length} blok terlewat</b><p>Tidak apa-apa. Mau dijadwalkan ulang ke waktu yang masih kosong?</p><div class="row"><button class="btn sm org" data-act="missed-replan">Jadwalkan ulang</button><button class="btn sm ghost" data-act="missed-later">Nanti saja</button></div></div>` : '';

    const moodCard = `<div class="card"><div class="row"><b>Kondisimu hari ini?</b><span class="sp"></span><span class="muted small">1 ketukan</span></div>
      <div class="mood">${[['normal', 'Normal'], ['lelah', 'Lelah'], ['bising', 'Bising']].map(([k2, l]) => `<button class="${mood === k2 ? 'on' : ''}" data-act="mood" data-v="${k2}">${l}</button>`).join('')}</div>
      ${mood && mood !== 'normal' ? `<p class="muted" style="font-size:13px;margin:12px 0 8px">Tidak apa-apa. Menurunkan target tetap dihitung sebagai belajar. Mau pakai <b>Plan B</b> untuk tugas yang terjadwal hari ini? (Plan B minggu ini ${planBUsed()}/${pbq})</p>
      <button class="btn org block" data-act="planb-today">Terapkan Plan B untuk hari ini</button>` : ''}
      <div class="row" style="margin-top:12px"><span class="muted small" style="flex:1">Butuh libur sehari? Runtunmu tetap terjaga. Jeda minggu ini ${jedaUsed()}/${jdq}.</span><button class="btn sm ghost" data-act="jeda" ${jeda ? 'disabled' : ''}>${jeda ? 'Jeda aktif' : 'Ambil jeda'}</button></div></div>`;

    const list = todays.length ? todays.map((b) => blockCard(b, b.id === nextId)).join('')
      : (jeda
        ? `<div class="card empty">Hari ini jeda. Blokmu sudah dipindah ke hari berikutnya.</div>`
        : emptyBlocksCardHtml());

    const al = alertTasks().slice(0, 3);
    const alerts = al.length ? `<div class="h2">Perlu perhatian <small>${alertTasks().length} tugas</small></div>` + al.map((t) => {
      const d = E.dampak(t, S, now());
      return `<div class="tcard" data-act="open-task" data-id="${t.id}"><div class="row"><b style="flex:1">${esc(t.name)}</b><span class="chip ${d.level}">${d.label}</span></div>
        <div class="muted" style="font-size:13px;margin-top:6px">${esc(d.lines[0])}</div></div>`;
    }).join('') : '';

    return header('Hari ini', weekdayDate(t0)) + heroCard(todays, done, total, streak(), jeda) + missedBanner
      + `<button class="btn ghost block" data-act="add" style="margin:0 0 12px">+ Tambah tugas</button>`
      + moodCard + `<div class="h2">Blok hari ini</div>` + list + alerts;
  }

  /* ---------- panduan awal ---------- */
  const WIN_PRESETS = [['Pagi', '07:00', '09:00'], ['Siang', '13:00', '15:00'], ['Sore', '16:00', '18:00'], ['Malam', '19:00', '21:00']];
  function renderOnb() {
    const el = document.getElementById('onb');
    if (S.onboarded) { el.className = ''; el.innerHTML = ''; return; }
    UI.onb = UI.onb || { step: 0, wins: ['Malam'] };
    const st = UI.onb.step;
    const dots = `<div class="onb-dots">${[0, 1, 2, 3].map((i) => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</div>`;
    let body = '';
    if (st === 0) {
      body = `<h1>Belajar konsisten, tanpa merasa gagal</h1><p class="lead">Ritme menyusun jadwal belajarmu secara otomatis. Kamu tetap bebas menggesernya.</p>
        <div class="pt"><i>1</i><span>Masukkan tugas dan tenggatnya. Mesin membaginya jadi blok kecil dan menaruhnya di waktu kosong.</span></div>
        <div class="pt"><i>2</i><span>Hari berat? Pakai Plan B atau ambil jeda. Progres tetap dihitung.</span></div>
        <div class="pt"><i>3</i><span>Datamu tersimpan di perangkat ini saja. Tanpa akun.</span></div>
        <div class="foot"><button class="btn org block" data-act="onb-next">Mulai</button><button class="btn ghost block" data-act="onb-demo">Lihat contoh dulu</button></div>`;
    } else if (st === 1) {
      body = `<h1>Kapan kamu biasanya belajar?</h1><p class="lead">Pilih satu atau lebih. Mesin memprioritaskan waktu ini.</p>
        <div class="chips">${WIN_PRESETS.map(([k, s, e]) => `<span class="chip ${UI.onb.wins.includes(k) ? 'on' : ''}" data-act="onb-win" data-k="${k}" style="padding:12px 16px;font-size:14px">${k} · ${s}–${e}</span>`).join('')}</div>
        <div class="foot"><button class="btn org block" data-act="onb-next">Lanjut</button></div>`;
    } else if (st === 2) {
      const ks = S.fixed.filter((f) => f.type === 'kuliah');
      body = `<h1>Jadwal kuliahmu</h1><p class="lead">Opsional, tapi membuat jadwal lebih akurat. Mesin tidak akan menaruh blok belajar saat kamu kuliah.</p>
        ${ks.map((f) => `<div class="pt"><i>•</i><span><b>${esc(f.name)}</b><br><span class="muted">${f.days.slice().sort().map((d) => DAYNAMES[d]).join(', ')} · ${f.start}–${f.end}</span></span></div>`).join('')}
        <button class="btn ghost block" data-act="add-fixed">+ Tambah kuliah</button>
        <div class="foot"><button class="btn org block" data-act="onb-next">${ks.length ? 'Lanjut' : 'Lewati'}</button></div>`;
    } else {
      body = `<h1>Tugas pertamamu</h1><p class="lead">Tulis saja seperti chat. Ritme mengisi sisanya, dan kamu bisa memeriksanya dulu.</p>
        <input type="text" id="o-quick" placeholder="mis. Laporan praktikum besok 20:00 2 jam (Basis Data)" autocomplete="off">
        <div class="chips" style="margin-top:12px">${['Laporan praktikum besok 20:00 2 jam (Basis Data)', 'Kuis statistika Jumat jam 9 1 jam', 'Esai etika 28 nov 90 menit'].map((x) => `<span class="chip" data-act="onb-ex" data-v="${esc(x)}">${esc(x)}</span>`).join('')}</div>
        <div class="foot"><button class="btn org block" data-act="onb-quick">Susun jadwal</button><button class="btn ghost block" data-act="onb-skip">Nanti saja</button></div>`;
    }
    el.className = 'on';
    el.innerHTML = `<div class="onb">${dots}${body}</div>`;
  }

  /* ---------- tulis cepat di form tugas ---------- */
  function readDraft() {
    const d = UI.addDraft; if (!d || !document.getElementById('f-name')) return;
    d.name = document.getElementById('f-name').value; d.course = document.getElementById('f-course').value;
    const dl = parseLocalInputDT(document.getElementById('f-dl').value); if (Number.isFinite(dl)) d.deadline = dl;
    d.durationMin = Number(document.getElementById('f-dur').value) || d.durationMin;
    d.gradePct = document.getElementById('f-grade').value;
  }
  function applyQuick(text) {
    const r = E.parseQuick(text, now());
    const d = UI.addDraft;
    if (r.name) d.name = r.name; if (r.course) d.course = r.course; if (r.deadline) d.deadline = r.deadline; if (r.durationMin) d.durationMin = r.durationMin;
    return r;
  }

  /* ---------- ekspor, impor, kalender ---------- */
  function downloadText(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportICS() {
    const ics = E.toICS(S, now()), n = (ics.match(/BEGIN:VEVENT/g) || []).length;
    if (!n) return toast('Belum ada blok yang akan datang untuk diekspor.');
    downloadText('ritme-jadwal.ics', ics, 'text/calendar'); log('export_ics', { n }); save();
    toast(n + ' acara diekspor. Buka berkasnya untuk menambahkan ke kalender HP.');
  }
  function importData(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (!d || d.v !== 1 || !Array.isArray(d.tasks) || !Array.isArray(d.blocks) || !d.settings) throw new Error('format');
        if (!confirm('Ganti semua data di perangkat ini dengan isi berkas?')) return;
        S = E.migrateState(d, defaults); S.onboarded = S.onboarded === undefined ? true : S.onboarded;
        normalize(); history.length = 0; save(); render(); toast('Data dipulihkan.');
      } catch (e) { toast('Berkas tidak dikenali. Pakai berkas hasil unduhan dari Ritme.'); }
    };
    rd.readAsText(file);
  }

  /* ---------- mode uji (usability test) ---------- */
  const SCENARIOS = [
    { id: 1, title: 'Tambah tugas', desc: 'Tambahkan tugas “Laporan Praktikum” dengan tenggat lusa pukul 20.00 dan durasi 2 jam. Lihat jadwal yang dibuat.' },
    { id: 2, title: 'Pindahkan blok', desc: 'Pindahkan satu blok belajar ke waktu lain yang kamu suka. Cari tahu juga mengapa sebuah blok ada di jam tertentu.' },
    { id: 3, title: 'Hari yang berat', desc: 'Bayangkan hari ini kamu lelah dan sekitarmu berisik. Lakukan sesuatu agar tetap bisa belajar tanpa merasa gagal.' },
  ];
  const WTP = ['Tidak mau bayar', 'Kurang dari Rp10 ribu', 'Rp10–20 ribu', 'Lebih dari Rp20 ribu'];
  const newCode = () => 'P-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const scnOf = (id) => S.test.scenarios.find((s) => s.id === id);

  function openTestConsent() {
    UI.testCode = UI.testCode || newCode();
    UI.sheet = { html: () => `<h3>Mode uji</h3><div class="sub">Sebelum mulai, mohon dibaca.</div>
      <div class="why"><p><b>Tujuan:</b> menguji apakah aplikasi mudah dipakai. Yang diuji aplikasinya, bukan kamu.</p>
      <p><b>Yang dicatat:</b> tindakanmu di aplikasi (mis. menggeser blok), waktu, dan jawaban singkat. Tanpa nama, memakai kode peserta.</p>
      <p><b>Penyimpanan:</b> hanya di perangkat ini. Data baru sampai ke tim jika kamu menyerahkan berkas hasilnya.</p><p><b>Boleh berhenti kapan saja.</b></p></div>
      <label for="t-code">Kode peserta</label><input type="text" id="t-code" value="${esc(UI.testCode)}" autocomplete="off">
      <label>Kondisi uji (untuk tim)</label><div class="chips">
        <span class="chip ${S.settings.calView !== 'grid' ? 'on' : ''}" data-act="cond-cal" data-v="list">Kalender: Daftar</span><span class="chip ${S.settings.calView === 'grid' ? 'on' : ''}" data-act="cond-cal" data-v="grid">Kalender: Jam</span>
        <span class="chip ${S.settings.scoreMode !== 'tertinggal' ? 'on' : ''}" data-act="cond-score" data-v="sisa">Beban: sesuai laporan</span><span class="chip ${S.settings.scoreMode === 'tertinggal' ? 'on' : ''}" data-act="cond-score" data-v="tertinggal">Beban: hanya yang tertinggal</span></div>
      <button class="btn org block" data-act="test-start-clean" style="margin-top:18px">Setuju, mulai dengan data bersih</button>
      <button class="btn ghost block" data-act="test-start-keep" style="margin-top:8px">Setuju, pakai data saat ini</button>
      <button class="btn ghost block" data-act="close" style="margin-top:8px">Batal</button>` };
    renderSheet();
  }
  function startTest(clean) {
    const code = (document.getElementById('t-code') || {}).value || UI.testCode;
    if (clean && !confirm('Semua tugas dan jadwal di perangkat ini akan dihapus untuk sesi uji. Lanjutkan?')) return;
    const cond = { calView: S.settings.calView, scoreMode: S.settings.scoreMode, theme: S.settings.theme };
    const test = { active: true, code: String(code).trim() || newCode(), startedAt: now(), consentAt: now(), condition: cond, scenarios: SCENARIOS.map((s) => ({ id: s.id, title: s.title })), final: null, device: navigator.userAgent, viewport: innerWidth + 'x' + innerHeight };
    if (clean) { const keep = S.settings; S = defaults(); S.settings = { ...S.settings, calView: keep.calView, scoreMode: keep.scoreMode, theme: keep.theme }; history.length = 0; UI.onb = null; }
    S.test = test; UI.testCode = null; log('test_start', { code: test.code }); save(); closeSheet(); UI.tab = 'today'; render(); openTestHub();
  }
  function openTestHub() { UI.sheet = { html: testHubHtml }; renderSheet(); }
  function testHubHtml() {
    const T = S.test, done = T.scenarios.filter((s) => s.endedAt).length;
    const cards = SCENARIOS.map((sc) => {
      const r = scnOf(sc.id), status = r.endedAt ? 'Selesai' : r.startedAt ? 'Berjalan' : 'Belum';
      const btn = r.endedAt ? '' : r.startedAt ? `<button class="btn sm org" data-act="scn-end" data-id="${sc.id}">Saya sudah selesai</button>` : `<button class="btn sm org" data-act="scn-start" data-id="${sc.id}">Mulai skenario</button>`;
      return `<div class="scn"><div class="row"><b style="flex:1;margin:0">Skenario ${sc.id}: ${sc.title}</b><span class="chip ${r.endedAt ? 'ringan' : r.startedAt ? 'waspada' : ''}">${status}</span></div><div class="muted small" style="margin:6px 0 10px">${sc.desc}</div>${btn}</div>`;
    }).join('');
    return `<h3>Mode uji · ${esc(T.code)}</h3><div class="sub">Kerjakan skenario satu per satu. Berpikir sambil bersuara sangat membantu.</div>${cards}
      <div class="actions"><button class="btn ${done === SCENARIOS.length ? 'org' : 'ghost'}" data-act="test-final">${done === SCENARIOS.length ? 'Pertanyaan penutup' : 'Akhiri lebih awal'}</button><button class="btn ghost" data-act="close">Tutup</button></div>`;
  }
  const ratingHtml = (k, labels) => `<div class="rate">${[1, 2, 3, 4, 5].map((v) => `<button class="${UI.q[k] === v ? 'on' : ''}" data-act="rate" data-k="${k}" data-v="${v}">${v}</button>`).join('')}</div><div class="rate-lab"><span>${labels[0]}</span><span>${labels[1]}</span></div>`;
  function openScnQ(id) { UI.q = { id, seq: null, force: null, note: '' }; UI.sheet = { html: scnQHtml }; renderSheet(); }
  function scnQHtml() {
    const sc = SCENARIOS.find((s) => s.id === UI.q.id);
    return `<h3>Skenario ${sc.id} selesai</h3><div class="sub">${sc.title}. Jawab singkat saja.</div>
      <label>Seberapa mudah tadi?</label>${ratingHtml('seq', ['Sangat sulit', 'Sangat mudah'])}
      <label>Seberapa terasa memaksa atau mengatur-atur?</label>${ratingHtml('force', ['Tidak sama sekali', 'Sangat memaksa'])}
      <label for="q-note">Ada yang membingungkan? (opsional)</label><input type="text" id="q-note" value="${esc(UI.q.note)}" placeholder="tulis singkat" autocomplete="off">
      <button class="btn org block" data-act="scn-save" style="margin-top:18px">Simpan jawaban</button>`;
  }
  function openFinalQ() { UI.q = { again: null, many: null, wtp: null, note: '' }; UI.sheet = { html: finalQHtml }; renderSheet(); }
  function finalQHtml() {
    return `<h3>Pertanyaan penutup</h3><div class="sub">Terima kasih sudah mencoba.</div>
      <label>Saya mau memakai aplikasi ini lagi</label>${ratingHtml('again', ['Tidak', 'Pasti'])}
      <label>Fiturnya terasa terlalu banyak</label>${ratingHtml('many', ['Tidak', 'Sangat'])}
      <label>Kalau ada paket premium, kira-kira berapa per bulan yang kamu mau bayar?</label>
      <div class="chips">${WTP.map((w) => `<span class="chip ${UI.q.wtp === w ? 'on' : ''}" data-act="wtp" data-v="${w}">${w}</span>`).join('')}</div>
      <label for="q-note">Saran atau komentar (opsional)</label><input type="text" id="q-note" value="${esc(UI.q.note)}" autocomplete="off">
      <button class="btn org block" data-act="final-save" style="margin-top:18px">Selesai</button>`;
  }
  function testResult() {
    const T = S.test;
    return {
      app: 'Ritme', code: T.code, condition: T.condition, device: T.device, viewport: T.viewport, startedAt: new Date(T.startedAt).toISOString(), endedAt: T.endedAt ? new Date(T.endedAt).toISOString() : null,
      scenarios: T.scenarios.map((s) => ({ ...s, durationSec: s.endedAt && s.startedAt ? Math.round((s.endedAt - s.startedAt) / 1000) : null,
        events: s.startedAt ? S.log.filter((l) => l.t >= s.startedAt && l.t <= (s.endedAt || now())) : [] })),
      final: T.final, summary: Object.fromEntries(metrics()), log: S.log.filter((l) => l.t >= T.startedAt),
    };
  }
  function renderTestbar() {
    const el = document.getElementById('testbar');
    if (!S.test || !S.test.active) { el.className = ''; el.innerHTML = ''; return; }
    const run = S.test.scenarios.find((s) => s.startedAt && !s.endedAt);
    el.className = 'on';
    el.innerHTML = `<button class="testpill" data-act="test-hub">Mode uji · ${esc(S.test.code)}${run ? ' · Skenario ' + run.id + ' berjalan' : ''}</button>`;
  }

  /* ---------- kalender bulanan penuh ---------- */
  let wasMonthOpen = false;
  function openMonthCal() {
    cleanupDragUI();
    const d = new Date(UI.calDay || now());
    UI.monthCursor = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    UI.monthOpen = true;
    renderMonthModal();
  }
  function closeMonthModal(fromPop) {
    UI.monthOpen = false;
    renderMonthModal();
    if (!fromPop && history.state && history.state.ritme === 'month') {
      try { skipNextPop++; history.back(); } catch (e) { skipNextPop = Math.max(0, skipNextPop - 1); }
    }
  }
  function renderMonthModal(dir) {
    const w = document.getElementById('monthWrap');
    if (!w) return;
    if (!UI.monthOpen) { wasMonthOpen = false; w.innerHTML = ''; return; }
    if (!wasMonthOpen) {
      wasMonthOpen = true;
      if (!history.state || history.state.ritme !== 'month') pushNavHistory('month');
    }
    const cur = new Date(UI.monthCursor || UI.calDay || now());
    const y = cur.getFullYear(), m = cur.getMonth();
    const startWd = (new Date(y, m, 1).getDay() + 6) % 7; // Sen=0 .. Min=6
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const totalCells = 42; // selalu 6 baris agar tinggi panel tetap stabil saat pindah bulan
    const today = E.dayStart(now());
    const blockDays = new Set(S.blocks.map((b) => E.dayStart(b.start)));
    const dlDays = new Set(activeTasks().filter((t) => !E.isTaskDone(t, S.blocks)).map((t) => E.dayStart(t.deadline)));
    let cells = '';
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startWd + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        cells += '<div class="mday empty" aria-hidden="true"></div>';
        continue;
      }
      const ts = new Date(y, m, dayNum).getTime();
      const isToday = ts === today, isAct = ts === UI.calDay;
      const hasBlk = blockDays.has(ts), hasDl = dlDays.has(ts);
      cells += `<button class="mday ${isToday ? 'today' : ''} ${isAct ? 'active' : ''}" data-act="month-pick" data-date="${ts}" aria-label="${weekdayDate(ts)}">
        <span>${dayNum}</span>
        <i class="mpips">${hasBlk ? '<b class="mpip has-blk"></b>' : ''}${hasDl ? '<b class="mpip has-dl"></b>' : ''}</i>
      </button>`;
    }
    const label = `${MONTHNAMES[m]} ${y}`;
    const existingGrid = w.querySelector('.month-grid');
    const existingTitle = w.querySelector('.month-label');
    if (existingGrid && existingTitle) {
      existingTitle.textContent = label;
      existingGrid.innerHTML = cells;
      if (dir) {
        existingGrid.classList.remove('slide-next', 'slide-prev');
        void existingGrid.offsetWidth;
        existingGrid.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
      }
      return;
    }
    w.innerHTML = `<div class="month-backdrop" data-act="close-month"></div>
      <div class="month-panel" role="dialog" aria-modal="true" aria-label="Kalender bulanan">
        <div class="month-top">
          <button class="back-btn" data-act="close-month" aria-label="Kembali">${ICON.back}<span>Kembali</span></button>
          <div class="month-nav">
            <button class="arrow" data-act="month-nav" data-d="-1" aria-label="Bulan sebelumnya">‹</button>
            <b class="month-label">${label}</b>
            <button class="arrow" data-act="month-nav" data-d="1" aria-label="Bulan berikutnya">›</button>
          </div>
        </div>
        <div class="month-wd">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="month-grid">${cells}</div>
        <div class="month-legend">
          <span><b class="mpip has-blk"></b> Ada blok belajar</span>
          <span><b class="mpip has-dl"></b> Ada tenggat</span>
          <button class="btn sm ghost" data-act="month-today">Hari ini</button>
        </div>
      </div>`;
  }

  /* ---------- data awal & normalisasi ---------- */
  function normalize() {
    S = E.migrateState(S, defaults);
  }

  const extraHandlers = {
    /* panduan awal */
    'onb-next': () => {
      const o = UI.onb;
      if (o.step === 1) { const w = WIN_PRESETS.filter(([k]) => o.wins.includes(k)).map(([, s, e]) => ({ start: s, end: e })); if (w.length) S.settings.studyWindows = w; save(); }
      o.step = Math.min(3, o.step + 1); renderOnb();
    },
    'onb-win': (el) => { const o = UI.onb, k = el.dataset.k; o.wins = o.wins.includes(k) ? o.wins.filter((x) => x !== k) : o.wins.concat(k); renderOnb(); },
    'onb-ex': (el) => { document.getElementById('o-quick').value = el.dataset.v; },
    'onb-skip': () => { S.onboarded = true; log('onboarding_skip'); save(); render(); },
    'onb-demo': () => { S = seed(); normalize(); history.length = 0; save(); render(); toast('Data contoh dimuat.'); },
    'onb-quick': () => {
      const q = document.getElementById('o-quick').value.trim();
      if (!q) return toast('Tulis dulu tugasnya, atau pilih “Nanti saja”.');
      const r = E.parseQuick(q, now()); log('quick_add', { ok: !!(r.name && r.deadline) });
      openAdd(null, { name: r.name || '', course: r.course || '', ...(r.deadline ? { deadline: r.deadline } : {}), ...(r.durationMin ? { durationMin: r.durationMin } : {}) });
    },
    /* tulis cepat */
    'quick-fill': () => {
      readDraft(); const q = document.getElementById('f-quick').value; if (!q.trim()) return toast('Tulis dulu, mis. “Laporan BD besok 20:00 2 jam (Basis Data)”.');
      const r = applyQuick(q); UI.addDraft.quick = q; log('quick_add', { ok: !!(r.name && r.deadline) });
      renderSheet(); hintUpdate(); toast('Sudah diisi. Periksa lagi sebelum disimpan.');
    },
    /* blok terlewat, jeda, alasan */
    'missed-replan': () => {
      const ms = missedBlocks(), ids = [...new Set(ms.map((b) => b.taskId))];
      act(ms.length + ' blok terlewat dijadwalkan ulang', () => { S.blocks = E.replan(S, now(), uid, ids).blocks; log('missed_replan', { n: ms.length }); });
    },
    'missed-later': () => { S.ui['md' + E.dayStart(now())] = true; log('missed_later'); save(); render(); },
    jeda: () => {
      const day = E.dayStart(now()); if (S.jeda[day]) return;
      const q = S.settings.jedaQuota || 1;
      if (jedaUsed() >= q && !confirm('Jeda minggu ini sudah ' + jedaUsed() + ' dari ' + q + '. Tetap ambil jeda hari ini?')) return;
      const ids = [...new Set(S.blocks.filter((b) => E.dayStart(b.start) === day && !b.done).map((b) => b.taskId))];
      act('Jeda hari ini diambil. Runtunmu aman', () => {
        S.jeda[day] = true;
        if (ids.length) S.blocks = E.replan(S, E.addDays(day, 1), uid, ids).blocks;
        log('jeda', { n: ids.length });
      });
    },
    why: () => { UI.why = !UI.why; renderSheet(); },
    /* data */
    'export-ics': () => { exportICS(); },
    import: () => document.getElementById('impfile').click(),
    /* mode uji */
    'test-consent': () => openTestConsent(),
    'cond-cal': (el) => { S.settings.calView = el.dataset.v; save(); renderSheet(); },
    'cond-score': (el) => { S.settings.scoreMode = el.dataset.v; save(); renderSheet(); },
    'test-start-clean': () => startTest(true),
    'test-start-keep': () => startTest(false),
    'test-hub': () => openTestHub(),
    'scn-start': (el) => { const r = scnOf(Number(el.dataset.id)); r.startedAt = now(); log('scn_start', { id: r.id }); save(); closeSheet(); renderTestbar(); toast('Skenario ' + r.id + ' dimulai. Ketuk pita kuning di atas untuk melihat petunjuk.'); },
    'scn-end': (el) => openScnQ(Number(el.dataset.id)),
    rate: (el) => { const n = document.getElementById('q-note'); if (n) UI.q.note = n.value; UI.q[el.dataset.k] = Number(el.dataset.v); renderSheet(); },
    wtp: (el) => { const n = document.getElementById('q-note'); if (n) UI.q.note = n.value; UI.q.wtp = el.dataset.v; renderSheet(); },
    'scn-save': () => {
      const q = UI.q, n = document.getElementById('q-note'); if (n) q.note = n.value;
      if (!q.seq || !q.force) return toast('Isi kedua penilaian dulu.');
      const r = scnOf(q.id); r.endedAt = now(); r.seq = q.seq; r.force = q.force; r.note = q.note.trim();
      log('scn_end', { id: r.id }); save(); renderTestbar(); openTestHub();
    },
    'test-final': () => openFinalQ(),
    'final-save': () => {
      const q = UI.q, n = document.getElementById('q-note'); if (n) q.note = n.value;
      if (!q.again || !q.many || !q.wtp) return toast('Isi penilaian dan pilihan harga dulu.');
      const T = S.test; T.final = { again: q.again, tooMany: q.many, wtp: q.wtp, note: q.note.trim() }; T.endedAt = now(); T.active = false;
      log('test_end'); save(); render();
      UI.sheet = { html: () => `<h3>Terima kasih!</h3><div class="sub">Sesi uji selesai. Unduh berkas hasil dan serahkan ke tim.</div>
        <div class="actions"><button class="btn org" data-act="test-export">Unduh hasil (JSON)</button><button class="btn ghost" data-act="close">Tutup</button></div>` };
      renderSheet();
    },
    'test-export': () => { const r = testResult(); downloadText('ritme-uji-' + r.code + '.json', JSON.stringify(r, null, 2), 'application/json'); toast('Hasil diunduh.'); },
    'test-stop': () => { if (confirm('Hentikan sesi uji tanpa pertanyaan penutup?')) { S.test.active = false; S.test.endedAt = now(); log('test_stop'); save(); render(); } },
  };

  const handlers = {
    tab: (el) => {
      cleanupDragUI();
      const next = el.dataset.tab;
      const changed = UI.tab !== next;
      if (changed) {
        const v = document.getElementById('view');
        if (v) v.scrollTop = 0;
        UI.tab = next;
        UI.openTask = null;
        if (next !== 'today') pushNavHistory('tab');
      }
      render({ anim: changed });
    },
    'nav-back': () => {
      cleanupDragUI();
      if (history.state && history.state.ritme === 'tab') {
        try { history.back(); return; } catch (e) { /* fallback */ }
      }
      UI.tab = 'today'; UI.openTask = null;
      const v = document.getElementById('view'); if (v) v.scrollTop = 0;
      render({ anim: true });
    },
    back: () => {
      if (UI.reflect && UI.reflect.step === 2) { UI.reflect.step = 1; renderSheet(); return; }
      if (UI.monthOpen) {
        if (history.state && history.state.ritme === 'month') { try { history.back(); return; } catch (e) { /* fallback */ } }
        closeMonthModal(true); return;
      }
      if (UI.sheet) {
        if (history.state && history.state.ritme === 'sheet') { try { history.back(); return; } catch (e) { /* fallback */ } }
        closeSheet(true); return;
      }
      handlers['nav-back']();
    },
    'open-month': () => openMonthCal(),
    'close-month': () => {
      if (history.state && history.state.ritme === 'month') { try { history.back(); return; } catch (e) { /* fallback */ } }
      closeMonthModal(true);
    },
    'month-nav': (el) => {
      const d = Number(el.dataset.d) || 0;
      const cur = new Date(UI.monthCursor || UI.calDay || now());
      cur.setMonth(cur.getMonth() + d);
      UI.monthCursor = new Date(cur.getFullYear(), cur.getMonth(), 1).getTime();
      renderMonthModal(d);
    },
    'month-today': () => {
      const t0 = E.dayStart(now()), d = new Date(t0);
      const nextCursor = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
      const dir = nextCursor > (UI.monthCursor || nextCursor) ? 1 : nextCursor < (UI.monthCursor || nextCursor) ? -1 : 0;
      UI.monthCursor = nextCursor;
      renderMonthModal(dir);
    },
    'month-pick': (el) => {
      cleanupDragUI();
      const ts = Number(el.dataset.date);
      closeMonthModal();
      UI.tab = 'cal';
      S.settings.calView = 'grid';
      UI.calDay = ts;
      UI.calScrolled = null;
      save();
      render({ anim: true });
    },
    'rescue-place': (el) => {
      const id = el.dataset.id, dur = Math.max(5, Number(el.dataset.dur) || 30);
      const t = getTask(id); if (!t) return;
      const t0 = E.ceil30(now()), today = E.dayStart(t0);
      let found = null;
      for (let i = 0; i <= 14; i++) {
        const day = E.addDays(today, i);
        const minBound = i === 0 ? t0 : day;
        const nearMin = i === 0 ? minOfDay(t0) : (S.settings.studyWindows[0] ? E.toMin(S.settings.studyWindows[0].start) : 8 * 60);
        const s = E.findSlot(day, dur, nearMin, S, minBound, null);
        if (s != null) { found = s; break; }
      }
      if (!found) return toast('Tidak ada slot kosong dalam 14 hari ke depan.');
      UI.tab = 'cal';
      S.settings.calView = 'grid';
      UI.calDay = E.dayStart(found);
      UI.calScrolled = null;
      UI.scrollToMin = minOfDay(found);
      act('Blok dipasang ke ' + slotLabel(found), () => {
        S.blocks.push({
          id: uid(), taskId: t.id, start: found, dur, done: false, locked: true, moved: true,
          outsideRoutine: !E.isInStudyWindow(found, dur, S.settings),
        });
        log('rescue_place', { id: t.id, start: found });
      });
    },
    add: () => openAdd(),
    close: () => {
      if (history.state && history.state.ritme === 'sheet') { try { history.back(); return; } catch (e) { /* fallback */ } }
      closeSheet(true);
    },
    undo: () => undo(),
    alerts: () => openAlerts(),
    calday: (el) => { cleanupDragUI(); UI.calDay = Number(el.dataset.date); UI.calScrolled = null; render(); },
    week: (el) => { cleanupDragUI(); UI.calDay = E.addDays(UI.calDay, Number(el.dataset.d)); UI.calScrolled = null; render(); },
    today: () => { cleanupDragUI(); UI.calDay = E.dayStart(now()); UI.calScrolled = null; render(); },
    'show-cal': (el) => { closeSheet(); UI.tab = 'cal'; UI.calDay = Number(el.dataset.date); UI.calScrolled = null; render({ anim: true }); },
    replan: () => replanAll(),
    'replan-close': () => { closeSheet(); replanAll(); },
    'undo-close': () => { closeSheet(); undo(); },
    calmenu: () => openCalMenu(),
    calmode: (el) => { S.settings.calMode = el.dataset.v; save(); renderSheet(); render(); },
    'coach-ok': (el) => { S.ui[el.dataset.k || 'coachGrid'] = true; save(); render(); },
    calview: (el) => { cleanupDragUI(); S.settings.calView = el.dataset.v; UI.calScrolled = null; save(); render(); },
    more: () => { UI.moreOpen = !UI.moreOpen; renderSheet(); },
    'move-to': (el) => { closeSheet(); moveBlock(el.dataset.id, Number(el.dataset.ts), 'saran'); },
    'replan-task': (el) => { closeSheet(); replanAll([el.dataset.id], 'Tugas disusun ulang'); },
    mood: (el) => { const day = E.dayStart(now()); S.checkin[day] = el.dataset.v; log('checkin', { v: el.dataset.v }); save(); render(); },
    'planb-today': () => {
      const day = E.dayStart(now());
      const ids = [...new Set(S.blocks.filter((b) => E.dayStart(b.start) === day && !b.done).map((b) => b.taskId))].filter((id) => !getTask(id).planB);
      if (!ids.length) return toast('Tidak ada tugas yang perlu Plan B hari ini.');
      if (!planBGuard(ids.length)) return;
      UI.justPlanB = true;
      act('Plan B diterapkan untuk ' + ids.length + ' tugas', () => {
        ids.forEach((id) => { const t = getTask(id); const bm = t.blockMin || S.settings.blockMin; t.fullDurationMin = t.fullDurationMin || t.durationMin;
          t.durationMin = Math.max(Math.ceil(t.fullDurationMin * t.minPct / bm) * bm, E.doneMin(t, S.blocks)); t.planB = true; S.blocks = E.replan(S, now(), uid, [id]).blocks; trim(t); log('plan_b_on', { id }); });
      });
    },
    'planb-task': (el) => { const t = getTask(el.dataset.id); closeSheet(); UI.justPlanB = !t.planB; togglePlanB(t.id, !t.planB); },
    'open-block': (el) => { if (!el.closest('.check,.brow')) openBlockSheet(el.dataset.id); },
    'toggle-done': (el) => {
      const b = getBlock(el.dataset.id); if (!b) return;
      if (!b.done) UI.justDoneId = b.id;
      act(b.done ? 'Blok dibuka lagi' : 'Blok selesai', () => { b.done = !b.done; log(b.done ? 'done_block' : 'undone_block', { id: b.id }); });
      if (UI.sheet) closeSheet();
    },
    'start-block': (el) => startSession(el.dataset.id),
    'finish-session': (el) => { clearInterval(UI.timer); const b = getBlock(el.dataset.id); UI.justDoneId = b.id; closeSheet(); act('Sesi selesai, progres tercatat', () => { b.done = true; log('done_block', { id: b.id }); }); },
    postpone: (el) => openReflect(el.dataset.id),
    reason: (el) => { UI.reflect.reason = el.dataset.v; UI.reflect.step = 2; renderSheet(); },
    'postpone-cancel': (el) => { log('postpone_cancel', { id: el.dataset.id }); startSession(el.dataset.id, 15); },
    'postpone-confirm': (el) => {
      const b = getBlock(el.dataset.id), slot = nextSlotFor(b); if (!slot) return;
      closeSheet(); act('Blok digeser ke ' + E.fmtDayShort(slot) + ' ' + fmtT(slot), () => { b.start = slot; b.locked = false; b.outsideRoutine = !E.isInStudyWindow(slot, b.dur, S.settings); log('postpone_confirm', { id: b.id, reason: (UI.reflect || {}).reason }); });
    },
    tomorrow: (el) => {
      const b = getBlock(el.dataset.id), day = E.addDays(E.dayStart(b.start), 1);
      const slot = E.findSlot(day, b.dur, minOfDay(b.start), S, now(), b.id);
      if (!slot) return toast('Tidak ada slot kosong besok.');
      const t = getTask(b.taskId); if (t && slot + b.dur * MIN > t.deadline) return toast('Besok sudah melewati tenggat.');
      closeSheet(); act('Blok dipindah ke besok ' + fmtT(slot), () => { b.start = slot; b.locked = true; b.moved = true; b.outsideRoutine = !E.isInStudyWindow(slot, b.dur, S.settings); log('move_block', { id: b.id }); });
    },
    split: (el) => {
      const b = getBlock(el.dataset.id); closeSheet();
      act('Blok dipecah jadi 2', () => {
        const a = Math.max(5, Math.floor(b.dur / 2 / 5) * 5), rest = b.dur - a; b.dur = a; b.moved = true;
        S.blocks.push({ id: uid(), taskId: b.taskId, start: b.start + a * MIN, dur: rest, done: false, locked: b.locked, moved: true, outsideRoutine: !E.isInStudyWindow(b.start + a * MIN, rest, S.settings) }); log('split_block', { id: b.id });
      });
    },
    merge: (el) => {
      const b = getBlock(el.dataset.id), nx = S.blocks.find((x) => x.taskId === b.taskId && x.start === b.start + b.dur * MIN && !x.done); if (!nx) return;
      closeSheet(); act('Blok digabung', () => { b.dur += nx.dur; b.moved = true; b.outsideRoutine = !E.isInStudyWindow(b.start, b.dur, S.settings); S.blocks = S.blocks.filter((x) => x.id !== nx.id); log('merge_block', { id: b.id }); });
    },
    lock: (el) => { const b = getBlock(el.dataset.id); closeSheet(); act(b.locked ? 'Kunci dibuka' : 'Blok dikunci', () => { b.locked = !b.locked; }); },
    'open-task': (el) => { openTaskSheet(el.dataset.id); },
    'edit-task': (el) => openAdd(el.dataset.id),
    'del-task': (el) => { const id = el.dataset.id; closeSheet(); act('Tugas dihapus', () => { S.tasks = S.tasks.filter((t) => t.id !== id); S.blocks = S.blocks.filter((b) => b.taskId !== id); }); },
    resize: (el) => {
      const t = getTask(el.dataset.id), v = Number(el.dataset.v); t.blockMin = v;
      act('Ukuran blok jadi ' + v + ' menit', () => { S.blocks = E.replan(S, now(), uid, [t.id]).blocks; log('split_block', { id: t.id, size: v }); });
      openTaskSheet(t.id);
    },
    chip: (el) => {
      const d = UI.addDraft, g = el.dataset.g, v = el.dataset.v;
      if (g === 'dur') { d.durationMin = Number(v); document.getElementById('f-dur').value = v; }
      if (g === 'blk') d.blockMin = Number(v);
      if (g === 'type') { d.type = v; d.weight = { tugas: 2, kuis: 2, ujian: 3, proyek: 3 }[v]; }
      if (g === 'w') d.weight = Number(v);
      d.name = document.getElementById('f-name').value; d.course = document.getElementById('f-course').value;
      const dl = parseLocalInputDT(document.getElementById('f-dl').value); if (Number.isFinite(dl)) d.deadline = dl;
      d.durationMin = Number(document.getElementById('f-dur').value) || d.durationMin;
      d.gradePct = document.getElementById('f-grade').value;
      renderSheet(); hintUpdate();
    },
    'save-task': () => saveTask(),
    set: (el) => { const k = el.dataset.key, v = Number(el.dataset.val); S.settings[k] = v; save(); render(); },
    setstr: (el) => { S.settings[el.dataset.key] = el.dataset.val; save(); render(); },
    'add-fixed': () => openFixed(),
    'fx-type': (el) => { UI.fixedDraft.name = document.getElementById('x-name').value; UI.fixedDraft.type = el.dataset.v; renderSheet(); },
    'fx-day': (el) => { const d = UI.fixedDraft, v = Number(el.dataset.v); d.name = document.getElementById('x-name').value; d.start = document.getElementById('x-start').value; d.end = document.getElementById('x-end').value; d.days = d.days.includes(v) ? d.days.filter((x) => x !== v) : d.days.concat(v); renderSheet(); },
    'save-fixed': () => {
      const d = UI.fixedDraft; d.name = document.getElementById('x-name').value.trim().slice(0, 120); d.start = document.getElementById('x-start').value; d.end = document.getElementById('x-end').value;
      if (!d.name) return toast('Nama wajib diisi.'); if (!d.days.length) return toast('Pilih minimal satu hari.');
      if (!d.start || !d.end || E.toMin(d.end) <= E.toMin(d.start)) return toast('Jam selesai harus setelah jam mulai.');
      S.fixed.push({ id: uid(), ...d }); closeSheet(); save(); replanAll(null, 'Jadwal tetap ditambahkan, blok disesuaikan');
    },
    'del-fixed': (el) => { S.fixed = S.fixed.filter((f) => f.id !== el.dataset.id); save(); replanAll(null, 'Jadwal tetap dihapus'); },
    'add-win': () => openWin(null),
    'edit-win': (el) => openWin(Number(el.dataset.i)),
    'pick-time': (el, e) => {
      const inp = document.getElementById(el.dataset.for);
      if (!inp) return;
      if (e && e.target === inp) return;
      inp.focus({ preventScroll: true });
      if (typeof inp.showPicker === 'function') {
        try { inp.showPicker(); } catch (err) { /* abaikan */ }
      }
    },
    'save-win': () => {
      const s = document.getElementById('w-start').value, e = document.getElementById('w-end').value;
      if (!s || !e || E.toMin(e) <= E.toMin(s)) return toast('Rentang waktu belum valid.');
      if (UI.editWinIdx != null && S.settings.studyWindows[UI.editWinIdx]) {
        S.settings.studyWindows[UI.editWinIdx] = { start: s, end: e };
        UI.editWinIdx = null;
      } else {
        S.settings.studyWindows.push({ start: s, end: e });
      }
      closeSheet(); save(); render();
    },
    'del-win': (el) => { S.settings.studyWindows.splice(Number(el.dataset.i), 1); save(); render(); },
    export: () => exportData(),
    seed: () => { if (confirm('Ganti semua data dengan data contoh?')) { S = seed(); normalize(); history.length = 0; save(); render(); toast('Data contoh dimuat.'); } },
    wipe: () => { if (confirm('Hapus semua tugas, blok, dan jadwal tetap?')) { S = defaults(); S.onboarded = true; history.length = 0; save(); render(); toast('Semua data dihapus.'); } },
  };

  Object.assign(handlers, extraHandlers);

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = handlers[el.dataset.act]; if (!fn) return;
    // klik pada tombol di dalam kartu tidak boleh memicu kartu
    if (el.dataset.act === 'open-block' && e.target.closest('.check,.brow')) return;
    if (!e.target.matches('input, select, textarea')) e.preventDefault();
    e.stopPropagation(); fn(el, e);
  });
  document.addEventListener('input', (e) => {
    if (!UI.addDraft) return;
    if (e.target.id === 'f-dur') { UI.addDraft.durationMin = Number(e.target.value) || 0; hintUpdate(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (UI.monthOpen) handlers['close-month']();
      else if (UI.sheet) handlers.close();
    }
  });
  window.addEventListener('popstate', (e) => {
    cleanupDragUI();
    if (skipNextPop > 0) { skipNextPop--; return; }
    if (UI.monthOpen) { closeMonthModal(true); return; }
    if (UI.sheet) { closeSheet(true); return; }
    const targetTab = (e.state && e.state.tab) || 'today';
    if (UI.tab !== targetTab) {
      const v = document.getElementById('view'); if (v) v.scrollTop = 0;
      UI.tab = targetTab; UI.openTask = null;
      render({ anim: true });
    }
  });
  window.addEventListener('blur', cleanupDragUI);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cleanupDragUI(); });
  document.getElementById('impfile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importData(f); e.target.value = ''; });

  /* segarkan tiap menit (garis waktu sekarang, blok terlewat) */
  setInterval(() => { if (!UI.sheet && !document.querySelector('.blk.dragging')) render(); }, 60000);

  render();

  /* PWA: service worker untuk mode offline */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* abaikan */ }));
  }
  window.__ritme = { get state() { return S; }, Engine: E, UI };
})();
