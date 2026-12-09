const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const MIN = 60000;
const S = { dayStart: '06:00', dayEnd: '22:00', blockMin: 30, maxTaskMinPerDay: 120, maxDayMin: 360, bufferMin: 60,
  studyWindows: [{ start: '19:00', end: '21:00' }] };
// Senin 23 Nov 2026, 08:00
const NOW = new Date(2026, 10, 23, 8, 0).getTime();
const at = (d, h, m = 0) => new Date(2026, 10, d, h, m).getTime();
const fixed = [
  { id: 'f1', name: 'Kuliah', days: [1, 2, 3, 4, 5], start: '08:00', end: '10:00' },
  { id: 'f2', name: 'Makan siang', days: [0, 1, 2, 3, 4, 5, 6], start: '12:00', end: '13:00' },
];
const gen = () => { let i = 0; return () => 'b' + (++i); };
const task = (over) => ({ id: 't1', name: 'Laporan', course: 'BD', deadline: at(26, 23), durationMin: 120, weight: 3, blockMin: 30, ...over });

function run(tasks, blocks = [], now = NOW, s = S) {
  return E.schedule({ now, tasks, blocks, fixed, settings: s, idGen: gen() });
}

test('pecah 2 jam menjadi 8 blok 15 menit', () => {
  assert.deepStrictEqual(E.splitDuration(120, 15), Array(8).fill(15));
  assert.deepStrictEqual(E.splitDuration(50, 30), [30, 20]);
});

test('deterministik: input sama menghasilkan jadwal sama', () => {
  const a = run([task({}), task({ id: 't2', deadline: at(25, 20), durationMin: 60 })]);
  const b = run([task({}), task({ id: 't2', deadline: at(25, 20), durationMin: 60 })]);
  assert.deepStrictEqual(a, b);
});

test('total menit terjadwal sama dengan durasi tugas', () => {
  const r = run([task({})]);
  assert.strictEqual(r.placed.reduce((s, b) => s + b.dur, 0), 120);
  assert.strictEqual(r.warnings.length, 0);
});

test('tidak bentrok dengan jadwal tetap maupun blok lain, dan di dalam jam aktif', () => {
  const r = run([task({ durationMin: 240 }), task({ id: 't2', deadline: at(25, 20), durationMin: 180, weight: 2 })]);
  const blocks = r.placed.slice().sort((a, b) => a.start - b.start);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], e = b.start + b.dur * MIN;
    const day = E.dayStart(b.start);
    assert.ok(b.start >= E.atMin(day, 360) && e <= E.atMin(day, 22 * 60), 'di dalam jam aktif');
    assert.strictEqual(E.conflict(b.start, b.dur, { fixed, blocks: blocks.filter((x) => x.id !== b.id) }, b.id), null, 'tanpa bentrok');
    if (i > 0) assert.ok(blocks[i - 1].start + blocks[i - 1].dur * MIN <= b.start, 'tidak tumpang tindih');
  }
});

test('blok selesai sebelum tenggat dikurangi cadangan', () => {
  const t = task({});
  const r = run([t]);
  r.placed.forEach((b) => assert.ok(b.start + b.dur * MIN <= t.deadline - 60 * MIN));
});

test('dibagi rata ke beberapa hari (4 blok pada 3 hari = 2,1,1)', () => {
  const t = task({ durationMin: 120, deadline: at(25, 23) }); // Sen, Sel, Rab
  const r = run([t]);
  const perDay = {};
  r.placed.forEach((b) => { const d = E.dayStart(b.start); perDay[d] = (perDay[d] || 0) + 1; });
  assert.deepStrictEqual(Object.values(perDay).sort((a, b) => b - a), [2, 1, 1]);
});

test('jam belajar rutin diprioritaskan', () => {
  const r = run([task({ durationMin: 60, deadline: at(25, 23) })]);
  const inWin = r.placed.filter((b) => { const h = new Date(b.start).getHours(); return h >= 19 && h < 21; });
  assert.strictEqual(inWin.length, r.placed.length);
});

test('kapasitas kurang menghasilkan peringatan, bukan error', () => {
  const t = task({ durationMin: 24 * 60, deadline: at(23, 12) });
  const r = run([t]);
  assert.ok(r.warnings.some((w) => w.type === 'kapasitas' && w.missing > 0));
});

test('lewat tenggat menghasilkan peringatan', () => {
  const r = run([task({ deadline: at(23, 7) })]);
  assert.ok(r.warnings.some((w) => w.type === 'lewat'));
});

test('Beban Tertinggal: contoh laporan (3 x 0,75 x 3 = 6,75 Kritis)', () => {
  const t = task({ durationMin: 120, deadline: NOW + 2 * 86400000 });
  const blocks = [{ id: 'x', taskId: 't1', start: NOW, dur: 30, done: true }];
  const b = E.beban(t, blocks, NOW);
  assert.strictEqual(b.score, 6.75);
  assert.strictEqual(b.level, 'kritis');
  assert.strictEqual(E.beban(task({ weight: 1, deadline: NOW + 10 * 86400000 }), [], NOW).level, 'ringan');
});

test('replan mempertahankan blok selesai dan terkunci', () => {
  const t = task({ deadline: at(27, 23) });
  const first = run([t]);
  const blocks = first.placed.map((b, i) => ({ ...b, done: i === 0, locked: i === 1 }));
  const st = { tasks: [t], blocks, fixed, settings: S };
  const r = E.replan(st, NOW, gen());
  assert.ok(r.blocks.find((b) => b.id === blocks[0].id).done);
  assert.strictEqual(r.blocks.find((b) => b.id === blocks[1].id).start, blocks[1].start);
  assert.strictEqual(r.blocks.reduce((s, b) => s + b.dur, 0), 120);
});

test('blok terlewat dijadwal ulang ke masa depan', () => {
  const t = task({ deadline: at(27, 23) });
  const first = run([t]);
  const later = first.placed[first.placed.length - 1].start + 5 * 60 * MIN; // setelah semua blok lewat
  const st = { tasks: [t], blocks: first.placed, fixed, settings: S };
  const r = E.replan(st, Math.min(later, at(26, 12)), gen());
  assert.ok(r.missed.length >= 0);
  r.blocks.filter((b) => !b.done).forEach((b) => assert.ok(b.start >= Math.min(later, at(26, 12))));
});

test('dampak: tanpa bobot nilai tidak menyebut nilai', () => {
  const t = task({});
  const st = { tasks: [t], blocks: [], fixed, settings: S };
  const d = E.dampak(t, st, NOW);
  assert.ok(!d.lines.join(' ').includes('nilai akhir'));
  const d2 = E.dampak({ ...t, gradePct: 15 }, st, NOW);
  assert.ok(d2.lines.join(' ').includes('15% dari nilai akhir'));
});

test('tidak menjadwalkan terlalu pagi bila sore masih ada waktu', () => {
  const r = run([task({ durationMin: 240, deadline: at(26, 23) })]);
  r.placed.forEach((b) => assert.ok(new Date(b.start).getHours() >= 8, 'tidak sebelum jam 08:00'));
});

test('ada jeda minimal sebelum blok pertama (leadMin)', () => {
  const r = E.schedule({ now: NOW, tasks: [task({ deadline: at(23, 23) })], blocks: [], fixed: [], settings: { ...S, leadMin: 60 }, idGen: gen() });
  r.placed.forEach((b) => assert.ok(b.start >= NOW + 60 * MIN));
});

test('mode tertinggal: tugas baru yang sudah terjadwal penuh tidak dianggap tertinggal', () => {
  const t = task({ durationMin: 60, deadline: NOW + 2 * 86400000 });
  const placed = run([t]).placed;
  const sisa = E.beban(t, placed, NOW, 'sisa');
  const tert = E.beban(t, placed, NOW, 'tertinggal');
  assert.ok(sisa.score > 0);
  assert.strictEqual(tert.score, 0);
  // blok yang sudah lewat tapi belum selesai dihitung tertinggal
  const later = NOW + 3 * 86400000;
  const t2 = { ...t, deadline: later + 86400000 };
  assert.ok(E.beban(t2, placed, later, 'tertinggal').score > 0);
});

test('findSlot: hasil selalu bebas bentrok dan dekat dengan posisi yang diinginkan', () => {
  const t = task({ durationMin: 240, deadline: at(26, 23) });
  const placed = run([t]).placed;
  const st = { fixed, settings: S, blocks: placed };
  for (let m = 8 * 60; m <= 21 * 60; m += 20) {
    const slot = E.findSlot(E.dayStart(at(24, 12)), 30, m, st, NOW, placed[0].id);
    if (slot == null) continue;
    assert.strictEqual(E.conflict(slot, 30, st, placed[0].id), null, 'tanpa bentrok pada menit ' + m);
  }
  // diminta tepat di atas kuliah (08:00-10:00 Sen/..): tidak boleh menimpa, harus mendarat di luar
  const s2 = E.findSlot(E.dayStart(at(24, 12)), 30, 9 * 60, st, NOW, null);
  assert.ok(s2 === null || E.conflict(s2, 30, st, null) === null);
});

test('findSlot: tidak melewati batas tenggat', () => {
  const st = { fixed: [], settings: S, blocks: [] };
  const day = E.dayStart(at(24, 12));
  const limit = at(24, 15);
  const slot = E.findSlot(day, 60, 19 * 60, st, NOW, null, limit);
  assert.ok(slot === null || slot + 60 * MIN <= limit);
});

test('tulis cepat: memahami durasi, tanggal, jam, dan mata kuliah', () => {
  const r = E.parseQuick('Laporan BD besok 20:00 2 jam (Basis Data)', NOW);
  assert.strictEqual(r.name, 'Laporan BD');
  assert.strictEqual(r.course, 'Basis Data');
  assert.strictEqual(r.durationMin, 120);
  assert.strictEqual(r.deadline, at(24, 20));
  const r2 = E.parseQuick('Esai etika Jumat jam 23 1,5 jam', NOW); // Senin 23 Nov -> Jumat 27 Nov
  assert.strictEqual(r2.durationMin, 90);
  assert.strictEqual(r2.deadline, at(27, 23));
  assert.strictEqual(r2.name, 'Esai etika');
  const r3 = E.parseQuick('Kuis statistika 28 nov', NOW);
  assert.strictEqual(r3.deadline, at(28, 23));
  const r4 = E.parseQuick('Baca bab 3 setengah jam hari ini', NOW);
  assert.strictEqual(r4.durationMin, 30);
  assert.strictEqual(r4.name, 'Baca bab 3');
});

test('tulis cepat: teks kosong tidak error', () => {
  const r = E.parseQuick('', NOW);
  assert.strictEqual(r.name, '');
  assert.strictEqual(r.deadline, undefined);
});

test('alasan blok: menyebut jam belajar rutin dan cadangan', () => {
  const t = task({ deadline: at(27, 23) });
  const placed = run([t]).placed;
  const st = { tasks: [t], blocks: placed, fixed, settings: S };
  const lines = E.explain(placed[0], st, NOW);
  assert.ok(lines.join(' ').includes('jam belajar rutin'));
  assert.ok(lines.join(' ').includes('cadangan'));
  assert.ok(E.explain({ ...placed[0], moved: true }, st, NOW)[0].includes('Kamu yang memindahkan'));
});

test('ekspor ics: format valid dan hanya blok yang belum selesai', () => {
  const t = task({ deadline: at(27, 23) });
  const placed = run([t]).placed.map((b, i) => ({ ...b, done: i === 0 }));
  const ics = E.toICS({ tasks: [t], blocks: placed, fixed, settings: S }, NOW);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR') && ics.trim().endsWith('END:VCALENDAR'));
  assert.strictEqual((ics.match(/BEGIN:VEVENT/g) || []).length, placed.length); // (blok belum selesai) + 1 tenggat
  assert.ok(!ics.includes('UID:blk-' + placed[0].id + '@'));
  assert.ok(/DTSTART:\d{8}T\d{6}Z/.test(ics));
});

test('3-Tier Fallback: deadline sebelum jam belajar rutin tidak menjadi 0/0', () => {
  const nowMorning = at(23, 10, 10); // 10:10, rutin 19:00-21:00
  const t = task({ durationMin: 60, deadline: at(23, 12, 0), blockMin: 30 });
  const r = E.schedule({ now: nowMorning, tasks: [t], blocks: [], fixed: [], settings: { ...S, dayStart: '00:00', dayEnd: '24:00' }, idGen: gen() });
  assert.strictEqual(r.placed.length, 2);
  assert.strictEqual(r.unplaced.length, 0);
  // waktu sekarang 10:10 dibulatkan naik ke 10:30, dan ditandai di luar jam rutin
  assert.strictEqual(r.placed[0].start, at(23, 10, 30));
  assert.strictEqual(r.placed[1].start, at(23, 11, 0));
  assert.ok(r.placed.every((b) => b.outsideRoutine === true));
});

test('3-Tier Fallback: jam belajar rutin kosong tetap menjadwalkan dari ceil30(now)', () => {
  const nowMid = at(23, 13, 5); // 13:05 -> ceil30 = 13:30
  const sNoWin = { ...S, dayStart: '00:00', dayEnd: '24:00', studyWindows: [] };
  const t = task({ durationMin: 60, deadline: at(23, 15, 0), blockMin: 30 });
  const r = E.schedule({ now: nowMid, tasks: [t], blocks: [], fixed: [], settings: sNoWin, idGen: gen() });
  assert.strictEqual(r.placed.length, 2);
  assert.strictEqual(r.placed[0].start, at(23, 13, 30));
  assert.ok(r.placed.every((b) => b.outsideRoutine === true));
});

test('3-Tier Rescue: blok yang tidak muat atau tenggat lewat masuk ke unplaced bank', () => {
  const busyAll = [{ id: 'f_all', name: 'Sibuk', days: [1], start: '00:00', end: '24:00' }];
  const tFull = task({ id: 'tf', durationMin: 60, deadline: at(23, 15) });
  const r1 = E.schedule({ now: at(23, 10), tasks: [tFull], blocks: [], fixed: busyAll, settings: { ...S, dayStart: '00:00', dayEnd: '24:00' }, idGen: gen() });
  assert.strictEqual(r1.placed.length, 0);
  assert.strictEqual(r1.unplaced.length, 2);

  const tLate = task({ id: 'tl', durationMin: 60, deadline: at(23, 7) });
  const r2 = E.schedule({ now: at(23, 10), tasks: [tLate], blocks: [], fixed: [], settings: { ...S, dayStart: '00:00', dayEnd: '24:00' }, idGen: gen() });
  assert.strictEqual(r2.unplaced.length, 2);
  assert.strictEqual(r2.unplaced[0].reason, 'lewat');
});

test('penjadwalan & cek bentrok di sekitar tengah malam (23:30–00:30)', () => {
  const s24 = { ...S, dayStart: '00:00', dayEnd: '24:00' };
  const nowNight = at(23, 23, 10); // 23:10 -> ceil30 = 23:30
  const dlNext = at(24, 0, 30); // 00:30 besok
  const t = task({ durationMin: 60, deadline: dlNext, blockMin: 30 });
  const r = E.schedule({ now: nowNight, tasks: [t], blocks: [], fixed: [], settings: s24, idGen: gen() });
  assert.strictEqual(r.placed.length, 2);
  assert.strictEqual(r.placed[0].start, at(23, 23, 30));
  assert.strictEqual(r.placed[1].start, at(24, 0, 0));

  // bentrok lintas tengah malam: fixed besok 00:00-01:00 harus terdeteksi untuk blok 23:45 (30m)
  const fxNextMidnight = [{ id: 'fm', name: 'Tidur', days: [2], start: '00:00', end: '01:00' }]; // Selasa 24 Nov
  assert.ok(E.conflict(at(23, 23, 45), 30, { fixed: fxNextMidnight, blocks: [] }, null) !== null);
  assert.strictEqual(E.conflict(at(23, 23, 30), 30, { fixed: fxNextMidnight, blocks: [] }, null), null);
});

test('bentrok slot: findSlot melakukan auto-snap ke slot kosong 30 menit terdekat', () => {
  const s24 = { ...S, dayStart: '00:00', dayEnd: '24:00' };
  const day = E.dayStart(at(24, 12));
  const existing = [
    { id: 'b1', taskId: 't1', start: at(24, 14, 0), dur: 30, done: false },
    { id: 'b2', taskId: 't1', start: at(24, 14, 30), dur: 30, done: false },
  ];
  const slot = E.findSlot(day, 30, 14 * 60 + 5, { fixed: [], settings: s24, blocks: existing }, NOW, 'dragged');
  assert.ok(slot === at(24, 13, 30) || slot === at(24, 15, 0));
  assert.strictEqual(E.conflict(slot, 30, { fixed: [], blocks: existing }, 'dragged'), null);
});

test('input ekstrem, zona waktu lokal YYYY-MM-DD, dan batas aman loop', () => {
  assert.deepStrictEqual(E.splitDuration(NaN, 30), []);
  assert.deepStrictEqual(E.splitDuration(-100, 30), []);
  assert.ok(E.splitDuration(1e9, 30).length <= 350);
  assert.ok(E.splitDuration(60, 0).length > 0);

  // horizon jauh (tahun 2099) tidak hang
  const far = E.schedule({ now: NOW, tasks: [task({ deadline: new Date(2099, 0, 1, 12, 0).getTime(), durationMin: 60 })], blocks: [], fixed: [], settings: { ...S, dayStart: '00:00', dayEnd: '24:00' }, idGen: gen() });
  assert.strictEqual(far.placed.length, 2);

  // parsing YYYY-MM-DD konsisten waktu lokal (jam 00:00 lokal, tidak bergeser hari)
  const localMid = E.parseLocalDT('2026-12-10');
  assert.strictEqual(E.fmtLocalYMD(localMid), '2026-12-10');
  assert.strictEqual(new Date(localMid).getHours(), 0);
  assert.ok(Number.isNaN(E.parseLocalDT('2026-02-30')));
});

test('migrasi localStorage lama (07:00–21:00) dan data korup aman ke skema 24 jam', () => {
  const legacy = JSON.stringify({
    v: 1,
    settings: { dayStart: '07:00', dayEnd: '21:00', studyWindows: [{ start: '19:00', end: '21:00' }] },
    tasks: [{ id: 't1', name: 'Tugas Lama', course: 'AI', deadline: at(26, 20), durationMin: 60 }],
    blocks: [{ id: 'b1', taskId: 't1', start: at(25, 19, 0), dur: 30, done: false }],
    fixed: [],
  });
  const migrated = E.migrateState(legacy);
  assert.strictEqual(migrated.schemaVersion, E.CURRENT_SCHEMA);
  assert.strictEqual(migrated.settings.dayStart, '00:00');
  assert.strictEqual(migrated.settings.dayEnd, '24:00');
  assert.strictEqual(migrated.blocks[0].outsideRoutine, false);

  const corrupt = E.migrateState('{bukan json valid');
  assert.strictEqual(corrupt.schemaVersion, E.CURRENT_SCHEMA);
  assert.strictEqual(corrupt.settings.dayStart, '00:00');
  assert.strictEqual(corrupt.settings.dayEnd, '24:00');
  assert.deepStrictEqual(corrupt.tasks, []);
});
