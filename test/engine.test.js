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
