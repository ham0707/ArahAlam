# ArahAlam — Roadmap Status

Pembaruan: 28 Desember 2026

| Modul | Cakupan | Status kode |
|---|---|---|
| 1 | GPS Lifecycle | Selesai |
| 2 | GPS Validation | Selesai |
| 3 | GPS Filter | Selesai |
| 4 | GPS Telemetry & Navigation Calculation | Selesai |
| 5 | GPS Reliability | Selesai |
| 6 | Marine Map | Implementasi selesai; uji perangkat perlu konfirmasi |
| 7 | Offline Engine | 7.5 Build #110 sukses; uji perangkat tertunda |
| 8 | Waypoint Manager | Sampai 8.9 |
| 9 | Track Logger | Sampai 9.4 |
| 10 | Navigation Engine | Implementasi inti |
| 11 | Marine Data | Kontrak validasi; Depth Points GeoJSON import/render tersedia; dataset resmi belum dibundel |
| 12 | System Integration | Diagnostik runtime tersedia |
| 13 | Final Testing & Release | Checklist disiapkan; uji perangkat menunggu |

## Batas status

Build GitHub Actions yang sukses hanya membuktikan proses build/tes otomatis berhasil. Status itu tidak membuktikan sensor, izin GPS, peta offline, penyimpanan, atau ekspor berjalan benar di perangkat Android. Semua fungsi tersebut harus diuji pada APK.

Modul 11 belum menyediakan data batimetri, pasang surut, atau arus operasional. Integrasi sumber data resmi dan validasi cakupan wilayah masih menjadi pekerjaan terpisah.
