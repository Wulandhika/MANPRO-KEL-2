
import { useEffect, useRef, useState } from "react";

import AdminDashboard from "./AdminDashboard.jsx";
import AuthPage from "./components/AuthPage.jsx";
import UserHome from "./UserHome.jsx";
import CariBarang from "./CariBarang.jsx";
import LaporHilang from "./LaporHilang.jsx";

import {
  requestApi,
  requireRows,
  mapItem,
  mapReport,
  mapClaim,
  payloadLaporan,
  verifyReport,
} from "./finditApi.js";

// ========================================
// KONSTANTA
// ========================================

const KATEGORI = [
  "Elektronik",
  "Botol Minum",
  "Dompet",
  "Kunci",
  "Aksesori",
  "Pakaian",
  "Dokumen",
  "Tas",
  "Lainnya",
];

const SESSION_KEY = "findit_user_api_v2";

const ADMIN_ROUTES = [
  "admin",
  "admin-dashboard",
  "data-barang",
  "data-pengguna",
  "input-barang-temuan",
  "verifikasi-laporan",
];

const STATUS_TIDAK_AKTIF = [
  "Ditolak",
  "Ditutup",
  "Dikembalikan",
  "Dibatalkan",
  "Selesai",
  "Diarsipkan",
];

function dataKosong(token = null) {
  return {
    token,
    items: [],
    reports: [],
    claims: [],
    recommendations: [],
    errors: {},
    loading: false,
  };
}

// ========================================
// FUNGSI BANTU
// ========================================

function formatWaktu(value) {
  if (!value) return "-";

  const text = String(value);

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00+07:00`);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return date.toLocaleDateString("id-ID", {
      dateStyle: "medium",
      timeZone: "Asia/Jakarta",
    });
  }

  const date = new Date(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)
      ? `${text}+07:00`
      : text
  );

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  });
}

function bacaSesi() {
  try {
    const sesi = JSON.parse(
      sessionStorage.getItem(SESSION_KEY)
    );

    return sesi?.token ? sesi : null;
  } catch {
    return null;
  }
}

function normalisasiUser(user, token) {
  return {
    ...user,
    nama: user.name,
    nomorInduk: user.nim_nip,
    token,
  };
}

function milikPengguna(item, pengguna) {
  return Boolean(
    pengguna &&
    item &&
    item.milikSaya === true
  );
}

function laporanAktif(item) {
  return Boolean(
    item &&
    item.tipe === "HILANG" &&
    item.verification_status !== "rejected" &&
    !STATUS_TIDAK_AKTIF.includes(item.status)
  );
}

function gabungkanHasil(row, result) {
  return {
    user_name:
      row.user_name ||
      row.namaPelapor,

    user_email:
      row.user_email ||
      row.pelapor,

    private_description:
      row.private_description ??
      row.ciriKhususRahasia,

    finder_name:
      row.finder_name ??
      row.namaPenemu,

    ...result,
  };
}

// ========================================
// KOMPONEN UMUM
// ========================================

function Icon({ name }) {
  return (
    <span
      className="material-symbols-outlined"
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

function Judul({ label, title, description }) {
  return (
    <div className="page-heading">
      <span className="eyebrow">{label}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function Loading({ pesan = "Memuat data..." }) {
  return (
    <div
      className="container page"
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
      }}
    >
      <p role="status">{pesan}</p>
    </div>
  );
}

function PesanError({ pesan, ulang }) {
  if (!pesan) return null;

  return (
    <div className="notice" role="alert">
      <p>{pesan}</p>

      {ulang && (
        <button
          type="button"
          className="btn btn-outline btn-small"
          onClick={ulang}
        >
          Coba Lagi
        </button>
      )}
    </div>
  );
}

// ========================================
// KARTU BARANG
// ========================================

function BarangCard({ item, pergi }) {
  return (
    <article className="item-card">
      <div className="item-photo">
        <img
          src={item.gambar || undefined}
          alt={item.nama}
          loading="lazy"
        />

        <span className="status">
          {item.status}
        </span>
      </div>

      <div className="item-info">
        <h3 title={item.nama}>
          {item.nama}
        </h3>

        <p>
          <Icon name="location_on" />
          {item.lokasi}
        </p>

        <p>
          <Icon name="schedule" />
          {formatWaktu(item.waktu)} WIB
        </p>

        <div className="item-bottom">
          <small>
            {item.tempat || "Lokasi belum ditentukan"}
          </small>

          <button
            className="btn btn-soft btn-small"
            onClick={() => pergi(`detail/${item.id}`)}
          >
            Detail Barang
          </button>
        </div>
      </div>
    </article>
  );
}

// ========================================
// BERANDA AWAL
// ========================================

function Beranda({ barang, pergi, cari, pengguna }) {
  const [teks, setTeks] = useState("");
  const [fotoAda, setFotoAda] = useState(true);

  const terbaru = barang
    .filter(
      (item) =>
        item.tipe === "DITEMUKAN" &&
        item.status === "Ditemukan"
    )
    .slice(0, 6);

  const langkah = [
    [
      "post_add",
      "Lapor",
      "Isi ciri, waktu, dan lokasi barang yang hilang atau ditemukan.",
    ],
    [
      "psychology",
      "Analisis Ciri",
      "Sistem membandingkan jenis, warna, merek, dan deskripsi.",
    ],
    [
      "radar",
      "Lihat Rekomendasi",
      "Lihat barang yang memiliki ciri paling mirip.",
    ],
    [
      "domain_verification",
      "Konfirmasi & Ambil",
      "Ajukan klaim dan tunggu verifikasi petugas.",
    ],
  ];

  return (
    <>
      <section className="hero">
        {fotoAda && (
          <img
            className="hero-photo"
            src="/umy.jpg"
            alt="Kampus UMY"
            onError={() => setFotoAda(false)}
          />
        )}

        <div className="hero-overlay" />

        {!fotoAda && (
          <p className="hero-error">
            Foto kampus belum tersedia.
          </p>
        )}

        <div className="container hero-inner">
          <h1>
            Barang hilang? Temukan lebih cepat di{" "}
            <span>FindIt</span>
          </h1>

          <p>
            Satu tempat terpusat untuk melapor dan
            mencari barang hilang di kampus, dibantu
            rekomendasi pencocokan berdasarkan ciri barang.
          </p>

          <div className="hero-actions">
            <button
              className="btn btn-primary"
              onClick={() => pergi("lapor-hilang")}
            >
              <Icon name="search" />
              Saya Kehilangan Barang
            </button>

            <button
              className="btn btn-glass"
              onClick={() => pergi("lapor-ditemukan")}
            >
              <Icon name="volunteer_activism" />
              Saya Menemukan Barang
            </button>
          </div>

          <form
            className="hero-search"
            onSubmit={(e) => {
              e.preventDefault();
              cari(teks);
            }}
          >
            <Icon name="manage_search" />

            <input
              aria-label="Cari barang"
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
              placeholder="Cari berdasarkan jenis, warna, merek..."
            />

            <button
              className="btn btn-primary"
              type="submit"
            >
              <Icon name="auto_awesome" />
              Cari Barang
            </button>
          </form>

          <div className="popular">
            <strong>PENCARIAN POPULER:</strong>

            {[
              "Laptop Lenovo hitam",
              "KTM",
              "Kunci Motor Honda",
              "Botol Biru",
              "Hoodie Abu-abu",
            ].map((tag) => (
              <button
                key={tag}
                onClick={() => cari(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-white">
        <div className="container">
          <div className="section-heading center">
            <h2>Cara Kerja</h2>

            <p>
              Empat langkah sederhana untuk membantu
              barang kembali kepada pemiliknya.
            </p>
          </div>

          <div className="step-grid">
            {langkah.map(([ikon, judul, deskripsi], i) => (
              <article className="step" key={judul}>
                <span className="step-icon">
                  <Icon name={ikon} />
                </span>

                <small>LANGKAH 0{i + 1}</small>

                <h3>
                  {i + 1}. {judul}
                </h3>

                <p>{deskripsi}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section pale">
        <div className="container">
          <div className="section-heading row-heading">
            <div>
              <span className="eyebrow green">
                ● PEMBARUAN BARANG
              </span>

              <h2>Barang Terbaru Ditemukan</h2>

              <p>
                Barang yang baru dilaporkan ditemukan
                di lingkungan kampus.
              </p>
            </div>

            <button
              className="link-button"
              onClick={() => cari("")}
            >
              Lihat Semua Temuan →
            </button>
          </div>

          {!pengguna ? (
            <div className="notice">
              Silakan masuk untuk melihat katalog
              barang temuan.
            </div>
          ) : terbaru.length ? (
            <div className="card-grid">
              {terbaru.map((item) => (
                <BarangCard
                  key={item.id}
                  item={item}
                  pergi={pergi}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              Belum ada barang temuan yang ditampilkan.
            </div>
          )}
        </div>
      </section>

      <section className="section section-white">
        <div className="container">
          <div className="feature-box">
            <span className="feature-label">
              <Icon name="verified_user" />
              Keamanan & Pencocokan Barang
            </span>

            <h2>
              Pencocokan Barang Berdasarkan Ciri dan Teks
            </h2>

            <p>
              FindIt menggunakan pencocokan teks dan
              atribut barang. Hasil rekomendasi tetap
              memerlukan verifikasi kepemilikan oleh admin.
            </p>

            <div className="feature-grid">
              <div>
                <Icon name="id_card" />

                <span>
                  <strong>Verifikasi Kepemilikan</strong>

                  <small>
                    Petugas memeriksa bukti klaim
                    sebelum barang diserahkan.
                  </small>
                </span>
              </div>

              <div>
                <Icon name="lock" />

                <span>
                  <strong>Privasi Pengguna</strong>

                  <small>
                    Gunakan akun resmi kampus dan
                    jangan bagikan password.
                  </small>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="contact-strip">
        <div className="container">
          <div>
            <h3>
              Punya pertanyaan mengenai barang temuan?
            </h3>

            <p>
              Hubungi petugas kampus untuk bantuan
              pengambilan barang.
            </p>
          </div>

          <button
            className="btn btn-primary"
            onClick={() => pergi("lapor-ditemukan")}
          >
            Serahkan Temuan
          </button>
        </div>
      </section>
    </>
  );
}

// ========================================
// FORM LAPOR BARANG DITEMUKAN
// ========================================

function FormLaporan({ pengguna, simpan, pergi }) {
  const [memproses, setMemproses] = useState(false);
  const [error, setError] = useState("");
  const [foto, setFoto] = useState(null);

  const terkunci = useRef(false);

  const sekarang = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");

  function pilihFoto(e) {
    const file = e.target.files?.[0];

    if (!file) {
      setFoto(null);
      return;
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowed.includes(file.type)) {
      setError(
        "Gunakan foto berformat JPG, PNG, atau WebP."
      );

      setFoto(null);
      e.target.value = "";
      return;
    }

    if (
      file.size === 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      setError("Ukuran foto maksimal 5 MB.");

      setFoto(null);
      e.target.value = "";
      return;
    }

    setFoto(file);
    setError("");
  }

  async function kirim(e) {
    e.preventDefault();

    if (terkunci.current) return;

    const fd = new FormData(e.currentTarget);

    const ciri = String(
      fd.get("ciri") || ""
    ).trim();

    if (ciri.length < 10) {
      setError("Deskripsi minimal 10 karakter.");
      return;
    }

    terkunci.current = true;
    setMemproses(true);
    setError("");

    try {
      const result = await simpan({
        tipe: "DITEMUKAN",

        nama: String(fd.get("nama") || "").trim(),
        kategori: String(fd.get("kategori") || ""),
        merek: String(fd.get("merek") || "").trim(),
        warna: String(fd.get("warna") || "").trim(),
        lokasi: String(fd.get("lokasi") || "").trim(),
        waktu: String(fd.get("waktu") || ""),
        ciri,
        tempat: String(fd.get("tempat") || "").trim(),
        fotoFile: foto,
      });

      if (!result?.id) {
        throw new Error("Laporan belum berhasil disimpan.");
      }

    } catch (err) {
      setError(
        err.message || "Gagal menyimpan laporan."
      );
    } finally {
      terkunci.current = false;
      setMemproses(false);
    }
  }

  if (!pengguna) {
    return (
      <div className="container page">
        <Judul
          label="AKUN"
          title="Masuk untuk Membuat Laporan"
          description="Login terlebih dahulu."
        />

        <button
          className="btn btn-primary"
          onClick={() => pergi("masuk")}
        >
          Masuk
        </button>
      </div>
    );
  }

  return (
    <div className="container page">
      <Judul
        label="BUAT LAPORAN"
        title="Lapor Barang Ditemukan"
        description="Lengkapi ciri barang agar mudah dicocokkan."
      />

      <div className="content-grid">
        <form
          className="panel form-grid"
          onSubmit={kirim}
        >
          <label className="field full">
            Nama Barang *

            <input
              name="nama"
              required
              maxLength={120}
              disabled={memproses}
              placeholder="Contoh: Kunci Honda Vario"
            />
          </label>

          <label className="field">
            Kategori *

            <select
              name="kategori"
              required
              defaultValue=""
              disabled={memproses}
            >
              <option value="" disabled>
                Pilih kategori
              </option>

              {KATEGORI.map((kategori) => (
                <option key={kategori}>
                  {kategori}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Warna *

            <input
              name="warna"
              required
              maxLength={100}
              disabled={memproses}
              placeholder="Contoh: Hitam"
            />
          </label>

          <label className="field">
            Merek

            <input
              name="merek"
              maxLength={100}
              disabled={memproses}
              placeholder="Contoh: Honda"
            />
          </label>

          <label className="field">
            Waktu Penemuan *

            <input
              name="waktu"
              type="datetime-local"
              max={sekarang}
              required
              disabled={memproses}
            />
          </label>

          <label className="field full">
            Lokasi Penemuan *

            <input
              name="lokasi"
              required
              maxLength={255}
              disabled={memproses}
              placeholder="Contoh: Perpustakaan UMY"
            />
          </label>

          <label className="field full">
            Tempat Penyimpanan *

            <input
              name="tempat"
              required
              maxLength={255}
              disabled={memproses}
              placeholder="Contoh: Pos Satpam"
            />
          </label>

          <label className="field full">
            Ciri Khusus / Deskripsi *

            <textarea
              name="ciri"
              minLength={10}
              maxLength={2000}
              rows={4}
              required
              disabled={memproses}
              placeholder="Jelaskan bentuk, ukuran, dan ciri barang..."
            />

            <small>
              Minimal 10 karakter. Jangan mencantumkan
              informasi pribadi atau nomor identitas.
            </small>
          </label>

          <label className="field full">
            Foto Barang (Opsional)

            <input
              name="foto"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={memproses}
              onChange={pilihFoto}
            />

            <small>
              Format JPG, PNG, atau WebP. Maksimal 5 MB.
            </small>

            {foto && (
              <small
                style={{
                  color: "#15803d",
                  fontWeight: 600,
                  marginTop: 5,
                }}
              >
                ✓ Foto dipilih: {foto.name}
              </small>
            )}
          </label>

          {error && (
            <div
              className="field full"
              role="alert"
              style={{
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#b91c1c",
                borderRadius: 8,
                padding: 12,
              }}
            >
              {error}
            </div>
          )}

          <div className="form-buttons full">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={memproses}
            >
              {memproses
                ? "Menyimpan..."
                : "Simpan Laporan"}
            </button>

            <button
              className="btn btn-outline"
              type="button"
              disabled={memproses}
              onClick={() => pergi("beranda")}
            >
              Batal
            </button>
          </div>
        </form>

        <aside className="panel tips">
          <h3>Tips Pelaporan</h3>

          <p>
            Jelaskan warna, merek, waktu, lokasi,
            dan ciri barang dengan detail.
          </p>

          <div className="info-box">
            Barang yang dilaporkan dapat membantu
            pencarian barang milik pengguna lain.
          </div>
        </aside>
      </div>
    </div>
  );
}

// ========================================
// DETAIL BARANG
// ========================================

function DetailBarang({ barang, pengguna, pergi }) {
  if (!barang) {
    return (
      <div className="container page">
        <h2>Barang tidak ditemukan.</h2>

        <button
          className="btn btn-outline"
          onClick={() =>
            pergi(
              pengguna?.role === "admin"
                ? "admin"
                : "cari"
            )
          }
        >
          Kembali
        </button>
      </div>
    );
  }

  const hilang = barang.tipe === "HILANG";
  const admin = pengguna?.role === "admin";

  const rincian = [
    ["Jenis Laporan", hilang ? "Hilang" : "Ditemukan"],
    ["Kategori", barang.kategori || "-"],
    ["Merek", barang.merek || "-"],
    ["Warna", barang.warna || "-"],
    ["Lokasi", barang.lokasi || "-"],
    ["Waktu", formatWaktu(barang.waktu)],
    ["Deskripsi", barang.ciri || "-"],
  ];

  if (hilang) {
    rincian.push([
      "Rentang Waktu",
      barang.rentangWaktu ||
      barang.time_range ||
      "-",
    ]);

    rincian.push([
      "Status Verifikasi",
      barang.statusVerifikasi || "-",
    ]);
  } else {
    rincian.push([
      "Tempat Penyimpanan",
      barang.tempat || "-",
    ]);
  }

  if (admin) {
    rincian.push([
      "Nama Pelapor",
      barang.namaPelapor || "-",
    ]);

    if (barang.pelapor) {
      rincian.push([
        "Email Pelapor",
        barang.pelapor,
      ]);
    }

    if (!hilang && barang.ciriKhususRahasia) {
      rincian.push([
        "Ciri Khusus Rahasia",
        barang.ciriKhususRahasia,
      ]);
    }

    if (!hilang && barang.namaPenemu) {
      rincian.push([
        "Nama Penemu",
        barang.namaPenemu,
      ]);
    }
  }

  const dapatKlaim =
    pengguna?.role === "user" &&
    !hilang &&
    barang.status === "Ditemukan" &&
    !milikPengguna(barang, pengguna) &&
    barang.pelapor !== pengguna.email;

  return (
    <div className="container page">
      <Judul
        label="DETAIL BARANG"
        title={barang.nama}
        description="Informasi lengkap mengenai barang yang dilaporkan."
      />

      <div className="content-grid">
        <section className="panel">
          <img
            className="detail-photo"
            src={barang.gambar || undefined}
            alt={barang.nama}
          />

          <dl className="details">
            {rincian.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <aside className="panel tips">
          <span className="status inline">
            {barang.status}
          </span>

          {dapatKlaim ? (
            <>
              <h3 className="subheading">
                Apakah ini barang milikmu?
              </h3>

              <p>
                Ajukan klaim dengan bukti kepemilikan
                untuk diperiksa petugas.
              </p>

              <button
                className="btn btn-primary btn-block"
                onClick={() =>
                  pergi(`klaim/${barang.id}`)
                }
              >
                Ajukan Klaim
              </button>

              <div className="info-box">
                Rekomendasi bukan bukti kepemilikan.
              </div>
            </>
          ) : (
            <>
              <h3>Informasi Laporan</h3>

              <p>
                {hilang
                  ? "Pantau perkembangan laporan kehilangan."
                  : "Informasi barang yang tercatat dalam FindIt."}
              </p>

              {hilang &&
                milikPengguna(barang, pengguna) &&
                laporanAktif(barang) && (
                  <button
                    className="btn btn-primary btn-block"
                    onClick={() =>
                      pergi(`rekomendasi/${barang.id}`)
                    }
                  >
                    Lihat Rekomendasi
                  </button>
                )}
            </>
          )}

          <button
            className="btn btn-outline btn-block"
            style={{ marginTop: 12 }}
            onClick={() =>
              pergi(
                admin
                  ? "data-barang"
                  : milikPengguna(barang, pengguna)
                    ? "laporan-saya"
                    : "cari"
              )
            }
          >
            Kembali
          </button>
        </aside>
      </div>
    </div>
  );
}

// ========================================
// REKOMENDASI AI
// ========================================

function Rekomendasi({
  acuan,
  rekomendasi,
  barang,
  pengguna,
  pergi,
}) {
  if (
    !acuan ||
    acuan.tipe !== "HILANG" ||
    (
      pengguna?.role !== "admin" &&
      !milikPengguna(acuan, pengguna)
    )
  ) {
    return (
      <div className="container page">
        <h2>Laporan kehilangan tidak ditemukan.</h2>

        <button
          className="btn btn-outline"
          onClick={() => pergi("laporan-saya")}
        >
          Laporan Saya
        </button>
      </div>
    );
  }

  if (!laporanAktif(acuan)) {
    return (
      <div className="container page">
        <h2>Laporan ini tidak lagi aktif.</h2>

        <p>
          Pencarian rekomendasi untuk laporan ini
          telah dihentikan.
        </p>

        <button
          className="btn btn-outline"
          onClick={() => pergi("laporan-saya")}
        >
          Laporan Saya
        </button>
      </div>
    );
  }

  const hasil = rekomendasi
    .filter(
      (item) =>
        `report-${item.report_id}` === acuan.id
    )
    .filter((item) => {
      const score =
        item.similarity_score ??
        item.match_score;

      return (
        score != null &&
        score !== "" &&
        Number.isFinite(Number(score)) &&
        Number(score) >= 0 &&
        Number(score) <= 100
      );
    })
    .map((item) => {
      const dataBarang = barang.find(
        (b) => b.id === `item-${item.item_id}`
      );

      return {
        ...(dataBarang ||
          mapItem(
            {
              ...item,
              id: item.item_id,
            },
            pengguna
          )),

        skor: Number(
          item.similarity_score ??
          item.match_score
        ),
      };
    })
    .filter(
      (item) => item.status === "Ditemukan"
    )
    .sort((a, b) => b.skor - a.skor)
    .slice(0, 5);

  return (
    <div className="container page">
      <Judul
        label="HASIL PENCARIAN"
        title="Rekomendasi Kecocokan"
        description={`Laporan: ${acuan.nama}`}
      />

      <div className="notice">
        Rekomendasi ditampilkan berdasarkan kemiripan
        ciri barang. Pastikan barang tersebut benar-benar
        milikmu sebelum mengajukan klaim.
      </div>

      <div className="match-list">
        {hasil.length ? (
          hasil.map((item) => (
            <article
              className="match"
              key={item.id}
            >
              <img
                src={item.gambar || undefined}
                alt={item.nama}
              />

              <div>
                <h3>{item.nama}</h3>

                <p>
                  {item.kategori} ·{" "}
                  {item.warna} ·{" "}
                  {item.lokasi}
                </p>
              </div>

              <strong>
                {item.skor}% cocok
              </strong>

              <button
                className="btn btn-soft btn-small"
                onClick={() =>
                  pergi(`detail/${item.id}`)
                }
              >
                Detail Barang
              </button>
            </article>
          ))
        ) : (
          <div className="empty">
            <h3>Belum Ada Barang yang Cocok</h3>

            <p>
              Saat ini belum ditemukan barang yang
              sesuai dengan laporanmu. Kamu dapat
              memeriksa kembali rekomendasi melalui
              halaman Laporan Saya.
            </p>
          </div>
        )}
      </div>

      <button
        className="btn btn-outline"
        onClick={() => pergi("laporan-saya")}
      >
        Laporan Saya
      </button>
    </div>
  );
}

// ========================================
// HALAMAN KLAIM
// ========================================

function HalamanKlaim({
  barang,
  pengguna,
  kirim,
  pergi,
}) {
  const [mengirim, setMengirim] = useState(false);
  const [error, setError] = useState("");

  const terkunci = useRef(false);

  if (
    pengguna?.role !== "user" ||
    !barang ||
    barang.tipe !== "DITEMUKAN" ||
    barang.status !== "Ditemukan" ||
    milikPengguna(barang, pengguna) ||
    barang.pelapor === pengguna.email
  ) {
    return (
      <div className="container page">
        <h2>Klaim tidak tersedia.</h2>

        <button
          className="btn btn-outline"
          onClick={() => pergi("cari")}
        >
          Cari Barang
        </button>
      </div>
    );
  }

  async function kirimForm(e) {
    e.preventDefault();

    if (terkunci.current) return;

    const fd = new FormData(e.currentTarget);

    const bukti = String(
      fd.get("bukti") || ""
    ).trim();

    if (bukti.length < 15) {
      setError(
        "Bukti kepemilikan minimal 15 karakter."
      );

      return;
    }

    terkunci.current = true;
    setMengirim(true);
    setError("");

    try {
      await kirim(barang.id, bukti);
    } catch (err) {
      setError(
        err.message || "Gagal mengirim klaim."
      );
    } finally {
      terkunci.current = false;
      setMengirim(false);
    }
  }

  return (
    <div className="container page">
      <Judul
        label="VERIFIKASI KEPEMILIKAN"
        title="Ajukan Klaim Barang"
        description={`Barang: ${barang.nama}`}
      />

      <PesanError pesan={error} />

      <form
        className="panel auth-panel"
        onSubmit={kirimForm}
      >
        <label className="field">
          Bukti Kepemilikan *

          <textarea
            name="bukti"
            rows={5}
            minLength={15}
            required
            disabled={mengirim}
            placeholder="Jelaskan ciri khusus barang yang dapat dibuktikan..."
          />
        </label>

        <div className="notice">
          Jangan menuliskan password atau nomor
          identitas lengkap sebagai bukti kepemilikan.
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={mengirim}
        >
          {mengirim
            ? "Mengirim..."
            : "Kirim Klaim"}
        </button>

        <button
          type="button"
          className="btn btn-outline btn-block"
          disabled={mengirim}
          style={{ marginTop: 10 }}
          onClick={() =>
            pergi(`detail/${barang.id}`)
          }
        >
          Batal
        </button>
      </form>
    </div>
  );
}

// ========================================
// LAPORAN SAYA
// ========================================

function LaporanSaya({
  pengguna,
  barang,
  klaim,
  pergi,
  errors,
  refreshData,
}) {
  const laporan = barang.filter(
    (item) => milikPengguna(item, pengguna)
  );

  const daftarKlaim = klaim.filter(
    (item) => milikPengguna(item, pengguna)
  );

  const warnaKlaim = {
    Menunggu: {
      background: "#fef3c7",
      color: "#92400e",
    },
    Disetujui: {
      background: "#dcfce7",
      color: "#166534",
    },
    Ditolak: {
      background: "#fee2e2",
      color: "#b91c1c",
    },
    Dibatalkan: {
      background: "#e2e8f0",
      color: "#475569",
    },
  };

  return (
    <div className="container page">
      <Judul
        label="AKTIVITAS PENGGUNA"
        title="Laporan Saya"
        description={`Halo, ${pengguna?.nama || "Pengguna"}. Pantau laporan dan status klaimmu.`}
      />

      <PesanError
        pesan={errors.items || errors.reports}
        ulang={refreshData}
      />

      <section className="panel block">
        <h2>Daftar Laporan ({laporan.length})</h2>

        {laporan.length ? (
          laporan.map((item) => (
            <div
              className="list-row"
              key={item.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                {item.gambar && (
                  <img
                    src={item.gambar}
                    alt={item.nama}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 8,
                      objectFit: "cover",
                    }}
                  />
                )}

                <div>
                  <strong>{item.nama}</strong>

                  <p>
                    {item.tipe === "HILANG"
                      ? "Kehilangan"
                      : "Penemuan"}

                    {" · "}

                    {item.status === "Ditutup"
                      ? "Selesai"
                      : item.status}

                    {item.tipe === "HILANG" &&
                    item.statusVerifikasi
                      ? ` · ${item.statusVerifikasi}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="button-group">
                <button
                  className="btn btn-soft btn-small"
                  onClick={() =>
                    pergi(`detail/${item.id}`)
                  }
                >
                  Detail
                </button>

                {laporanAktif(item) && (
                  <button
                    className="btn btn-primary btn-small"
                    onClick={() =>
                      pergi(`rekomendasi/${item.id}`)
                    }
                  >
                    Rekomendasi
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="muted">
            {errors.reports || errors.items
              ? "Daftar laporan belum dapat dimuat."
              : "Belum ada laporan yang ditampilkan."}
          </p>
        )}
      </section>

      <PesanError
        pesan={errors.claims}
        ulang={refreshData}
      />

      <section className="panel block">
        <h2>Status Klaim ({daftarKlaim.length})</h2>

        {daftarKlaim.length ? (
          daftarKlaim.map((item) => (
            <div
              className="list-row"
              key={item.id}
            >
              <div>
                <strong>
                  {item.item_name ||
                    item.namaBarang ||
                    barang.find(
                      (b) => b.id === item.barangId
                    )?.nama ||
                    `Barang #${item.item_id || item.id}`}
                </strong>

                <p>
                  {formatWaktu(item.tanggal)}
                </p>
              </div>

              <span
                className="status inline"
                style={warnaKlaim[item.status] || {}}
              >
                {item.status}
              </span>
            </div>
          ))
        ) : (
          <p className="muted">
            {errors.claims
              ? "Daftar klaim gagal dimuat."
              : "Belum ada klaim."}
          </p>
        )}
      </section>

      <button
        className="btn btn-outline"
        onClick={() => pergi("beranda")}
      >
        Kembali ke Beranda
      </button>
    </div>
  );
}

// ========================================
// HALAMAN INFORMASI
// ========================================

function HalamanInformasi({
  halaman,
  pengguna,
  pergi,
}) {
  const profil = halaman === "profil-saya";
  const bantuan = halaman === "bantuan-klaim";

  return (
    <div className="container page">
      <Judul
        label={
          profil
            ? "AKUN"
            : bantuan
              ? "PANDUAN"
              : "INFORMASI"
        }
        title={
          profil
            ? "Profil Saya"
            : bantuan
              ? "Cara Klaim Barang"
              : "Kebijakan Privasi"
        }
        description="Informasi layanan FindIt."
      />

      <section className="panel block">
        {profil ? (
          <>
            <h2>{pengguna?.nama || "-"}</h2>

            <p>
              Email: {pengguna?.email || "-"}
            </p>

            <p>
              NIM/NIP:{" "}
              {pengguna?.nomorInduk || "Belum diisi"}
            </p>

            <p>
              Role:{" "}
              {pengguna?.role === "admin"
                ? "Administrator"
                : "Pengguna"}
            </p>
          </>
        ) : bantuan ? (
          <>
            <h2>Proses Klaim Barang</h2>

            <p>1. Cari barang yang sesuai.</p>
            <p>2. Buka detail dan ajukan klaim.</p>
            <p>3. Isi bukti kepemilikan.</p>
            <p>4. Tunggu verifikasi admin.</p>
            <p>5. Ikuti petunjuk pengambilan barang.</p>
          </>
        ) : (
          <p>
            FindIt membantu pengguna melaporkan dan
            menemukan barang di lingkungan kampus.
            Jangan membagikan password, data pribadi,
            atau bukti kepemilikan kepada pihak yang
            tidak berwenang.
          </p>
        )}

        <button
          className="btn btn-primary"
          onClick={() => pergi("beranda")}
        >
          Kembali ke Beranda
        </button>
      </section>
    </div>
  );
}

// ========================================
// APLIKASI UTAMA
// ========================================

export default function App() {
  const [pengguna, setPengguna] = useState(bacaSesi);

  const [cekSesi, setCekSesi] = useState(
    Boolean(pengguna)
  );

  const [rute, setRute] = useState(
    () =>
      window.location.hash.replace(/^#\/?/, "") ||
      "beranda"
  );

  const [dataPenggunaApi, setDataPenggunaApi] =
    useState(() => dataKosong());

  const [revisiData, setRevisiData] = useState(0);
  const [kataCari, setKataCari] = useState("");
  const [menuBuka, setMenuBuka] = useState(false);

  const tokenAktif = pengguna?.token;
  const roleAktif = pengguna?.role;
  const userId = pengguna?.id;

  const tokenRef = useRef(tokenAktif);
  const tujuanLogin = useRef(null);

  tokenRef.current = tokenAktif;

  // ======================================
  // VALIDASI SESI LOGIN
  // ======================================

  useEffect(() => {
    let aktif = true;

    const controller = new AbortController();
    const sesi = bacaSesi();

    async function validasiSesi() {
      try {
        if (!sesi?.token) {
          if (aktif) {
            setPengguna(null);
          }

          return;
        }

        const user = await requestApi(
          "/auth/me",
          sesi.token,
          {
            signal: controller.signal,
          }
        );

        if (
          !user ||
          !["admin", "user"].includes(user.role)
        ) {
          throw new Error("Sesi tidak valid.");
        }

        if (aktif) {
          setPengguna(
            normalisasiUser(user, sesi.token)
          );
        }

      } catch (error) {
        if (
          aktif &&
          error.name !== "AbortError"
        ) {
          setPengguna(null);

          try {
            sessionStorage.removeItem(SESSION_KEY);
          } catch {
            // Penyimpanan browser tidak tersedia.
          }
        }

      } finally {
        if (aktif) {
          setCekSesi(false);
        }
      }
    }

    validasiSesi();

    return () => {
      aktif = false;
      controller.abort();
    };
  }, []);

  // ======================================
  // SIMPAN SESI
  // ======================================

  useEffect(() => {
    try {
      if (pengguna?.token) {
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify(pengguna)
        );
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      console.warn("Gagal menyimpan sesi.");
    }
  }, [pengguna]);

  // ======================================
  // SINKRONISASI NAVIGASI
  // ======================================

  useEffect(() => {
    function sinkron() {
      setRute(
        window.location.hash.replace(/^#\/?/, "") ||
        "beranda"
      );

      setMenuBuka(false);
      window.scrollTo(0, 0);
    }

    window.addEventListener(
      "hashchange",
      sinkron
    );

    return () =>
      window.removeEventListener(
        "hashchange",
        sinkron
      );
  }, []);

  // ======================================
  // AMBIL DATA DARI API
  // ======================================

  useEffect(() => {
    if (!tokenAktif || cekSesi) {
      return;
    }

    let aktif = true;

    const controller = new AbortController();

    const get = async (path) =>
      requireRows(
        await requestApi(
          path,
          tokenAktif,
          {
            signal: controller.signal,
          }
        )
      );

    async function ambilBarang() {
      if (roleAktif === "admin") {
        return get("/admin/items");
      }

      const semuaBarang = [];

      for (let page = 1; page <= 100; page++) {
        const rows = await get(
          `/items?limit=100&page=${page}`
        );

        semuaBarang.push(...rows);

        if (rows.length < 100) {
          return semuaBarang;
        }
      }

      throw new Error(
        "Jumlah barang melebihi batas pemuatan."
      );
    }

    async function muatData() {
      setDataPenggunaApi((prev) => ({
        ...dataKosong(tokenAktif),

        ...(prev.token === tokenAktif
          ? prev
          : {}),

        errors: {},
        loading: true,
      }));

      const isAdmin = roleAktif === "admin";

      const permintaan = [
        [
          "items",
          ambilBarang(),
        ],

        [
          "reports",
          get(
            isAdmin
              ? "/admin/reports"
              : "/reports/my"
          ),
        ],

        [
          "claims",
          get(
            isAdmin
              ? "/admin/claims"
              : "/claims/my"
          ),
        ],

        [
          "recommendations",
          isAdmin
            ? Promise.resolve([])
            : get("/recommendations/my"),
        ],
      ];

      const hasil = await Promise.allSettled(
        permintaan.map((item) => item[1])
      );

      if (
        !aktif ||
        tokenRef.current !== tokenAktif
      ) {
        return;
      }

      const sesiBerakhir = hasil.some(
        (item) =>
          item.status === "rejected" &&
          item.reason?.status === 401
      );

      if (sesiBerakhir) {
        keluar();
        return;
      }

      const next = dataKosong(tokenAktif);

      hasil.forEach((item, i) => {
        const key = permintaan[i][0];

        if (item.status === "fulfilled") {
          let rows = item.value;

          if (
            !isAdmin &&
            [
              "reports",
              "claims",
              "recommendations",
            ].includes(key)
          ) {
            rows = rows.filter(
              (row) =>
                (
                  row.user_id != null &&
                  String(row.user_id) === String(userId)
                ) ||
                (
                  key === "recommendations" &&
                  row.user_id == null
                )
            );
          }

          if (key === "items") {
            next.items = rows.map(
              (row) => mapItem(row, pengguna)
            );

          } else if (key === "reports") {
            next.reports = rows.map(
              (row) => mapReport(row, pengguna)
            );

          } else if (key === "claims") {
            next.claims = rows.map(
              (row) => mapClaim(row, pengguna)
            );

          } else {
            next.recommendations = rows;
          }

        } else {
          next.errors[key] =
            item.reason?.message ||
            "Data belum dapat dimuat.";
        }
      });

      if (!isAdmin) {
        const reportIds = new Set(
          next.reports
            .filter(
              (item) =>
                item.milikSaya &&
                laporanAktif(item)
            )
            .map((item) => String(item.apiId))
        );

        next.recommendations =
          next.recommendations.filter(
            (item) =>
              reportIds.has(
                String(item.report_id)
              )
          );
      }

      next.loading = false;

      setDataPenggunaApi(next);
    }

    muatData();

    return () => {
      aktif = false;
      controller.abort();
    };
  }, [
    tokenAktif,
    roleAktif,
    userId,
    cekSesi,
    revisiData,
  ]);

  // ======================================
  // DATA SESUAI AKUN AKTIF
  // ======================================

  const cocokToken =
    Boolean(tokenAktif) &&
    dataPenggunaApi.token === tokenAktif;

  const data = cocokToken
    ? dataPenggunaApi
    : dataKosong();

  const barangApi = data.items.filter(
    (item) => item.status === "Ditemukan"
  );

  const barang = [
    ...data.items,
    ...data.reports,
  ];

  const klaim = data.claims;
  const rekomendasi = data.recommendations;

  const loading =
    Boolean(tokenAktif) &&
    (!cocokToken || data.loading);

  const errors = data.errors;

  function refreshData() {
    setDataPenggunaApi((prev) => ({
      ...prev,
      loading: true,
    }));

    setRevisiData((prev) => prev + 1);
  }

  // ======================================
  // NAVIGASI
  // ======================================

  function pergi(tujuan) {
    let route = tujuan;

    if (tujuan === "beranda") {
      if (pengguna?.role === "user") {
        route = "beranda-pengguna";
      } else if (pengguna?.role === "admin") {
        route = "admin";
      }
    }

    window.location.hash = route;

    setRute(route);
    setMenuBuka(false);

    window.scrollTo(0, 0);
  }

  function cari(teks = "") {
    setKataCari(teks);
    pergi("cari");
  }

  // ======================================
  // LOGIN
  // ======================================

  async function masuk(email, password) {
    const result = await requestApi(
      "/auth/login",
      null,
      {
        method: "POST",

        body: {
          email: email.trim().toLowerCase(),
          password,
        },
      }
    );

    const user = result?.user;

    if (
      !result?.token ||
      !user ||
      !["admin", "user"].includes(user.role)
    ) {
      throw new Error(
        "Respons autentikasi tidak valid."
      );
    }

    tokenRef.current = result.token;

    setDataPenggunaApi(dataKosong());

    setPengguna(
      normalisasiUser(
        user,
        result.token
      )
    );

    const tujuan = tujuanLogin.current;

    tujuanLogin.current = null;

    if (user.role === "admin") {
      pergi("admin");
    } else {
      pergi(
        tujuan &&
        !ADMIN_ROUTES.includes(
          tujuan.split("/")[0]
        )
          ? tujuan
          : "beranda-pengguna"
      );
    }
  }

  // ======================================
  // REGISTER
  // ======================================

  async function registrasi(
    nama,
    email,
    nomorInduk,
    password,
    confirmPassword
  ) {
    await requestApi(
      "/auth/register",
      null,
      {
        method: "POST",

        body: {
          name: nama.trim(),

          email: email
            .trim()
            .toLowerCase(),

          nim_nip: nomorInduk.trim(),

          password,
          confirmPassword,
        },
      }
    );

    return true;
  }

  // ======================================
  // LOGOUT
  // ======================================

  function keluar() {
    tokenRef.current = null;
    tujuanLogin.current = null;

    setPengguna(null);
    setDataPenggunaApi(dataKosong());
    setKataCari("");
    setMenuBuka(false);
    setCekSesi(false);

    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      console.warn("Gagal menghapus sesi.");
    }

    window.location.hash = "beranda";
    setRute("beranda");

    window.scrollTo(0, 0);
  }

  // ======================================
  // SIMPAN LAPORAN USER
  // ======================================

  async function simpanLaporan(input) {
    const token = pengguna?.token;

    if (!token) {
      throw new Error(
        "Silakan login terlebih dahulu."
      );
    }

    if (
      !input ||
      !["HILANG", "DITEMUKAN"].includes(input.tipe)
    ) {
      throw new Error("Jenis laporan tidak valid.");
    }

    const tipe = input.tipe;

    const body = payloadLaporan(
      input,
      tipe
    );

    const result = await requestApi(
      tipe === "HILANG"
        ? "/reports"
        : "/items",

      token,

      {
        method: "POST",
        body,
      }
    );

    if (!result?.id) {
      throw new Error(
        "Laporan belum dapat dikonfirmasi. Periksa daftar laporan sebelum mencoba lagi."
      );
    }

    if (tokenRef.current !== token) {
      return result;
    }

    refreshData();

    if (tipe === "HILANG") {
      pergi(`rekomendasi/report-${result.id}`);
    } else {
      pergi("laporan-saya");
    }

    return result;
  }

  // ======================================
  // INPUT BARANG TEMUAN ADMIN
  // ======================================

  async function simpanTemuanAdmin(input) {
    if (
      pengguna?.role !== "admin" ||
      !pengguna.token
    ) {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    const token = pengguna.token;

    const body = payloadLaporan(
      input,
      "DITEMUKAN"
    );

    const result = await requestApi(
      "/items",

      token,

      {
        method: "POST",
        body,
      }
    );

    if (!result?.id) {
      throw new Error(
        "Penyimpanan belum dapat dikonfirmasi. Periksa daftar barang sebelum mencoba lagi."
      );
    }

    if (tokenRef.current === token) {
      refreshData();
    }

    return result;
  }

  // ======================================
  // PENGAJUAN KLAIM USER
  // ======================================

  async function kirimKlaim(barangId, bukti) {
    if (
      pengguna?.role !== "user" ||
      !pengguna.token
    ) {
      throw new Error(
        "Klaim hanya dapat diajukan pengguna."
      );
    }

    const target = barangApi.find(
      (item) => item.id === barangId
    );

    if (
      !target ||
      milikPengguna(target, pengguna) ||
      target.pelapor === pengguna.email
    ) {
      throw new Error(
        "Barang tidak tersedia untuk diklaim."
      );
    }

    const duplikat = klaim.some(
      (item) =>
        item.barangId === barangId &&
        item.status === "Menunggu" &&
        milikPengguna(item, pengguna)
    );

    if (duplikat) {
      throw new Error(
        "Klaim barang ini masih menunggu verifikasi."
      );
    }

    const description =
      String(bukti || "").trim();

    if (description.length < 15) {
      throw new Error(
        "Bukti kepemilikan minimal 15 karakter."
      );
    }

    const token = pengguna.token;

    await requestApi(
      "/claims",

      token,

      {
        method: "POST",

        body: {
          item_id: target.apiId,
          description,
        },
      }
    );

    if (tokenRef.current === token) {
      refreshData();
      pergi("laporan-saya");
    }

    return true;
  }

  // ======================================
  // VERIFIKASI KLAIM ADMIN
  // ======================================

  async function verifikasiKlaim(
    id,
    disetujui
  ) {
    if (
      pengguna?.role !== "admin" ||
      !pengguna.token
    ) {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (
      !/^\d+$/.test(String(id)) ||
      Number(id) < 1 ||
      Number(id) > 2147483647
    ) {
      throw new Error("ID klaim tidak valid.");
    }

    if (typeof disetujui !== "boolean") {
      throw new Error(
        "Keputusan klaim tidak valid."
      );
    }

    const tindakan = disetujui
      ? "approve"
      : "reject";

    const token = pengguna.token;

    await requestApi(
      `/admin/claims/${id}/${tindakan}`,

      token,

      {
        method: "PATCH",
      }
    );

    if (tokenRef.current === token) {
      refreshData();
    }

    return true;
  }

  // ======================================
  // VERIFIKASI LAPORAN ADMIN
  // ======================================

  async function verifikasiLaporan(
    laporanId,
    disetujui
  ) {
    if (
      pengguna?.role !== "admin" ||
      !pengguna.token
    ) {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (typeof disetujui !== "boolean") {
      throw new Error(
        "Keputusan verifikasi tidak valid."
      );
    }

    const rawId =
      typeof laporanId === "object" &&
      laporanId !== null
        ? laporanId.id ?? laporanId.apiId
        : laporanId;

    const target = barang.find(
      (item) =>
        item.tipe === "HILANG" &&
        (
          String(item.id) === String(rawId) ||
          String(item.apiId) === String(rawId)
        )
    );

    if (!target) {
      throw new Error(
        "Laporan kehilangan tidak ditemukan."
      );
    }

    if (
      target.verification_status !== "pending" ||
      !laporanAktif(target)
    ) {
      throw new Error(
        "Laporan sudah diproses atau tidak dapat diverifikasi."
      );
    }

    const token = pengguna.token;

    const result = await verifyReport(
      target.apiId,
      disetujui,
      token
    );

    if (tokenRef.current === token) {
      setDataPenggunaApi((prev) => {
        if (prev.token !== token) {
          return prev;
        }

        return {
          ...prev,

          reports: prev.reports.map((item) => {
            if (item.id !== target.id) {
              return item;
            }

            return mapReport(
              gabungkanHasil(item, result),
              pengguna
            );
          }),

          recommendations: disetujui
            ? prev.recommendations
            : prev.recommendations.filter(
                (item) =>
                  String(item.report_id) !==
                  String(target.apiId)
              ),
        };
      });

      refreshData();
    }

    return true;
  }

  // ======================================
  // KELOLA DATA BARANG ADMIN
  // EDIT, SELESAI, HAPUS, ARSIP
  // ======================================

  async function kelolaBarangAdmin(
    id,
    perubahan = {}
  ) {
    if (
      pengguna?.role !== "admin" ||
      !pengguna.token
    ) {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    const target = barang.find(
      (item) => String(item.id) === String(id)
    );

    if (
      !target ||
      !/^\d+$/.test(String(target.apiId))
    ) {
      throw new Error(
        "Data barang atau laporan tidak ditemukan."
      );
    }

    const token = pengguna.token;
    const apiId = target.apiId;

    const hilang = target.tipe === "HILANG";

    let result;

    switch (perubahan.action) {
      // ==================================
      // EDIT
      // ==================================

      case "edit": {
        if (
          !perubahan.fields ||
          typeof perubahan.fields !== "object"
        ) {
          throw new Error(
            "Data perubahan tidak valid."
          );
        }

        if (
          hilang &&
          (
            target.verification_status !== "pending" ||
            !laporanAktif(target)
          )
        ) {
          throw new Error(
            "Hanya laporan aktif yang belum diverifikasi dapat diedit."
          );
        }

        if (
          !hilang &&
          target.status !== "Ditemukan"
        ) {
          throw new Error(
            "Barang ini tidak dapat diedit."
          );
        }

        const body = payloadLaporan(
          perubahan.fields,
          target.tipe
        );

        result = await requestApi(
          hilang
            ? `/admin/reports/${apiId}`
            : `/items/${apiId}`,

          token,

          {
            method: "PUT",
            body,
          }
        );

        break;
      }

      // ==================================
      // SELESAI LAPORAN
      // ==================================

      case "close": {
        if (!hilang) {
          throw new Error(
            "Barang temuan diselesaikan melalui verifikasi klaim."
          );
        }

        if (
          target.verification_status !== "approved" ||
          !laporanAktif(target)
        ) {
          throw new Error(
            "Hanya laporan aktif yang telah disetujui dapat diselesaikan."
          );
        }

        result = await requestApi(
          `/admin/reports/${apiId}/close`,

          token,

          {
            method: "PATCH",
          }
        );

        break;
      }

      // ==================================
      // HAPUS LAPORAN
      // ==================================

      case "delete": {
        if (!hilang) {
          throw new Error(
            "Barang temuan harus diarsipkan."
          );
        }

        const bolehHapus =
          (
            laporanAktif(target) &&
            target.verification_status === "pending"
          ) ||
          (
            target.status === "Ditolak" &&
            target.verification_status === "rejected"
          );

        if (!bolehHapus) {
          throw new Error(
            "Laporan yang telah disetujui atau selesai harus dipertahankan."
          );
        }

        result = await requestApi(
          `/admin/reports/${apiId}`,

          token,

          {
            method: "DELETE",
          }
        );

        break;
      }

      // ==================================
      // ARSIPKAN BARANG TEMUAN
      // ==================================

      case "archive": {
        if (hilang) {
          throw new Error(
            "Gunakan tindakan laporan kehilangan."
          );
        }

        if (target.status !== "Ditemukan") {
          throw new Error(
            "Barang ini tidak dapat diarsipkan."
          );
        }

        const memilikiKlaim = klaim.some(
          (item) =>
            String(item.barangId) ===
              String(target.id) ||
            (
              item.item_id != null &&
              String(item.item_id) ===
                String(apiId)
            )
        );

        if (memilikiKlaim) {
          throw new Error(
            "Barang memiliki riwayat klaim dan tidak dapat diarsipkan."
          );
        }

        result = await requestApi(
          `/admin/items/${apiId}/archive`,

          token,

          {
            method: "PATCH",
          }
        );

        break;
      }

      default:
        throw new Error(
          "Tindakan tidak dikenali."
        );
    }

    // ====================================
    // VALIDASI RESPONS PENYIMPANAN
    // ====================================

    if (
      String(result?.id) !== String(apiId)
    ) {
      if (tokenRef.current === token) {
        refreshData();
      }

      throw new Error(
        "Perubahan belum dapat dikonfirmasi. Periksa kembali data sebelum mencoba lagi."
      );
    }

    // ====================================
    // PERBARUI DATA PADA WEBSITE
    // ====================================

    if (tokenRef.current === token) {
      setDataPenggunaApi((prev) => {
        if (prev.token !== token) {
          return prev;
        }

        const key = hilang
          ? "reports"
          : "items";

        let rows;

        if (perubahan.action === "delete") {
          rows = prev[key].filter(
            (row) => row.id !== target.id
          );

        } else {
          rows = prev[key].map((row) => {
            if (row.id !== target.id) {
              return row;
            }

            const updatedData = gabungkanHasil(
              row,
              result
            );

            return hilang
              ? mapReport(updatedData, pengguna)
              : mapItem(updatedData, pengguna);
          });
        }

        let recommendations =
          prev.recommendations;

        if (
          hilang &&
          ["close", "delete"].includes(
            perubahan.action
          )
        ) {
          recommendations =
            recommendations.filter(
              (item) =>
                String(item.report_id) !==
                String(apiId)
            );
        }

        if (
          !hilang &&
          perubahan.action === "archive"
        ) {
          recommendations =
            recommendations.filter(
              (item) =>
                String(item.item_id) !==
                String(apiId)
            );
        }

        return {
          ...prev,
          [key]: rows,
          recommendations,
        };
      });

      refreshData();
    }

    return true;
  }

  // ======================================
  // KOMPATIBILITAS CALLBACK HAPUS
  // ======================================

  async function hapusBarang(id) {
    const target = barang.find(
      (item) => String(item.id) === String(id)
    );

    if (!target) {
      throw new Error(
        "Data tidak ditemukan."
      );
    }

    return kelolaBarangAdmin(id, {
      action:
        target.tipe === "HILANG"
          ? "delete"
          : "archive",
    });
  }

  // ======================================
  // NAVIGASI ANTAR KOMPONEN
  // ======================================

  function navigasiPengguna(tujuan, input) {
    const route = String(tujuan || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-");

    const rawId =
      typeof input === "object" &&
      input !== null
        ? input.id
        : input;

    const item =
      barang.find(
        (b) => b.id === String(rawId)
      ) ||
      barang.find(
        (b) => b.id === `item-${rawId}`
      );

    if (
      /^(detail|klaim|rekomendasi|proses-analisis)\/[\w-]+$/.test(
        route
      )
    ) {
      return pergi(route);
    }

    if (ADMIN_ROUTES.includes(route)) {
      if (pengguna?.role !== "admin") {
        return pergi("beranda");
      }

      return pergi(route);
    }

    if (
      [
        "beranda",
        "dashboard",
        "beranda-pengguna",
      ].includes(route)
    ) {
      return pergi("beranda");
    }

    if (
      ["cari", "cari-barang"].includes(route)
    ) {
      return cari(
        typeof input === "string"
          ? input
          : input?.keyword || ""
      );
    }

    if (
      [
        "detail",
        "detail-barang",
        "klaim",
        "klaim-barang",
        "rekomendasi",
        "detail-laporan",
      ].includes(route)
    ) {
      if (!item) {
        return pergi("cari");
      }

      const namaRoute = route.startsWith("detail")
        ? "detail"
        : route.startsWith("klaim")
          ? "klaim"
          : "rekomendasi";

      return pergi(
        `${namaRoute}/${item.id}`
      );
    }

    if (
      ["bantuan", "bantuan-klaim"].includes(route)
    ) {
      return pergi("bantuan-klaim");
    }

    if (
      ["logout", "keluar"].includes(route)
    ) {
      return keluar();
    }

    if (
      [
        "lapor-hilang",
        "lapor-ditemukan",
        "laporan-saya",
        "profil-saya",
        "privasi",
        "masuk",
        "daftar",
      ].includes(route)
    ) {
      return pergi(route);
    }

    return pergi("halaman-tidak-ditemukan");
  }

  // ======================================
  // HAK AKSES HALAMAN
  // ======================================

  const [ruteHalaman, id] = rute.split("/");

  const halamanDiminta =
    ruteHalaman === "dashboard"
      ? "beranda-pengguna"
      : ruteHalaman === "cari-barang"
        ? "cari"
        : ruteHalaman;

  const wajibLogin = [
    "beranda-pengguna",
    "cari",
    "detail",
    "lapor-hilang",
    "lapor-ditemukan",
    "proses-analisis",
    "rekomendasi",
    "klaim",
    "laporan-saya",
    "profil-saya",
    ...ADMIN_ROUTES,
  ];

  let halaman = halamanDiminta;

  if (
    !pengguna &&
    wajibLogin.includes(halamanDiminta)
  ) {
    halaman = "masuk";

  } else if (
    ADMIN_ROUTES.includes(halamanDiminta) &&
    pengguna?.role !== "admin"
  ) {
    halaman = "beranda-pengguna";
  }

  useEffect(() => {
    if (
      cekSesi ||
      halaman === halamanDiminta
    ) {
      return;
    }

    if (
      halaman === "masuk" &&
      wajibLogin.includes(halamanDiminta)
    ) {
      tujuanLogin.current = rute;
    }

    window.location.hash = halaman;
    setRute(halaman);

  }, [
    halaman,
    halamanDiminta,
    cekSesi,
    rute,
  ]);

  const detail = barang.find(
    (item) => item.id === id
  );

  const navigasi = [
    ["beranda", "Beranda"],
    ["cari", "Cari Barang"],
    ["lapor-hilang", "Lapor Hilang"],
    ["lapor-ditemukan", "Lapor Ditemukan"],
  ];

  // ======================================
  // LOADING SESI
  // ======================================

  if (cekSesi) {
    return (
      <Loading
        pesan="Memeriksa sesi pengguna..."
      />
    );
  }

  // ======================================
  // DASHBOARD ADMIN
  // ======================================

  if (
    pengguna?.role === "admin" &&
    (
      ADMIN_ROUTES.includes(halaman) ||
      halaman === "beranda-pengguna" ||
      halaman === "beranda"
    )
  ) {
    const pesanAdmin = Object.values(errors)
      .filter(Boolean)
      .join(" | ");

    return (
      <>
        {pesanAdmin && (
          <PesanError
            pesan={pesanAdmin}
            ulang={refreshData}
          />
        )}

        <AdminDashboard
          user={pengguna}
          pengguna={pengguna}
          barang={barang}
          klaim={klaim}
          loading={loading}

          onNavigate={navigasiPengguna}
          onLogout={keluar}

          onVerifyClaim={verifikasiKlaim}
          onVerifyReport={verifikasiLaporan}

          onSaveFoundItem={simpanTemuanAdmin}

          onUpdateItem={kelolaBarangAdmin}
          onDeleteItem={hapusBarang}

          onRefresh={refreshData}
        />
      </>
    );
  }

  // ======================================
  // CARI BARANG
  // ======================================

  if (halaman === "cari") {
    return (
      <CariBarang
        items={barangApi}
        loading={loading}
        error={errors.items || ""}
        keyword={kataCari}
        user={pengguna}
        onNavigate={navigasiPengguna}
        onLogout={keluar}
      />
    );
  }

  // ======================================
  // LAPOR BARANG HILANG
  // ======================================

  if (halaman === "lapor-hilang") {
    return (
      <LaporHilang
        user={pengguna}
        onNavigate={navigasiPengguna}
        onLogout={keluar}

        onSave={(input) =>
          simpanLaporan({
            ...input,
            tipe: "HILANG",
          })
        }
      />
    );
  }

  // ======================================
  // HASIL REKOMENDASI
  // ======================================

  if (
    ["proses-analisis", "rekomendasi"].includes(
      halaman
    )
  ) {
    if (loading) {
      return (
        <Loading
          pesan="Mencari barang yang sesuai..."
        />
      );
    }

    const pesan =
      errors.reports ||
      errors.recommendations ||
      errors.items;

    if (pesan) {
      return (
        <div className="container page">
          <PesanError
            pesan={pesan}
            ulang={refreshData}
          />
        </div>
      );
    }

    return (
      <Rekomendasi
        acuan={detail}
        rekomendasi={rekomendasi}
        barang={barangApi}
        pengguna={pengguna}
        pergi={pergi}
      />
    );
  }

  // ======================================
  // BERANDA PENGGUNA
  // ======================================

  if (
    pengguna?.role === "user" &&
    ["beranda", "beranda-pengguna"].includes(
      halaman
    )
  ) {
    return (
      <UserHome
        userName={
          pengguna.nama || "Mahasiswa"
        }
        userEmail={pengguna.email}
        items={barangApi}
        loading={loading}
        error={errors.items || ""}
        onNavigate={navigasiPengguna}
        onLogout={keluar}
      />
    );
  }

  // ======================================
  // LOADING DATA DETAIL
  // ======================================

  if (
    loading &&
    [
      "detail",
      "klaim",
      "laporan-saya",
    ].includes(halaman)
  ) {
    return (
      <Loading pesan="Memuat data..." />
    );
  }

  // ======================================
  // NAVBAR DAN HALAMAN UMUM
  // ======================================

  const auth = ["masuk", "daftar"].includes(
    halaman
  );

  const halamanValid = [
    "beranda",
    "lapor-ditemukan",
    "detail",
    "klaim",
    "masuk",
    "daftar",
    "laporan-saya",
    "profil-saya",
    "bantuan-klaim",
    "privasi",
  ];

  return (
    <>
      <header
        className={`site-header ${
          auth ? "auth-site-header" : ""
        }`}
      >
        <div className="container navbar">
          <button
            className="logo"
            onClick={() => pergi("beranda")}
          >
            <span className="logo-mark">
              <Icon name="search" />
            </span>

            <span>
              <strong>FindIt</strong>
              <small>SISTEM KAMPUS</small>
            </span>
          </button>

          <nav
            className={`navigation ${
              menuBuka ? "open" : ""
            }`}
            aria-label="Navigasi utama"
          >
            {navigasi.map(([route, nama]) => (
              <button
                key={route}

                className={
                  halaman === route
                    ? "active"
                    : ""
                }

                onClick={() => pergi(route)}
              >
                {nama}
              </button>
            ))}
          </nav>

          <div className="nav-right">
            {pengguna ? (
              <>
                <button
                  onClick={() =>
                    pergi("beranda")
                  }
                >
                  {pengguna.role === "admin"
                    ? "Admin"
                    : "Beranda Pengguna"}
                </button>

                {pengguna.role === "user" && (
                  <button
                    onClick={() =>
                      pergi("laporan-saya")
                    }
                  >
                    Laporan Saya
                  </button>
                )}

                <button
                  onClick={() =>
                    pergi("profil-saya")
                  }
                >
                  Profil
                </button>

                <button
                  className="btn btn-primary btn-small"
                  onClick={keluar}
                >
                  Keluar
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() =>
                    pergi("masuk")
                  }
                >
                  Masuk
                </button>

                <button
                  className="btn btn-primary btn-small"
                  onClick={() =>
                    pergi("daftar")
                  }
                >
                  Daftar
                </button>
              </>
            )}
          </div>

          <button
            className="menu-toggle"
            aria-label="Buka menu"
            aria-expanded={menuBuka}
            onClick={() =>
              setMenuBuka(!menuBuka)
            }
          >
            <Icon name="menu" />
          </button>
        </div>
      </header>

      <main>
        {halaman === "beranda" && (
          <Beranda
            barang={barangApi}
            pengguna={pengguna}
            pergi={pergi}
            cari={cari}
          />
        )}

        {halaman === "lapor-ditemukan" && (
          <FormLaporan
            pengguna={pengguna}
            simpan={simpanLaporan}
            pergi={pergi}
          />
        )}

        {halaman === "detail" && (
          <>
            <PesanError
              pesan={
                id?.startsWith("report-")
                  ? errors.reports
                  : errors.items
              }
              ulang={refreshData}
            />

            <DetailBarang
              barang={detail}
              pengguna={pengguna}
              pergi={pergi}
            />
          </>
        )}

        {halaman === "klaim" && (
          <HalamanKlaim
            barang={detail}
            pengguna={pengguna}
            kirim={kirimKlaim}
            pergi={pergi}
          />
        )}

        {auth && (
          <AuthPage
            daftar={halaman === "daftar"}
            masuk={masuk}
            registrasi={registrasi}
            pergi={pergi}
          />
        )}

        {halaman === "laporan-saya" && (
          <LaporanSaya
            pengguna={pengguna}
            barang={barang}
            klaim={klaim}
            pergi={pergi}
            errors={errors}
            refreshData={refreshData}
          />
        )}

        {[
          "profil-saya",
          "bantuan-klaim",
          "privasi",
        ].includes(halaman) && (
          <HalamanInformasi
            halaman={halaman}
            pengguna={pengguna}
            pergi={pergi}
          />
        )}

        {!halamanValid.includes(halaman) && (
          <div className="container page">
            <h2>Halaman tidak ditemukan.</h2>

            <button
              className="btn btn-primary"
              onClick={() =>
                pergi("beranda")
              }
            >
              Kembali ke Beranda
            </button>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container">
          <span>
            <strong>FindIt</strong> © 2026
          </span>

          <span>
            Lost & Found Kampus
          </span>
        </div>
      </footer>
    </>
  );
}
