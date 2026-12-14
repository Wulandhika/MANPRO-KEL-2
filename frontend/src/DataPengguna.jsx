
import {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  getAdminUsers,
  updateUserRole,
  updateUserStatus
} from "./finditApi.js";

import "./DataPengguna.css";

// ==========================================
// KONSTANTA
// ==========================================

const PAGE_SIZE = 8;

// ==========================================
// KOMPONEN DAN FUNGSI BANTU
// ==========================================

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

function initials(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(x => x[0])
    .join("")
    .toUpperCase();
}

function tanggal(value) {
  if (!value) return "-";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return "-";
  }

  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }) + " WIB";
}

// ==========================================
// PEMBATASAN AKSES HALAMAN
// ==========================================

export default function DataPengguna({
  admin = null,
  onDashboard = () => {}
}) {
  if (
    !admin ||
    admin.role !== "admin" ||
    !admin.token
  ) {
    return (
      <section className="dp-page">
        <div className="dp-empty-state">
          <div className="dp-empty-icon">
            <Icon name="lock" />
          </div>

          <h2>Akses tidak tersedia</h2>

          <p>
            Halaman ini hanya dapat diakses oleh Admin.
            Silakan login kembali menggunakan akun Admin.
          </p>

          <button
            type="button"
            className="dp-empty-reset"
            onClick={onDashboard}
          >
            Kembali ke Dashboard
          </button>
        </div>
      </section>
    );
  }

  return (
    <DataPenggunaContent
      key={`${admin.id}-${admin.token}`}
      admin={admin}
      onDashboard={onDashboard}
    />
  );
}

// ==========================================
// KOMPONEN UTAMA DATA PENGGUNA
// ==========================================

function DataPenggunaContent({
  admin,
  onDashboard
}) {

  // ========================================
  // DATA PENGGUNA DARI BACKEND
  // ========================================

  const [users, setUsers] = useState([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [revision, setRevision] =
    useState(0);

  // ========================================
  // PENCARIAN DAN FILTER
  // ========================================

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  // ========================================
  // DETAIL DAN EDIT ROLE
  // ========================================

  const [detail, setDetail] =
    useState(null);

  const [editing, setEditing] =
    useState(null);

  const [editRole, setEditRole] =
    useState("user");

  const [editLoading, setEditLoading] =
    useState(false);

  const [editError, setEditError] =
    useState("");

  // ========================================
  // KONFIRMASI STATUS AKUN
  // ========================================

  const [confirmUser, setConfirmUser] =
    useState(null);

  const [confirmLoading, setConfirmLoading] =
    useState(false);

  const [confirmError, setConfirmError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const mutationLock = useRef(false);

  const token = admin.token;

  const currentAdminId = String(admin.id);

  const currentAdminEmail = String(
    admin.email || ""
  ).toLowerCase();

  const busy =
    editLoading ||
    confirmLoading;

  // ========================================
  // MEMERIKSA AKUN ADMIN SENDIRI
  // ========================================

  function isCurrentAdmin(user) {
    return (
      String(user.id) === currentAdminId ||
      String(user.email || "").toLowerCase() ===
        currentAdminEmail
    );
  }

  // ========================================
  // MENGAMBIL DATA DARI POSTGRESQL
  // ========================================

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function loadUsers() {
      setLoading(true);
      setError("");

      try {
        const result = await getAdminUsers(
          token,
          controller.signal
        );

        if (!active) return;

        setUsers(
          [...result].sort(
            (a, b) =>
              a.nama.localeCompare(
                b.nama,
                "id"
              )
          )
        );

      } catch (err) {
        if (
          !active ||
          err.name === "AbortError"
        ) {
          return;
        }

        setUsers([]);

        if (err.status === 401) {
          setError(
            "Sesi login telah berakhir. Silakan login kembali."
          );

        } else if (err.status === 403) {
          setError(
            "Kamu tidak memiliki akses untuk mengelola pengguna."
          );

        } else {
          setError(
            err.message ||
            "Data pengguna gagal dimuat."
          );
        }

      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadUsers();

    return () => {
      active = false;
      controller.abort();
    };

  }, [token, revision]);

  // ========================================
  // MEMUAT ULANG DATA
  // ========================================

  function refreshUsers() {
    if (
      mutationLock.current ||
      loading
    ) {
      return;
    }

    setDetail(null);
    setEditing(null);
    setConfirmUser(null);
    setMessage("");
    setError("");
    setLoading(true);

    setRevision(prev => prev + 1);
  }

  // ========================================
  // FILTER DATA PENGGUNA
  // ========================================

  const filtered = useMemo(() => {
    const q = search
      .toLowerCase()
      .trim();

    return users.filter(u => {
      const text = [
        u.nama,
        u.email,
        u.nomorInduk
      ]
        .join(" ")
        .toLowerCase();

      return (
        (!q || text.includes(q)) &&
        (!role || u.role === role) &&
        (!status || u.status === status)
      );
    });

  }, [
    users,
    search,
    role,
    status
  ]);

  // ========================================
  // PAGINATION
  // ========================================

  const pages = Math.max(
    1,
    Math.ceil(
      filtered.length / PAGE_SIZE
    )
  );

  const currentPage = Math.min(
    page,
    pages
  );

  const start =
    (currentPage - 1) * PAGE_SIZE;

  const visible = filtered.slice(
    start,
    start + PAGE_SIZE
  );

  function resetFilter() {
    setSearch("");
    setRole("");
    setStatus("");
    setPage(1);
  }

  // ========================================
  // MEMPERBARUI DATA SETELAH API BERHASIL
  // ========================================

  function replaceUser(updatedUser) {
    setUsers(prev =>
      prev.map(user =>
        String(user.id) ===
        String(updatedUser.id)
          ? updatedUser
          : user
      )
    );
  }

  // ========================================
  // MEMBUKA MODAL EDIT ROLE
  // ========================================

  function openEdit(user) {
    if (
      busy ||
      loading ||
      isCurrentAdmin(user)
    ) {
      return;
    }

    setDetail(null);
    setConfirmUser(null);
    setEditError("");
    setMessage("");

    setEditing(user);
    setEditRole(user.role);
  }

  // ========================================
  // MENYIMPAN ROLE KE BACKEND
  // ========================================

  async function saveRole() {
    if (
      !editing ||
      mutationLock.current ||
      loading
    ) {
      return;
    }

    if (isCurrentAdmin(editing)) {
      setEditError(
        "Admin tidak dapat mengubah role akunnya sendiri."
      );

      return;
    }

    if (
      !["user", "admin"].includes(editRole)
    ) {
      setEditError(
        "Role pengguna tidak valid."
      );

      return;
    }

    if (editing.role === editRole) {
      setEditing(null);
      return;
    }

    // Konfirmasi pemberian hak akses Admin.

    if (
      editRole === "admin" &&
      !window.confirm(
        `Jadikan ${editing.nama} sebagai Admin? Pengguna akan memiliki akses pengelolaan FindIt.`
      )
    ) {
      return;
    }

    mutationLock.current = true;

    setEditLoading(true);
    setEditError("");
    setMessage("");

    try {
      const updatedUser =
        await updateUserRole(
          editing.id,
          editRole,
          token
        );

      replaceUser(updatedUser);

      setMessage(
        `Role ${updatedUser.nama} berhasil diperbarui menjadi ${
          updatedUser.role === "admin"
            ? "Admin"
            : "User"
        }. Perubahan telah tersimpan di database.`
      );

      setEditing(null);

    } catch (err) {
      setEditError(
        err.message ||
        "Gagal memperbarui role pengguna."
      );

    } finally {
      mutationLock.current = false;
      setEditLoading(false);
    }
  }

  // ========================================
  // MEMBUKA KONFIRMASI STATUS AKUN
  // ========================================

  function changeStatus(user) {
    if (
      loading ||
      busy ||
      isCurrentAdmin(user)
    ) {
      return;
    }

    setDetail(null);
    setEditing(null);
    setConfirmError("");
    setMessage("");

    setConfirmUser(user);
  }

  function closeConfirm() {
    if (mutationLock.current) return;

    setConfirmUser(null);
    setConfirmError("");
  }

  // ========================================
  // AKTIF / NONAKTIF AKUN
  // ========================================

  async function confirmStatusChange() {
    if (
      !confirmUser ||
      mutationLock.current ||
      loading
    ) {
      return;
    }

    if (isCurrentAdmin(confirmUser)) {
      setConfirmError(
        "Akun Admin yang sedang digunakan tidak dapat dinonaktifkan."
      );

      return;
    }

    const nextStatus =
      !confirmUser.is_active;

    mutationLock.current = true;

    setConfirmLoading(true);
    setConfirmError("");
    setMessage("");

    try {
      const updatedUser =
        await updateUserStatus(
          confirmUser.id,
          nextStatus,
          token
        );

      replaceUser(updatedUser);

      setMessage(
        `Akun ${updatedUser.nama} berhasil ${
          updatedUser.is_active
            ? "diaktifkan"
            : "dinonaktifkan"
        }. Perubahan telah tersimpan di database.`
      );

      setConfirmUser(null);

    } catch (err) {
      setConfirmError(
        err.message ||
        "Gagal mengubah status pengguna."
      );

    } finally {
      mutationLock.current = false;
      setConfirmLoading(false);
    }
  }

  // ========================================
  // MENUTUP MODAL
  // ========================================

  function closeModal() {
    if (mutationLock.current) return;

    setDetail(null);
    setEditing(null);
    setEditError("");
  }

  // ========================================
  // TAMPILAN HALAMAN
  // ========================================

  return (
    <section className="dp-page">

      {/* JUDUL HALAMAN */}

      <div className="dp-heading">
        <div className="dp-breadcrumb">
          <button
            type="button"
            onClick={onDashboard}
          >
            Dashboard
          </button>

          <Icon name="chevron_right" />

          <span>Data Pengguna</span>
        </div>

        <h1>Data Pengguna</h1>

        <p>
          Kelola akun mahasiswa, dosen,
          dan staf yang menggunakan FindIt.
        </p>
      </div>

      {/* PESAN BERHASIL */}

      {message && (
        <div
          className="dp-message"
          role="status"
        >
          {message}
        </div>
      )}

      {/* FILTER DAN PENCARIAN */}

      <div className="dp-filters">

        <div className="dp-search">
          <Icon name="search" />

          <input
            placeholder="Cari nama, NIM/NIP, atau email..."
            aria-label="Cari pengguna"
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          {search && (
            <button
              type="button"
              className="dp-clear-search"
              title="Hapus pencarian"
              aria-label="Hapus pencarian"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </div>

        <select
          value={role}
          aria-label="Filter role"
          onChange={e => {
            setRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="">
            Semua Role
          </option>

          <option value="user">
            User
          </option>

          <option value="admin">
            Admin
          </option>
        </select>

        <select
          value={status}
          aria-label="Filter status"
          onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">
            Semua Status
          </option>

          <option value="Aktif">
            Aktif
          </option>

          <option value="Nonaktif">
            Nonaktif
          </option>
        </select>

        <button
          type="button"
          className="dp-reset"
          onClick={resetFilter}
        >
          <Icon name="restart_alt" />
          Reset
        </button>

        <button
          type="button"
          className="dp-reset"
          disabled={loading || busy}
          onClick={refreshUsers}
          title="Muat ulang data dari database"
        >
          <Icon name="refresh" />

          {loading
            ? "Memuat..."
            : "Muat Ulang"}
        </button>
      </div>

      {/* LOADING DATA */}

      {loading ? (
        <div
          className="dp-empty-state"
          role="status"
        >
          <div className="dp-empty-icon">
            <Icon name="sync" />
          </div>

          <h2>Memuat Data Pengguna</h2>

          <p>
            Mengambil data pengguna dari database.
          </p>
        </div>

      ) : error ? (

        /* ERROR PENGAMBILAN DATA */

        <div
          className="dp-empty-state"
          role="alert"
        >
          <div className="dp-empty-icon">
            <Icon name="error_outline" />
          </div>

          <h2>Data Gagal Dimuat</h2>

          <p>{error}</p>

          <button
            type="button"
            className="dp-empty-reset"
            onClick={refreshUsers}
          >
            <Icon name="refresh" />
            Coba Lagi
          </button>
        </div>

      ) : filtered.length === 0 ? (

        /* DATA KOSONG */

        <div className="dp-empty-state">
          <div className="dp-empty-icon">
            <Icon name="person_search" />
          </div>

          <h2>Pengguna tidak ditemukan</h2>

          <p>
            {users.length === 0
              ? "Belum ada pengguna yang tersedia."
              : "Tidak ada pengguna yang sesuai dengan pencarian atau filter."}
          </p>

          <button
            type="button"
            className="dp-empty-reset"
            onClick={
              users.length === 0
                ? refreshUsers
                : resetFilter
            }
          >
            <Icon name="refresh" />

            {users.length === 0
              ? "Muat Ulang"
              : "Atur Ulang Filter & Pencarian"}
          </button>
        </div>

      ) : (

        /* TABEL DATA PENGGUNA */

        <div className="dp-card">
          <div className="dp-scroll">

            <table className="dp-table">
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>NIM / NIP</th>
                  <th>Role</th>
                  <th>Jumlah Laporan</th>
                  <th>Status</th>
                  <th>Terakhir Masuk</th>
                  <th>Aksi</th>
                </tr>
              </thead>

              <tbody>
                {visible.map(u => {

                  const akunSendiri =
                    isCurrentAdmin(u);

                  return (
                    <tr key={u.id}>

                      {/* NAMA PENGGUNA */}

                      <td>
                        <div className="dp-person">
                          <span
                            className={
                              "dp-avatar " +
                              (
                                u.role === "admin"
                                  ? "dp-admin"
                                  : ""
                              )
                            }
                          >
                            {initials(u.nama)}
                          </span>

                          <span>
                            <strong>
                              {u.nama}
                            </strong>

                            <small>
                              {u.email}
                            </small>

                            {akunSendiri && (
                              <small>
                                Akun Anda
                              </small>
                            )}
                          </span>
                        </div>
                      </td>

                      {/* NIM / NIP */}

                      <td>
                        {u.nomorInduk || "-"}
                      </td>

                      {/* ROLE */}

                      <td>
                        <span className="dp-role">
                          {u.role === "admin"
                            ? "Admin"
                            : "User"}
                        </span>
                      </td>

                      {/* JUMLAH LAPORAN */}

                      <td>
                        {u.jumlah == null
                          ? "-"
                          : `${u.jumlah} laporan`}
                      </td>

                      {/* STATUS AKUN */}

                      <td>
                        <span
                          className={
                            "dp-status " +
                            (
                              u.is_active
                                ? "dp-active"
                                : "dp-inactive"
                            )
                          }
                        >
                          ● {u.status}
                        </span>
                      </td>

                      {/* TERAKHIR LOGIN */}

                      <td>
                        {tanggal(u.lastLogin)}
                      </td>

                      {/* TOMBOL AKSI */}

                      <td>
                        <div className="dp-actions">

                          <button
                            type="button"
                            title="Lihat Detail"
                            aria-label={`Detail ${u.nama}`}
                            disabled={busy}
                            onClick={() => {
                              setEditing(null);
                              setConfirmUser(null);
                              setDetail(u);
                            }}
                          >
                            <Icon name="visibility" />
                          </button>

                          <button
                            type="button"
                            title={
                              akunSendiri
                                ? "Tidak dapat mengubah role sendiri"
                                : "Ubah Role"
                            }
                            aria-label={`Ubah role ${u.nama}`}
                            disabled={
                              akunSendiri ||
                              busy
                            }
                            onClick={() =>
                              openEdit(u)
                            }
                          >
                            <Icon name="manage_accounts" />
                          </button>

                          <button
                            type="button"
                            title={
                              akunSendiri
                                ? "Tidak dapat mengubah status sendiri"
                                : u.is_active
                                  ? "Nonaktifkan"
                                  : "Aktifkan"
                            }
                            aria-label={
                              `${
                                u.is_active
                                  ? "Nonaktifkan"
                                  : "Aktifkan"
                              } ${u.nama}`
                            }
                            disabled={
                              akunSendiri ||
                              busy
                            }
                            onClick={() =>
                              changeStatus(u)
                            }
                          >
                            <Icon
                              name={
                                u.is_active
                                  ? "block"
                                  : "check_circle"
                              }
                            />
                          </button>

                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}

          <footer className="dp-footer">
            <span>
              Menampilkan{" "}
              {filtered.length
                ? start + 1
                : 0}
              –
              {Math.min(
                start + PAGE_SIZE,
                filtered.length
              )}
              {" "}dari{" "}
              {filtered.length} pengguna
            </span>

            <div className="dp-pagination">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() =>
                  setPage(currentPage - 1)
                }
              >
                ‹ Prev
              </button>

              <span>
                {currentPage} / {pages}
              </span>

              <button
                type="button"
                disabled={currentPage === pages}
                onClick={() =>
                  setPage(currentPage + 1)
                }
              >
                Next ›
              </button>
            </div>
          </footer>
        </div>
      )}

      {/* ====================================
          MODAL KONFIRMASI STATUS AKUN
      ==================================== */}

      {confirmUser && (
        <div
          className="dp-confirm-overlay"
          onClick={closeConfirm}
        >

          <section
            className="dp-confirm-modal dp-confirm-deactivate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dp-confirm-title"
            onClick={e =>
              e.stopPropagation()
            }
          >

            <button
              type="button"
              className="dp-confirm-close"
              title="Tutup"
              aria-label="Tutup modal"
              disabled={confirmLoading}
              onClick={closeConfirm}
            >
              <Icon name="close" />
            </button>

            <div className="dp-confirm-icon">
              <Icon
                name={
                  confirmUser.is_active
                    ? "block"
                    : "check_circle"
                }
              />
            </div>

            <h2 id="dp-confirm-title">
              {confirmUser.is_active
                ? "Nonaktifkan Pengguna?"
                : "Aktifkan Pengguna?"}
            </h2>

            <div className="dp-confirm-profile">

              <div className="dp-confirm-avatar">
                {initials(confirmUser.nama)}
              </div>

              <div className="dp-confirm-profile-info">

                <div className="dp-confirm-user-name">
                  <strong>
                    {confirmUser.nama}
                  </strong>

                  <span>
                    {confirmUser.role === "admin"
                      ? "Admin"
                      : "User"}
                  </span>
                </div>

                <small>
                  {confirmUser.email}
                </small>

                <p>
                  NIM/NIP:{" "}
                  {confirmUser.nomorInduk || "-"}
                </p>
              </div>
            </div>

            <p className="dp-confirm-description">
              {confirmUser.is_active
                ? "Pengguna tidak dapat login atau mengakses API FindIt sampai akunnya diaktifkan kembali."
                : "Pengguna dapat kembali login dan mengakses FindIt sesuai role yang dimilikinya."}
            </p>

            {confirmError && (
              <div
                className="dp-confirm-error"
                role="alert"
              >
                {confirmError}
              </div>
            )}

            <div className="dp-confirm-buttons">

              <button
                type="button"
                className="dp-confirm-cancel"
                onClick={closeConfirm}
                disabled={confirmLoading}
              >
                Batal
              </button>

              <button
                type="button"
                className={
                  confirmUser.is_active
                    ? "dp-confirm-danger"
                    : "dp-confirm-success"
                }
                disabled={confirmLoading}
                onClick={confirmStatusChange}
              >
                <Icon
                  name={
                    confirmUser.is_active
                      ? "person_off"
                      : "person_add"
                  }
                />

                {confirmLoading
                  ? "Memproses..."
                  : confirmUser.is_active
                    ? "Nonaktifkan"
                    : "Aktifkan"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ====================================
          MODAL DETAIL DAN EDIT ROLE
      ==================================== */}

      {(detail || editing) && (
        <div
          className="dp-overlay"
          onClick={closeModal}
        >

          <div
            className="dp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dp-modal-title"
            onClick={e =>
              e.stopPropagation()
            }
          >

            <h2 id="dp-modal-title">
              {detail
                ? "Detail Pengguna"
                : "Ubah Role Pengguna"}
            </h2>

            {detail ? (

              /* DETAIL PENGGUNA */

              <div className="dp-detail">

                <p>
                  <b>Nama:</b>{" "}
                  {detail.nama}
                </p>

                <p>
                  <b>Email:</b>{" "}
                  {detail.email}
                </p>

                <p>
                  <b>NIM/NIP:</b>{" "}
                  {detail.nomorInduk || "-"}
                </p>

                <p>
                  <b>Role:</b>{" "}
                  {detail.role === "admin"
                    ? "Admin"
                    : "User"}
                </p>

                <p>
                  <b>Status:</b>{" "}
                  {detail.status}
                </p>

                <p>
                  <b>Jumlah Laporan:</b>{" "}
                  {detail.jumlah ?? "-"}
                </p>

                <p>
                  <b>Tanggal Terdaftar:</b>{" "}
                  {tanggal(detail.created_at)}
                </p>

                <p>
                  <b>Terakhir Masuk:</b>{" "}
                  {tanggal(detail.lastLogin)}
                </p>

              </div>

            ) : (

              /* EDIT ROLE PENGGUNA */

              <>
                <div className="dp-detail">
                  <p>
                    <b>Nama:</b>{" "}
                    {editing.nama}
                  </p>

                  <p>
                    <b>Email:</b>{" "}
                    {editing.email}
                  </p>

                  <p>
                    <b>Role Saat Ini:</b>{" "}
                    {editing.role === "admin"
                      ? "Admin"
                      : "User"}
                  </p>
                </div>

                <label className="dp-edit-field">
                  Role Baru

                  <select
                    value={editRole}
                    disabled={editLoading}
                    onChange={e =>
                      setEditRole(e.target.value)
                    }
                  >
                    <option value="user">
                      User
                    </option>

                    <option value="admin">
                      Admin
                    </option>
                  </select>
                </label>

                {editRole === "admin" && (
                  <p
                    style={{
                      fontSize: "13px",
                      color: "#92400e",
                      background: "#fffbeb",
                      padding: "12px",
                      borderRadius: "8px",
                      marginTop: "12px"
                    }}
                  >
                    Role Admin memberikan akses
                    pengelolaan barang, laporan,
                    klaim, dan akun pengguna.
                  </p>
                )}

                {editError && (
                  <div
                    className="dp-confirm-error"
                    role="alert"
                  >
                    {editError}
                  </div>
                )}
              </>
            )}

            <div className="dp-modal-actions">

              <button
                type="button"
                disabled={editLoading}
                onClick={closeModal}
              >
                {editing
                  ? "Batal"
                  : "Tutup"}
              </button>

              {editing && (
                <button
                  type="button"
                  className="dp-save"
                  disabled={
                    editLoading ||
                    editing.role === editRole
                  }
                  onClick={saveRole}
                >
                  {editLoading
                    ? "Menyimpan..."
                    : "Simpan"}
                </button>
              )}

            </div>
          </div>
        </div>
      )}
    </section>
  );
}
