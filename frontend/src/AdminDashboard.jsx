
import DataPengguna from "./DataPengguna.jsx";
import DataBarang from "./DataBarang.jsx";
import InputBarangTemuan from "./InputBarangTemuan.jsx";
import VerifikasiLaporan from "./VerifikasiLaporan.jsx";

import { useMemo, useRef, useState } from "react";
import "./AdminDashboard.css";

// ==========================================
// MENU ADMIN
// ==========================================

const MENU = [
  {
    id: "dashboard",
    icon: "grid_view",
    label: "Dashboard",
  },
  {
    id: "verifikasi",
    icon: "verified",
    label: "Verifikasi Laporan",
  },
  {
    id: "input",
    icon: "add_circle",
    label: "Input Barang Temuan",
  },
  {
    id: "barang",
    icon: "inventory_2",
    label: "Data Barang",
  },
  {
    id: "pengguna",
    icon: "group",
    label: "Data Pengguna",
  },
];

// ==========================================
// KOMPONEN DAN FUNGSI BANTU
// ==========================================

function Icon({ name, className = "" }) {
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

function formatTanggal(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function formatId(item) {
  if (item.kodeLaporan) {
    return item.kodeLaporan;
  }

  const date = new Date(
    item.tanggalLaporan ||
      item.created_at ||
      item.waktu ||
      0
  );

  const periode = Number.isNaN(date.getTime())
    ? "000000"
    : `${date.getFullYear()}${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

  const kode = String(
    item.apiId ?? item.id ?? "0000"
  )
    .replace(/[^a-zA-Z0-9]/g, "")
    .padStart(4, "0")
    .toUpperCase();

  return `#LPR-${periode}-${kode}`;
}

function namaPelapor(item) {
  return (
    item.namaPelapor ||
    item.user_name ||
    item.reporter_name ||
    item.pelapor?.split("@")[0] ||
    "Pengguna"
  );
}

function perluVerifikasi(item) {
  if (!item || item.tipe !== "HILANG") {
    return false;
  }

  if (
    item.verification_status === "approved" ||
    item.verification_status === "rejected" ||
    item.statusVerifikasi === "Terverifikasi" ||
    item.statusVerifikasi === "Ditolak" ||
    item.status === "Ditolak" ||
    item.status === "Dikembalikan" ||
    item.status === "Dibatalkan" ||
    item.status === "Ditutup"
  ) {
    return false;
  }

  return (
    item.verification_status === "pending" ||
    item.statusVerifikasi === "Menunggu Verifikasi" ||
    item.status === "Menunggu Verifikasi" ||
    (
      item.status === "Hilang" &&
      !item.statusVerifikasi
    )
  );
}

function statusLaporan(item) {
  if (item.verification_status === "approved") {
    return "Terverifikasi";
  }

  if (item.verification_status === "rejected") {
    return "Ditolak";
  }

  if (perluVerifikasi(item)) {
    return "Menunggu Verifikasi";
  }

  return (
    item.statusVerifikasi ||
    item.status ||
    "-"
  );
}

// ==========================================
// FOTO BARANG
// ==========================================

function FotoBarang({ item }) {
  const [fotoGagal, setFotoGagal] = useState("");

  const kategori = String(
    item.kategori || ""
  ).toLowerCase();

  let icon = "inventory_2";

  if (kategori.includes("elektronik")) {
    icon = "headphones";
  } else if (kategori.includes("dompet")) {
    icon = "wallet";
  } else if (kategori.includes("kunci")) {
    icon = "key";
  } else if (kategori.includes("tas")) {
    icon = "backpack";
  } else if (kategori.includes("minum")) {
    icon = "water_bottle";
  } else if (kategori.includes("aksesori")) {
    icon = "eyeglasses";
  } else if (kategori.includes("dokumen")) {
    icon = "description";
  } else if (kategori.includes("pakaian")) {
    icon = "checkroom";
  }

  return (
    <div className="ad-item-photo">
      {item.gambar && fotoGagal !== item.gambar ? (
        <img
          src={item.gambar}
          alt={item.nama || "Foto barang"}
          loading="lazy"
          onError={() => setFotoGagal(item.gambar)}
        />
      ) : (
        <Icon name={icon} />
      )}
    </div>
  );
}

// ==========================================
// KARTU STATISTIK
// ==========================================

function StatCard({
  title,
  value,
  description,
  icon,
  color,
}) {
  return (
    <article className={`ad-stat-card ad-${color}`}>
      <span className="ad-stat-label">
        {title}
      </span>

      <div className="ad-stat-middle">
        <strong>{value}</strong>

        <div className="ad-stat-icon">
          <Icon name={icon} />
        </div>
      </div>

      <span className="ad-stat-description">
        {description}
      </span>
    </article>
  );
}

// ==========================================
// GRAFIK LAPORAN MINGGUAN
// ==========================================

function WeeklyChart({ barang }) {
  const hari = [
    "Sen",
    "Sel",
    "Rab",
    "Kam",
    "Jum",
    "Sab",
    "Min",
  ];

  const data = useMemo(() => {
    const hilang = Array(7).fill(0);
    const ditemukan = Array(7).fill(0);

    const mulai = new Date();

    mulai.setHours(0, 0, 0, 0);

    const offset = (mulai.getDay() + 6) % 7;

    mulai.setDate(
      mulai.getDate() - offset
    );

    const akhir = new Date(mulai);

    akhir.setDate(
      akhir.getDate() + 7
    );

    barang.forEach((item) => {
      const tanggal = new Date(
        item.tanggalLaporan ||
          item.created_at ||
          item.waktu ||
          ""
      );

      if (
        Number.isNaN(tanggal.getTime()) ||
        tanggal < mulai ||
        tanggal >= akhir
      ) {
        return;
      }

      const index =
        (tanggal.getDay() + 6) % 7;

      if (item.tipe === "HILANG") {
        hilang[index] += 1;
      }

      if (item.tipe === "DITEMUKAN") {
        ditemukan[index] += 1;
      }
    });

    return {
      hilang,
      ditemukan,
    };
  }, [barang]);

  const max = Math.max(
    1,
    ...data.hilang,
    ...data.ditemukan
  );

  const titik = (values) =>
    values.map((value, index) => ({
      x: 50 + index * 100,
      y: 190 - (value / max) * 155,
      value,
    }));

  const titikHilang = titik(data.hilang);

  const titikTemuan = titik(data.ditemukan);

  const garisHilang = titikHilang
    .map((p) => `${p.x},${p.y}`)
    .join(" ");

  const garisTemuan = titikTemuan
    .map((p) => `${p.x},${p.y}`)
    .join(" ");

  return (
    <section className="ad-panel ad-chart-panel">
      <div className="ad-panel-heading">
        <div>
          <h2>Laporan Masuk per Minggu</h2>

          <p>
            Statistik tren mingguan barang
            hilang dan barang ditemukan.
          </p>
        </div>

        <div className="ad-chart-legend">
          <span>
            <i className="ad-dot ad-dot-red" />
            Barang Hilang
          </span>

          <span>
            <i className="ad-dot ad-dot-blue" />
            Barang Ditemukan
          </span>
        </div>
      </div>

      <div className="ad-chart">
        <svg
          viewBox="0 0 700 210"
          preserveAspectRatio="none"
          role="img"
          aria-label="Grafik laporan minggu ini"
        >
          <defs>
            <linearGradient
              id="ad-gradient-red"
              x1="0"
              x2="0"
              y1="0"
              y2="1"
            >
              <stop
                offset="0%"
                stopColor="#ba1a1a"
                stopOpacity="0.15"
              />

              <stop
                offset="100%"
                stopColor="#ba1a1a"
                stopOpacity="0"
              />
            </linearGradient>

            <linearGradient
              id="ad-gradient-blue"
              x1="0"
              x2="0"
              y1="0"
              y2="1"
            >
              <stop
                offset="0%"
                stopColor="#2f64b0"
                stopOpacity="0.15"
              />

              <stop
                offset="100%"
                stopColor="#2f64b0"
                stopOpacity="0"
              />
            </linearGradient>
          </defs>

          {[30, 85, 140, 190].map((y) => (
            <line
              key={y}
              x1="0"
              x2="700"
              y1={y}
              y2={y}
              stroke="#e6e9ef"
              strokeDasharray="4 4"
            />
          ))}

          <polygon
            points={`${garisHilang} 650,190 50,190`}
            fill="url(#ad-gradient-red)"
          />

          <polygon
            points={`${garisTemuan} 650,190 50,190`}
            fill="url(#ad-gradient-blue)"
          />

          <polyline
            points={garisHilang}
            fill="none"
            stroke="#ba1a1a"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <polyline
            points={garisTemuan}
            fill="none"
            stroke="#2f64b0"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {titikHilang.map((p, i) => (
            <circle
              key={`hilang-${i}`}
              cx={p.x}
              cy={p.y}
              r="4"
              fill="#ba1a1a"
              stroke="white"
              strokeWidth="2"
            >
              <title>
                {hari[i]}: {p.value} laporan hilang
              </title>
            </circle>
          ))}

          {titikTemuan.map((p, i) => (
            <circle
              key={`temuan-${i}`}
              cx={p.x}
              cy={p.y}
              r="4"
              fill="#2f64b0"
              stroke="white"
              strokeWidth="2"
            >
              <title>
                {hari[i]}: {p.value} laporan temuan
              </title>
            </circle>
          ))}
        </svg>

        <div className="ad-chart-days">
          {hari.map((item) => (
            <span key={item}>
              {item}
            </span>
          ))}
        </div>
      </div>

      {!data.hilang.some(Boolean) &&
        !data.ditemukan.some(Boolean) && (
          <p className="ad-chart-empty">
            Belum ada laporan masuk minggu ini.
          </p>
        )}
    </section>
  );
}

// ==========================================
// TABEL LAPORAN
// ==========================================

function ReportTable({
  items,
  onReview,
  isVerification = false,
}) {
  return (
    <div className="ad-table-scroll">
      <table className="ad-table">
        <thead>
          <tr>
            <th>Foto</th>
            <th>Nama Barang</th>
            <th>Pelapor</th>
            <th>Tipe</th>
            <th>Tanggal</th>
            <th>Status</th>

            <th className="ad-align-right">
              Aksi
            </th>
          </tr>
        </thead>

        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={7}>
                <div className="ad-empty">
                  <Icon
                    name={
                      isVerification
                        ? "task_alt"
                        : "inventory_2"
                    }
                  />

                  <h3>
                    {isVerification
                      ? "Tidak ada laporan yang perlu diverifikasi"
                      : "Belum ada data barang"}
                  </h3>

                  <p>
                    Data laporan akan muncul
                    di halaman ini.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id}>
                <td>
                  <FotoBarang item={item} />
                </td>

                <td>
                  <div className="ad-item-name">
                    {item.nama}
                  </div>

                  <span className="ad-report-id">
                    {formatId(item)}
                  </span>
                </td>

                <td>
                  <div className="ad-reporter">
                    {namaPelapor(item)}
                  </div>

                  <small className="ad-muted">
                    {item.lokasi || "-"}
                  </small>
                </td>

                <td>
                  <span
                    className={`ad-type ${
                      item.tipe === "HILANG"
                        ? "ad-type-lost"
                        : "ad-type-found"
                    }`}
                  >
                    {item.tipe === "HILANG"
                      ? "Hilang"
                      : "Ditemukan"}
                  </span>
                </td>

                <td className="ad-date">
                  {formatTanggal(
                    item.tanggalLaporan ||
                      item.created_at ||
                      item.waktu
                  )}
                </td>

                <td>
                  <span className="ad-status">
                    <i />

                    {statusLaporan(item)}
                  </span>
                </td>

                <td className="ad-align-right">
                  <button
                    type="button"
                    className="ad-review-button"
                    onClick={() => onReview(item)}
                  >
                    {perluVerifikasi(item)
                      ? "Tinjau"
                      : "Detail"}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// ==========================================
// MODAL TINJAU LAPORAN
// ==========================================

function ReviewModal({
  item,
  onClose,
  onVerify,
  onDetail,
}) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const processing = useRef(false);

  if (!item) return null;

  function handleClose() {
    if (!processing.current) {
      onClose();
    }
  }

  async function handleVerify(approved) {
    if (processing.current) return;

    setError("");

    if (!perluVerifikasi(item)) {
      setError(
        "Laporan sudah diproses atau tidak dapat diverifikasi."
      );

      return;
    }

    if (typeof onVerify !== "function") {
      setError(
        "Fungsi verifikasi laporan belum tersedia."
      );

      return;
    }

    processing.current = true;
    setLoading(true);

    try {
      const result = await onVerify(
        item.id,
        approved
      );

      if (result === false) {
        throw new Error(
          "Verifikasi laporan gagal."
        );
      }

      onClose();

    } catch (err) {
      setError(
        err.message ||
          "Verifikasi laporan gagal."
      );

    } finally {
      processing.current = false;
      setLoading(false);
    }
  }

  return (
    <div
      className="ad-modal-overlay"
      onClick={handleClose}
    >
      <section
        className="ad-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Tinjau laporan"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ad-modal-heading">
          <div>
            <h2>Tinjau Laporan</h2>

            <p>{formatId(item)}</p>
          </div>

          <button
            type="button"
            className="ad-close-button"
            onClick={handleClose}
            disabled={loading}
            aria-label="Tutup"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="ad-modal-item">
          <FotoBarang item={item} />

          <div>
            <h3>{item.nama}</h3>

            <p>{item.kategori || "-"}</p>

            <span className="ad-status">
              {statusLaporan(item)}
            </span>
          </div>
        </div>

        <div className="ad-modal-details">
          {[
            [
              "Nama Pelapor",
              namaPelapor(item),
            ],
            [
              "Email",
              item.pelapor || "-",
            ],
            [
              "Jenis Laporan",
              item.tipe,
            ],
            [
              "Warna",
              item.warna || "-",
            ],
            [
              "Merek",
              item.merek || "-",
            ],
            [
              "Lokasi",
              item.lokasi || "-",
            ],
            [
              "Tanggal",
              formatTanggal(
                item.waktu ||
                  item.tanggalLaporan
              ),
            ],
            [
              "Rentang Waktu",
              item.rentangWaktu ||
                item.time_range ||
                "-",
            ],
            [
              "Ciri Khusus",
              item.ciri || "-",
            ],
            [
              "Status",
              statusLaporan(item),
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>

              <strong>{value}</strong>
            </div>
          ))}
        </div>

        {error && (
          <p
            className="ad-error-message"
            role="alert"
          >
            {error}
          </p>
        )}

        <div className="ad-modal-actions">
          <button
            type="button"
            className="ad-outline-button"
            disabled={loading}
            onClick={() => onDetail(item)}
          >
            Lihat Detail
          </button>

          {perluVerifikasi(item) && (
            <>
              <button
                type="button"
                className="ad-danger-button"
                disabled={loading}
                onClick={() =>
                  handleVerify(false)
                }
              >
                <Icon name="close" />
                Tolak Laporan
              </button>

              <button
                type="button"
                className="ad-primary-button"
                disabled={loading}
                onClick={() =>
                  handleVerify(true)
                }
              >
                <Icon name="check_circle" />

                {loading
                  ? "Memproses..."
                  : "Setujui Laporan"}
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

// ==========================================
// DAFTAR PENGAJUAN KLAIM
// ==========================================

function ClaimList({
  barang,
  klaim,
  onVerifyClaim,
}) {
  const [processingId, setProcessingId] =
    useState(null);

  const [error, setError] = useState("");

  const processing = useRef(false);

  const pending = klaim.filter(
    (item) => item.status === "Menunggu"
  );

  async function handleClaim(
    claim,
    approved
  ) {
    if (processing.current) return;

    setError("");

    if (typeof onVerifyClaim !== "function") {
      setError(
        "Fungsi verifikasi klaim belum tersedia."
      );

      return;
    }

    const konfirmasi = window.confirm(
      approved
        ? "Yakin ingin menyetujui klaim ini?"
        : "Yakin ingin menolak klaim ini?"
    );

    if (!konfirmasi) return;

    processing.current = true;

    setProcessingId(claim.id);

    try {
      const result = await onVerifyClaim(
        claim.id,
        approved
      );

      if (result === false) {
        throw new Error(
          "Verifikasi klaim gagal."
        );
      }

    } catch (err) {
      setError(
        err.message ||
          "Gagal memproses klaim."
      );

    } finally {
      processing.current = false;

      setProcessingId(null);
    }
  }

  return (
    <section
      className="ad-panel"
      style={{ marginTop: 24 }}
    >
      <div className="ad-panel-heading">
        <div>
          <h2>
            Pengajuan Klaim ({pending.length})
          </h2>

          <p>
            Periksa bukti kepemilikan
            sebelum menyetujui klaim.
          </p>
        </div>
      </div>

      {error && (
        <p
          className="ad-error-message"
          role="alert"
        >
          {error}
        </p>
      )}

      {pending.length === 0 ? (
        <div className="ad-empty">
          <Icon name="task_alt" />

          <h3>
            Belum ada klaim menunggu
          </h3>

          <p>
            Pengajuan klaim akan muncul di sini.
          </p>
        </div>
      ) : (
        pending.map((claim) => {
          const item = barang.find(
            (b) =>
              String(b.id) ===
              String(claim.barangId)
          );

          const sedangDiproses =
            processingId === claim.id;

          return (
            <div
              className="ad-claim-row"
              key={claim.id}
            >
              <div>
                <h3>
                  {item?.nama ||
                    claim.item_name ||
                    "Barang"}
                </h3>

                <p>
                  Pengaju: {claim.email || "-"}
                </p>

                <p>
                  Bukti: {claim.bukti || "-"}
                </p>

                <small>
                  {formatTanggal(claim.tanggal)}
                </small>
              </div>

              <div className="ad-claim-actions">
                <button
                  type="button"
                  className="ad-danger-button"
                  disabled={processingId !== null}
                  onClick={() =>
                    handleClaim(
                      claim,
                      false
                    )
                  }
                >
                  Tolak
                </button>

                <button
                  type="button"
                  className="ad-primary-button"
                  disabled={processingId !== null}
                  onClick={() =>
                    handleClaim(
                      claim,
                      true
                    )
                  }
                >
                  {sedangDiproses
                    ? "Memproses..."
                    : "Setujui"}
                </button>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}

// ==========================================
// KOMPONEN UTAMA ADMIN DASHBOARD
// ==========================================

export default function AdminDashboard({
  user = null,
  pengguna = null,

  barang = [],
  klaim = [],

  loading = false,

  onNavigate = () => {},
  onLogout = () => {},

  onVerifyReport,
  onVerifyClaim,

  onUpdateItem,
  onDeleteItem,

  onSaveFound,
  onSaveFoundItem,

  onRefresh,
}) {
  const admin = user || pengguna;

  const [activeMenu, setActiveMenu] =
    useState("dashboard");

  const [selected, setSelected] =
    useState(null);

  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const saving = useRef(false);
  const verifying = useRef(false);

  // ========================================
  // NORMALISASI DATA
  // ========================================

  const daftarBarang = useMemo(
    () =>
      Array.isArray(barang)
        ? barang
        : [],
    [barang]
  );

  const daftarKlaim = useMemo(
    () =>
      Array.isArray(klaim)
        ? klaim
        : [],
    [klaim]
  );

  // ========================================
  // STATISTIK LAPORAN
  // ========================================

  const laporanPending = useMemo(
    () =>
      daftarBarang
        .filter(perluVerifikasi)
        .sort(
          (a, b) =>
            new Date(
              b.tanggalLaporan ||
                b.created_at ||
                b.waktu ||
                0
            ) -
            new Date(
              a.tanggalLaporan ||
                a.created_at ||
                a.waktu ||
                0
            )
        ),
    [daftarBarang]
  );

  const klaimPending = daftarKlaim.filter(
    (item) =>
      item.status === "Menunggu"
  );

  const totalTemuan = daftarBarang.filter(
    (item) =>
      item.tipe === "DITEMUKAN" &&
      item.status === "Ditemukan"
  ).length;

  const totalKembali = daftarBarang.filter(
    (item) =>
      item.tipe === "DITEMUKAN" &&
      item.status === "Dikembalikan"
  ).length;

  // ========================================
  // NAVIGASI MENU
  // ========================================

  function pindahMenu(menu) {
    setSidebarOpen(false);

    setSelected(null);

    setError("");

    setSuccess("");

    setActiveMenu(menu);
  }

  function lihatDetail(item) {
    setSelected(null);

    onNavigate(
      `detail/${item.id}`
    );
  }

  // ========================================
  // VERIFIKASI LAPORAN
  // ========================================

  async function handleVerifyReport(
    laporanId,
    approved
  ) {
    if (admin?.role !== "admin") {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (verifying.current) {
      throw new Error(
        "Verifikasi sedang diproses."
      );
    }

    if (typeof approved !== "boolean") {
      throw new Error(
        "Keputusan verifikasi tidak valid."
      );
    }

    if (
      typeof onVerifyReport !== "function"
    ) {
      throw new Error(
        "Fungsi verifikasi laporan belum tersedia."
      );
    }

    const id =
      typeof laporanId === "object" &&
      laporanId !== null
        ? laporanId.id ?? laporanId.apiId
        : laporanId;

    const target = daftarBarang.find(
      (item) =>
        item.tipe === "HILANG" &&
        (
          String(item.id) === String(id) ||
          String(item.apiId) === String(id)
        )
    );

    if (!target) {
      throw new Error(
        "Laporan kehilangan tidak ditemukan."
      );
    }

    if (!perluVerifikasi(target)) {
      throw new Error(
        "Laporan sudah diverifikasi."
      );
    }

    verifying.current = true;

    setError("");
    setSuccess("");

    try {
      const result = await onVerifyReport(
        target.id,
        approved
      );

      if (result === false) {
        throw new Error(
          "Verifikasi laporan gagal."
        );
      }

      setSuccess(
        approved
          ? "Laporan berhasil disetujui."
          : "Laporan berhasil ditolak."
      );

      return true;

    } catch (err) {
      setError(
        err.message ||
          "Verifikasi laporan gagal."
      );

      throw err;

    } finally {
      verifying.current = false;
    }
  }

  // ========================================
  // SIMPAN BARANG TEMUAN
  // ========================================

  async function handleSaveFound(input) {
    if (admin?.role !== "admin") {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (saving.current) {
      throw new Error(
        "Data sedang disimpan."
      );
    }

    // Mendukung nama prop App.jsx terbaru
    // serta kompatibilitas dengan versi lama.

    const saveFunction =
      onSaveFoundItem || onSaveFound;

    if (
      typeof saveFunction !== "function"
    ) {
      throw new Error(
        "Fungsi penyimpanan barang belum tersedia."
      );
    }

    if (
      !input ||
      typeof input !== "object"
    ) {
      throw new Error(
        "Data barang tidak valid."
      );
    }

    saving.current = true;

    setError("");
    setSuccess("");

    try {
      const result = await saveFunction({
        ...input,

        tipe: "DITEMUKAN",
      });

      if (
        result === false ||
        result == null
      ) {
        throw new Error(
          "Barang gagal disimpan."
        );
      }

      setSuccess(
        "Barang temuan berhasil disimpan."
      );

      return result;

    } catch (err) {
      setError(
        err.message ||
          "Gagal menyimpan barang temuan."
      );

      throw err;

    } finally {
      saving.current = false;
    }
  }

  // ========================================
  // UPDATE BARANG
  // ========================================

  async function handleUpdateItem(
    ...args
  ) {
    if (admin?.role !== "admin") {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (
      typeof onUpdateItem !== "function"
    ) {
      throw new Error(
        "Fungsi edit barang belum dihubungkan dengan API."
      );
    }

    setError("");
    setSuccess("");

    try {
      const result = await onUpdateItem(
        ...args
      );

      if (result === false) {
        return false;
      }

      setSuccess(
        "Data barang berhasil diperbarui."
      );

      return result;

    } catch (err) {
      setError(
        err.message ||
          "Gagal memperbarui barang."
      );

      throw err;
    }
  }

  // ========================================
  // HAPUS / ARSIPKAN BARANG
  // ========================================

  async function handleDeleteItem(
    itemOrId
  ) {
    if (admin?.role !== "admin") {
      throw new Error(
        "Akses admin diperlukan."
      );
    }

    if (
      typeof onDeleteItem !== "function"
    ) {
      throw new Error(
        "Fungsi penghapusan barang belum tersedia."
      );
    }

    const id =
      typeof itemOrId === "object" &&
      itemOrId !== null
        ? itemOrId.id
        : itemOrId;

    const target = daftarBarang.find(
      (item) =>
        item.tipe === "DITEMUKAN" &&
        (
          String(item.id) === String(id) ||
          String(item.apiId) === String(id)
        )
    );

    if (!target) {
      throw new Error(
        "Barang temuan tidak ditemukan."
      );
    }

    setError("");
    setSuccess("");

    try {
      const result = await onDeleteItem(
        target.id
      );

      if (result === false) {
        return false;
      }

      setSuccess(
        "Barang berhasil diarsipkan."
      );

      return result;

    } catch (err) {
      setError(
        err.message ||
          "Gagal mengarsipkan barang."
      );

      throw err;
    }
  }

  // ========================================
  // REFRESH DATA
  // ========================================

  async function handleRefresh() {
    if (typeof onRefresh !== "function") {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await onRefresh();

    } catch (err) {
      setError(
        err.message ||
          "Gagal memuat ulang data."
      );
    }
  }

  // ========================================
  // JUDUL HALAMAN
  // ========================================

  const headings = {
    dashboard: {
      title: "Dashboard Admin",

      subtitle:
        "Ringkasan laporan dan barang temuan.",
    },

    verifikasi: {
      title: "Verifikasi Laporan",

      subtitle:
        "Tinjau laporan dan pengajuan klaim pengguna.",
    },

    input: {
      title: "Input Barang Temuan",

      subtitle:
        "Tambahkan barang yang ditemukan di lingkungan kampus.",
    },

    barang: {
      title: "Data Barang",

      subtitle:
        "Kelola seluruh laporan barang hilang dan ditemukan.",
    },

    pengguna: {
      title: "Data Pengguna",

      subtitle:
        "Daftar pengguna yang telah membuat laporan.",
    },
  };

  // ========================================
  // VALIDASI AKSES ADMIN
  // ========================================

  if (admin?.role !== "admin") {
    return (
      <div className="ad-access-denied">
        <Icon name="lock" />

        <h2>
          Akses Admin Diperlukan
        </h2>

        <p>
          Silakan masuk menggunakan akun admin.
        </p>

        <button
          className="ad-primary-button"
          onClick={() =>
            onNavigate("masuk")
          }
        >
          Masuk
        </button>
      </div>
    );
  }

  const selectedItem = selected
    ? daftarBarang.find(
        (item) =>
          item.id === selected.id
      )
    : null;

  // ========================================
  // TAMPILAN UTAMA
  // ========================================

  return (
    <div className="ad-shell">
      <style>{`
        body:has(.ad-shell) header.site-header,
        body:has(.ad-shell) header.findit-main-header,
        body:has(.ad-shell) footer.site-footer {
          display: none !important;
        }

        .ad-shell:has(.vl-page) .ad-header {
          display: none !important;
        }

        body:has(.ad-shell) {
          margin: 0 !important;
          padding: 0 !important;
        }

        .ad-success-message {
          padding: 14px 16px;
          margin-bottom: 18px;
          border-radius: 8px;
          color: #166534;
          background: #dcfce7;
          border: 1px solid #bbf7d0;
          font-size: 14px;
        }

        .ad-global-error {
          padding: 14px 16px;
          margin-bottom: 18px;
          border-radius: 8px;
          color: #b91c1c;
          background: #fef2f2;
          border: 1px solid #fecaca;
          font-size: 14px;
        }

        .ad-loading-message {
          padding: 12px 16px;
          margin-bottom: 18px;
          border-radius: 8px;
          background: #eff6ff;
          color: #1d4ed8;
          font-size: 14px;
        }

        .ad-refresh-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .ad-shell button:disabled {
          cursor: not-allowed;
          opacity: 0.65;
        }
      `}</style>

      {/* ==================================
          SIDEBAR
      ================================== */}

      {sidebarOpen && (
        <div
          className="ad-mobile-overlay"
          onClick={() =>
            setSidebarOpen(false)
          }
        />
      )}

      <aside
        className={`ad-sidebar ${
          sidebarOpen
            ? "ad-sidebar-open"
            : ""
        }`}
      >
        <div>
          <div className="ad-brand">
            <div className="ad-brand-icon">
              <Icon name="search" />
            </div>

            <strong>FindIt</strong>

            <span className="ad-admin-badge">
              ADMIN
            </span>
          </div>

          <nav className="ad-navigation">
            {MENU.map((menu) => (
              <button
                key={menu.id}
                type="button"

                className={`ad-menu-item ${
                  activeMenu === menu.id
                    ? "ad-menu-active"
                    : ""
                }`}

                onClick={() =>
                  pindahMenu(menu.id)
                }
              >
                <Icon name={menu.icon} />

                <span>{menu.label}</span>

                {menu.id === "verifikasi" && (
                  <small className="ad-menu-count">
                    {laporanPending.length +
                      klaimPending.length}
                  </small>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* PROFIL ADMIN */}

        <div className="ad-profile-card">
          <div className="ad-avatar">
            <Icon name="person" />
          </div>

          <div className="ad-profile-text">
            <strong>
              {admin?.nama ||
                admin?.name ||
                "Admin FindIt"}
            </strong>

            <span>
              Petugas Pengelola
            </span>
          </div>

          <button
            type="button"
            className="ad-logout-button"
            title="Keluar"
            aria-label="Keluar"
            onClick={onLogout}
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      {/* ==================================
          KONTEN UTAMA
      ================================== */}

      <main className="ad-main">
        <div className="ad-content">

          {/* HEADER */}

          <header className="ad-header">
            <div className="ad-header-title">
              <button
                type="button"
                className="ad-mobile-toggle"

                onClick={() =>
                  setSidebarOpen(true)
                }

                aria-label="Buka menu"
              >
                <Icon name="menu" />
              </button>

              <div>
                <h1>
                  {headings[activeMenu]?.title}
                </h1>

                <p>
                  {
                    headings[activeMenu]
                      ?.subtitle
                  }
                </p>
              </div>
            </div>

            <div className="ad-refresh-actions">
              {typeof onRefresh === "function" && (
                <button
                  type="button"
                  className="ad-outline-button"
                  disabled={loading}
                  onClick={handleRefresh}
                  title="Muat ulang data"
                >
                  <Icon name="refresh" />

                  {loading
                    ? "Memuat..."
                    : "Refresh"}
                </button>
              )}

              <button
                type="button"
                className="ad-primary-button"

                onClick={() =>
                  pindahMenu("input")
                }
              >
                <Icon name="add" />

                Input Barang Temuan
              </button>
            </div>
          </header>

          {/* PESAN ERROR */}

          {error && (
            <div
              className="ad-global-error"
              role="alert"
            >
              <Icon name="error" />

              {" "}

              {error}
            </div>
          )}

          {/* PESAN BERHASIL */}

          {success && (
            <div
              className="ad-success-message"
              role="status"
            >
              <Icon name="check_circle" />

              {" "}

              {success}
            </div>
          )}

          {/* LOADING DATA */}

          {loading && (
            <div
              className="ad-loading-message"
              role="status"
            >
              Memuat data dari database...
            </div>
          )}

          {/* ==================================
              DASHBOARD
          ================================== */}

          {activeMenu === "dashboard" && (
            <>
              <div className="ad-stats-grid">
                <StatCard
                  title="Total Laporan"
                  value={daftarBarang.length}
                  description="Seluruh laporan masuk"
                  icon="description"
                  color="neutral"
                />

                <StatCard
                  title="Menunggu Verifikasi"
                  value={laporanPending.length}
                  description="Perlu tinjauan petugas"
                  icon="pending_actions"
                  color="red"
                />

                <StatCard
                  title="Barang Ditemukan"
                  value={totalTemuan}
                  description="Tersimpan di pos keamanan"
                  icon="inventory_2"
                  color="blue"
                />

                <StatCard
                  title="Dikembalikan"
                  value={totalKembali}
                  description="Berhasil diambil pemilik"
                  icon="task_alt"
                  color="green"
                />
              </div>

              <WeeklyChart
                barang={daftarBarang}
              />

              <section className="ad-panel">
                <div className="ad-panel-heading">
                  <div>
                    <h2>
                      Perlu Diverifikasi
                    </h2>

                    <p>
                      Daftar laporan terbaru
                      yang menunggu verifikasi
                      petugas.
                    </p>
                  </div>

                  <button
                    className="ad-text-button"
                    type="button"

                    onClick={() =>
                      pindahMenu("verifikasi")
                    }
                  >
                    Lihat Semua
                  </button>
                </div>

                <ReportTable
                  items={laporanPending.slice(0, 5)}
                  onReview={setSelected}
                  isVerification
                />
              </section>
            </>
          )}

          {/* ==================================
              VERIFIKASI LAPORAN
          ================================== */}

          {activeMenu === "verifikasi" && (
            <>
              <VerifikasiLaporan
                barang={daftarBarang}

                onNavigate={onNavigate}

                onVerifyReport={
                  handleVerifyReport
                }

                onDashboard={() =>
                  pindahMenu("dashboard")
                }
              />

              <ClaimList
                barang={daftarBarang}
                klaim={daftarKlaim}
                onVerifyClaim={onVerifyClaim}
              />
            </>
          )}

          {/* ==================================
              INPUT BARANG TEMUAN
          ================================== */}

          {activeMenu === "input" && (
            <InputBarangTemuan
              user={admin}

              onSave={handleSaveFound}

              onDashboard={() =>
                pindahMenu("dashboard")
              }

              onDataBarang={() =>
                pindahMenu("barang")
              }
            />
          )}

          {/* ==================================
              DATA BARANG
          ================================== */}

          {activeMenu === "barang" && (
            <DataBarang
              barang={daftarBarang}

              klaim={daftarKlaim}

              onInputBarang={() =>
                pindahMenu("input")
              }

              onDetail={(item) =>
                onNavigate(
                  `detail/${item.id}`
                )
              }

              onUpdateItem={
                handleUpdateItem
              }

              onDeleteItem={
                handleDeleteItem
              }
            />
          )}

          {/* ==================================
              DATA PENGGUNA
          ================================== */}

          {activeMenu === "pengguna" && (
            <DataPengguna
              barang={daftarBarang}

              admin={admin}

              onDashboard={() =>
                pindahMenu("dashboard")
              }
            />
          )}
        </div>
      </main>

      {/* ==================================
          MODAL TINJAU LAPORAN
      ================================== */}

      {selectedItem && (
        <ReviewModal
          key={selectedItem.id}

          item={selectedItem}

          onClose={() =>
            setSelected(null)
          }

          onVerify={
            handleVerifyReport
          }

          onDetail={lihatDetail}
        />
      )}
    </div>
  );
}
