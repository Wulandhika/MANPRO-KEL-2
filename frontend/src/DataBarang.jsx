
import { useMemo, useRef, useState } from "react";

// ==========================================
// STYLE
// ==========================================

const buttonStyle = {
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  borderRadius: 7,
  padding: "8px 10px",
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: "normal",
  boxSizing: "border-box",
};

const inputStyle = {
  padding: "10px 12px",
  border: "1px solid #dbe2ea",
  borderRadius: 8,
  background: "#ffffff",
  minWidth: 0,
  maxWidth: "100%",
  boxSizing: "border-box",
  fontSize: 13,
};

const primaryButton = {
  ...buttonStyle,
  background: "#3064ae",
  borderColor: "#3064ae",
  color: "#ffffff",
};

// ==========================================
// STATUS BARANG
// ==========================================

function labelStatus(item) {
  if (
    ["Ditutup", "Selesai"].includes(item.status)
  ) {
    return "Selesai";
  }

  if (
    [
      "Dikembalikan",
      "Ditolak",
      "Dibatalkan",
      "Diarsipkan",
    ].includes(item.status)
  ) {
    return item.status;
  }

  if (
    item.tipe === "HILANG" &&
    item.verification_status === "rejected"
  ) {
    return "Ditolak";
  }

  if (
    item.tipe === "HILANG" &&
    item.verification_status === "pending"
  ) {
    return "Menunggu Verifikasi";
  }

  return item.status || "-";
}

// ==========================================
// FORMAT TANGGAL
// ==========================================

function tanggal(item) {
  const raw =
    item.tanggalLaporan ||
    item.waktu ||
    item.tanggal;

  if (!raw) return "-";

  const date = new Date(raw);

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

// ==========================================
// VALIDASI TINDAKAN ADMIN
// ==========================================

function activeReport(item) {
  return (
    item.tipe === "HILANG" &&
    [
      "Hilang",
      "Ada Rekomendasi",
      "Menunggu Verifikasi",
    ].includes(item.status)
  );
}

function canEdit(item) {
  if (item.tipe === "DITEMUKAN") {
    return item.status === "Ditemukan";
  }

  return (
    activeReport(item) &&
    item.verification_status === "pending"
  );
}

function canClose(item) {
  return (
    activeReport(item) &&
    item.verification_status === "approved"
  );
}

function canDelete(item, claims) {
  if (item.tipe === "HILANG") {
    return (
      (
        activeReport(item) &&
        item.verification_status === "pending"
      ) ||
      (
        item.status === "Ditolak" &&
        item.verification_status === "rejected"
      )
    );
  }

  if (item.tipe !== "DITEMUKAN") {
    return false;
  }

  const memilikiKlaim = claims.some(
    (claim) =>
      String(claim.barangId) === String(item.id) ||
      (
        claim.item_id != null &&
        item.apiId != null &&
        String(claim.item_id) === String(item.apiId)
      )
  );

  return (
    item.status === "Ditemukan" &&
    !memilikiKlaim
  );
}

// ==========================================
// NAMA PELAPOR
// ==========================================

function namaPelapor(item) {
  return (
    item.namaPenemu ||
    item.namaPelapor ||
    item.finder_name ||
    item.user_name ||
    item.reporter_name ||
    (
      typeof item.pelapor === "string"
        ? item.pelapor.split("@")[0]
        : item.pelapor?.nama
    ) ||
    "-"
  );
}

// ==========================================
// WARNA STATUS
// ==========================================

function statusStyle(status) {
  const colors = {
    Hilang: {
      background: "#fee2e2",
      color: "#b91c1c",
    },

    Ditemukan: {
      background: "#dbeafe",
      color: "#1d4ed8",
    },

    "Menunggu Verifikasi": {
      background: "#fef3c7",
      color: "#92400e",
    },

    "Ada Rekomendasi": {
      background: "#dbeafe",
      color: "#1d4ed8",
    },

    Dikembalikan: {
      background: "#dcfce7",
      color: "#166534",
    },

    Selesai: {
      background: "#dcfce7",
      color: "#166534",
    },

    Ditolak: {
      background: "#fee2e2",
      color: "#b91c1c",
    },

    Diarsipkan: {
      background: "#e2e8f0",
      color: "#475569",
    },

    Dibatalkan: {
      background: "#e2e8f0",
      color: "#475569",
    },
  };

  return {
    display: "inline-block",
    padding: "6px 9px",
    borderRadius: 7,
    fontSize: 11,
    fontWeight: 600,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
    ...(
      colors[status] || {
        background: "#f1f5f9",
        color: "#475569",
      }
    ),
  };
}

// ==========================================
// FOTO BARANG
// ==========================================

function FotoBarang({ item }) {
  const [failedImage, setFailedImage] =
    useState(null);

  const foto =
    item.gambar ||
    item.foto ||
    item.image;

  if (!foto || failedImage === foto) {
    return (
      <div className="db-photo-placeholder">
        <span className="material-symbols-outlined">
          inventory_2
        </span>
      </div>
    );
  }

  return (
    <img
      className="db-photo"
      src={foto}
      alt={item.nama || "Foto barang"}
      loading="lazy"
      onError={() => setFailedImage(foto)}
    />
  );
}

// ==========================================
// KOMPONEN UTAMA
// ==========================================

export default function DataBarang({
  barang = [],
  klaim = [],
  onDetail,
  onUpdateItem,
  onInputBarang,
}) {
  const [search, setSearch] = useState("");
  const [jenis, setJenis] = useState("");
  const [kategori, setKategori] = useState("");
  const [status, setStatus] = useState("");

  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({});

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const lock = useRef(false);

  // ========================================
  // FILTER DATA
  // ========================================

  const kategoriList = [
    ...new Set(
      barang
        .map((item) => item.kategori)
        .filter(Boolean)
    ),
  ].sort();

  const filtered = useMemo(() => {
    return barang.filter((item) => {
      const teks = [
        item.nama,
        item.id,
        item.kodeLaporan,
        item.kategori,
        item.lokasi,
        item.namaPelapor,
        item.namaPenemu,
      ]
        .join(" ")
        .toLowerCase();

      if (
        search &&
        !teks.includes(
          search.trim().toLowerCase()
        )
      ) {
        return false;
      }

      if (jenis && item.tipe !== jenis) {
        return false;
      }

      if (
        kategori &&
        item.kategori !== kategori
      ) {
        return false;
      }

      if (status === "Disetujui") {
        return (
          item.tipe === "HILANG" &&
          activeReport(item) &&
          item.verification_status === "approved"
        );
      }

      if (
        status &&
        labelStatus(item) !== status
      ) {
        return false;
      }

      return true;
    });
  }, [
    barang,
    search,
    jenis,
    kategori,
    status,
  ]);

  // ========================================
  // PAGINATION
  // ========================================

  const pageSize = 10;

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / pageSize)
  );

  const currentPage = Math.min(
    page,
    totalPages
  );

  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // ========================================
  // MENJALANKAN OPERASI API
  // ========================================

  async function run(item, change, message) {
    if (lock.current) {
      return false;
    }

    lock.current = true;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      if (
        typeof onUpdateItem !== "function"
      ) {
        throw new Error(
          "Fungsi pengelolaan barang belum terhubung."
        );
      }

      const result = await onUpdateItem(
        item.id,
        change
      );

      if (result !== true) {
        throw new Error(
          "Perubahan belum berhasil disimpan."
        );
      }

      setSuccess(message);

      return true;

    } catch (err) {
      setError(
        err.message ||
          "Perubahan gagal disimpan."
      );

      return false;

    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  // ========================================
  // RESET FILTER
  // ========================================

  function resetFilter() {
    setSearch("");
    setJenis("");
    setKategori("");
    setStatus("");
    setPage(1);
  }

  // ========================================
  // MEMBUKA FORM EDIT
  // ========================================

  function mulaiEdit(item) {
    if (!canEdit(item) || busy) {
      return;
    }

    const waktu = String(
      item.waktu || ""
    );

    setEditItem(item);

    setForm({
      nama: item.nama || "",
      kategori: item.kategori || "",
      warna: item.warna || "",
      merek: item.merek || "",
      lokasi: item.lokasi || "",
      tempat: item.tempat || "",
      ciri: item.ciri || "",

      tanggal: waktu.slice(0, 10),

      jam: String(
        item.found_time ||
          item.jamDitemukan ||
          waktu.slice(11, 16)
      ).slice(0, 5),

      rentangWaktu:
        item.rentangWaktu ||
        item.time_range ||
        "",

      fotoFile: null,
    });

    setError("");
    setSuccess("");
  }

  // ========================================
  // MENGUBAH ISI FORM
  // ========================================

  function ubahForm(key, value) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  // ========================================
  // MEMILIH FOTO BARU
  // ========================================

  function pilihFoto(event) {
    const file =
      event.target.files?.[0];

    if (!file) {
      ubahForm("fotoFile", null);
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (
      !allowedTypes.includes(file.type)
    ) {
      setError(
        "Gunakan foto berformat JPG, PNG, atau WebP."
      );

      event.target.value = "";

      ubahForm("fotoFile", null);

      return;
    }

    if (
      file.size === 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      setError(
        "Ukuran foto maksimal 5 MB."
      );

      event.target.value = "";

      ubahForm("fotoFile", null);

      return;
    }

    setError("");

    ubahForm("fotoFile", file);
  }

  // ========================================
  // MENYIMPAN EDIT BARANG
  // ========================================

  async function simpanEdit(event) {
    event.preventDefault();

    if (
      !editItem ||
      !canEdit(editItem) ||
      busy
    ) {
      return;
    }

    const fields = {
      ...form,

      nama: String(form.nama || "").trim(),

      kategori: String(
        form.kategori || ""
      ).trim(),

      warna: String(
        form.warna || ""
      ).trim(),

      merek: String(
        form.merek || ""
      ).trim(),

      lokasi: String(
        form.lokasi || ""
      ).trim(),

      tempat: String(
        form.tempat || ""
      ).trim(),

      ciri: String(
        form.ciri || ""
      ).trim(),
    };

    if (
      !fields.nama ||
      !fields.kategori ||
      !fields.warna ||
      !fields.lokasi
    ) {
      setError(
        "Lengkapi seluruh data wajib."
      );

      return;
    }

    if (fields.ciri.length < 10) {
      setError(
        "Deskripsi minimal 10 karakter."
      );

      return;
    }

    if (!fields.tanggal) {
      setError("Tanggal wajib diisi.");
      return;
    }

    if (
      editItem.tipe === "DITEMUKAN" &&
      (!fields.tempat || !fields.jam)
    ) {
      setError(
        "Tempat penitipan dan jam penemuan wajib diisi."
      );

      return;
    }

    if (
      editItem.tipe === "HILANG" &&
      !String(
        fields.rentangWaktu || ""
      ).trim()
    ) {
      setError(
        "Rentang waktu kehilangan wajib diisi."
      );

      return;
    }

    const berhasil = await run(
      editItem,

      {
        action: "edit",
        fields,
      },

      "Perubahan berhasil disimpan."
    );

    if (berhasil) {
      setEditItem(null);
      setForm({});
    }
  }

  // ========================================
  // MENYELESAIKAN LAPORAN
  // ========================================

  async function selesai(item) {
    if (!canClose(item) || busy) {
      return;
    }

    const konfirmasi = window.confirm(
      `Tutup laporan "${item.nama}" sebagai selesai?\n\n` +
        "Pencarian rekomendasi akan dihentikan."
    );

    if (!konfirmasi) {
      return;
    }

    await run(
      item,

      {
        action: "close",
      },

      "Laporan berhasil diselesaikan."
    );
  }

  // ========================================
  // HAPUS ATAU ARSIPKAN
  // ========================================

  async function hapus(item) {
    if (
      !canDelete(item, klaim) ||
      busy
    ) {
      return;
    }

    const hilang =
      item.tipe === "HILANG";

    const konfirmasi = window.confirm(
      hilang
        ? `Hapus laporan "${item.nama}" secara permanen?`
        : `Arsipkan barang "${item.nama}" dari katalog?`
    );

    if (!konfirmasi) {
      return;
    }

    await run(
      item,

      {
        action: hilang
          ? "delete"
          : "archive",
      },

      hilang
        ? "Laporan berhasil dihapus."
        : "Barang berhasil diarsipkan."
    );
  }

  // ========================================
  // FIELD FORM EDIT
  // ========================================

  const editFields = [
    ["nama", "Nama Barang", true],
    ["kategori", "Kategori", true],
    ["warna", "Warna", true],
    ["merek", "Merek", false],
    ["lokasi", "Lokasi", true],

    ...(
      editItem?.tipe === "DITEMUKAN"
        ? [
            [
              "tempat",
              "Tempat Penitipan",
              true,
            ],
          ]
        : []
    ),

    ["tanggal", "Tanggal", true, "date"],

    ...(
      editItem?.tipe === "DITEMUKAN"
        ? [
            [
              "jam",
              "Jam Penemuan",
              true,
              "time",
            ],
          ]
        : [
            [
              "rentangWaktu",
              "Rentang Waktu",
              true,
            ],
          ]
    ),
  ];

  // ========================================
  // TAMPILAN HALAMAN
  // ========================================

  return (
    <section className="db-page">
      <style>{`
        .db-page {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        .db-page * {
          box-sizing: border-box;
        }

        .db-page .db-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 20px;
        }

        .db-page .db-panel {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          padding: clamp(12px, 2vw, 22px);
        }

        .db-page .db-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-bottom: 20px;
        }

        .db-page .db-filters select {
          flex: 1 1 140px;
          min-width: 0;
          max-width: 100%;
        }

        .db-page .db-table-wrap {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          container-type: inline-size;
        }

        .db-page .db-table {
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 13px;
        }

        .db-page .db-table th {
          background: #f1f4f8;
          text-align: left;
          font-weight: 600;
        }

        .db-page .db-table th,
        .db-page .db-table td {
          padding: 12px 8px !important;
          white-space: normal !important;
          overflow-wrap: anywhere;
          vertical-align: middle;
        }

        .db-page .db-table tbody tr {
          border-bottom: 1px solid #e2e8f0;
        }

        .db-page .db-table tbody tr:hover {
          background: #f8fafc;
        }

        .db-page .db-photo,
        .db-page .db-photo-placeholder {
          width: 44px;
          height: 44px;
          max-width: 100%;
          border-radius: 8px;
          object-fit: cover;
        }

        .db-page .db-photo-placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          background: #e8edf5;
          color: #64748b;
        }

        .db-page .db-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
          width: 100%;
          min-width: 0;
        }

        .db-page .db-actions button {
          flex: 1 1 64px;
          min-width: 0;
          max-width: 100%;
          white-space: normal !important;
          overflow-wrap: anywhere;
          padding: 8px 5px !important;
        }

        .db-page .db-muted {
          margin-top: 4px;
          font-size: 11px;
          color: #64748b;
          line-height: 1.5;
        }

        .db-page button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .db-page .db-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c;
          padding: 12px 16px;
          border-radius: 8px;
          margin-bottom: 16px;
        }

        .db-page .db-success {
          background: #dcfce7;
          border: 1px solid #bbf7d0;
          color: #166534;
          padding: 12px 16px;
          border-radius: 8px;
          margin-bottom: 16px;
        }

        .db-page .db-pagination {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 20px;
          font-size: 13px;
        }

        .db-page .db-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.55);
          display: grid;
          place-items: center;
          padding: 16px;
          z-index: 9999;
        }

        .db-page .db-modal {
          background: #ffffff;
          border-radius: 15px;
          padding: 24px;
          width: min(560px, 100%);
          max-height: 90vh;
          overflow-y: auto;
          box-sizing: border-box;
        }

        .db-page .db-edit-grid {
          display: grid;
          grid-template-columns:
            minmax(0, 1fr)
            minmax(0, 1fr);
          gap: 14px;
        }

        .db-page .db-field {
          display: block;
          font-size: 13px;
          font-weight: 600;
          min-width: 0;
        }

        .db-page .db-field input,
        .db-page .db-field textarea {
          display: block;
          width: 100%;
          margin-top: 6px;
          font-weight: 400;
        }

        .db-page .db-full {
          grid-column: 1 / -1;
        }

        @container (max-width: 740px) {
          .db-page .db-table,
          .db-page .db-table tbody {
            display: block;
            width: 100%;
          }

          .db-page .db-table thead,
          .db-page .db-table colgroup {
            display: none;
          }

          .db-page .db-table tr {
            display: grid;
            grid-template-columns:
              minmax(0, 1fr)
              minmax(0, 1fr);
            gap: 4px;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            margin-bottom: 12px;
            padding: 8px;
          }

          .db-page .db-table td {
            display: block;
            width: auto;
            min-width: 0;
          }

          .db-page .db-table td[data-label]::before {
            content: attr(data-label);
            display: block;
            color: #64748b;
            font-size: 11px;
            margin-bottom: 5px;
          }

          .db-page .db-table td:last-child {
            grid-column: 1 / -1;
          }

          .db-page .db-actions button {
            flex: 0 1 auto;
            padding: 8px 12px !important;
          }
        }

        @media (max-width: 500px) {
          .db-page .db-edit-grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .db-page .db-modal {
            padding: 18px;
          }
        }
      `}</style>

      {/* HEADER */}

      <div className="db-heading">
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 28,
            }}
          >
            Data Barang
          </h1>

          <p
            style={{
              margin: "7px 0 0",
              color: "#64748b",
            }}
          >
            Kelola seluruh laporan barang
            hilang dan ditemukan.
          </p>
        </div>

        <button
          type="button"
          onClick={onInputBarang}
          disabled={
            busy ||
            typeof onInputBarang !== "function"
          }
          style={{
            ...primaryButton,
            padding: "12px 18px",
          }}
        >
          + Input Barang Temuan
        </button>
      </div>

      {/* NOTIFIKASI */}

      {error && !editItem && (
        <div
          className="db-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="db-success"
          role="status"
        >
          ✓ {success}
        </div>
      )}

      {busy && (
        <p role="status">
          Menyimpan perubahan...
        </p>
      )}

      {/* PANEL DATA BARANG */}

      <div className="db-panel">
        <h2
          style={{
            marginTop: 0,
            marginBottom: 18,
            fontSize: 20,
          }}
        >
          Daftar Barang ({filtered.length})
        </h2>

        {/* FILTER */}

        <div className="db-filters">
          <input
            aria-label="Cari barang"
            placeholder="Cari barang atau ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            style={{
              ...inputStyle,
              flex: "1 1 220px",
            }}
          />

          <select
            aria-label="Jenis barang"
            value={jenis}
            onChange={(e) => {
              setJenis(e.target.value);
              setPage(1);
            }}
            style={inputStyle}
          >
            <option value="">
              Semua Jenis
            </option>

            <option value="HILANG">
              Hilang
            </option>

            <option value="DITEMUKAN">
              Ditemukan
            </option>
          </select>

          <select
            aria-label="Kategori barang"
            value={kategori}
            onChange={(e) => {
              setKategori(e.target.value);
              setPage(1);
            }}
            style={inputStyle}
          >
            <option value="">
              Semua Kategori
            </option>

            {kategoriList.map((item) => (
              <option
                key={item}
                value={item}
              >
                {item}
              </option>
            ))}
          </select>

          <select
            aria-label="Status barang"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            style={inputStyle}
          >
            <option value="">
              Semua Status
            </option>

            {[
              "Hilang",
              "Ditemukan",
              "Menunggu Verifikasi",
              "Disetujui",
              "Ada Rekomendasi",
              "Dikembalikan",
              "Selesai",
              "Ditolak",
              "Dibatalkan",
              "Diarsipkan",
            ].map((item) => (
              <option
                key={item}
                value={item}
              >
                {item}
              </option>
            ))}
          </select>

          <button
            type="button"
            style={buttonStyle}
            onClick={resetFilter}
          >
            Reset
          </button>
        </div>

        {/* TABEL */}

        <div className="db-table-wrap">
          <table className="db-table">
            <colgroup>
              <col style={{ width: "6%" }} />
              <col style={{ width: "16%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "17%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "18%" }} />
            </colgroup>

            <thead>
              <tr>
                <th>Foto</th>
                <th>Nama Barang & ID</th>
                <th>Jenis</th>
                <th>Kategori</th>
                <th>Pelapor / Penemu</th>
                <th>Tanggal</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {visible.map((item) => {
                const hilang =
                  item.tipe === "HILANG";

                const currentStatus =
                  labelStatus(item);

                return (
                  <tr key={item.id}>

                    {/* FOTO */}

                    <td data-label="Foto">
                      <FotoBarang item={item} />
                    </td>

                    {/* NAMA BARANG */}

                    <td data-label="Nama Barang">
                      <strong>
                        {item.nama || "-"}
                      </strong>

                      <div className="db-muted">
                        {item.kodeLaporan ||
                          item.id}
                      </div>
                    </td>

                    {/* JENIS */}

                    <td data-label="Jenis">
                      {hilang
                        ? "Hilang"
                        : "Ditemukan"}
                    </td>

                    {/* KATEGORI */}

                    <td data-label="Kategori">
                      {item.kategori || "-"}
                    </td>

                    {/* PELAPOR */}

                    <td data-label="Pelapor / Penemu">
                      <strong>
                        {namaPelapor(item)}
                      </strong>

                      <div className="db-muted">
                        {item.lokasi || "-"}
                      </div>
                    </td>

                    {/* TANGGAL */}

                    <td data-label="Tanggal">
                      {tanggal(item)}
                    </td>

                    {/* STATUS */}

                    <td data-label="Status">
                      <span
                        style={statusStyle(
                          currentStatus
                        )}
                      >
                        {currentStatus}
                      </span>

                      {hilang &&
                        activeReport(item) &&
                        item.verification_status ===
                          "approved" && (
                          <div
                            style={{
                              fontSize: 11,
                              marginTop: 5,
                              color: "#166534",
                              fontWeight: 600,
                            }}
                          >
                            ✓ Disetujui
                          </div>
                        )}
                    </td>

                    {/* AKSI */}

                    <td data-label="Aksi">
                      <div className="db-actions">

                        <button
                          type="button"
                          style={buttonStyle}
                          disabled={
                            busy ||
                            typeof onDetail !==
                              "function"
                          }
                          onClick={() =>
                            onDetail?.(item)
                          }
                        >
                          Detail
                        </button>

                        {canEdit(item) && (
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              color: "#3064ae",
                            }}
                            disabled={busy}
                            onClick={() =>
                              mulaiEdit(item)
                            }
                          >
                            Edit
                          </button>
                        )}

                        {canClose(item) && (
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              color: "#15803d",
                              borderColor: "#bbf7d0",
                              background: "#f0fdf4",
                            }}
                            disabled={busy}
                            onClick={() =>
                              selesai(item)
                            }
                          >
                            Selesai
                          </button>
                        )}

                        {canDelete(
                          item,
                          klaim
                        ) && (
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              color: "#dc2626",
                              background: "#fff",
                            }}
                            disabled={busy}
                            onClick={() =>
                              hapus(item)
                            }
                          >
                            {hilang
                              ? "Hapus"
                              : "Arsipkan"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* DATA KOSONG */}

              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    style={{
                      padding: 32,
                      textAlign: "center",
                      gridColumn: "1 / -1",
                    }}
                  >
                    <span
                      className="material-symbols-outlined"
                      style={{
                        fontSize: 40,
                        color: "#94a3b8",
                      }}
                    >
                      inventory_2
                    </span>

                    <p
                      style={{
                        color: "#64748b",
                        marginBottom: 0,
                      }}
                    >
                      Tidak ada barang yang
                      sesuai dengan pencarian.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        <div className="db-pagination">
          <span>
            Menampilkan {visible.length} dari{" "}
            {filtered.length} barang
          </span>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <button
              type="button"
              style={buttonStyle}
              disabled={
                currentPage <= 1 || busy
              }
              onClick={() =>
                setPage(currentPage - 1)
              }
            >
              Sebelumnya
            </button>

            <span
              style={{
                padding: 8,
              }}
            >
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              style={buttonStyle}
              disabled={
                currentPage >= totalPages ||
                busy
              }
              onClick={() =>
                setPage(currentPage + 1)
              }
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* ==================================
          MODAL EDIT BARANG
      ================================== */}

      {editItem && (
        <div
          className="db-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Barang"
        >
          <form
            className="db-modal"
            onSubmit={simpanEdit}
          >
            <h2
              style={{
                marginTop: 0,
                marginBottom: 6,
              }}
            >
              Edit Barang
            </h2>

            <p
              style={{
                color: "#64748b",
                fontSize: 13,
                marginBottom: 20,
              }}
            >
              Perbarui informasi{" "}
              {editItem.nama}.
            </p>

            {/* FOTO SAAT INI */}

            {editItem.gambar && (
              <div
                style={{
                  textAlign: "center",
                  marginBottom: 20,
                }}
              >
                <img
                  src={editItem.gambar}
                  alt="Foto barang saat ini"
                  style={{
                    width: 130,
                    height: 130,
                    maxWidth: "100%",
                    objectFit: "contain",
                    borderRadius: 10,
                    background: "#f1f5f9",
                  }}
                />
              </div>
            )}

            {/* FORM EDIT */}

            <div className="db-edit-grid">
              {editFields.map(
                ([
                  key,
                  label,
                  required,
                  type = "text",
                ]) => (
                  <label
                    key={key}
                    className={
                      key === "nama" ||
                      key === "lokasi" ||
                      key === "tempat"
                        ? "db-field db-full"
                        : "db-field"
                    }
                  >
                    {label}
                    {required ? " *" : ""}

                    <input
                      type={type}
                      required={required}
                      disabled={busy}
                      style={inputStyle}
                      value={form[key] || ""}
                      onChange={(e) =>
                        ubahForm(
                          key,
                          e.target.value
                        )
                      }
                    />
                  </label>
                )
              )}

              {/* DESKRIPSI */}

              <label className="db-field db-full">
                Deskripsi{" "}
                {editItem.tipe === "DITEMUKAN"
                  ? "Publik"
                  : "Barang"}{" "}
                *

                <textarea
                  required
                  minLength={10}
                  maxLength={
                    editItem.tipe === "DITEMUKAN"
                      ? 2000
                      : 5000
                  }
                  rows={4}
                  disabled={busy}
                  value={form.ciri || ""}
                  onChange={(e) =>
                    ubahForm(
                      "ciri",
                      e.target.value
                    )
                  }
                  style={inputStyle}
                />
              </label>

              {/* GANTI FOTO */}

              {editItem.tipe === "DITEMUKAN" && (
                <label className="db-field db-full">
                  Ganti Foto (Opsional)

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={pilihFoto}
                    style={inputStyle}
                  />

                  <small
                    style={{
                      display: "block",
                      marginTop: 8,
                      fontWeight: 400,
                      color: "#64748b",
                    }}
                  >
                    Format JPG, PNG, atau WebP.
                    Maksimal 5 MB. Foto lama tetap
                    tersimpan jika tidak memilih
                    foto baru.
                  </small>

                  {form.fotoFile && (
                    <div
                      style={{
                        color: "#166534",
                        fontSize: 12,
                        marginTop: 8,
                      }}
                    >
                      ✓ {form.fotoFile.name}
                    </div>
                  )}
                </label>
              )}
            </div>

            {/* ERROR FORM */}

            {error && (
              <div
                className="db-error"
                role="alert"
                style={{
                  marginTop: 16,
                }}
              >
                {error}
              </div>
            )}

            {/* TOMBOL FORM */}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: 10,
                marginTop: 24,
              }}
            >
              <button
                type="button"
                disabled={busy}
                style={{
                  ...buttonStyle,
                  padding: "10px 16px",
                }}
                onClick={() => {
                  setEditItem(null);
                  setForm({});
                  setError("");
                }}
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={busy}
                style={{
                  ...primaryButton,
                  padding: "10px 16px",
                }}
              >
                {busy
                  ? "Menyimpan..."
                  : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
