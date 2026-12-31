# Bor Inti Bumi

Game bor potret untuk portal Semuaide GitHub. Kapsul industri mengebor lima lapisan bumi, mengumpulkan kristal, dan menghadapi penjaga gua.

Lima level dapat dimainkan: Gerbang Tanah, Sungai Lempung, Urat Kristal, Nadi Magma, dan Inti Bumi. Setiap lapisan punya warna, makhluk, dan satu mekanik sendiri. Level terbuka berurutan dan progres tersimpan di perangkat.

## Menjalankan

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

Build memakai `base: "./"` agar bisa dibuka dari subfolder. Hasil ada di `dist/`.

## Kontrol

- Tuas kiri atau panah: menggerakkan kapsul dan mengebor.
- Tombol Bom: meledakkan area di sekitar kapsul dan memicu kantong gas.
- Kembali ke permukaan atau pos pemeriksaan untuk menyimpan kristal dan membuka bengkel.

Tambahkan `?shot=1` untuk kait uji otomatis. Kelima level dapat diselesaikan oleh autopilot.

## Portal

- Simpanan memakai kunci `semuaide_bor_inti_bumi_v1` dengan bidang `portalBookIds`. Jangan memanggil `localStorage.clear()`.
- Menang memberi buku lengkap. Kalah memberi satu kartu sinopsis yang bisa dibaca sebelum bermain lagi.
- Tombol **Kembali ke Portal** mengarah ke https://semuaide.github.io/
- Halaman memakai `robots.txt` dan meta `noindex, nofollow`.
