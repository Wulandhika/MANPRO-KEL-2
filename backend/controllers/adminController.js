
const adminModel = require("../models/adminModel");
const pool = require("../config/db");

const {
    successResponse
} = require("../utils/response");

// ==========================================
// ERROR HANDLER
// ==========================================

function fail(status, message) {
    const error = new Error(message);

    error.status = status;

    throw error;
}

// ==========================================
// VALIDASI AKSES ADMIN
// ==========================================

function validateAdmin(req) {
    if (req.user?.role !== "admin") {
        fail(403, "Akses admin diperlukan");
    }

    const adminId = Number(req.user.id);

    if (
        !Number.isInteger(adminId) ||
        adminId < 1 ||
        adminId > 2147483647
    ) {
        fail(401, "Identitas admin tidak valid");
    }

    return adminId;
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
        fail(400, `${label} tidak valid`);
    }

    return id;
}

// ==========================================
// DASHBOARD ADMIN
// ==========================================

const getDashboard = async (req, res, next) => {
    try {
        validateAdmin(req);

        const stats =
            await adminModel.getDashboardStats();

        return successResponse(
            res,
            "Statistik dashboard berhasil diambil",
            stats
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGAMBIL SELURUH LAPORAN
// ==========================================

const getAllReports = async (req, res, next) => {
    try {
        validateAdmin(req);

        const reports =
            await adminModel.getAllReports();

        return successResponse(
            res,
            "Data laporan berhasil diambil",
            reports
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGAMBIL SELURUH BARANG
// ==========================================

const getAllItems = async (req, res, next) => {
    try {
        validateAdmin(req);

        const items =
            await adminModel.getAllItems();

        return successResponse(
            res,
            "Data barang berhasil diambil",
            items
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGAMBIL SELURUH KLAIM
// ==========================================

const getAllClaims = async (req, res, next) => {
    try {
        validateAdmin(req);

        const claims =
            await adminModel.getAllClaims();

        return successResponse(
            res,
            "Data klaim berhasil diambil",
            claims
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGAMBIL SELURUH PENGGUNA
// ==========================================

const getAllUsers = async (req, res, next) => {
    try {
        validateAdmin(req);

        const users =
            await adminModel.getAllUsers();

        return successResponse(
            res,
            "Data pengguna berhasil diambil",
            users
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGAMBIL DETAIL PENGGUNA
// ==========================================

const getUserDetail = async (req, res, next) => {
    try {
        validateAdmin(req);

        const id = validateId(
            req.params.id,
            "ID pengguna"
        );

        const user =
            await adminModel.getUserById(id);

        if (!user) {
            fail(
                404,
                "Pengguna tidak ditemukan"
            );
        }

        return successResponse(
            res,
            "Detail pengguna berhasil diambil",
            user
        );

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MEMPERBARUI ROLE DAN STATUS PENGGUNA
// ==========================================

const updateAdminUser = async (
    req,
    res,
    next
) => {
    try {
        const adminId = validateAdmin(req);

        const userId = validateId(
            req.params.id,
            "ID pengguna"
        );

        // ==================================
        // VALIDASI REQUEST BODY
        // ==================================

        const body = req.body;

        if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {
            fail(
                400,
                "Data perubahan pengguna tidak valid"
            );
        }

        const allowedFields = [
            "role",
            "is_active"
        ];

        const fields = Object.keys(body);

        if (fields.length === 0) {
            fail(
                400,
                "Tidak ada data yang diubah"
            );
        }

        if (
            fields.some(
                field =>
                    !allowedFields.includes(field)
            )
        ) {
            fail(
                400,
                "Terdapat data perubahan yang tidak diizinkan"
            );
        }

        // ==================================
        // MELINDUNGI AKUN ADMIN SENDIRI
        // ==================================

        if (userId === adminId) {
            fail(
                403,
                "Admin tidak dapat mengubah role atau status akunnya sendiri"
            );
        }

        const changes = {};

        // ==================================
        // VALIDASI ROLE
        // ==================================

        if (
            Object.prototype.hasOwnProperty.call(
                body,
                "role"
            )
        ) {
            if (
                !["admin", "user"].includes(
                    body.role
                )
            ) {
                fail(
                    400,
                    "Role harus admin atau user"
                );
            }

            changes.role = body.role;
        }

        // ==================================
        // VALIDASI STATUS AKUN
        // ==================================

        if (
            Object.prototype.hasOwnProperty.call(
                body,
                "is_active"
            )
        ) {
            if (
                typeof body.is_active !== "boolean"
            ) {
                fail(
                    400,
                    "Status akun harus berupa boolean"
                );
            }

            changes.is_active =
                body.is_active;
        }

        // ==================================
        // SIMPAN PERUBAHAN KE DATABASE
        // ==================================

        const updatedUser =
            await adminModel.updateAdminUser(
                userId,
                changes,
                adminId
            );

        if (!updatedUser) {
            fail(
                500,
                "Data pengguna gagal diperbarui"
            );
        }

        // ==================================
        // PESAN BERHASIL
        // ==================================

        let message =
            "Data pengguna berhasil diperbarui";

        if (
            fields.length === 1 &&
            fields.includes("role")
        ) {
            message =
                `Role pengguna berhasil disimpan sebagai ${
                    updatedUser.role === "admin"
                        ? "Admin"
                        : "User"
                }`;
        }

        if (
            fields.length === 1 &&
            fields.includes("is_active")
        ) {
            message = updatedUser.is_active
                ? "Akun pengguna berhasil diaktifkan"
                : "Akun pengguna berhasil dinonaktifkan";
        }

        console.log(
            `[ADMIN USER UPDATE] ` +
            `Admin #${adminId} | ` +
            `User #${userId} | ` +
            `Role: ${updatedUser.role} | ` +
            `Aktif: ${updatedUser.is_active}`
        );

        return res.status(200).json({
            success: true,
            message,
            data: updatedUser
        });

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// VERIFIKASI LAPORAN KEHILANGAN
// ==========================================

const verifyReport = async (req, res, next) => {
    let client;

    let transactionStarted = false;
    let releaseError;

    try {
        // ==================================
        // VALIDASI ADMIN DAN LAPORAN
        // ==================================

        const adminId = validateAdmin(req);

        const id = validateId(
            req.params.id,
            "ID laporan"
        );

        const { approved } = req.body || {};

        if (typeof approved !== "boolean") {
            fail(
                400,
                "Keputusan verifikasi tidak valid"
            );
        }

        const verificationStatus = approved
            ? "approved"
            : "rejected";

        // ==================================
        // MULAI TRANSAKSI DATABASE
        // ==================================

        client = await pool.connect();

        await client.query("BEGIN");

        transactionStarted = true;

        // ==================================
        // MENGUNCI DATA LAPORAN
        // ==================================

        const existingReport =
            await client.query(
                `SELECT *
                 FROM reports

                 WHERE id = $1::INTEGER

                 FOR UPDATE`,
                [id]
            );

        if (existingReport.rowCount === 0) {
            fail(
                404,
                "Laporan tidak ditemukan"
            );
        }

        const currentReport =
            existingReport.rows[0];

        // ==================================
        // MENCEGAH VERIFIKASI BERULANG
        // ==================================

        if (
            currentReport.verification_status !==
            "pending"
        ) {
            fail(
                409,
                "Laporan sudah diverifikasi"
            );
        }

        // ==================================
        // MEMERIKSA STATUS LAPORAN
        // ==================================

        if (
            !["pending", "matched"].includes(
                currentReport.status
            )
        ) {
            fail(
                409,
                "Laporan sudah selesai atau tidak dapat diverifikasi"
            );
        }

        // ==================================
        // MENENTUKAN STATUS BARU
        // ==================================

        // Laporan yang disetujui tetap aktif
        // agar proses pencocokan AI berjalan.

        const newStatus = approved
            ? currentReport.status
            : "rejected";

        // ==================================
        // MEMPERBARUI LAPORAN
        // ==================================

        const result = await client.query(
            `UPDATE reports

             SET
                verification_status =
                    $1::VARCHAR(20),

                verified_at = NOW(),

                verified_by = $2::INTEGER,

                status = $3::VARCHAR(50),

                updated_at = NOW()

             WHERE id = $4::INTEGER

             AND verification_status = 'pending'

             RETURNING *`,
            [
                verificationStatus,
                adminId,
                newStatus,
                id
            ]
        );

        if (result.rowCount === 0) {
            fail(
                409,
                "Laporan gagal diperbarui"
            );
        }

        const report = result.rows[0];

        // ==================================
        // PENGELOLAAN REKOMENDASI AI
        // ==================================

        // Rekomendasi dipertahankan jika
        // laporan disetujui.

        // Rekomendasi dihapus jika
        // laporan ditolak.

        if (!approved) {
            await client.query(
                `DELETE FROM recommendations

                 WHERE report_id = $1::INTEGER`,
                [id]
            );
        }

        // ==================================
        // MEMBUAT NOTIFIKASI PENGGUNA
        // ==================================

        const title = approved
            ? "Laporan Disetujui"
            : "Laporan Ditolak";

        const message = approved
            ? `Laporan kehilangan ${report.item_name} telah disetujui oleh admin.`
            : `Laporan kehilangan ${report.item_name} telah ditolak oleh admin.`;

        await client.query(
            `INSERT INTO notifications (
                user_id,
                title,
                message,
                type,
                is_read
            )

            VALUES (
                $1::INTEGER,
                $2::VARCHAR(255),
                $3::TEXT,
                $4::VARCHAR(50),
                FALSE
            )`,
            [
                report.user_id,
                title,
                message,
                "system"
            ]
        );

        // ==================================
        // SIMPAN SELURUH PERUBAHAN
        // ==================================

        await client.query("COMMIT");

        transactionStarted = false;

        console.log(
            `[VERIFIKASI LAPORAN] ` +
            `Report #${id} | ` +
            `Status: ${verificationStatus} | ` +
            `Admin #${adminId}`
        );

        return res.status(200).json({
            success: true,

            message: approved
                ? "Laporan berhasil disetujui"
                : "Laporan berhasil ditolak",

            data: report
        });

    } catch (error) {

        // ==================================
        // ROLLBACK JIKA TRANSAKSI GAGAL
        // ==================================

        if (client && transactionStarted) {
            try {
                await client.query("ROLLBACK");

                transactionStarted = false;

            } catch (rollbackError) {
                releaseError = rollbackError;

                console.error(
                    "[ROLLBACK ERROR]",
                    rollbackError.message
                );
            }
        }

        console.error(
            "[VERIFIKASI LAPORAN ERROR]",
            error.message
        );

        return next(error);

    } finally {

        // ==================================
        // MENGEMBALIKAN KONEKSI DATABASE
        // ==================================

        if (client) {
            client.release(releaseError);
        }
    }
};

// ==========================================
// EXPORT CONTROLLER
// ==========================================

module.exports = {
    getDashboard,
    getAllReports,
    getAllItems,
    getAllClaims,
    getAllUsers,
    getUserDetail,
    updateAdminUser,
    verifyReport
};
