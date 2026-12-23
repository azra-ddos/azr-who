# azr-who-vercel  ·  ©azrDev

Paket **khusus Vercel** untuk azr-who. Isinya hanya proxy kecil (`middleware.js`) yang meneruskan
pengunjung ke server azr-who yang berjalan di Termux. **Server mati / tidak terhubung = web tidak bisa dibuka**
(pengunjung melihat halaman "Server offline"). Paket ini tidak berisi rahasia, jadi aman di GitHub.

## Langkah

1. **Upload ke GitHub**: seluruh isi folder ini (`middleware.js`, `package.json`, `public/`) ke repo baru.
   `middleware.js` harus ada di akar repo.
2. **Vercel → Add New → Project** → import repo itu. Framework: **Other**. Build Command & Output Directory
   dikosongkan. Jangan Deploy dulu / atau Deploy lalu Redeploy di langkah 4.
3. Catat domainnya, mis. `https://azr-who.vercel.app`.
4. **Settings → Environment Variables**, tambahkan dua variabel (nilai dari Termux, lihat di bawah):
   - `AZR_SECRET`
   - `AZR_TOPIC`
   Lalu **Redeploy** (Deployments → ⋯ → Redeploy).
5. Di Termux: `node server.js` → pilih `[2] Vercel` → ketik domain dari langkah 3.
   Kalau tersambung, web langsung hidup di domain itu.

### Mengambil nilai AZR_SECRET dan AZR_TOPIC
Di Termux, pilih mode Vercel. Nilainya tampil di layar bila belum tersambung, dan selalu bisa dilihat di
panel: `[9] Pengaturan` → `[8] Tampilkan kunci untuk Vercel`. Salin persis, lalu tempel di Vercel.
Nilai ini rahasia: jangan ditaruh di GitHub.

## Memperbarui paket
Kalau paket ini diganti dengan versi baru (mis. fitur gambar tokoh menambah satu aturan di `middleware.js`),
timpa `middleware.js` di repo GitHub-mu dengan yang baru. Vercel otomatis deploy ulang. Environment Variables
tidak perlu diisi ulang. Versi server di Termux dan versi ini sebaiknya diperbarui bersamaan.

## Cara kerja singkat
Tiap permintaan ke domain Vercel ditandatangani (HMAC) dan diteruskan lewat tunnel Cloudflare ke Termux
bersama IP asli pengunjung (supaya blokir IP di panel Termux bekerja). Alamat tunnel yang berganti diumumkan
server Termux lewat ntfy.sh dengan tanda tangan, jadi tidak perlu deploy ulang.

**©azrDev**
