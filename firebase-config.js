/* Konfigurasi sinkronisasi akun. Isi dengan null untuk menyembunyikan tombol Masuk dan
 * menjalankan aplikasi sepenuhnya lokal. Langkah penyiapan: docs/SINKRONISASI.md.
 *
 * Nilai ini memang dikirim ke browser setiap pengunjung dan bukan kata sandi. Akses data dijaga
 * oleh login dan firestore.rules. Jangan pernah menaruh Client Secret GitHub di sini.
 */
globalThis.QUIET_POMO_FIREBASE = {
  apiKey: "AIzaSyDQ5Hit-inMfDhvDKR28BgIp4YOXHgEtG0",
  authDomain: "quite-pomo.firebaseapp.com",
  projectId: "quite-pomo",
  appId: "1:1096756945148:web:de2901b6be524cfc497779",
};
