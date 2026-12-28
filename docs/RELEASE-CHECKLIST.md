# ArahAlam — Final Release Checklist

Status dokumen: 28 Desember 2026  
Branch target: `main`  
Package: `com.arahalam.gps`  
Framework: Capacitor 6

## Status sebelum uji perangkat

- [x] Modul 9.4 — ekspor GPX/KML/TXT mempertahankan pemisahan segmen GPS.
- [x] Modul 10 — mesin perhitungan jarak great-circle, bearing awal, ETA, dan mode satuan laut.
- [x] Modul 11 — kontrak validasi data batimetri, pasang surut, dan arus; validasi sumber HTTPS dan umur data.
- [x] Modul 12 — diagnostik kemampuan runtime untuk GPS API, IndexedDB, LocalStorage, jaringan, orientasi, dan secure context.
- [x] Modul 13 — checklist rilis dan pengujian regresi disiapkan.
- [ ] Validasi Build #110 / Modul 7.5 pada perangkat.
- [ ] Uji APK final pada perangkat Android.
- [ ] Konfirmasi hasil uji sebelum rilis.

## Uji Modul 9 — Track Logger

- [ ] Mulai dan hentikan rekaman beberapa kali; setiap sesi menjadi segmen berbeda.
- [ ] Simulasikan kehilangan GPS lalu pemulihan; garis tidak menghubungkan celah sinyal.
- [ ] Ekspor GPX dan pastikan setiap segmen menjadi elemen `trkseg` tersendiri.
- [ ] Ekspor KML dan pastikan setiap segmen menjadi Placemark tersendiri.
- [ ] Ekspor TXT dan pastikan kolom `segment` tersedia.
- [ ] Uji ekspor saat data kosong atau sebagian rusak; aplikasi memberi pesan yang sesuai.

## Uji Modul 10 — Navigation Engine

- [ ] Mode laut aktif secara default; kecepatan ditampilkan dalam knot.
- [ ] Jarak tujuan ditampilkan dalam NM atau meter untuk jarak dekat.
- [ ] Uji bearing ke waypoint di beberapa arah.
- [ ] Uji koordinat tidak valid dan target yang sama dengan posisi; hasil tidak menampilkan angka palsu.
- [ ] ETA menjadi tidak tersedia saat GPS tidak terkunci atau kecepatan tidak memadai.
- [ ] Pastikan keterangan bearing garis lurus terlihat dan tidak disalahartikan sebagai rute aman.

## Uji Modul 11 — Marine Data

- [ ] Pastikan batimetri, pasang surut, dan arus ditandai belum terhubung jika sumber belum tersedia.
- [ ] Jangan menganggap placeholder sebagai data kedalaman atau kondisi laut.
- [ ] Untuk integrasi data di masa depan, periksa nama sumber, URL HTTPS, waktu observasi, satuan, dan status kedaluwarsa.
- [ ] Cocokkan setiap data laut dengan peta laut/publikasi resmi yang berlaku.

Catatan: Modul ini menyiapkan kontrak validasi data. Feed batimetri, pasang surut, dan arus resmi belum terhubung pada rilis ini.

## Uji Modul 12 — System Integration

- [ ] Berikan izin lokasi dan pastikan status GPS berubah saat fix tersedia.
- [ ] Tolak izin lokasi dan pastikan aplikasi tetap terbuka serta menampilkan status yang jelas.
- [ ] Uji GPS kehilangan sinyal lalu pulih.
- [ ] Uji IndexedDB dan LocalStorage pada perangkat.
- [ ] Uji mode online/offline, cache OSM dan Esri, serta penghapusan cache.
- [ ] Uji orientasi/kompas pada perangkat yang mendukung sensor.
- [ ] Pastikan data waypoint dan track tetap tersedia setelah aplikasi ditutup dan dibuka kembali.

## Uji Modul 13 — Release Regression

- [ ] GitHub Actions menyelesaikan syntax check dan seluruh unit test.
- [ ] GitHub Actions membangun APK Release dan mengunggah artifact.
- [ ] Instal APK dengan signature yang sama dengan versi sebelumnya agar pembaruan tidak gagal.
- [ ] Jalankan seluruh uji Modul 7–12 di atas.
- [ ] Periksa log aplikasi untuk error IndexedDB, GPS, ekspor, dan rendering peta.
- [ ] Pastikan tidak ada data uji atau koordinat contoh yang disajikan sebagai data laut resmi.
- [ ] Buat backup repositori dan data waypoint/track sebelum distribusi.

## Batas keselamatan

ArahAlam masih merupakan alat bantu yang sedang dikembangkan. Jangan gunakan aplikasi ini sebagai satu-satunya alat navigasi kapal. Bearing dan jarak yang dihitung adalah geometri garis lurus, bukan rute yang memperhitungkan alur pelayaran, kedalaman, karang, cuaca, arus, pasang surut, atau bahaya navigasi. Gunakan peta laut resmi, informasi keselamatan pelayaran, alat navigasi cadangan, dan prosedur kapal yang berlaku.
