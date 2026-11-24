/* Ritme – mesin penjadwal deterministik.
 * Aturan pasti: input yang sama selalu menghasilkan jadwal yang sama.
 * Tidak memakai AI atau angka acak. Bisa dijalankan di browser (window.Engine) dan Node (tes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  /* ---------- waktu ---------- */
  const dayStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
  const atMin = (dayTs, minutes) => { const d = new Date(dayTs); d.setHours(0, minutes, 0, 0); return d.getTime(); };
  const ceil5 = (ts) => Math.ceil(ts / (5 * MIN)) * 5 * MIN;
  const floor5 = (ts) => Math.floor(ts / (5 * MIN)) * 5 * MIN;
  const pad = (n) => String(n).padStart(2, '0');
  const fmtTime = (ts) => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fmtDay = (ts) => new Date(ts).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtDayShort = (ts) => new Date(ts).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDur = (m) => {
    m = Math.round(m);
    if (m < 60) return m + ' menit';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' jam ' + r + ' menit' : h + ' jam';
  };

  /* ---------- pecah durasi ---------- */
  function splitDuration(total, block) {
    const out = [];
    let left = Math.max(0, Math.round(total));
    block = Math.max(5, block | 0);
    while (left > 0) { const d = Math.min(block, left); out.push(d); left -= d; }
    return out;
  }

  /* ---------- interval ---------- */
  function subtract(list, busy) {
    let res = list.map((x) => ({ ...x }));
    for (const b of busy) {
      const next = [];
      for (const x of res) {
        if (b.e <= x.s || b.s >= x.e) { next.push(x); continue; }
        if (b.s > x.s) next.push({ ...x, e: b.s });
        if (b.e < x.e) next.push({ ...x, s: b.e });
      }
      res = next;
    }
    return res;
  }
  function intersect(a, b) {
    const out = [];
    for (const x of a) for (const y of b) {
      const s = Math.max(x.s, y.s), e = Math.min(x.e, y.e);
      if (e > s) out.push({ ...x, s, e });
    }
    return out;
  }
  function fixedBusy(day, fixed) {
    const wd = new Date(day).getDay();
    return (fixed || []).filter((f) => (f.days || []).includes(wd))
      .map((f) => ({ s: atMin(day, toMin(f.start)), e: atMin(day, toMin(f.end)), name: f.name }));
  }
  const blocksBusy = (blocks) => blocks.map((b) => ({ s: b.start, e: b.start + b.dur * MIN, id: b.id }));

  /* potongan waktu kosong dalam satu hari. p=0: jam belajar rutin (diprioritaskan), p=1: lainnya */
  function dayFree(day, S, from, to, fixed, blocks) {
    let base = [{ s: Math.max(atMin(day, toMin(S.dayStart)), from), e: Math.min(atMin(day, toMin(S.dayEnd)), to) }];
    base = base.filter((x) => x.e > x.s);
    const free = subtract(base, fixedBusy(day, fixed).concat(blocksBusy(blocks)));
    const pref = (S.studyWindows || []).map((w) => ({ s: atMin(day, toMin(w.start)), e: atMin(day, toMin(w.end)) }));
    const good = [{ s: atMin(day, toMin(S.goodStart || '08:00')), e: atMin(day, toMin(S.goodEnd || '21:00')) }];
    const anchor = atMin(day, (S.studyWindows && S.studyWindows[0]) ? toMin(S.studyWindows[0].start) : 19 * 60);
    const rest = subtract(free, pref);
    /* p=0 jam belajar rutin, p=1 jam wajar (dekat jam belajar rutin), p=2 terlalu pagi/malam */
    const pieces = intersect(free, pref).map((x) => ({ ...x, p: 0 }))
      .concat(intersect(rest, good).map((x) => ({ ...x, p: 1 })))
      .concat(subtract(rest, good).map((x) => ({ ...x, p: 2 })));
    return pieces
      .map((x) => ({ ...x, s: ceil5(x.s), e: floor5(x.e) }))
      .filter((x) => x.e > x.s)
      .sort((a, b) => a.p - b.p || (a.p === 1 ? Math.abs(a.s - anchor) - Math.abs(b.s - anchor) : 0) || a.s - b.s);
  }
  const sumLen = (pieces) => pieces.reduce((s, x) => s + (x.e - x.s) / MIN, 0);

  /* total waktu bebas (menit) antara dua waktu, di dalam jam aktif */
  function freeMinutes(from, to, S, fixed, blocks) {
    let total = 0;
    for (let d = dayStart(from); d < to; d = addDays(d, 1)) total += sumLen(dayFree(d, S, from, to, fixed, blocks));
    return total;
  }

  /* ---------- penjadwalan ---------- */
  const dayLoad = (blocks, day) => blocks.filter((b) => dayStart(b.start) === day).reduce((s, b) => s + b.dur, 0);

  /**
   * schedule: menempatkan blok untuk tugas yang masih punya sisa menit.
   * opts: { now, tasks, blocks (blok yang dipertahankan), fixed, settings, idGen }
   * return: { placed, warnings }
   */
  function schedule(opts) {
    const { now, tasks, fixed, settings: S, idGen } = opts;
    const all = opts.blocks.slice();
    const placed = [], warnings = [];
    const order = tasks.slice().sort((a, b) =>
      a.deadline - b.deadline || b.weight - a.weight || b.durationMin - a.durationMin || (a.id < b.id ? -1 : 1));

    for (const t of order) {
      const have = all.filter((b) => b.taskId === t.id).reduce((s, b) => s + b.dur, 0);
      const need = Math.round(t.durationMin - have);
      if (need <= 0) continue;
      const from = ceil5(now + ((S.leadMin == null ? 30 : S.leadMin) * MIN));
      if (t.deadline <= from) { warnings.push({ taskId: t.id, type: 'lewat', missing: need }); continue; }
      let to = t.deadline - (S.bufferMin || 0) * MIN;
      if (to <= from) { to = t.deadline; warnings.push({ taskId: t.id, type: 'tanpa_buffer', missing: 0 }); }

      const durs = splitDuration(need, t.blockMin || S.blockMin);
      const days = [];
      for (let d = dayStart(from); d < to; d = addDays(d, 1)) days.push(d);

      const info = (d, ignoreTaskCap, ignoreDayCap) => {
        const pieces = dayFree(d, S, from, to, fixed, all);
        const taskLoad = all.filter((b) => b.taskId === t.id && dayStart(b.start) === d).reduce((s, b) => s + b.dur, 0);
        const cap = Math.min(
          sumLen(pieces),
          ignoreTaskCap ? Infinity : (S.maxTaskMinPerDay || 120) - taskLoad,
          ignoreDayCap ? Infinity : (S.maxDayMin || 360) - dayLoad(all, d));
        return { d, pieces, cap };
      };

      /* langkah 1: bagi rata ke hari-hari (mulai dari hari paling awal) */
      const caps = days.map((d) => info(d, false, false));
      const assign = days.map(() => []);
      const leftover = [];
      let idx = 0;
      for (const dur of durs) {
        let found = -1;
        for (let tries = 0; tries < caps.length; tries++) {
          const k = idx % caps.length; idx++;
          if (caps[k].cap >= dur) { found = k; break; }
        }
        if (found < 0) { leftover.push(dur); continue; }
        caps[found].cap -= dur; assign[found].push(dur);
      }

      const place = (k, dur, pieces) => {
        const piece = pieces.find((x) => (x.e - x.s) / MIN >= dur);
        if (!piece) return false;
        const b = { id: idGen(), taskId: t.id, start: piece.s, dur, done: false, locked: false, moved: false };
        piece.s += dur * MIN; all.push(b); placed.push(b);
        return true;
      };
      days.forEach((d, k) => {
        const pieces = dayFree(d, S, from, to, fixed, all);
        assign[k].forEach((dur) => { if (!place(k, dur, pieces)) leftover.push(dur); });
      });

      /* langkah 2-3: sisa blok. Pertama patuhi batas harian, lalu longgarkan */
      for (const pass of [1, 2]) {
        for (let i = leftover.length - 1; i >= 0; i--) {
          const dur = leftover[i];
          for (const d of days) {
            const f = info(d, pass >= 1, pass >= 2);
            if (f.cap >= dur && place(0, dur, f.pieces)) { leftover.splice(i, 1); break; }
          }
        }
      }
      if (leftover.length) warnings.push({ taskId: t.id, type: 'kapasitas', missing: leftover.reduce((s, x) => s + x, 0) });
    }
    return { placed, warnings };
  }

  /* ---------- status tugas ---------- */
  const doneMin = (task, blocks) => blocks.filter((b) => b.taskId === task.id && b.done).reduce((s, b) => s + b.dur, 0);
  const remainingMin = (task, blocks) => Math.max(0, Math.round(task.durationMin - doneMin(task, blocks)));
  const isTaskDone = (task, blocks) => remainingMin(task, blocks) <= 0;

  /**
   * replan: susun ulang semua blok yang belum selesai dan belum dikunci.
   * Blok yang sudah selesai atau dikunci (digeser pengguna) tidak diubah.
   */
  function replan(state, now, idGen, onlyTaskIds) {
    const inScope = (taskId) => !onlyTaskIds || onlyTaskIds.includes(taskId);
    const keep = [], missed = [];
    for (const b of state.blocks) {
      const end = b.start + b.dur * MIN;
      if (!inScope(b.taskId) || b.done) keep.push(b);
      else if (end <= now) missed.push(b);
      else if (b.locked) keep.push(b);
    }
    const tasks = state.tasks.filter((t) => !t.archived && inScope(t.id) && !isTaskDone(t, keep));
    const res = schedule({ now, tasks, blocks: keep, fixed: state.fixed, settings: state.settings, idGen });
    return { blocks: keep.concat(res.placed), warnings: res.warnings, missed };
  }

  /* cari slot kosong terdekat untuk blok (dur menit) di hari tertentu */
  function findSlot(day, dur, nearMin, state, now, excludeId, limitTs) {
    const S = state.settings;
    const blocks = state.blocks.filter((b) => b.id !== excludeId);
    const to = limitTs ? Math.min(atMin(day, 24 * 60), limitTs) : atMin(day, 24 * 60);
    const pieces = dayFree(day, S, Math.max(now, 0), to, state.fixed, blocks)
      .filter((x) => (x.e - x.s) / MIN >= dur).sort((a, b) => a.s - b.s);
    if (!pieces.length) return null;
    const want = atMin(day, nearMin);
    let best = null, bestD = Infinity;
    for (const x of pieces) {
      const cand = Math.min(Math.max(want, x.s), x.e - dur * MIN);
      const c = ceil5(cand) > x.e - dur * MIN ? x.s : ceil5(cand);
      const dd = Math.abs(c - want);
      if (dd < bestD) { bestD = dd; best = c; }
    }
    return best;
  }

  /* apakah blok (start, dur) bentrok dengan jadwal tetap / blok lain? */
  function conflict(start, dur, state, excludeId) {
    const e = start + dur * MIN, day = dayStart(start);
    const busy = fixedBusy(day, state.fixed).concat(blocksBusy(state.blocks.filter((b) => b.id !== excludeId)));
    const hit = busy.find((x) => start < x.e && e > x.s);
    return hit || null;
  }

  /* ---------- Beban Tertinggal ---------- */
  function urgency(deadline, now) {
    const days = (deadline - now) / DAY;
    return days > 7 ? 1 : days >= 3 ? 2 : 3;
  }
  /* mode 'sisa' (sesuai laporan): persen menit yang belum selesai.
   * mode 'tertinggal': hanya menit yang sudah terlewat atau belum punya jadwal. */
  function beban(task, blocks, now, mode) {
    const rem = remainingMin(task, blocks);
    let basis = rem;
    if (mode === 'tertinggal') {
      const mine = blocks.filter((b) => b.taskId === task.id && !b.done);
      const missed = mine.filter((b) => b.start + b.dur * MIN <= now).reduce((s, b) => s + b.dur, 0);
      const future = mine.filter((b) => b.start + b.dur * MIN > now).reduce((s, b) => s + b.dur, 0);
      basis = Math.min(rem, missed + Math.max(0, rem - missed - future));
    }
    const pct = task.durationMin > 0 ? Math.min(1, basis / task.durationMin) : 0;
    const urg = urgency(task.deadline, now);
    const score = Math.round(task.weight * pct * urg * 100) / 100;
    const level = score >= 5 ? 'kritis' : score >= 2 ? 'waspada' : 'ringan';
    return { score, level, pct, urg, rem };
  }
  const LEVEL_LABEL = { ringan: 'Aman', waspada: 'Perlu perhatian', kritis: 'Perlu diselamatkan' };

  /* ---------- Ringkasan Dampak (template dari data, tanpa tebakan) ---------- */
  function dampak(task, state, now) {
    const { blocks, tasks, settings: S, fixed } = state;
    const b = beban(task, blocks, now, S.scoreMode);
    const rem = b.rem;
    const left = Math.max(0, task.deadline - now);
    const dd = Math.floor(left / DAY), hh = Math.floor((left % DAY) / HOUR);
    const when = dd > 0 ? dd + ' hari' + (hh ? ' ' + hh + ' jam' : '') + ' lagi' : (hh > 0 ? hh + ' jam lagi' : 'kurang dari 1 jam lagi');
    const near = tasks.filter((o) => o.id !== task.id && !o.archived && remainingMin(o, blocks) > 0 &&
      Math.abs(o.deadline - task.deadline) <= 36 * HOUR);
    const free = freeMinutes(ceil5(now), task.deadline, S, fixed, blocks.filter((x) => x.taskId !== task.id));
    const gap = Math.max(0, rem - free);
    const minMin = Math.min(rem, Math.max(task.blockMin || S.blockMin, Math.ceil((task.fullDurationMin || task.durationMin) * (task.minPct || 0.5) / (task.blockMin || S.blockMin)) * (task.blockMin || S.blockMin)));
    const nBlocks = splitDuration(rem, task.blockMin || S.blockMin).length;

    const head = {
      ringan: 'Masih aman: ' + (rem ? fmtDur(rem) + ' tersisa' : 'semua sudah selesai') + ', tenggat ' + when + '.',
      waspada: 'Mulai perlu perhatian: ' + fmtDur(rem) + ' tersisa dan tenggat ' + when + '.',
      kritis: 'Perlu diselamatkan: ' + fmtDur(rem) + ' tersisa dan tenggat ' + when + '.',
    }[b.level];

    const lines = [head];
    if (rem > 0) {
      let s = 'Kalau tidak dikerjakan, ' + nBlocks + ' blok (' + fmtDur(rem) + ') akan menumpuk menjelang ' + fmtDay(task.deadline) + ', ' + fmtTime(task.deadline);
      if (near.length) s += ', bersamaan dengan ' + near.map((o) => o.name + ' (' + fmtDayShort(o.deadline) + ')').join(' dan ');
      lines.push(s + '.');
      if (task.gradePct) lines.push('Tugas ini bernilai ' + task.gradePct + '% dari nilai akhir (sesuai isianmu).');
      if (gap > 0) lines.push('Waktu kosong sampai tenggat hanya ' + fmtDur(free) + ', kurang ' + fmtDur(gap) + '.');
      const sched = blocks.filter((x) => x.taskId === task.id && !x.done).reduce((s, x) => s + x.dur, 0);
      if (gap === 0 && sched >= rem && b.level !== 'ringan') lines.push('Kabar baiknya, semua blok sudah terjadwal sebelum tenggat. Skor turun saat blok diselesaikan.');
      lines.push('Jalan keluar: versi minimum (' + fmtDur(minMin) + ') masih bisa dikerjakan lewat Plan B, atau geser blok ke slot kosong berikutnya.');
    }
    return { level: b.level, score: b.score, label: LEVEL_LABEL[b.level], lines, facts: { rem, free, gap, near: near.length, minMin, nBlocks } };
  }

  /* ---------- tulis cepat: "Laporan BD besok 20:00 2 jam (Basis Data)" ---------- */
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, jun: 5, jul: 6, agu: 7, agt: 7, sep: 8, sept: 8, okt: 9, nov: 10, des: 11 };
  const WEEKDAYS = { minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };
  function parseQuick(text, now) {
    let s = ' ' + String(text || '').trim() + ' ';
    const out = {};
    const take = (re) => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };

    let m = take(/\(([^)]+)\)/); if (m) out.course = m[1].trim();
    m = take(/\b(?:matkul|mk)\s+([a-z0-9]+(?:\s+[a-z0-9]+)?)/i);
    if (m && !out.course) out.course = m[1].trim();

    if (take(/\bsetengah jam\b/i)) out.durationMin = 30;
    else if ((m = take(/(\d+(?:[.,]\d+)?)\s*(jam|menit|mnt)\b/i))) {
      const n = parseFloat(m[1].replace(',', '.'));
      out.durationMin = Math.max(15, Math.round((/^jam$/i.test(m[2]) ? n * 60 : n) / 5) * 5);
    }

    let hh = null, mm = 0;
    m = take(/\b(?:jam|pukul)\s*(\d{1,2})(?:[:.](\d{2}))?\b/i) || take(/\b(\d{1,2})[:.](\d{2})\b/);
    if (m) { hh = Math.min(23, parseInt(m[1], 10)); mm = m[2] ? Math.min(59, parseInt(m[2], 10)) : 0; }

    const base = dayStart(now);
    let date = null;
    if ((m = take(/\b(hari ini|besok|lusa)\b/i))) date = addDays(base, /ini/i.test(m[1]) ? 0 : /besok/i.test(m[1]) ? 1 : 2);
    else if ((m = take(/\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)\b/i))) {
      const target = WEEKDAYS[m[1].toLowerCase()];
      let diff = (target - new Date(base).getDay() + 7) % 7; if (diff === 0) diff = 7;
      date = addDays(base, diff);
    } else if ((m = take(/\b(\d{1,2})\s*(jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|sept|okt|nov|des)[a-z]*\b/i))) {
      const d = new Date(base); d.setMonth(MONTHS[m[2].toLowerCase()], parseInt(m[1], 10)); if (d.getTime() < base) d.setFullYear(d.getFullYear() + 1); date = d.getTime();
    } else if ((m = take(/\b(\d{1,2})[/-](\d{1,2})\b/))) {
      const d = new Date(base); d.setMonth(parseInt(m[2], 10) - 1, parseInt(m[1], 10)); if (d.getTime() < base) d.setFullYear(d.getFullYear() + 1); date = d.getTime();
    }
    if (date != null || hh != null) {
      let day = date;
      if (day == null) { day = base; if (atMin(day, (hh || 0) * 60 + mm) <= now + 15 * MIN) day = addDays(base, 1); }
      out.deadline = atMin(day, hh == null ? 23 * 60 : hh * 60 + mm);
    }
    s = s.replace(/\b(tenggat|deadline|dikumpulkan|dikumpul|kumpul|durasi|selama|untuk|pada|tgl|tanggal)\b/gi, ' ');
    out.name = s.replace(/\s+/g, ' ').replace(/^[-:,]+|[-:,]+$/g, '').trim();
    return out;
  }

  /* ---------- alasan sebuah blok ada di tempatnya ---------- */
  function explain(b, st, now) {
    if (b.locked || b.moved) return ['Kamu yang memindahkan blok ini, jadi tidak ikut diubah saat jadwal disusun ulang.'];
    const S = st.settings, t = st.tasks.find((x) => x.id === b.taskId), lines = [];
    const day = dayStart(b.start);
    const inWin = (S.studyWindows || []).some((w) => b.start >= atMin(day, toMin(w.start)) && b.start + b.dur * MIN <= atMin(day, toMin(w.end)));
    lines.push(inWin ? 'Dipasang di jam belajar rutinmu.' : 'Jam belajar rutinmu pada hari itu sudah terisi, jadi dipilih waktu kosong terdekat yang wajar.');
    if (t) {
      const mine = st.blocks.filter((x) => x.taskId === b.taskId);
      const days = new Set(mine.map((x) => dayStart(x.start))).size;
      lines.push('Tugas ini dibagi ke ' + days + ' hari supaya tidak menumpuk menjelang tenggat (' + fmtDay(t.deadline) + ').');
      const gap = t.deadline - Math.max(...mine.map((x) => x.start + x.dur * MIN));
      if (gap > 0) lines.push('Blok terakhirnya selesai ' + fmtDur(gap / MIN) + ' sebelum tenggat sebagai cadangan.');
    }
    lines.push('Tidak bentrok dengan kuliah atau rutinitas.');
    return lines;
  }

  /* ---------- ekspor kalender (.ics) ---------- */
  const icsDate = (ts) => new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  function toICS(st, now) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ritme//Kelompok 5//ID', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Ritme'];
    const stamp = icsDate(now);
    const alarm = (trig, text) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(text), 'TRIGGER:' + trig, 'END:VALARM'];
    for (const b of st.blocks) {
      const t = st.tasks.find((x) => x.id === b.taskId);
      if (!t || t.archived || b.done || b.start + b.dur * MIN <= now) continue;
      L.push('BEGIN:VEVENT', 'UID:blk-' + b.id + '@ritme', 'DTSTAMP:' + stamp, 'DTSTART:' + icsDate(b.start), 'DTEND:' + icsDate(b.start + b.dur * MIN),
        'SUMMARY:' + icsText('Belajar: ' + t.name), 'DESCRIPTION:' + icsText(t.course + ' · ' + b.dur + ' menit'), ...alarm('-PT10M', 'Belajar: ' + t.name), 'END:VEVENT');
    }
    for (const t of st.tasks) {
      if (t.archived || remainingMin(t, st.blocks) <= 0 || t.deadline <= now) continue;
      L.push('BEGIN:VEVENT', 'UID:due-' + t.id + '@ritme', 'DTSTAMP:' + stamp, 'DTSTART:' + icsDate(t.deadline - 15 * MIN), 'DTEND:' + icsDate(t.deadline),
        'SUMMARY:' + icsText('Tenggat: ' + t.name), 'DESCRIPTION:' + icsText(t.course), ...alarm('-P1D', 'Besok tenggat: ' + t.name), ...alarm('-PT3H', 'Tenggat 3 jam lagi: ' + t.name), 'END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  return {
    parseQuick, explain, toICS,
    MIN, HOUR, DAY,
    dayStart, addDays, toMin, atMin, ceil5, fmtTime, fmtDay, fmtDayShort, fmtDur,
    splitDuration, dayFree, freeMinutes, schedule, replan, findSlot, conflict,
    doneMin, remainingMin, isTaskDone, urgency, beban, dampak, LEVEL_LABEL,
  };
});
