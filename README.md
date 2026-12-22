# FORKOPAS Member Card Generator

Aplikasi web administrasi pusat dan generator **Kartu Tanda Anggota (KTA)** resmi untuk **Forum Komunikasi Operator Airsoft Spring Indonesia (FORKOPAS INDONESIA)**.

## Fitur Utama
- **Akses Admin Pusat Aman**: Autentikasi Firebase (Email & Password atau Google Sign-In) dengan otorisasi Firestore `/admins/{uid}` dan tanpa pendaftaran publik.
- **Penomoran KTA Global Atomik (`PREFIX-XXXXX`)**: Dimulai dari `01000` hingga `99999` menggunakan Firestore `runTransaction`. Urutan bersifat global lintas semua prefix, tidak direset saat ganti prefix, tidak berkurang saat anggota dihapus, dan dilindungi Security Rules (`currentNumber == existing + 1`).
- **Buku Besar Permanen & Audit Log**: Koleksi `/issuedNumbers` mengunci seluruh nomor yang pernah terbit agar tidak pernah digunakan ulang, dan `/auditLogs` bersifat *append-only*.
- **Barcode Code 128 Tajam**: Dibuat otomatis dari nomor KTA lengkap menggunakan `JsBarcode`.
- **Rendering KTA Depan & Belakang (HTML5 Canvas)**: Mempertahankan karakter desain asli FORKOPAS (latar gelap taktis + bingkai hijau + logo bulat + wordmark pada depan; latar putih + aksen merah/hitam + ketentuan + alamat sekretariat pada belakang).
- **Ekspor Resolusi Tinggi**: Download PNG Depan, PNG Belakang, PNG Gabungan, PDF ukuran tepat kartu (`90 × 54 mm` referensi 5:3 atau `85,60 × 53,98 mm` ID-1/CR80), PDF lembar A4, dan Cetak langsung.
- **Template Designer**: Ganti logo bulat depan/belakang, logo tulisan, background, warna bingkai, dan atur posisi/ukuran elemen dengan preview langsung sebelum disimpan.
- **Cropper Foto Interaktif**: Unggah foto dari komputer, geser, zoom, putar, dan potong sesuai rasio kotak foto KTA sebelum diunggah ke Cloudinary Free.
- **Masa Berlaku Permanen**: Seluruh KTA selalu menggunakan `LIFE TIME`.

## Konfigurasi Wajib

### 1. Firebase Authentication (Email & Password)
1. Buka **Firebase Console** → proyek Anda → **Authentication** → **Sign-in method**.
2. Aktifkan penyedia **Email/Password**.
3. Buka tab **Users** → **Add user** untuk membuat akun Admin Pusat.
4. Salin **UID** pengguna tersebut, lalu tambahkan dokumen di **Firestore Database** → koleksi `/admins/{UID}` dengan field:
   - `uid`: string (sama dengan ID dokumen)
   - `email`: string
   - `displayName`: string
   - `role`: `"super_admin"`
   - `active`: `true`
   - `createdAt`: timestamp
   - `createdBy`: UID pemilik

> Hanya **satu akun Admin Pusat** yang diizinkan oleh `firestore.rules`: **`cepotlebay41@gmail.com`** dengan email **terverifikasi** (`email_verified == true`) **dan** dokumen `/admins/{UID}` aktif di Firestore. Pembuatan/pencabutan dokumen `/admins` dikunci hanya melalui Firebase Console (tidak dapat dilakukan dari browser).

### 2. Cloudinary Free (Unsigned Upload)
1. Buat akun gratis di [Cloudinary](https://cloudinary.com).
2. Buka **Settings → Upload → Upload presets → Add upload preset**.
3. Pilih **Signing mode: Unsigned**, batasi format ke `jpg, png, webp`, dan ukuran maksimum `5 MB`.
4. Masukkan **Cloud Name** dan **Unsigned Upload Preset** pada menu **Pengaturan Aplikasi** di dalam dashboard (atau di GitHub Actions Variables `VITE_CLOUDINARY_CLOUD_NAME` dan `VITE_CLOUDINARY_UPLOAD_PRESET`).
5. Jangan pernah menaruh API Secret Cloudinary di frontend.

### 3. Deployment GitHub Pages
1. Push repository ini ke branch `main` di GitHub.
2. Buka **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. (Opsional) Tambahkan GitHub Repository Variables: `VITE_CLOUDINARY_CLOUD_NAME` dan `VITE_CLOUDINARY_UPLOAD_PRESET`.
4. Workflow `.github/workflows/deploy.yml` otomatis membangun aplikasi dengan `VITE_BASE_PATH=/forkopas-kta/` dan menerbitkan folder `./dist` ke GitHub Pages.
5. File `public/404.html` dan skrip restore di `index.html` menangani fallback SPA agar tidak terjadi blank page atau 404 pada subpath GitHub Pages.
6. Tambahkan domain GitHub Pages Anda (`<username>.github.io`) ke **Firebase Console → Authentication → Settings → Authorized domains**.

## Pengembangan Lokal
```bash
npm install
npm run dev
npm run build
npm run lint
```

## Catatan Keamanan
- Tidak ada kredensial Admin SDK, service account, atau private key di kode frontend.
- Silakan tinjau dan sesuaikan `firestore.rules` sebelum digunakan secara luas untuk operasional nasional.
