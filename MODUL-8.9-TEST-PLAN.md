# Modul 8.9 — Pengujian Seluruh Fungsi Waypoint

Tujuan: memverifikasi seluruh alur Waypoint Manager setelah Modul 8.1–8.8.

## Pemeriksaan otomatis CI
- `node --check www/app.js`
- `node --check www/gps-logger.js`
- Build Release APK melalui GitHub Actions.

## Matriks pengujian perangkat

| ID | Skenario | Hasil yang diharapkan |
|---|---|---|
| WP-01 | Buka daftar waypoint saat data kosong | Pesan daftar kosong tampil; aplikasi tetap berjalan. |
| WP-02 | Simpan lokasi dari GPS terkunci | Waypoint tersimpan satu kali dan tampil pada daftar serta peta. |
| WP-03 | Tambah waypoint manual dengan koordinat valid | Data tersimpan dan form kembali bersih. |
| WP-04 | Masukkan koordinat di luar batas atau nama kosong | Ditolak; data lama tidak berubah. |
| WP-05 | Tambahkan beberapa waypoint | Semua identitas dan marker tetap berbeda. |
| WP-06 | Pilih Tuju dari daftar | Tujuan aktif, nama, koordinat, garis tujuan, dan marker sinkron. |
| WP-07 | Pilih marker waypoint pada peta | Tujuan aktif berpindah ke waypoint yang dipilih. |
| WP-08 | Edit waypoint nonaktif | Nama/koordinat baru tampil pada daftar dan marker. |
| WP-09 | Edit waypoint aktif | Data tujuan aktif dan garis tujuan mengikuti koordinat baru. |
| WP-10 | Batalkan edit | Tidak ada perubahan data. |
| WP-11 | Hapus waypoint nonaktif | Hanya waypoint terpilih yang dihapus. |
| WP-12 | Hapus waypoint aktif | Tujuan aktif dan garis tujuan dibersihkan. |
| WP-13 | Ekspor backup | JSON berisi seluruh waypoint yang tersimpan. |
| WP-14 | Impor backup valid | Konfirmasi ditampilkan; daftar diganti sesuai isi backup. |
| WP-15 | Impor JSON rusak, bukan array, kosong, atau tanpa data valid | Impor ditolak; data saat ini dipertahankan. |
| WP-16 | Impor dengan ID duplikat atau item tidak valid | ID duplikat diperbaiki; item tidak valid dilewati. |
| WP-17 | Impor backup di atas batas ukuran/jumlah | Impor ditolak tanpa mengganti data. |
| WP-18 | Tutup dan buka ulang aplikasi | Waypoint dan tujuan aktif yang masih valid dipulihkan. |
| WP-19 | Hapus waypoint yang sebelumnya menjadi tujuan, lalu buka ulang | Tujuan lama tidak dipulihkan. |
| WP-20 | Penyimpanan waypoint gagal | Perubahan dibatalkan; daftar dan tujuan aktif tidak berpura-pura berhasil berubah. |
| WP-21 | Penyimpanan ID tujuan aktif gagal | Tujuan aktif sebelumnya tetap dipertahankan. |
| WP-22 | Tutup/buka modal daftar dan berpindah peta | Tidak ada marker/list duplikat atau error UI. |

## Kriteria kelulusan

1. Pemeriksaan sintaks CI lulus.
2. GitHub Actions menghasilkan Release APK dengan status `success`.
3. WP-01 sampai WP-22 diuji pada perangkat dan hasil aktual dicatat.
4. Tidak ada kehilangan data, tujuan aktif yang salah, atau marker yang tidak sinkron.
5. Modul 8 dinyatakan selesai hanya setelah build dan pengujian perangkat dikonfirmasi.

Catatan: pengujian penyimpanan gagal dilakukan hanya dengan metode aman dan terkontrol; jangan sengaja memenuhi seluruh penyimpanan perangkat.
