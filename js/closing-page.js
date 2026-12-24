// js/closing-page.js - Controller untuk closing.html
import { ambilStatusClosing, simpanStatusClosing } from "./closing-period.js";

document.addEventListener("DOMContentLoaded", async function() {
    const statusText = document.getElementById("statusBulanTerkunci");
    const inputBulan = document.getElementById("inputBulanTerkunci");
    const formClosing = document.getElementById("formClosing");

    // Muat status saat ini
    let bulanTerkunciSaatIni = await ambilStatusClosing();
    if (statusText) {
        statusText.innerText = bulanTerkunciSaatIni ? `Periode aktif terkunci hingga: ${bulanTerkunciSaatIni}` : "Belum ada periode yang dikunci.";
    }
    if (inputBulan && bulanTerkunciSaatIni) {
        inputBulan.value = bulanTerkunciSaatIni;
    }

    if (formClosing) {
        formClosing.addEventListener("submit", async function(e) {
            e.preventDefault();
            const nilaiBulan = inputBulan.value;
            if (!nilaiBulan) {
                alert("Silakan pilih bulan dan tahun penutupan buku.");
                return;
            }

            // Mengunci bulan yang LEBIH AWAL dari kunci saat ini berarti
            // MEMBUKA kembali periode yang sebelumnya sudah ditutup (bulan di
            // antara nilai baru dan nilai lama jadi bisa diubah lagi) - ini
            // mudah terjadi tidak sengaja lewat <input type="month">, jadi
            // wajib dikonfirmasi eksplisit sebelum disimpan.
            if (bulanTerkunciSaatIni && nilaiBulan < bulanTerkunciSaatIni) {
                const konfirmasi = confirm(
                    `⚠️ PERINGATAN: Periode saat ini terkunci hingga ${bulanTerkunciSaatIni}.\n\n` +
                    `Anda memilih ${nilaiBulan}, yang LEBIH AWAL dari itu - ini akan MEMBUKA KEMBALI kunci untuk periode ${nilaiBulan} s.d. ${bulanTerkunciSaatIni}, mengizinkan jurnal pada rentang tersebut diubah/ditambah lagi.\n\n` +
                    `Lanjutkan membuka kunci periode tersebut?`
                );
                if (!konfirmasi) return;
            }

            const btn = document.getElementById("btnSimpanClosing");
            btn.disabled = true;
            btn.innerText = "Menyimpan Pengaturan...";

            const hasil = await simpanStatusClosing(nilaiBulan);
            if (hasil.success) {
                alert(`Berhasil! Periode akuntansi hingga bulan ${nilaiBulan} kini telah dikunci.`);
                statusText.innerText = `Periode aktif terkunci hingga: ${nilaiBulan}`;
                bulanTerkunciSaatIni = nilaiBulan;
            } else {
                alert("Gagal menyimpan pengaturan: " + hasil.error);
            }

            btn.disabled = false;
            btn.innerText = "Kunci Periode Akuntansi";
        });
    }
});
