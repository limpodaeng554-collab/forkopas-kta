# Security Specification — FORKOPAS Member Card Generator

## Data Invariants
1. Hanya satu Admin Pusat terotorisasi (`cepotlebay41@gmail.com` terverifikasi **dan** memiliki dokumen `/admins/{uid}` dengan `uid == request.auth.uid`, `email == 'cepotlebay41@gmail.com'`, `role == 'super_admin'`, dan `active == true`) yang dapat membaca atau mengubah data anggota, counter, nomor terbit, pengaturan desain, pengaturan aplikasi, dan log aktivitas.
2. Tidak ada pendaftaran publik, tidak ada akun admin wilayah, tidak ada penambahan/perubahan dokumen `/admins` dari frontend (`allow create, update, delete: if false;`), dan tidak ada password yang disimpan di Firestore.
3. Counter `/counters/kta` hanya boleh dibuat sekali dengan `currentNumber == 1000` dan `totalIssued == 1`, dan setiap update wajib menaikkan `currentNumber` dan `totalIssued` tepat `+1` hingga batas maksimum `99999`. Penghapusan counter ditolak.
4. Nomor KTA di `/issuedNumbers/{sequenceId}` bersifat permanen (tidak boleh dihapus) dan hanya boleh mengubah kolom `status` (`active` / `inactive` / `deleted`).
5. Data anggota di `/members/{memberId}` wajib memiliki `expiryDate == 'LIFE TIME'`, nomor KTA berformat `PREFIX-XXXXX`, dan field identitas nomor (`ktaNumber`, `sequence`, `prefix`, `issuedDate`, `createdBy`, `createdAt`) immutable saat update.
6. Log audit `/auditLogs/{logId}` bersifat append-only (update dan delete selalu ditolak).

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/members`**: `auth = null` -> DENIED.
2. **Non-admin signed-in read on `/members`**: `auth.uid = 'attacker'` tanpa dokumen `/admins/attacker` -> DENIED.
3. **Spoofed admin email**: `auth.token.email = 'cepotlebay41@gmail.com', email_verified = false` -> DENIED.
4. **Email-only without authorized UID doc**: `auth.token.email = 'cepotlebay41@gmail.com', email_verified = true` tanpa dokumen `/admins/{uid}` aktif -> DENIED.
4. **Counter decrement attack**: Update `/counters/kta` dengan `currentNumber: 999` -> DENIED.
5. **Counter skip attack**: Update `/counters/kta` dari `1005` ke `1010` -> DENIED.
6. **Counter delete attack**: Delete `/counters/kta` -> DENIED.
7. **Reuse/delete issued number**: Delete `/issuedNumbers/01000` -> DENIED.
8. **Mutate issued number code**: Update `/issuedNumbers/01000` mengubah `code` ke `'JKT-01000'` -> DENIED.
9. **Member KTA number overwrite**: Update `/members/m1` mengubah `ktaNumber` -> DENIED.
10. **Shadow field injection on member**: Create `/members/m1` menyisipkan field liar `isSuperAdmin: true` -> DENIED.
11. **Expiry tampering**: Create/Update `/members/m1` dengan `expiryDate: '2030-01-01'` -> DENIED.
12. **Audit log tampering/deletion**: Update atau Delete `/auditLogs/log1` -> DENIED.
