# Security Specification — LensaKarya Rental Kamera

## 1. Data Invariants
1. Hanya admin terverifikasi (`m.yusufhawasy@gmail.com` dengan `email_verified == true` atau UID di `/admins/{uid}`) yang dapat membuat, mengubah, atau menghapus katalog `/equipment`.
2. Ketersediaan stok dihitung dari `/stock_reservations` yang **bebas PII** (tanpa nama, email, nomor HP, alamat, atau detail pembayaran).
3. Dokumen `/bookings`, `/bookings/{bookingId}/items`, `/payments`, dan `/users` hanya dapat dibaca oleh pemilik (`userId == request.auth.uid`) atau admin.
4. Booking baru selalu dibuat dalam status awal `bookingStatus: 'pending_payment'` dan `paymentStatus: 'unpaid'` oleh pengguna terverifikasi (`email_verified == true`) dengan timestamp server (`request.time`).
5. Transaksi pembayaran baru selalu dibuat dalam status `pending` untuk booking milik sendiri yang dibuat dalam batch atomik (`existsAfter` + `getAfter`).
6. Pengguna biasa hanya boleh mengubah status booking dari `pending_payment` ke `confirmed` (pelunasan) atau membatalkan booking aktif miliknya sendiri; status terminal (`returned`, `cancelled`) terkunci bagi non-admin.
7. Semua ID dokumen divalidasi dengan regex `^[a-zA-Z0-9_\-]+$` dan semua string/array memiliki batas ukuran `.size()`.

## 2. Dirty Dozen Malicious Payloads (All Must Fail with PERMISSION_DENIED)
1. **Identity Spoofing on Booking Create**: User A mengirim `userId: "userB"` pada `/bookings/b1`.
2. **Payment Bypass on Create**: User A membuat booking langsung dengan `paymentStatus: "paid"` dan `bookingStatus: "confirmed"`.
3. **Catalog Tampering by Non-Admin**: User biasa mencoba `update` `dailyRate: 1000` di `/equipment/sony-fx3`.
4. **Shadow Field Injection**: User menambahkan `isAdmin: true` atau `freeDiscount: 99` ke payload `/bookings/b1`.
5. **Email Spoofing Admin**: Akun dengan email admin tetapi `email_verified: false` mencoba menulis `/equipment/x`.
6. **PII Cross-Read on Bookings**: User A mencoba `get` `/bookings/bookingMilikUserB`.
7. **Unscoped List Scraping**: User A mencoba `list` `/bookings` tanpa filter `where('userId', '==', uid)`.
8. **Orphaned Booking Item**: User mencoba membuat `/bookings/tidak-ada/items/i1` untuk booking yang tidak ada.
9. **Value Poisoning on Update**: User mencoba mengubah `paymentRef` menjadi string sepanjang 500 karakter.
10. **Terminal State Resurrection**: User biasa mencoba mengubah booking berstatus `cancelled` kembali menjadi `confirmed`.
11. **Timestamp Forgery**: User mengirim `createdAt` atau `updatedAt` mundur 1 tahun dari `request.time`.
12. **Payment Amount Tampering on Settle**: User mencoba mengubah `amount: 1` saat mengonfirmasi `/payments/p1`.
