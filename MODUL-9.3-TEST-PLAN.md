# Modul 9.3 — Track History Validation & Recovery

Tujuan: memastikan data track yang dibaca saat aplikasi dibuka aman digunakan, tanpa menghapus data penyimpanan asli secara otomatis.

## Pemeriksaan otomatis CI
- `node --check www/app.js`
- `node --check www/gps-logger.js`
- Build Release APK melalui GitHub Actions.

## Perubahan yang diuji
- Record harus berupa objek dengan latitude, longitude, dan timestamp yang valid.
- Latitude dibatasi -90 sampai 90; longitude -180 sampai 180.
- Timestamp harus positif dan tidak lebih dari 60 detik di masa depan.
- Record lama tanpa field segment tetap kompatibel dan dimasukkan ke segmen 0.
- Field opsional accuracy, speed, dan altitude dinormalisasi agar tidak menghasilkan nilai non-finite.
- Timestamp duplikat atau mundur pada segmen yang sama memulai segmen baru, bukan membuat garis penghubung yang meragukan.
- Record rusak dilewati; isi LocalStorage asli tidak ditulis ulang pada proses pemuatan.

## Matriks pengujian perangkat

| ID | Skenario | Hasil yang diharapkan |
|---|---|---|
| TR-31 | Buka aplikasi dengan riwayat track valid | Jumlah titik, jarak, dan garis track tampil normal. |
| TR-32 | Tutup lalu buka ulang aplikasi | Riwayat track tetap tersedia dan tidak berlipat. |
| TR-33 | Rekam track baru setelah memuat riwayat lama | Track baru masuk segmen baru dan tidak tersambung ke riwayat lama. |
| TR-34 | Rekam, Stop, lalu Rekam kembali | Sesi kedua menjadi segmen terpisah. |
| TR-35 | Data track lama tidak memiliki field segment | Riwayat tetap tampil sebagai segmen kompatibilitas. |
| TR-36 | Record memiliki field opsional kosong/tidak valid | Nilai opsional dinormalisasi; aplikasi tetap berjalan. |
| TR-37 | Record memiliki koordinat atau timestamp tidak valid | Record tersebut dilewati; record valid lain tetap tampil. |
| TR-38 | Ada timestamp duplikat/mundur dalam segmen | Titik dipisah ke segmen baru; tidak ada garis penghubung yang keliru. |
| TR-39 | Hapus riwayat track dan konfirmasi | Riwayat kosong; badge dan garis peta diperbarui. |
| TR-40 | Hapus riwayat lalu batalkan konfirmasi | Riwayat tidak berubah. |
| TR-41 | Lanjut merekam setelah riwayat dihapus | Rekaman baru dapat dimulai dan disimpan normal. |

## Kriteria kelulusan

1. Pemeriksaan sintaks CI lulus.
2. GitHub Actions menghasilkan Release APK dengan status `success`.
3. TR-31 sampai TR-41 diuji pada perangkat; catat hasil aktual.
4. Riwayat valid tetap bertahan setelah aplikasi ditutup dan dibuka ulang.
5. Tidak ada garis penghubung antarsekmen yang tidak semestinya.
6. Modul 9.3 dinyatakan selesai hanya setelah build dan pengujian perangkat dikonfirmasi.

Catatan: jangan mengubah atau menghapus LocalStorage secara manual untuk simulasi kerusakan data. Pengujian record rusak memerlukan fixture pengujian terkontrol; jangan mempertaruhkan riwayat track asli.
