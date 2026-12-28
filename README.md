🌊 ArahAlam

Navigasi GPS Offline untuk Laut Indonesia

ArahAlam adalah aplikasi navigasi GPS berbasis Android yang dirancang untuk membantu nelayan dan pengguna transportasi laut memantau posisi, merekam perjalanan, menyimpan titik lokasi, serta melakukan navigasi menuju tujuan.

Aplikasi ini dikembangkan dengan teknologi web dan Capacitor sehingga dapat dijalankan sebagai aplikasi Android.

---

🚀 Fitur Utama

1. Navigasi GPS

- Menampilkan koordinat Latitude dan Longitude.
- Memantau posisi GPS secara real-time.
- Menampilkan tingkat akurasi GPS.
- Mengukur kecepatan dalam satuan knot.
- Menghitung jarak menuju titik tujuan.
- Menampilkan arah dan bearing menuju tujuan.

2. Peta Digital

- Peta OpenStreetMap.
- Tampilan citra satelit Esri.
- Pergantian tampilan peta.
- Penanda posisi pengguna.
- Penyimpanan petak peta untuk akses offline.

3. Waypoint

- Menyimpan titik lokasi saat ini.
- Menambahkan koordinat secara manual.
- Menentukan lokasi tujuan.
- Menghapus waypoint.
- Ekspor dan impor data waypoint menggunakan JSON.

4. GPS Track Logger

- Merekam jejak perjalanan GPS per sesi.
- Memisahkan segmen saat GPS terputus atau sesi rekaman dimulai ulang.
- Menghitung jarak tanpa menghubungkan celah sinyal.
- Menyimpan riwayat perjalanan secara lokal.
- Ekspor GPX, KML, dan TXT dengan pemisahan segmen.

5. Mesin Navigasi Laut\n\n- Menghitung jarak great-circle dan bearing awal ke waypoint.\n- Menampilkan kecepatan dalam knot dan jarak dalam NM.\n- Menghitung ETA sebagai estimasi garis lurus, bukan jaminan waktu tiba.\n- Bearing langsung bukan rute pelayaran aman.\n\n6. Kompas Digital

- Menampilkan arah mata angin.
- Menggunakan sensor orientasi perangkat.
- Menampilkan arah relatif menuju tujuan.

7. Fitur Pendukung

- Mode layar tetap menyala.
- Berbagi koordinat GPS.
- Informasi kecepatan dan ketinggian.
- Indikator status GPS.
- Mode satuan navigasi laut.

---

🛠️ Teknologi

Teknologi| Fungsi
HTML5| Struktur aplikasi
CSS3| Antarmuka
JavaScript| Logika aplikasi
Leaflet 1.9.4| Peta digital
OpenStreetMap| Peta dasar
Esri World Imagery| Citra satelit
IndexedDB| Penyimpanan tile peta
LocalStorage| Penyimpanan lokal
Capacitor 6| Integrasi Android
Node.js| Proses build
GitHub Actions| Otomatisasi build APK

---

📁 Struktur Repositori

ArahAlam/
├── .github/
│   └── workflows/
│       └── build.yml
│
├── www/
│   ├── index.html
│   ├── app.js
│   ├── gps-logger.js
│   ├── style.css
│   └── vendor/
│       └── leaflet/
│
├── capacitor.config.json
├── package.json
└── README.md

---

📱 Instalasi dan Pengembangan

Persyaratan

- Node.js 20 atau lebih baru.
- Java JDK 17.
- Git.
- Android SDK untuk build lokal.

Instalasi dependensi

npm install

Build aset web

npm run build

Sinkronisasi Android

npx cap sync android

Build APK

Build release dapat dilakukan melalui GitHub Actions.

1. Buka repositori ArahAlam.
2. Pilih menu Actions.
3. Pilih workflow Build ArahAlam Release APK.
4. Jalankan workflow jika diperlukan.
5. Tunggu proses build selesai.
6. Unduh artefak APK dari hasil workflow.

---

🗺️ Rencana Pengembangan

Fitur| Prioritas
Peningkatan GPS tracking| Tinggi
Stabilitas peta offline| Tinggi
Pengelolaan waypoint| Tinggi
Navigasi khusus laut| Tinggi
Peta batimetri| Tinggi
Informasi kedalaman laut| Tinggi
Riwayat perjalanan| Sedang
Optimasi penggunaan baterai| Sedang
Pengembangan sistem autopilot| Sedang

---

🔒 Privasi dan Penyimpanan

ArahAlam menggunakan penyimpanan lokal perangkat untuk data waypoint, track, dan tile peta.

Aplikasi memerlukan izin lokasi untuk mengakses GPS.

Ketersediaan peta offline bergantung pada petak peta yang telah berhasil diunduh sebelumnya. Data peta dari penyedia eksternal tetap mengikuti ketentuan penggunaan masing-masing penyedia.

---

⚠️ Catatan Keselamatan

ArahAlam merupakan aplikasi navigasi yang masih dalam tahap pengembangan.

- Akurasi GPS dipengaruhi kondisi perangkat dan lingkungan.
- Peta offline tidak otomatis mencakup seluruh wilayah laut.
- Informasi kedalaman dan batimetri harus diverifikasi menggunakan sumber resmi.
- Jangan menjadikan aplikasi ini sebagai satu-satunya alat navigasi kapal.

Gunakan alat navigasi laut yang sesuai dan sumber informasi keselamatan pelayaran yang resmi.

---

📦 Build dan Distribusi

Build Android dikelola melalui GitHub Actions.

Repository:
https://github.com/ham0707/ArahAlam

Branch utama: "main"

Package ID: "com.arahalam.gps"

Framework: Capacitor 6

---

👨‍💻 Pengembangan

ArahAlam dikembangkan secara bertahap dengan fokus pada:

- Navigasi GPS laut.
- Penggunaan offline.
- Kemudahan penggunaan.
- Efisiensi perangkat Android.
- Kebutuhan nelayan dan pengguna transportasi laut Indonesia.

ArahAlam — Navigasi Laut dalam Genggaman. 🌊

## Pengujian Otomatis dan Status Modul

Jalankan unit test dengan:

```bash
npm test
```

Checklist uji perangkat Android dan status roadmap tersedia di:

- `docs/ROADMAP-STATUS.md`
- `docs/RELEASE-CHECKLIST.md`

Modul validasi data laut menyiapkan kontrak untuk batimetri, pasang surut, dan arus. Feed data operasional dari sumber resmi belum terhubung. Data tersebut tidak boleh dianggap tersedia hanya karena antarmuka peta aktif.


## Pengujian Otomatis dan Status Modul

Jalankan unit test dengan:

```bash
npm test
```

Checklist uji perangkat Android dan status roadmap tersedia di `docs/ROADMAP-STATUS.md` dan `docs/RELEASE-CHECKLIST.md`.

Modul validasi data laut menyiapkan kontrak untuk batimetri, pasang surut, dan arus. Feed operasional dari sumber resmi belum terhubung; data tersebut tidak boleh dianggap tersedia hanya karena peta aktif.
