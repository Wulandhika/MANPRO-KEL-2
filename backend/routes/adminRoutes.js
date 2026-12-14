
const express = require("express");

const authMiddleware = require(
    "../middleware/authMiddleware"
);

const {
    adminOnly
} = require("../middleware/roleMiddleware");

const {
    getDashboard,
    getAllReports,
    getAllItems,
    getAllClaims,
    getAllUsers,
    getUserDetail,
    updateAdminUser,
    verifyReport
} = require("../controllers/adminController");

const {
    approveClaim,
    rejectClaim
} = require("../controllers/claimController");

const {
    updateReport,
    closeReport,
    deleteReport,
    archiveItem
} = require("../controllers/adminManagementController");

const router = express.Router();

// ==========================================
// KEAMANAN AKSES ADMIN
// ==========================================

// Semua endpoint membutuhkan autentikasi
// dan hanya dapat diakses oleh Admin.

router.use(authMiddleware);
router.use(adminOnly);

// ==========================================
// DASHBOARD ADMIN
// ==========================================

router.get(
    "/dashboard",
    getDashboard
);

// ==========================================
// DATA PENGGUNA
// ==========================================

// Mengambil seluruh pengguna dari PostgreSQL.

router.get(
    "/users",
    getAllUsers
);

// Mengambil detail pengguna berdasarkan ID.

router.get(
    "/users/:id",
    getUserDetail
);

// Mengubah role dan status aktif pengguna.

router.patch(
    "/users/:id",
    updateAdminUser
);

// ==========================================
// DATA LAPORAN KEHILANGAN
// ==========================================

// Mengambil seluruh laporan.

router.get(
    "/reports",
    getAllReports
);

// Menyetujui atau menolak laporan.

router.patch(
    "/reports/:id/verify",
    verifyReport
);

// Memperbarui laporan.

router.put(
    "/reports/:id",
    updateReport
);

// Menyelesaikan laporan.

router.patch(
    "/reports/:id/close",
    closeReport
);

// Menghapus laporan.

router.delete(
    "/reports/:id",
    deleteReport
);

// ==========================================
// DATA BARANG TEMUAN
// ==========================================

// Mengambil seluruh barang temuan.

router.get(
    "/items",
    getAllItems
);

// Mengarsipkan barang temuan.

router.patch(
    "/items/:id/archive",
    archiveItem
);

// ==========================================
// DATA KLAIM BARANG
// ==========================================

// Mengambil seluruh pengajuan klaim.

router.get(
    "/claims",
    getAllClaims
);

// Menyetujui klaim.

router.patch(
    "/claims/:id/approve",
    approveClaim
);

// Menolak klaim.

router.patch(
    "/claims/:id/reject",
    rejectClaim
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
