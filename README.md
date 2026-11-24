# Ritme – demo prototipe (PWA)

Aplikasi pendamping konsistensi belajar mahasiswa, Kelompok 5. Ini **demo prototipe** untuk usability test, bukan produk jadi.
Nama "Ritme" hanya nama kerja. Panduan untuk penguji ada di `PANDUAN_UJI.md`.

## Isi demo
**Inti**
- **Panduan awal** (3 langkah): kapan biasa belajar, jadwal kuliah, lalu tugas pertama. Aplikasi mulai dari kosong. "Lihat contoh dulu" memuat data contoh.
- **Tambah tugas** dengan **tulis cepat**: ketik seperti chat, mis. `Laporan BD besok 20:00 2 jam (Basis Data)`, lalu periksa isian sebelum disimpan.
- **Pembagian blok fleksibel**: 2 jam bisa jadi 4 × 30 menit atau 8 × 15 menit. Blok juga bisa dipecah atau digabung satu per satu.
- **Mesin penjadwal deterministik**: aturan pasti, tanpa AI dan tanpa angka acak. Input yang sama selalu menghasilkan jadwal yang sama.
- **Kalender**: tampilan **Daftar** (bawaan) dan **Jam**. Di tampilan Jam, blok bisa digeser dengan bayangan slot kosong terdekat, jadi tidak pernah menabrak jadwal lain. Blok yang dipindah otomatis terkunci. Ada Urungkan.
- **"Kenapa di sini?"**: alasan singkat mengapa sebuah blok ada di tempatnya (ketuk blok).

**Menghadapi hari yang berat**
- **Beban Tertinggal** (3 level) dan **Ringkasan Dampak** jika tugas tidak dikerjakan (dari template berdasarkan data, bukan tebakan AI).
- **Refleksi Tenggat** saat menekan Tunda, **Plan B** (target minimum), **Check-in kondisi**.
- **Kuota Plan B per minggu** (bawaan 3, sifatnya mengingatkan) dan **Jeda hari ini** (bawaan 1 per minggu) yang menjaga **runtun**.
- **Blok terlewat**: pita lembut "N blok terlewat, jadwalkan ulang?", tanpa menyalahkan.

**Data dan pengujian**
- **Mode uji**: persetujuan, kode peserta, 3 skenario, pertanyaan singkat tiap skenario, pertanyaan penutup (termasuk harga yang bersedia dibayar), dan berkas hasil JSON.
- **Ekspor ke kalender HP (.ics)**: blok dan tenggat muncul di kalender HP dengan pengingat bawaan.
- **Cadangan dan pemulihan** data (JSON). Data hanya ada di perangkat (localStorage).
- **Tema** Otomatis/Terang/Gelap.

## Cara membuka
Service worker (mode offline dan pemasangan sebagai aplikasi) butuh alamat `https` atau `localhost`. Pilih salah satu:

1. **Paling mudah, tanpa coding: Netlify Drop.** Buka https://app.netlify.com/drop, seret seluruh folder `ritme-pwa` ke halaman itu. Kamu mendapat alamat https. Buka di ponsel.
2. **GitHub Pages.** Unggah isi folder ini ke repo, lalu aktifkan Pages di Settings → Pages.
3. **Lokal di laptop.** Di folder ini jalankan `python -m http.server 5173`, lalu buka http://localhost:5173.

Memasang di ponsel: buka alamat di Chrome (Android) lalu pilih menu ⋮ → *Tambahkan ke layar utama* / *Instal aplikasi*. Di iPhone: Safari → Bagikan → *Tambah ke Layar Utama*.

## Skenario demo 5 menit
1. Buka aplikasi pertama kali: ikuti panduan awal sampai tugas pertama (coba tulis cepat).
2. **Hari ini**: pilih **Lelah** pada Check-in, lalu **Terapkan Plan B**. Ketuk **Urungkan**.
3. **Kalender**: ketuk satu blok, lihat **Kenapa di sini?**, lalu pilih saran tempat pindah. Beralih ke **Jam** dan geser satu blok.
4. **Tunda** pada satu blok, pilih alasan, baca ringkasan, pilih **Mulai 15 menit saja**.
5. **Pengaturan**: ekspor ke kalender HP, lalu lihat angka di Mode uji.

## Aturan mesin (ringkas)
1. Tugas dipecah jadi blok sesuai ukuran blok. Sisa kurang dari satu blok menjadi blok terakhir.
2. Tugas diurutkan: tenggat terdekat dulu, lalu bobot lebih berat, lalu durasi lebih panjang.
3. Blok dibagi rata ke hari-hari sampai tenggat (dikurangi cadangan waktu), dengan batas menit per tugas per hari dan per hari.
4. Penempatan di celah kosong: jam belajar rutin dulu, lalu jam wajar (08:00–21:00) yang dekat jam belajar rutin, terakhir jam terlalu pagi/malam. Jeda 30 menit sebelum blok pertama.
5. Jika waktu tidak cukup, tampil peringatan "kurang X menit". Mesin tidak memaksa.
6. Blok yang selesai atau dikunci (digeser pengguna) tidak pernah dipindah mesin.

**Beban Tertinggal** = bobot (1–3) × persen blok tersisa × urgensi (>7 hari = 1, 3–7 hari = 2, <3 hari = 3). Di bawah 2 Aman, 2 sampai di bawah 5 Perlu perhatian, 5 ke atas Perlu diselamatkan. Di Pengaturan ada hitungan alternatif "hanya yang tertinggal" untuk dibandingkan saat uji.

## Batasan demo
- Belum ada notifikasi push. Pengingat nyata lewat ekspor .ics ke kalender HP. Di dalam aplikasi hanya pita dan pesan.
- Ringkasan Dampak memakai template. AI sungguhan belum dipasang (rencana versi lanjutan, dengan data minimal dan persetujuan pengguna).
- Belum ada impor kalender/KRS dan tidak ada sinkronisasi antar perangkat. Data hilang jika penyimpanan browser dihapus, jadi unduh cadangan.
- Angka default (maks. menit per hari, cadangan waktu, ambang skor, kuota) adalah usulan dan perlu diuji.
- Belum diuji di ponsel asli (Android dan iPhone). Lakukan satu putaran uji perangkat sebelum usability test.

## Struktur berkas
- `index.html`, `styles.css`, `app.js`: antarmuka.
- `engine.js`: mesin penjadwal, Beban, Ringkasan Dampak, tulis cepat, alasan blok, ekspor .ics (tanpa dependensi).
- `sw.js`, `manifest.webmanifest`, `icons/`: bagian PWA.
- `test/engine.test.js`: 22 tes otomatis untuk mesin. Jalankan `node --test test/engine.test.js` (butuh Node.js).
