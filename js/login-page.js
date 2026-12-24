// js/login-page.js - Controller Halaman Login Lengkap (Branding, Anti-Loop, & Toggle Password)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { CONFIG } from "./config.js";
import { terapkanIkonPwaDariBranding } from "./pwa-icon.js";

const app = initializeApp(CONFIG.FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);

// Role yang sah menurut Firestore Rules (lihat rolePenggunaSaatIni() di
// firestore.rules) - dipakai untuk menolak sesi SEBELUM dibuat, bukan cuma
// menyembunyikan menu. Tanpa ini, pengguna yang aksesnya dicabut lewat
// "Cabut Akses" (users.html) tetap bisa login (akun Firebase Auth-nya tidak
// ikut dihapus) dan diam-diam mendapat sesi client-side "Akuntan" (nilai
// fallback lama) - sesi itu tampak berfungsi di UI padahal setiap
// baca/tulis Firestore akan ditolak Rules, membingungkan pengguna maupun
// Super Admin yang mengira akses sudah benar-benar dicabut.
const ROLE_SAH = ["Super Admin", "Admin", "Akuntan", "Auditor"];

document.addEventListener("DOMContentLoaded", function() {
    // 1. Muat Branding Dinamis (Logo & Favicon)
    muatBrandingLogin();

    // 2. Fungsionalitas Tombol Lihat/Sembunyikan Password (Ikon Mata)
    const togglePasswordBtn = document.getElementById("togglePasswordBtn");
    const passwordInput = document.getElementById("passwordInput");

    if (togglePasswordBtn && passwordInput) {
        togglePasswordBtn.addEventListener("click", function() {
            const currentType = passwordInput.getAttribute("type");
            if (currentType === "password") {
                passwordInput.setAttribute("type", "text");
                this.classList.add("text-[#D97757]");
            } else {
                passwordInput.setAttribute("type", "password");
                this.classList.remove("text-[#D97757]");
            }
        });
    }

    // 3. Sinkronisasi Sesi (Pencegah Infinite Loop)
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            if (!sessionStorage.getItem("erapee_user_session")) {
                try {
                    const userDoc = await getDoc(doc(db, "users", user.email));
                    let role = null;
                    let nama = "";
                    if (userDoc.exists()) {
                        role = userDoc.data().role || null;
                        nama = userDoc.data().nama || "";
                    } else if (user.email === "hi.wantan@gmail.com") {
                        role = "Super Admin";
                    }

                    if (!ROLE_SAH.includes(role)) {
                        // Akun Firebase Auth-nya valid (berhasil login), tapi tidak/
                        // tidak lagi punya pemetaan role di koleksi 'users' - jangan
                        // buat sesi sama sekali, dan putuskan sesi Firebase Auth-nya
                        // supaya tidak terjebak di percobaan auto-redirect berulang.
                        alert("⚠️ Akun Anda belum/tidak lagi memiliki hak akses ke sistem ini. Silakan hubungi Super Admin.");
                        await signOut(auth);
                        return;
                    }

                    const sessionData = {
                        uid: user.uid,
                        email: user.email,
                        nama: nama,
                        role: role,
                        loginTime: new Date().getTime()
                    };
                    sessionStorage.setItem("erapee_user_session", JSON.stringify(sessionData));
                    window.location.href = '/index';
                } catch (err) {
                    console.error("Gagal memulihkan sesi:", err);
                    await signOut(auth);
                }
            } else {
                window.location.href = '/index';
            }
        }
    });

    // 4. Tangani Proses Form Login Manual
    const formLogin = document.getElementById("formLogin");
    if (formLogin) {
        formLogin.addEventListener("submit", async function(e) {
            e.preventDefault();

            const emailInput = document.querySelector('input[type="email"]');
            const btnSubmit = formLogin.querySelector('button[type="submit"]');

            if (!emailInput || !passwordInput) return;

            const email = emailInput.value.trim();
            const password = passwordInput.value;

            const originalBtnText = btnSubmit.innerText;
            btnSubmit.disabled = true;
            btnSubmit.innerText = "Memverifikasi...";

            try {
                await signInWithEmailAndPassword(auth, email, password);
                // Berhasil login akan ditangani otomatis oleh onAuthStateChanged di atas
            } catch (error) {
                console.error("Error login:", error);
                alert("Gagal masuk: Email atau Kata Sandi salah.");

                btnSubmit.disabled = false;
                btnSubmit.innerText = originalBtnText;
            }
        });
    }

    // 5. Panel "Lupa Kata Sandi" - tukar tampilan form login <-> form reset,
    // supaya Super Admin (atau pengguna mana pun) tidak terkunci dari sistem
    // hanya karena lupa kata sandi dan tidak ada Super Admin lain yang bisa
    // membantu lewat menu Manajemen Pengguna.
    const lupaPasswordLink = document.getElementById("lupaPasswordLink");
    const btnBatalReset = document.getElementById("btnBatalReset");
    const btnKirimReset = document.getElementById("btnKirimReset");
    const panelLupaPassword = document.getElementById("panelLupaPassword");
    const resetEmailInput = document.getElementById("resetEmailInput");
    const pesanResetEl = document.getElementById("pesanResetPassword");
    const emailInputLogin = document.querySelector('input[type="email"]');

    if (lupaPasswordLink && panelLupaPassword && formLogin) {
        lupaPasswordLink.addEventListener("click", function() {
            if (resetEmailInput && emailInputLogin) resetEmailInput.value = emailInputLogin.value.trim();
            formLogin.classList.add("hidden");
            panelLupaPassword.classList.remove("hidden");
        });
    }

    if (btnBatalReset && panelLupaPassword && formLogin) {
        btnBatalReset.addEventListener("click", function() {
            panelLupaPassword.classList.add("hidden");
            formLogin.classList.remove("hidden");
            if (pesanResetEl) pesanResetEl.classList.add("hidden");
        });
    }

    if (btnKirimReset && resetEmailInput) {
        btnKirimReset.addEventListener("click", async function() {
            const email = resetEmailInput.value.trim();
            if (!email) {
                tampilkanPesanReset(pesanResetEl, "❌ Masukkan alamat email terlebih dahulu.", "red");
                return;
            }

            const teksAsli = btnKirimReset.innerText;
            btnKirimReset.disabled = true;
            btnKirimReset.innerText = "Mengirim...";

            // Pesan yang sama ditampilkan baik email terdaftar maupun tidak -
            // mencegah halaman ini dipakai untuk menebak email mana saja yang
            // sudah terdaftar di sistem (email enumeration).
            const pesanUmum = "✅ Jika email tersebut terdaftar, tautan untuk mengatur kata sandi baru sudah dikirim. Silakan periksa kotak masuk (dan folder spam) Anda.";

            try {
                await sendPasswordResetEmail(auth, email);
                tampilkanPesanReset(pesanResetEl, pesanUmum, "green");
            } catch (error) {
                console.error("Gagal mengirim email reset kata sandi:", error);
                if (error.code === "auth/user-not-found" || error.code === "auth/invalid-email") {
                    tampilkanPesanReset(pesanResetEl, pesanUmum, "green");
                } else {
                    tampilkanPesanReset(pesanResetEl, "❌ Gagal mengirim tautan reset: " + error.message, "red");
                }
            }

            btnKirimReset.disabled = false;
            btnKirimReset.innerText = teksAsli;
        });
    }
});

// Fungsi pembantu untuk notifikasi UI panel reset password - mengikuti pola
// yang sama dengan tampilkanPesan() di js/profile-page.js.
function tampilkanPesanReset(element, text, color) {
    if (!element) return;
    element.classList.remove(
        "hidden",
        "bg-red-50", "text-red-700", "border-red-200",
        "dark:bg-red-900/20", "dark:text-red-400", "dark:border-red-900/40",
        "bg-green-50", "text-green-700", "border-green-200",
        "dark:bg-emerald-900/20", "dark:text-emerald-400", "dark:border-emerald-900/40"
    );
    element.innerText = text;
    if (color === "red") {
        element.classList.add("bg-red-50", "text-red-700", "border-red-200", "dark:bg-red-900/20", "dark:text-red-400", "dark:border-red-900/40");
    } else {
        element.classList.add("bg-green-50", "text-green-700", "border-green-200", "dark:bg-emerald-900/20", "dark:text-emerald-400", "dark:border-emerald-900/40");
    }
}

// Fungsi memuat Branding Dinamis dari Firestore
async function muatBrandingLogin() {
    try {
        const docSnap = await getDoc(doc(db, "pengaturan_sistem", "branding"));
        if (docSnap.exists()) {
            const data = docSnap.data();

            // Terapkan Favicon
            if (data.faviconUrl && !data.faviconUrl.endsWith('/branding')) {
                // Pencocokan rel="icon" harus PERSIS (bukan substring "icon")
                // supaya tidak ikut menangkap <link rel="apple-touch-icon">
                // (mengandung kata "icon" juga) dan diam-diam mengubahnya
                // jadi favicon biasa - lihat perbaikan di commit dukungan PWA.
                let faviconTag = document.querySelector("link[rel='icon']") || document.createElement('link');
                faviconTag.type = 'image/png';
                faviconTag.rel = 'icon';
                faviconTag.href = data.faviconUrl;
                document.getElementsByTagName('head')[0].appendChild(faviconTag);
                terapkanIkonPwaDariBranding(data.faviconUrl);
            }

            // Terapkan Logo ke Halaman Login
            const logoImg = document.getElementById("loginLogoImg");
            const titleText = document.getElementById("loginTitleText");
            
            if (logoImg && data.logoUrl && !data.logoUrl.endsWith('/branding')) {
                logoImg.src = data.logoUrl;
                logoImg.style.display = "block";
                if (titleText) titleText.style.display = "none";
            }
        }
    } catch (err) {
        console.error("Gagal memuat branding halaman login:", err);
    }
}
