# Sinkronisasi akun

Dengan masuk memakai akun Google atau GitHub, timer, tugas, statistik, dan pengaturan mengikuti kamu di ponsel dan laptop. Fitur ini memakai Firebase milikmu sendiri. Bila isi `firebase-config.js` diganti dengan `null`, tombol Masuk disembunyikan dan aplikasi berjalan sepenuhnya lokal.

## Menyiapkan Firebase (sekali saja)

Paket gratis **Spark** cukup untuk pemakaian pribadi dan tidak meminta kartu pembayaran. Nama menu di konsol bisa sedikit berubah.

1. **Buat proyek** di <https://console.firebase.google.com>. Google Analytics boleh dimatikan.
2. **Daftarkan aplikasi web**: Project settings → General → Your apps → ikon `</>`. Firebase Hosting tidak perlu dicentang. Salin nilai `firebaseConfig` yang muncul.
3. **Aktifkan Google**: Authentication → Sign-in method → Google → Enable → Save.
4. **Aktifkan GitHub** (opsional):
   1. Di Authentication → Sign-in method → GitHub, salin alamat *callback* yang ditampilkan.
   2. Buat aplikasi di <https://github.com/settings/applications/new>. Isi *Homepage URL* dengan `https://andikapramudya-project.github.io/Quite-Pomo/` dan *Authorization callback URL* dengan alamat tadi.
   3. Masukkan **Client ID** dan **Client Secret** dari GitHub ke Firebase, lalu Save. Client Secret hanya ditempel di konsol Firebase, tidak pernah di repositori.
5. **Izinkan alamat situs**: Authentication → Settings → Authorized domains → tambahkan `andikapramudya-project.github.io`. Untuk mencoba di komputer sendiri, tambahkan juga `localhost`.
6. **Buat database**: Firestore Database → Create database → pilih lokasi (misalnya Jakarta, `asia-southeast2`) → **Production mode**. Bila diminta memilih edisi, pilih **Standard**.
7. **Pasang aturan akses**: Firestore Database → Rules → ganti seluruh isinya dengan isi [`firestore.rules`](../firestore.rules) → Publish.
8. **Isi `firebase-config.js`** dengan `apiKey`, `authDomain`, `projectId`, dan `appId` dari langkah 2, lalu publikasikan situsnya.

Nilai pada langkah 8 memang terlihat oleh setiap pengunjung situs dan bukan kata sandi. Data dijaga oleh login dan `firestore.rules`: setiap akun hanya bisa membaca dan menulis dokumennya sendiri. Sebagai pemilik proyek Firebase, kamu bisa melihat data semua orang yang masuk ke situsmu.

## Cara memakai

- Tekan ikon akun di kanan atas, atau buka **Pengaturan → Akun**, lalu masuk. Lakukan hal yang sama di perangkat lain.
- Bila browser menahan jendela masuk, panel Akun menampilkan tombol **Buka halaman masuk** yang membukanya di tab baru.
- Data yang sudah ada di kedua perangkat digabungkan, bukan ditimpa.
- Saat timer berjalan di laptop, ponsel menampilkan hitungan yang sama. **Lanjutkan di sini** memindahkan sesi ke ponsel, dan laptop berhenti menghitung.
- **Hubungkan GitHub/Google** di panel Akun membuat kedua cara masuk membuka data yang sama. Tanpa dihubungkan, akun Google dan GitHub bisa dianggap sebagai dua akun berbeda.
- Setelah **Keluar**, data tetap ada di browser itu.

## Aturan penggabungan

| Data | Aturan |
| --- | --- |
| Tugas dan subtugas | Perubahan terbaru menang untuk setiap tugas. Tugas berbeda yang diubah di dua perangkat sama-sama disimpan. |
| Pengaturan | Perubahan terbaru menang untuk setiap pengaturan. Nilai bawaan yang belum pernah disentuh tidak menimpa pilihan dari perangkat lain. |
| Statistik | Setiap perangkat punya penghitung sendiri dan totalnya dijumlahkan, sehingga tidak ada waktu yang terhitung dua kali. |
| Timer | Tindakan terbaru menang. Hanya satu perangkat yang menghitung waktu fokus dan membunyikan alarm. |

Perangkat yang menjalankan timer memberi kabar setiap 30 detik. Ponsel berhenti memberi kabar ketika kamu membuka aplikasi lain, tetapi sesinya tetap berjalan sampai waktunya habis, dan perangkat lain tetap menampilkan hitungannya. Bila waktunya sudah lewat tanpa kabar, perangkat lain menampilkan sesi itu sebagai terhenti pada detik terakhir yang tercatat sampai ponsel dibuka lagi.

Tanpa internet, aplikasi tetap bekerja seperti biasa. Perubahan disimpan di perangkat dan dikirim saat koneksi kembali.

## Batasan

- Jam perangkat dipakai untuk menentukan perubahan terbaru. Biarkan tanggal dan waktu diatur otomatis.
- Perubahan pada tugas yang sama di dua perangkat saat keduanya offline tidak digabung per kolom. Versi terakhir yang dipakai.
- Data satu akun dibatasi sekitar 900 KB, setara dengan ribuan arsip harian.

## Untuk pengembang

- `sync-core.js`: fungsi murni untuk mencatat perubahan (`stamp`), menggabungkan (`merge`), dan menerapkan (`apply`).
- `cloud.js`: login dan pertukaran data dengan Firestore. SDK Firebase baru diunduh ketika panel Akun dibuka atau pengguna sudah masuk.
- Data disimpan sebagai satu dokumen `users/{uid}` berisi teks JSON, ditulis lewat transaksi.
- Salinan catatan perubahan ada di `localStorage` dengan kunci `quiet-pomo-sync-v1`. Kunci utama `quiet-pomo-state-v1` tidak berubah.
