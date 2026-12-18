azr-who · paket Vercel (proxy)  ©azrDev

Paket ini TIDAK berisi rahasia dan boleh masuk repo GitHub (privat lebih baik).
Web-nya hanya jalan selama server azr-who di Termux menyala dan terhubung.

1. Upload isi folder ini ke Vercel:
   - CLI : npx vercel --prod   (di dalam folder ini), atau
   - GitHub : push isi folder ini ke repo lalu Import di vercel.com (Framework: Other, tanpa build command).
2. Di Vercel: Settings > Environment Variables, buat DUA variabel (nilainya ada di Termux:
   jalankan server, pilih Vercel, lalu panel [9] Pengaturan > [8] Tampilkan kunci untuk Vercel):
      AZR_SECRET
      AZR_TOPIC
3. Deploy ulang (Redeploy) supaya variabel terbaca.
4. Di Termux: jalankan node server.js, pilih [2] Vercel, ketik domain Vercel-mu.
   Tekan r di panel; bila "tersambung", web sudah hidup.

Bila server Termux mati / tunnel putus, domain menampilkan halaman "offline".
