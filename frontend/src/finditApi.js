
export const API_BASE = (
  import.meta.env?.VITE_API_URL ||
  "http://localhost:5000/api"
).replace(/\/$/, "");

// ==========================================
// KONFIGURASI FOTO
// ==========================================

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// ==========================================
// KONVERSI FOTO
// ==========================================

async function preparePhoto(photo, signal) {
  let file = photo;

  if (typeof file === "string") {
    const validData =
      /^data:image\/(jpeg|png|webp);base64,/i.test(file);

    const validBlob = file.startsWith("blob:");

    if (!validData && !validBlob) {
      throw new Error("Format foto tidak valid.");
    }

    const response = await fetch(file, { signal });

    if (!response.ok) {
      throw new Error("Foto tidak dapat dibaca.");
    }

    file = await response.blob();
  }

  if (!(file instanceof Blob)) {
    throw new Error("File foto tidak valid.");
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error("Foto harus JPG, PNG, atau WebP.");
  }

  if (file.size === 0) {
    throw new Error("File foto kosong.");
  }

  if (file.size > MAX_PHOTO_SIZE) {
    throw new Error("Ukuran foto maksimal 5 MB.");
  }

  return file;
}

// ==========================================
// REQUEST API
// ==========================================

export async function requestApi(
  path,
  token,
  {
    method = "GET",
    body,
    signal,
  } = {}
) {
  const headers = {
    Accept: "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let requestBody = body;

  const requestMethod = method.toUpperCase();

  const supportsPhoto =
    (
      requestMethod === "POST" &&
      ["/reports", "/items"].includes(path)
    ) ||
    (
      requestMethod === "PUT" &&
      /^\/items\/\d+$/.test(path)
    );

  if (supportsPhoto && body?.photoUpload) {
    const {
      photoUpload,
      ...fields
    } = body;

    const file = await preparePhoto(
      photoUpload,
      signal
    );

    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    const formData = new FormData();

    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });

    formData.append(
      "photo",
      file,
      `barang.${extensions[file.type]}`
    );

    requestBody = formData;
  }

  if (requestBody?.photoUpload) {
    throw new Error(
      "Endpoint ini belum mendukung upload foto."
    );
  }

  const isFormData =
    requestBody instanceof FormData;

  if (
    requestBody !== undefined &&
    !isFormData
  ) {
    headers["Content-Type"] = "application/json";
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE}${path}`,
      {
        method: requestMethod,
        headers,
        signal,

        ...(requestBody !== undefined
          ? {
              body: isFormData
                ? requestBody
                : JSON.stringify(requestBody),
            }
          : {}),
      }
    );

  } catch (error) {
    if (error.name === "AbortError") {
      throw error;
    }

    throw new Error(
      "Backend tidak dapat dihubungi. Pastikan server berjalan pada port 5000."
    );
  }

  const result = await response
    .json()
    .catch(() => null);

  if (
    !response.ok ||
    result?.success !== true
  ) {
    const error = new Error(
      result?.message ||
      `Permintaan gagal (HTTP ${response.status}).`
    );

    error.status = response.status;

    throw error;
  }

  return result.data;
}

// ==========================================
// VALIDASI RESPONSE
// ==========================================

export function requireRows(data) {
  if (!Array.isArray(data)) {
    throw new Error(
      "Format daftar API tidak sesuai."
    );
  }

  return data;
}

// ==========================================
// VALIDASI ID
// ==========================================

function validateId(value, label = "ID") {
  const raw = String(value ?? "");
  const id = Number(raw);

  if (
    !/^\d+$/.test(raw) ||
    !Number.isInteger(id) ||
    id < 1 ||
    id > 2147483647
  ) {
    throw new Error(`${label} tidak valid.`);
  }

  return id;
}

// ==========================================
// FORMAT TANGGAL WIB
// ==========================================

export function dateWib(value) {
  if (!value) return "";

  const s = String(value);

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return s;
  }

  const date = new Date(s);

  if (!Number.isFinite(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(date);

  const get = (type) =>
    parts.find(part => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

// ==========================================
// PLACEHOLDER FOTO
// ==========================================

const imageEmpty =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg"
         width="600" height="400">

      <rect
        width="100%"
        height="100%"
        fill="#e8edf5"
      />

      <text
        x="50%"
        y="50%"
        text-anchor="middle"
        dominant-baseline="middle"
        fill="#64748b"
        font-family="Arial"
        font-size="24">

        Foto belum tersedia

      </text>

    </svg>
  `);

// ==========================================
// MEMBACA FOTO DARI DATABASE
// ==========================================

function imageOf(row) {
  const img =
    row.image_url ||
    row.photo_url;

  if (
    typeof img === "string" &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(img)
  ) {
    return img;
  }

  if (
    typeof img === "string" &&
    /^https?:\/\//i.test(img)
  ) {
    return img;
  }

  if (
    typeof img === "string" &&
    /^\/uploads\/[\w./%-]+$/.test(img) &&
    !img.includes("..")
  ) {
    return (
      API_BASE.replace(/\/api$/, "") +
      img
    );
  }

  return imageEmpty;
}

// ==========================================
// PEMERIKSAAN KEPEMILIKAN DATA
// ==========================================

function isOwner(ownerId, user) {
  return Boolean(
    user &&
    user.id != null &&
    ownerId != null &&
    String(ownerId) === String(user.id)
  );
}

function ownerEmail(row, user, ownerId) {
  if (isOwner(ownerId, user)) {
    return user.email || "";
  }

  return (
    row.user_email ||
    row.email ||
    ""
  );
}

// ==========================================
// MAPPING BARANG TEMUAN
// ==========================================

export function mapItem(row, user) {
  const status = {
    available: "Ditemukan",
    claimed: "Dikembalikan",
    archived: "Diarsipkan",
  };

  const tanggal = dateWib(row.found_date);

  const {
    private_description,
    finder_name,
    ...publicRow
  } = row;

  const admin = user?.role === "admin";

  return {
    ...publicRow,

    id: `item-${row.id}`,

    apiId: row.id,

    tipe: "DITEMUKAN",

    nama: row.item_name || "",

    kategori:
      row.category || "Lainnya",

    warna:
      row.color || "",

    merek:
      row.brand || "",

    lokasi:
      row.location || "",

    tempat:
      row.storage_location || "",

    lokasiPenyimpanan:
      row.storage_location || "",

    tanggalDitemukan:
      tanggal,

    jamDitemukan:
      row.found_time || "",

    waktu: tanggal
      ? `${tanggal}T${row.found_time || "00:00:00"}`
      : "",

    ciri:
      row.description || "",

    gambar:
      imageOf(row),

    // Data rahasia hanya dipetakan untuk admin.

    ...(admin
      ? {
          ciriKhususRahasia:
            private_description || "",

          namaPenemu:
            finder_name || "",
        }
      : {}),

    namaPelapor:
      row.user_name ||
      row.reporter_name ||
      (
        isOwner(row.created_by, user)
          ? user.name || user.nama || ""
          : ""
      ),

    pelapor:
      ownerEmail(
        row,
        user,
        row.created_by
      ),

    milikSaya:
      isOwner(
        row.created_by,
        user
      ),

    status:
      status[row.status] ||
      row.status ||
      "Tidak diketahui",
  };
}

// ==========================================
// MAPPING LAPORAN KEHILANGAN
// ==========================================

export function mapReport(row, user) {
  const status = {
    pending: "Hilang",
    matched: "Ada Rekomendasi",
    resolved: "Dikembalikan",
    returned: "Dikembalikan",
    completed: "Dikembalikan",
    closed: "Ditutup",
    cancelled: "Dibatalkan",
    rejected: "Ditolak",
  };

  const verification = {
    pending: "Menunggu Verifikasi",
    approved: "Terverifikasi",
    rejected: "Ditolak",
  };

  const keputusan =
    row.verification_status ??
    (
      row.status === "rejected"
        ? "rejected"
        : "pending"
    );

  return {
    ...row,

    id: `report-${row.id}`,

    apiId: row.id,

    tipe: "HILANG",

    nama:
      row.item_name || "",

    kategori:
      row.category || "Lainnya",

    warna:
      row.color || "",

    merek:
      row.brand || "",

    lokasi:
      row.location || "",

    waktu:
      dateWib(row.lost_date),

    rentangWaktu:
      row.time_range || "",

    ciri:
      row.description || "",

    gambar:
      imageOf(row),

    namaPelapor:
      row.user_name ||
      row.reporter_name ||
      (
        isOwner(row.user_id, user)
          ? user.name || user.nama || ""
          : ""
      ),

    pelapor:
      ownerEmail(
        row,
        user,
        row.user_id
      ),

    milikSaya:
      isOwner(
        row.user_id,
        user
      ),

    status:
      keputusan === "rejected"
        ? "Ditolak"
        : status[row.status] ||
          row.status ||
          "Tidak diketahui",

    verification_status:
      keputusan,

    statusVerifikasi:
      verification[keputusan] ||
      "Tidak diketahui",

    tanggalVerifikasi:
      row.verified_at || null,

    diverifikasiOleh:
      row.verified_by ?? null,
  };
}

// ==========================================
// MAPPING KLAIM
// ==========================================

export function mapClaim(row, user) {
  const status = {
    pending: "Menunggu",
    approved: "Disetujui",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
  };

  return {
    ...row,

    id: row.id,

    barangId:
      `item-${row.item_id}`,

    email:
      ownerEmail(
        row,
        user,
        row.user_id
      ),

    milikSaya:
      isOwner(
        row.user_id,
        user
      ),

    bukti:
      row.description || "",

    tanggal:
      row.created_at || "",

    status:
      status[row.status] ||
      row.status ||
      "Tidak diketahui",
  };
}

// ==========================================
// MAPPING DATA PENGGUNA ADMIN
// ==========================================

export function mapAdminUser(row) {
  if (
    !row ||
    typeof row !== "object" ||
    Array.isArray(row)
  ) {
    throw new Error(
      "Data pengguna dari server tidak valid."
    );
  }

  const id = validateId(
    row.id,
    "ID pengguna"
  );

  if (!["user", "admin"].includes(row.role)) {
    throw new Error(
      "Role pengguna dari server tidak valid."
    );
  }

  if (typeof row.is_active !== "boolean") {
    throw new Error(
      "Status akun dari server tidak valid."
    );
  }

  if (
    typeof row.name !== "string" ||
    typeof row.email !== "string" ||
    !row.email
  ) {
    throw new Error(
      "Identitas pengguna tidak valid."
    );
  }

  const jumlah =
    row.report_count == null
      ? null
      : Number(row.report_count);

  if (
    jumlah !== null &&
    (
      !Number.isInteger(jumlah) ||
      jumlah < 0
    )
  ) {
    throw new Error(
      "Jumlah laporan pengguna tidak valid."
    );
  }

  return {
    id,

    apiId: id,

    name:
      row.name,

    nama:
      row.name,

    email:
      row.email,

    nim_nip:
      row.nim_nip || "",

    nomorInduk:
      row.nim_nip || "",

    role:
      row.role,

    is_active:
      row.is_active,

    status:
      row.is_active
        ? "Aktif"
        : "Nonaktif",

    jumlah,

    created_at:
      row.created_at || null,

    lastLogin:
      row.last_login || null,
  };
}

// ==========================================
// MENGAMBIL SELURUH PENGGUNA
// ==========================================

export async function getAdminUsers(
  token,
  signal
) {
  if (!token) {
    throw new Error(
      "Silakan login kembali."
    );
  }

  const result = await requestApi(
    "/admin/users",
    token,
    {
      signal,
    }
  );

  return requireRows(result).map(
    mapAdminUser
  );
}

// ==========================================
// MEMPERBARUI DATA PENGGUNA
// ==========================================

export async function updateAdminUser(
  userId,
  changes,
  token
) {
  if (!token) {
    throw new Error(
      "Silakan login kembali."
    );
  }

  const id = validateId(
    userId,
    "ID pengguna"
  );

  if (
    !changes ||
    typeof changes !== "object" ||
    Array.isArray(changes)
  ) {
    throw new Error(
      "Data perubahan pengguna tidak valid."
    );
  }

  const allowedFields = [
    "role",
    "is_active",
  ];

  const fields = Object.keys(changes);

  if (
    fields.length === 0 ||
    fields.some(
      key => !allowedFields.includes(key)
    )
  ) {
    throw new Error(
      "Perubahan pengguna tidak diizinkan."
    );
  }

  const body = {};

  // Validasi perubahan role.

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      "role"
    )
  ) {
    if (
      !["user", "admin"].includes(
        changes.role
      )
    ) {
      throw new Error(
        "Role pengguna tidak valid."
      );
    }

    body.role = changes.role;
  }

  // Validasi perubahan status akun.

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      "is_active"
    )
  ) {
    if (
      typeof changes.is_active !== "boolean"
    ) {
      throw new Error(
        "Status pengguna tidak valid."
      );
    }

    body.is_active = changes.is_active;
  }

  const result = await requestApi(
    `/admin/users/${id}`,
    token,
    {
      method: "PATCH",
      body,
    }
  );

  if (String(result?.id) !== String(id)) {
    throw new Error(
      "Respons perubahan pengguna tidak sesuai."
    );
  }

  if (
    body.role !== undefined &&
    result.role !== body.role
  ) {
    throw new Error(
      "Perubahan role gagal dikonfirmasi."
    );
  }

  if (
    body.is_active !== undefined &&
    result.is_active !== body.is_active
  ) {
    throw new Error(
      "Perubahan status gagal dikonfirmasi."
    );
  }

  return mapAdminUser(result);
}

// ==========================================
// MENGUBAH ROLE PENGGUNA
// ==========================================

export async function updateUserRole(
  id,
  role,
  token
) {
  return updateAdminUser(
    id,
    { role },
    token
  );
}

// ==========================================
// MENGUBAH STATUS AKUN
// ==========================================

export async function updateUserStatus(
  id,
  isActive,
  token
) {
  return updateAdminUser(
    id,
    {
      is_active: isActive,
    },
    token
  );
}

// ==========================================
// MENGAMBIL FOTO DARI FORM
// ==========================================

function getPhoto(data) {
  const candidates = [
    data.fotoFile,
    data.photoFile,
    data.imageFile,
    data.file,
    data.foto,
    data.photo,
    data.gambar,
    data.image,
    data.image_url,
    data.photo_url,
    data.photoUpload,
  ];

  // Prioritaskan file asli.

  const file = candidates.find(
    value =>
      value instanceof Blob &&
      value.size > 0
  );

  if (file) {
    return file;
  }

  // Foto hasil kompresi form.

  const preview = candidates.find(
    value =>
      typeof value === "string" &&
      (
        /^data:image\/(jpeg|png|webp);base64,/i.test(value) ||
        value.startsWith("blob:")
      )
  );

  if (preview) {
    return preview;
  }

  const invalidPhoto = candidates.some(
    value =>
      typeof value === "string" &&
      value.trim().length > 0
  );

  if (invalidPhoto) {
    throw new Error(
      "File foto tidak dapat dibaca. Pilih ulang foto barang."
    );
  }

  return null;
}

// ==========================================
// VALIDASI DAN PERSIAPAN DATA LAPORAN
// ==========================================

export function payloadLaporan(data, tipe) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      "Data laporan tidak valid."
    );
  }

  const text = value =>
    String(value ?? "").trim();

  const body = {
    item_name: text(
      data.item_name ??
      data.nama
    ),

    category: text(
      data.category ??
      data.kategori
    ),

    color: text(
      data.color ??
      data.warna
    ),

    brand: text(
      data.brand ??
      data.merek
    ),

    location: text(
      data.location ??
      data.lokasi
    ),

    description:
      text(data.description) ||
      text(data.ciri) ||
      text(data.deskripsi),
  };

  // ========================================
  // VALIDASI DATA WAJIB
  // ========================================

  if (
    !body.item_name ||
    !body.category ||
    !body.color ||
    !body.location
  ) {
    throw new Error(
      "Lengkapi seluruh data wajib."
    );
  }

  if (body.item_name.length > 150) {
    throw new Error(
      "Nama barang maksimal 150 karakter."
    );
  }

  if (body.category.length > 100) {
    throw new Error(
      "Kategori maksimal 100 karakter."
    );
  }

  if (body.color.length > 100) {
    throw new Error(
      "Warna maksimal 100 karakter."
    );
  }

  if (body.brand.length > 100) {
    throw new Error(
      "Merek maksimal 100 karakter."
    );
  }

  if (body.location.length > 255) {
    throw new Error(
      "Lokasi maksimal 255 karakter."
    );
  }

  // ========================================
  // DESKRIPSI BARANG TEMUAN ADMIN
  // ========================================

  if (tipe === "DITEMUKAN") {
    const dariFormAdmin =
      Object.prototype.hasOwnProperty.call(
        data,
        "ciriKhususRahasia"
      );

    // Buat deskripsi dari atribut publik,
    // bukan dari catatan rahasia.

    if (
      dariFormAdmin &&
      !body.description
    ) {
      body.description = [
        body.item_name,
        `Kategori ${body.category}`,
        `warna ${body.color}`,
        body.brand
          ? `merek ${body.brand}`
          : "",
      ]
        .filter(Boolean)
        .join(", ");
    }

    // Simpan ciri khusus secara terpisah.

    if (
      data.ciriKhususRahasia != null ||
      data.private_description != null
    ) {
      body.private_description = text(
        data.private_description ??
        data.ciriKhususRahasia
      );
    }

    if (
      data.namaPenemu != null ||
      data.finder_name != null
    ) {
      body.finder_name = text(
        data.finder_name ??
        data.namaPenemu
      );
    }

    if (
      body.private_description?.length > 1500
    ) {
      throw new Error(
        "Ciri khusus maksimal 1500 karakter."
      );
    }

    if (
      body.finder_name?.length > 100
    ) {
      throw new Error(
        "Nama penemu maksimal 100 karakter."
      );
    }
  }

  // ========================================
  // VALIDASI DESKRIPSI
  // ========================================

  if (body.description.length < 10) {
    throw new Error(
      "Deskripsi minimal 10 karakter."
    );
  }

  const maxDescription =
    tipe === "DITEMUKAN"
      ? 2000
      : 5000;

  if (
    body.description.length >
    maxDescription
  ) {
    throw new Error(
      `Deskripsi maksimal ${maxDescription} karakter.`
    );
  }

  const waktu = text(data.waktu);

  // ========================================
  // LAPORAN KEHILANGAN
  // ========================================

  if (tipe === "HILANG") {
    body.lost_date = text(
      data.lost_date ??
      data.tanggalHilang ??
      data.tanggal ??
      waktu.slice(0, 10)
    );

    body.time_range = text(
      data.time_range ??
      data.rentangWaktu ??
      waktu.slice(11, 16)
    );

    if (
      !body.lost_date ||
      !body.time_range
    ) {
      throw new Error(
        "Tanggal dan waktu kehilangan wajib diisi."
      );
    }

    if (body.time_range.length > 100) {
      throw new Error(
        "Rentang waktu maksimal 100 karakter."
      );
    }

  // ========================================
  // BARANG TEMUAN
  // ========================================

  } else if (tipe === "DITEMUKAN") {
    body.storage_location = text(
      data.storage_location ??
      data.tempat ??
      data.tempatPenyimpanan ??
      data.lokasiPenyimpanan
    );

    body.found_date = text(
      data.found_date ??
      data.tanggalDitemukan ??
      data.tanggal ??
      waktu.slice(0, 10)
    );

    body.found_time = text(
      data.found_time ??
      data.jamDitemukan ??
      data.jam ??
      waktu.slice(11, 19)
    );

    if (
      /^\d{2}:\d{2}$/.test(body.found_time)
    ) {
      body.found_time += ":00";
    }

    if (
      !body.storage_location ||
      !body.found_date ||
      !body.found_time
    ) {
      throw new Error(
        "Tempat penyimpanan, tanggal, dan waktu penemuan wajib diisi."
      );
    }

    if (
      body.storage_location.length > 255
    ) {
      throw new Error(
        "Tempat penyimpanan maksimal 255 karakter."
      );
    }

  } else {
    throw new Error(
      "Jenis laporan tidak dikenali."
    );
  }

  // ========================================
  // VALIDASI TANGGAL
  // ========================================

  const tanggal =
    body.lost_date ||
    body.found_date;

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) ||
    tanggal.startsWith("0000-") ||
    !Number.isFinite(Date.parse(tanggal)) ||
    new Date(tanggal)
      .toISOString()
      .slice(0, 10) !== tanggal
  ) {
    throw new Error(
      "Tanggal tidak valid."
    );
  }

  if (tanggal > dateWib(new Date())) {
    throw new Error(
      "Tanggal tidak boleh melebihi hari ini."
    );
  }

  // ========================================
  // VALIDASI WAKTU PENEMUAN
  // ========================================

  if (body.found_time) {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(
        body.found_time
      )
    ) {
      throw new Error(
        "Waktu penemuan tidak valid."
      );
    }

    const waktuPenemuan = new Date(
      `${tanggal}T${body.found_time}+07:00`
    );

    if (
      waktuPenemuan.getTime() >
      Date.now()
    ) {
      throw new Error(
        "Waktu penemuan tidak boleh berada di masa depan."
      );
    }
  }

  // ========================================
  // UPLOAD FOTO
  // ========================================

  const foto = getPhoto(data);

  if (foto) {
    if (foto instanceof Blob) {
      if (
        !ALLOWED_IMAGE_TYPES.includes(foto.type)
      ) {
        throw new Error(
          "Foto harus berformat JPG, PNG, atau WebP."
        );
      }

      if (foto.size > MAX_PHOTO_SIZE) {
        throw new Error(
          "Ukuran foto maksimal 5 MB."
        );
      }
    }

    body.photoUpload = foto;
  }

  return body;
}

// ==========================================
// VERIFIKASI LAPORAN ADMIN
// ==========================================

export async function verifyReport(
  id,
  approved,
  token
) {
  if (!token) {
    throw new Error(
      "Silakan login kembali."
    );
  }

  const reportId = validateId(
    String(id).replace(/^report-/, ""),
    "ID laporan"
  );

  if (typeof approved !== "boolean") {
    throw new Error(
      "Keputusan verifikasi tidak valid."
    );
  }

  const result = await requestApi(
    `/admin/reports/${reportId}/verify`,
    token,
    {
      method: "PATCH",

      body: {
        approved,
      },
    }
  );

  const expectedStatus = approved
    ? "approved"
    : "rejected";

  if (
    String(result?.id) !== String(reportId) ||
    result?.verification_status !== expectedStatus
  ) {
    throw new Error(
      "Respons verifikasi tidak sesuai. Muat ulang daftar laporan sebelum mencoba lagi."
    );
  }

  return result;
}
