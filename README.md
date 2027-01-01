<p align="center">
  <a href="https://andikapramudya-project.github.io/Quite-Pomo/"><img src="assets/brand/spanduk.png" width="100%" alt="Quiet Pomo. Satu hal, satu waktu." /></a>
</p>

<p align="center">
  Timer Pomodoro yang tenang, dengan daftar tugas, statistik fokus, dan suara latar.<br />
  Lanjutkan sesi yang sama di ponsel dan laptop.
</p>

<p align="center">
  <img alt="Tanpa build: HTML, CSS, dan JavaScript" src="https://img.shields.io/badge/Tanpa%20build-HTML%2C%20CSS%2C%20JS-615e56?style=flat-square&labelColor=1d1c19" />
  <img alt="Data lokal dengan sinkronisasi opsional" src="https://img.shields.io/badge/Data-lokal%2C%20sinkron%20opsional-615e56?style=flat-square&labelColor=1d1c19" />
  <img alt="Bisa dipasang sebagai aplikasi" src="https://img.shields.io/badge/PWA-bisa%20dipasang-615e56?style=flat-square&labelColor=1d1c19" />
</p>

<p align="center">
  <a href="https://andikapramudya-project.github.io/Quite-Pomo/"><strong>Buka aplikasi</strong></a> &nbsp;&nbsp; <a href="#tampilan">Tampilan</a> &nbsp;&nbsp; <a href="#fitur">Fitur</a> &nbsp;&nbsp; <a href="#cara-pakai">Cara pakai</a> &nbsp;&nbsp; <a href="#menjalankan-secara-lokal">Menjalankan</a> &nbsp;&nbsp; <a href="#pengujian">Pengujian</a> &nbsp;&nbsp; <a href="docs/MEREK.md">Panduan merek</a>
</p>

## Ringkasan

Quiet Pomo adalah aplikasi Pomodoro berbasis web yang dirancang untuk fokus tanpa gangguan. Aplikasi ini langsung bisa dipakai tanpa akun, dan semua tugas, pengaturan, serta riwayat fokus tersimpan di browser kamu sendiri. Jika ingin melanjutkan di perangkat lain, kamu bisa masuk dengan akun Google atau GitHub.

Arah desainnya disebut **Quiet Desk**: timer dan pekerjaan yang sedang aktif berada di tengah, sedangkan alat pendukung seperti statistik dan pengaturan tersimpan rapi dan mudah dijangkau. Detail desain, design tokens, dan bahasa animasi ada di [DESIGN.md](DESIGN.md).

> Repositori ini bernama **Quite-Pomo**, sedangkan nama aplikasinya **Quiet Pomo**. Keduanya merujuk ke proyek yang sama.

## Tampilan

### Laptop

<p align="center">
  <img src="docs/screenshots/laptop-fokus.png" alt="Quiet Pomo di laptop: timer berjalan di kiri dan daftar tugas di kanan" width="100%" />
</p>

<p align="center"><em>Fokus: timer di kiri dan daftar tugas di kanan, yang bisa diciutkan.</em></p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/laptop-fokus-tengah.png" alt="Panel tugas diciutkan, timer tepat di tengah layar" /></td>
    <td width="50%"><img src="docs/screenshots/laptop-layar-penuh.png" alt="Mode layar penuh yang hanya menampilkan timer" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/laptop-statistik.png" alt="Halaman statistik dengan metrik dan grafik 7 hari" /></td>
    <td width="50%"><img src="docs/screenshots/laptop-pengaturan.png" alt="Halaman pengaturan timer dan suara" /></td>
  </tr>
  <tr>
    <td align="center"><em>Statistik: metrik, grafik harian, dan riwayat</em></td>
    <td align="center"><em>Pengaturan: timer, suara, notifikasi, dan tampilan</em></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/laptop-fokus-ink.png" alt="Tema Ink yang gelap" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><em>Tema Ink untuk ruangan redup</em></td>
  </tr>
</table>

### Ponsel

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/ponsel-fokus.png" alt="Timer di ponsel" /></td>
    <td width="33%"><img src="docs/screenshots/ponsel-tugas.png" alt="Daftar tugas di ponsel" /></td>
    <td width="33%"><img src="docs/screenshots/ponsel-statistik.png" alt="Statistik di ponsel" /></td>
  </tr>
  <tr>
    <td align="center"><em>Fokus</em></td>
    <td align="center"><em>Tugas</em></td>
    <td align="center"><em>Statistik</em></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/ponsel-ganti-tugas.png" alt="Sheet untuk memilih tugas yang difokuskan" /></td>
    <td><img src="docs/screenshots/ponsel-fokus-sage.png" alt="Tema Sage di ponsel" /></td>
    <td><img src="docs/screenshots/ponsel-akun.png" alt="Panel Akun untuk masuk dengan Google atau GitHub" /></td>
  </tr>
  <tr>
    <td align="center"><em>Pilih tugas tanpa meninggalkan timer</em></td>
    <td align="center"><em>Tema Sage</em></td>
    <td align="center"><em>Masuk untuk menyinkronkan</em></td>
  </tr>
</table>

## Fitur

### Timer

- Tiga mode: **Fokus**, **Rehat singkat**, dan **Rehat panjang**. Bawaannya 25, 5, dan 15 menit, dengan rehat panjang setiap 4 sesi. Semua durasi bisa diatur.
- Status timer mudah dibaca dari jauh. Siap, berjalan, dijeda, dan selesai masing-masing punya label dan penanda bentuk, jadi tidak hanya mengandalkan warna.
- **Penggaris menit** menunjukkan progres sesi dan perkiraan jam selesai ("Selesai pukul 15.20").
- Pilihan untuk memulai rehat atau sesi fokus berikutnya secara otomatis.
- Hitungan berbasis timestamp dan berjalan di **Web Worker**, sehingga tetap akurat ketika tab berada di latar belakang.
- Sesi **terus berjalan** ketika halaman ditutup, dimuat ulang, atau dihentikan ponsel. Saat dibuka lagi, waktu yang terlewat ikut dihitung sampai sesi selesai.
- Konfirmasi sebelum berpindah mode saat sesi fokus sedang berjalan, supaya progres tidak hilang karena salah tekan.

### Sinkronisasi antarperangkat (opsional)

- Masuk dengan **Google** atau **GitHub** untuk membawa timer, tugas, statistik, dan pengaturan ke ponsel dan laptop.
- **Lanjutkan di sini** memindahkan sesi yang sedang berjalan ke perangkat yang kamu pegang.
- Perubahan saat offline disimpan dulu, lalu digabungkan ketika kembali online tanpa menggandakan statistik.
- Fitur ini aktif setelah Firebase disiapkan. Langkahnya ada di [docs/SINKRONISASI.md](docs/SINKRONISASI.md).

### Tugas

- Tambah tugas dengan **estimasi pomodoro** (1–20).
- **Subtugas** untuk memecah pekerjaan besar.
- Pilih satu tugas untuk difokuskan. Tugas itu tampil di timer bersama progres pomodoro dan subtugasnya.
- Progres pomodoro bertambah otomatis setiap kali sesi fokus selesai. Mencentang selesai secara manual tidak menambah statistik.
- Tugas yang selesai dikelompokkan terpisah dan bisa dilipat.
- Hapus tugas bisa **diurungkan** lewat notifikasi singkat.

### Statistik dan riwayat

- Periode **Hari ini, 7 hari, 30 hari, Semua**, serta filter tanggal tertentu.
- Empat metrik: waktu fokus, jumlah sesi, rata-rata per hari aktif, dan hari terbaik.
- Grafik batang harian dengan garis skala maksimum.
- **Arsipkan hari ini** untuk menyimpan progres ke riwayat dan memulai hitungan baru. Pergantian hari diarsipkan otomatis.
- Riwayat bisa dipilih lalu dihapus sebagian.
- **Ekspor dan impor cadangan** dalam format JSON. Cadangan versi 1–3 tetap bisa dibaca, dan impor tidak membuat data ganda.

### Suara dan notifikasi

- **Suara latar**: kedai kopi, hujan, tepi pantai, aliran sungai, perpustakaan, api unggun, angin di pepohonan, angin dan jangkrik, serta detak jam. Volumenya bisa diatur dan suara bisa diganti cepat dari layar timer.
- **Sembilan nada alarm**, dan setiap nada diputar sekali saat dipilih sebagai pratinjau.
- **Notifikasi browser** dengan pesan yang bisa diubah sendiri. Statusnya selalu jelas: aktif, belum aktif, diblokir, tidak didukung, atau membutuhkan HTTPS.
- Notifikasi **tetap datang saat kamu membuka aplikasi lain**, lewat Web Push yang dijadwalkan ketika sesi dimulai. Perlu internet saat menekan Mulai.

### Tampilan dan aksesibilitas

- Tiga tema yang diracik manual: **Paper**, **Sage**, dan **Ink**. Kamu juga bisa membuat palet sendiri, dan kontrasnya disesuaikan otomatis agar teks tetap terbaca.
- Layout responsif dari 320 px hingga layar lebar, tanpa scroll ke samping.
- Navigasi keyboard penuh, fokus yang kembali ke tombol asal setelah dialog ditutup, dan area sentuh minimal 44 px.
- Tetap nyaman dipakai dengan ukuran teks 200% dan menghormati pengaturan **kurangi gerakan** (*reduced motion*) dari sistem.
- Bisa **dipasang di layar utama** ponsel atau laptop seperti aplikasi biasa, dan tetap terbuka **tanpa internet** setelah kunjungan pertama. Suara latar yang belum pernah diputar tetap membutuhkan koneksi.

## Cara pakai

1. Tulis tugas di **Tugas baru**, atur estimasinya, lalu tekan **Tambah**.
2. Pilih tugas untuk difokuskan. Di laptop cukup klik tugasnya. Di ponsel, ketuk **Ganti** pada kartu "Sedang dikerjakan".
3. Tekan **Mulai** atau tombol **Spasi**. Setelah sesi fokus selesai, rehat dimulai dan progres tugas bertambah.
4. Pantau perkembangan di **Statistik**, dan ekspor cadangan secara berkala.

| Perangkat | Navigasi |
| --- | --- |
| Laptop dan desktop (≥ 1024 px) | Timer dan daftar tugas tampil berdampingan. Panel tugas bisa diciutkan agar timer berada tepat di tengah, dan tombol layar penuh hanya menyisakan timer. **Statistik** dan **Pengaturan** ada di navigasi atas. Saat kamu membuka halaman lain, mini-timer di header tetap menampilkan waktu beserta tombol jeda. |
| Tablet dan ponsel | Navigasi bawah berisi **Fokus · Tugas · Statistik · Pengaturan**. Ganti tugas dan suara latar dibuka sebagai panel dari bawah, tanpa meninggalkan timer. |

| Pintasan | Fungsi |
| --- | --- |
| <kbd>Spasi</kbd> | Mulai atau jeda timer, saat kursor tidak berada di kolom isian |
| <kbd>T</kbd> | Ciutkan atau tampilkan panel tugas (desktop) |
| <kbd>F</kbd> | Masuk atau keluar dari layar penuh (desktop) |
| <kbd>Esc</kbd> | Tutup dialog atau panel, atau keluar dari layar penuh |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>Home</kbd> <kbd>End</kbd> | Pindah mode timer ketika pilihan mode sedang difokuskan |

### Memasang sebagai aplikasi

- **Android (Chrome):** buka menu ⋮, lalu pilih **Tambahkan ke layar utama** atau **Instal aplikasi**.
- **iPhone dan iPad (Safari):** ketuk **Bagikan**, lalu pilih **Tambahkan ke Layar Utama**.
- **Laptop (Chrome atau Edge):** klik ikon instal di kolom alamat.

Di iPhone dan iPad, notifikasi hanya tersedia setelah aplikasi dipasang ke Layar Utama (iOS 16.4 atau lebih baru).

Notifikasi hanya bisa diaktifkan saat aplikasi dibuka lewat HTTPS (misalnya GitHub Pages) atau `localhost`.

## Menjalankan secara lokal

Aplikasi ini tidak memerlukan build. Dependensi di `package.json` hanya dipakai fungsi alarm di Vercel. Cukup sajikan foldernya melalui server HTTP statis:

```sh
git clone https://github.com/andikapramudya-project/Quite-Pomo.git
cd Quite-Pomo
python -m http.server 8080
```

Lalu buka `http://localhost:8080`.

### Publikasi ke GitHub Pages

Buka **Settings → Pages** di repositori, pilih **Deploy from a branch**, lalu pilih branch `main` dengan folder `/ (root)`. Semua path di aplikasi bersifat relatif, sehingga aplikasi langsung berjalan di `https://<username>.github.io/Quite-Pomo/`.

### Alarm latar belakang di Vercel

Ponsel menghentikan halaman web yang tidak terlihat, jadi alarmnya dikirim dari luar. Saat sesi dimulai, browser menitipkan permintaan push ke `api/alarm`. Permintaan itu menunggu di Vercel Queues, lalu `api/alarm-deliver` mengirimkannya ketika sesi berakhir. Menjeda sesi membatalkannya. Tidak ada kunci rahasia yang perlu diatur: setiap browser menandatangani permintaannya sendiri, dan isi pesan notifikasi tidak dikirim ke server. Salinan situs di GitHub Pages memakai fungsi yang sama di `quite-pomo.vercel.app`.

## Struktur proyek

```text
index.html             Struktur antarmuka: view Fokus, Tugas, Statistik, Pengaturan, sheet, dan dialog
styles.css             Design tokens, tema, layout responsif, dan animasi
app.js                 Logika aplikasi (timer, tugas, audio, notifikasi, impor/ekspor) dan render tampilan
motion.js              Helper animasi dengan dukungan reduced motion
sync-core.js           Pencatatan dan penggabungan perubahan antarperangkat
cloud.js               Login dan sinkronisasi lewat Firebase
firebase-config.js     Konfigurasi Firebase (null = sinkronisasi mati)
firestore.rules        Aturan akses data akun
sw.js                  Service worker: mode offline dan notifikasi di ponsel
alarm-push.js          Menjadwalkan dan membatalkan alarm latar belakang
alarm-record.js        Isi alarm dan pencegah bunyi ganda, dipakai halaman dan service worker
api/                   Fungsi Vercel yang mengirim alarm tepat waktu
vercel.json            Wilayah dan antrean untuk fungsi alarm
focus-data.js          Fungsi data: riwayat, arsip, pergantian hari, ekspor/impor
timer-worker.js        Detak timer di Web Worker
manifest.webmanifest   Manifest agar aplikasi bisa dipasang
favicon.ico            Ikon tab untuk browser yang tidak mendukung SVG
assets/                Logo, ikon aplikasi, suara latar, dan nada alarm
docs/                  Panduan sinkronisasi, panduan merek, dan screenshot
tests/                 Pengujian data dan pemeriksaan browser
DESIGN.md              Arah desain, tokens, dan bahasa animasi
```

## Pengujian

Pengujian data dan timer memakai test runner bawaan Node.js:

```sh
npm test
```

Pemeriksaan browser memakai Playwright. Jalankan server terlebih dahulu di `http://127.0.0.1:5173`:

```sh
python -m http.server 5173 --bind 127.0.0.1
node tests/browser-smoke.mjs        # arsip dan reset, persistensi, filter, tema, migrasi data lama, ekspor, tengah malam
node tests/task-timer-import.mjs    # rehat, tugas dan subtugas, impor v2/v3, penjadwalan alarm, Worker
node tests/header-icons.mjs         # ikon header dan alur izin notifikasi
node tests/design-review.mjs        # 5 lebar layar × 3 tema, area sentuh, kontras palet, teks 200%, keyboard, animasi
node tests/daily-use.mjs            # notifikasi Android, ikon, mode offline, perkiraan selesai
node tests/background-alarm.mjs     # muat ulang, halaman ditutup, push, pembatalan, tanpa bunyi ganda
node tests/desktop-focus.mjs        # panel tugas yang diciutkan, layar penuh, draf subtugas, perubahan durasi
```

Pengujian sinkronisasi memakai emulator Firebase, jadi tidak membutuhkan proyek Firebase sungguhan (perlu Java, serta paket `firebase` dan `firebase-tools`):

```sh
npx firebase-tools emulators:exec --project demo-quiet-pomo "node tests/account-sync.mjs"
```

Tambahkan `PLAYWRIGHT_CHANNEL=chromium` bila Chrome tidak terpasang. Argumen pertama boleh berisi path ke `playwright/index.mjs`.

## Data dan privasi

- Semua data disimpan di `localStorage` browser dengan kunci `quiet-pomo-state-v1`. Tanpa masuk akun, data tidak pernah dikirim ke server mana pun.
- Setelah masuk, salinannya disimpan di Firebase milik pengelola situs dan hanya bisa dibuka oleh akunmu. Yang dipakai hanya nama dan alamat email. Isi Gmail dan repositori tidak dibaca.
- Menghapus data situs atau memakai mode penyamaran akan menghapus data tersebut. Gunakan **Ekspor** di halaman Statistik untuk membuat cadangan.
- Halaman memuat font Inter dan Newsreader dari Google Fonts. Tanpa koneksi internet, font sistem dipakai sebagai gantinya.

## Batasan yang diketahui

- Browser bisa membekukan tab yang lama tidak aktif, dan timer ikut berhenti saat komputer atau ponsel tidur. Untuk sesi penting, biarkan tab tetap terbuka dan layar menyala.
- Alarm hanya berbunyi di perangkat yang menjalankan timer.
