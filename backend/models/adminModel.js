
const db = require("../config/db");

// ==========================================
// ADMIN UTAMA
// ==========================================

const PRIMARY_ADMIN_EMAIL = "admin123@umy.ac.id";

function isPrimaryAdmin(user) {
    return String(user?.email || "")
        .trim()
        .toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

// ==========================================
// ERROR HANDLER
// ==========================================

function fail(status, message) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

// ==========================================
// STATISTIK DASHBOARD
// ==========================================

const getDashboardStats = async () => {
    const result = await db.query(`
        SELECT
            (SELECT COUNT(*) FROM users)::int
                AS total_users,

            (SELECT COUNT(*) FROM reports)::int
                AS total_reports,

            (SELECT COUNT(*) FROM items)::int
                AS total_items,

            (SELECT COUNT(*) FROM claims)::int
                AS total_claims,

            (SELECT COUNT(*) FROM claims
             WHERE status = 'pending')::int
                AS pending_claims,

            (SELECT COUNT(*) FROM claims
             WHERE status = 'approved')::int
                AS approved_claims,

            (SELECT COUNT(*) FROM claims
             WHERE status = 'rejected')::int
                AS rejected_claims
    `);

    return result.rows[0];
};

// ==========================================
// DATA LAPORAN
// ==========================================

const getAllReports = async () => {
    const result = await db.query(`
        SELECT
            r.*,
            u.name AS user_name,
            u.email AS user_email

        FROM reports r

        LEFT JOIN users u
            ON u.id = r.user_id

        ORDER BY
            r.created_at DESC,
            r.id DESC
    `);

    return result.rows;
};

// ==========================================
// DATA BARANG
// ==========================================

const getAllItems = async () => {
    const result = await db.query(`
        SELECT
            i.*,
            u.name AS user_name,
            u.email AS user_email

        FROM items i

        LEFT JOIN users u
            ON u.id = i.created_by

        ORDER BY
            i.created_at DESC,
            i.id DESC
    `);

    return result.rows;
};

// ==========================================
// DATA KLAIM
// ==========================================

const getAllClaims = async () => {
    const result = await db.query(`
        SELECT
            c.*,
            u.name AS user_name,
            u.email AS user_email,
            i.item_name

        FROM claims c

        LEFT JOIN users u
            ON u.id = c.user_id

        LEFT JOIN items i
            ON i.id = c.item_id

        ORDER BY
            c.created_at DESC,
            c.id DESC
    `);

    return result.rows;
};

// ==========================================
// KOLOM DATA PENGGUNA
// ==========================================

const userColumns = `
    u.id,
    u.name,
    u.email,
    u.nim_nip,
    u.role,
    u.is_active,
    u.created_at,

    (
        (SELECT COUNT(*)
         FROM reports r
         WHERE r.user_id = u.id)

        +

        (SELECT COUNT(*)
         FROM items i
         WHERE i.created_by = u.id)

    )::int AS report_count,

    NULL::timestamp AS last_login
`;

// ==========================================
// MENGAMBIL SELURUH PENGGUNA
// ==========================================

const getAllUsers = async () => {
    const result = await db.query(`
        SELECT ${userColumns}

        FROM users u

        ORDER BY
            LOWER(u.name) ASC,
            u.id ASC
    `);

    return result.rows.map(user => ({
        ...user,
        is_primary_admin: isPrimaryAdmin(user)
    }));
};

// ==========================================
// DETAIL PENGGUNA
// ==========================================

const getUserById = async (id) => {
    const result = await db.query(
        `SELECT ${userColumns}
         FROM users u
         WHERE u.id = $1`,
        [id]
    );

    const user = result.rows[0];

    if (!user) {
        return null;
    }

    return {
        ...user,
        is_primary_admin: isPrimaryAdmin(user)
    };
};

// ==========================================
// VALIDASI ID
// ==========================================

function validateId(value) {
    const raw = String(value ?? "");
    const id = Number(raw);

    if (
        !/^\d+$/.test(raw) ||
        !Number.isInteger(id) ||
        id < 1 ||
        id > 2147483647
    ) {
        fail(400, "ID pengguna tidak valid");
    }

    return id;
}

// ==========================================
// UPDATE ROLE DAN STATUS PENGGUNA
// ==========================================

const updateAdminUser = async (
    userId,
    changes,
    adminId
) => {
    const targetId = validateId(userId);
    const actorId = validateId(adminId);

    // Validasi request.

    if (
        !changes ||
        typeof changes !== "object" ||
        Array.isArray(changes)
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

    const fields = Object.keys(changes);

    if (fields.length === 0) {
        fail(
            400,
            "Tidak ada data yang diubah"
        );
    }

    if (
        fields.some(
            field => !allowedFields.includes(field)
        )
    ) {
        fail(
            400,
            "Terdapat perubahan yang tidak diizinkan"
        );
    }

    const changeRole =
        Object.prototype.hasOwnProperty.call(
            changes,
            "role"
        );

    const changeStatus =
        Object.prototype.hasOwnProperty.call(
            changes,
            "is_active"
        );

    // Validasi role.

    if (
        changeRole &&
        !["admin", "user"].includes(changes.role)
    ) {
        fail(
            400,
            "Role harus admin atau user"
        );
    }

    // Validasi status akun.

    if (
        changeStatus &&
        typeof changes.is_active !== "boolean"
    ) {
        fail(
            400,
            "Status akun harus berupa boolean"
        );
    }

    // Admin tidak boleh mengubah akun sendiri.

    if (targetId === actorId) {
        fail(
            403,
            "Admin tidak dapat mengubah role atau status akunnya sendiri"
        );
    }

    // ======================================
    // TRANSAKSI DATABASE
    // ======================================

    const client = await db.connect();

    let transactionStarted = false;
    let releaseError;

    try {
        await client.query("BEGIN");

        transactionStarted = true;

        await client.query(`
            LOCK TABLE users
            IN SHARE ROW EXCLUSIVE MODE
        `);

        // ==================================
        // MEMERIKSA ADMIN YANG SEDANG LOGIN
        // ==================================

        const adminResult = await client.query(
            `SELECT
                id,
                name,
                email,
                role,
                is_active

             FROM users

             WHERE id = $1`,
            [actorId]
        );

        const admin = adminResult.rows[0];

        if (
            !admin ||
            admin.role !== "admin" ||
            admin.is_active !== true
        ) {
            fail(
                403,
                "Akses admin diperlukan"
            );
        }

        const primaryAdmin = isPrimaryAdmin(admin);

        // ==================================
        // MEMERIKSA AKUN TUJUAN
        // ==================================

        const userResult = await client.query(
            `SELECT
                id,
                name,
                email,
                role,
                is_active

             FROM users

             WHERE id = $1

             FOR UPDATE`,
            [targetId]
        );

        if (userResult.rowCount === 0) {
            fail(
                404,
                "Pengguna tidak ditemukan"
            );
        }

        const currentUser = userResult.rows[0];

        // ==================================
        // PERLINDUNGAN ADMIN UTAMA
        // ==================================

        // Admin utama tidak boleh diturunkan
        // menjadi User atau dinonaktifkan.

        if (isPrimaryAdmin(currentUser)) {
            fail(
                403,
                "Role dan status akun Admin utama tidak dapat diubah"
            );
        }

        // ==================================
        // PEMBATASAN ADMIN TAMBAHAN
        // ==================================

        // Hanya Admin utama yang berhak
        // mengubah role pengguna.

        if (changeRole && !primaryAdmin) {
            fail(
                403,
                "Hanya Admin utama yang dapat mengubah role pengguna"
            );
        }

        // Admin tambahan tidak boleh
        // mengelola status akun Admin lain.

        if (
            currentUser.role === "admin" &&
            !primaryAdmin
        ) {
            fail(
                403,
                "Hanya Admin utama yang dapat mengelola akun Admin lainnya"
            );
        }

        // ==================================
        // MENENTUKAN DATA BARU
        // ==================================

        const nextRole = changeRole
            ? changes.role
            : currentUser.role;

        const nextStatus = changeStatus
            ? changes.is_active
            : currentUser.is_active;

        // ==================================
        // PERLINDUNGAN ADMIN AKTIF TERAKHIR
        // ==================================

        const mengurangiAdminAktif =
            currentUser.role === "admin" &&
            currentUser.is_active === true &&
            (
                nextRole !== "admin" ||
                nextStatus !== true
            );

        if (mengurangiAdminAktif) {
            const result = await client.query(`
                SELECT COUNT(*)::int
                    AS total_admin

                FROM users

                WHERE role = 'admin'
                AND is_active = TRUE
            `);

            const totalAdmin =
                result.rows[0].total_admin;

            if (totalAdmin <= 1) {
                fail(
                    409,
                    "Admin aktif terakhir tidak dapat dihapus hak aksesnya"
                );
            }
        }

        // ==================================
        // SIMPAN PERUBAHAN
        // ==================================

        if (
            nextRole !== currentUser.role ||
            nextStatus !== currentUser.is_active
        ) {
            await client.query(
                `UPDATE users

                 SET
                    role = $1,
                    is_active = $2

                 WHERE id = $3`,
                [
                    nextRole,
                    nextStatus,
                    targetId
                ]
            );
        }

        // ==================================
        // AMBIL DATA TERBARU
        // ==================================

        const updatedResult = await client.query(
            `SELECT ${userColumns}
             FROM users u
             WHERE u.id = $1`,
            [targetId]
        );

        const updatedUser =
            updatedResult.rows[0];

        if (!updatedUser) {
            fail(
                500,
                "Data pengguna gagal diperbarui"
            );
        }

        // ==================================
        // COMMIT
        // ==================================

        await client.query("COMMIT");

        transactionStarted = false;

        return {
            ...updatedUser,
            is_primary_admin:
                isPrimaryAdmin(updatedUser)
        };

    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query("ROLLBACK");

            } catch (rollbackError) {
                releaseError = rollbackError;

                console.error(
                    "[ADMIN USER ROLLBACK ERROR]",
                    rollbackError.message
                );
            }
        }

        throw error;

    } finally {
        client.release(releaseError);
    }
};

// ==========================================
// EXPORT MODEL
// ==========================================

module.exports = {
    getDashboardStats,
    getAllReports,
    getAllItems,
    getAllClaims,
    getAllUsers,
    getUserById,
    updateAdminUser
};
