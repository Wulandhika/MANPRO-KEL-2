
const pool = require("../config/db");

const {
    refreshAllMatching
} = require("../services/matchingService");

// ==========================================
// ERROR HANDLER
// ==========================================

function fail(status, message) {
    const error = new Error(message);

    error.status = status;

    throw error;
}

// ==========================================
// VALIDASI ADMIN DAN ID
// ==========================================

function getId(req) {
    if (req.user?.role !== "admin") {
        fail(403, "Akses admin diperlukan");
    }

    const rawId = String(req.params.id);
    const id = Number(rawId);

    if (
        !/^\d+$/.test(rawId) ||
        !Number.isInteger(id) ||
        id < 1 ||
        id > 2147483647
    ) {
        fail(400, "ID tidak valid");
    }

    return id;
}

// ==========================================
// TRANSAKSI DATABASE
// ==========================================

async function transaction(work) {
    const client = await pool.connect();

    let started = false;

    try {
        await client.query("BEGIN");

        started = true;

        const result = await work(client);

        await client.query("COMMIT");

        started = false;

        return result;

    } catch (error) {
        if (started) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error(
                    "[ADMIN ROLLBACK ERROR]",
                    rollbackError.message
                );
            }
        }

        throw error;

    } finally {
        client.release();
    }
}

// ==========================================
// MEMPERBARUI REKOMENDASI AI
// ==========================================

async function matching() {
    try {
        return await refreshAllMatching();

    } catch (error) {
        console.error(
            "[ADMIN MATCHING ERROR]",
            error.message
        );

        return {
            success: false,
            message:
                "Perubahan tersimpan, rekomendasi gagal diperbarui"
        };
    }
}

// ==========================================
// VALIDASI DATA LAPORAN
// ==========================================

function readReport(body) {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        fail(400, "Data laporan tidak valid");
    }

    const rules = {
        item_name: 150,
        category: 100,
        color: 100,
        brand: 100,
        location: 255,
        lost_date: 10,
        time_range: 100,
        description: 5000
    };

    const labels = {
        item_name: "Nama barang",
        category: "Kategori",
        color: "Warna",
        brand: "Merek",
        location: "Lokasi",
        lost_date: "Tanggal kehilangan",
        time_range: "Rentang waktu",
        description: "Deskripsi"
    };

    const data = {};

    for (const [key, max] of Object.entries(rules)) {
        const raw = body[key];

        // Merek bersifat opsional.

        if (key === "brand" && raw == null) {
            data[key] = "";
            continue;
        }

        if (typeof raw !== "string") {
            fail(
                400,
                `${labels[key]} tidak valid`
            );
        }

        const value = raw.trim();

        if (key !== "brand" && !value) {
            fail(
                400,
                `${labels[key]} wajib diisi`
            );
        }

        if (value.length > max) {
            fail(
                400,
                `${labels[key]} maksimal ${max} karakter`
            );
        }

        data[key] = value;
    }

    // Validasi panjang deskripsi.

    if (data.description.length < 10) {
        fail(
            400,
            "Deskripsi minimal 10 karakter"
        );
    }

    // Validasi tanggal kehilangan.

    const date = new Date(
        `${data.lost_date}T00:00:00Z`
    );

    const today = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(data.lost_date) ||
        data.lost_date.startsWith("0000-") ||
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== data.lost_date
    ) {
        fail(
            400,
            "Tanggal kehilangan tidak valid"
        );
    }

    if (data.lost_date > today) {
        fail(
            400,
            "Tanggal kehilangan tidak boleh melebihi hari ini"
        );
    }

    return data;
}

// ==========================================
// MENGUNCI LAPORAN SAAT TRANSAKSI
// ==========================================

async function lockReport(client, id) {
    const result = await client.query(
        `SELECT *
         FROM reports
         WHERE id = $1
         FOR UPDATE`,
        [id]
    );

    if (!result.rowCount) {
        fail(404, "Laporan tidak ditemukan");
    }

    return result.rows[0];
}

// ==========================================
// MEMPERBARUI LAPORAN KEHILANGAN
// ==========================================

const updateReport = async (req, res, next) => {
    try {
        const id = getId(req);

        const data = readReport(req.body);

        const report = await transaction(
            async (client) => {

                const current = await lockReport(
                    client,
                    id
                );

                // Hanya laporan aktif dan belum
                // diverifikasi yang boleh diedit.

                if (
                    current.verification_status !== "pending" ||
                    !["pending", "matched"].includes(current.status)
                ) {
                    fail(
                        409,
                        "Hanya laporan aktif yang belum diverifikasi dapat diedit"
                    );
                }

                const result = await client.query(
                    `UPDATE reports SET
                        item_name = $1,
                        category = $2,
                        color = $3,
                        brand = $4,
                        location = $5,
                        lost_date = $6,
                        time_range = $7,
                        description = $8,
                        status = 'pending',
                        updated_at = NOW()

                     WHERE id = $9

                     RETURNING *`,
                    [
                        data.item_name,
                        data.category,
                        data.color,
                        data.brand,
                        data.location,
                        data.lost_date,
                        data.time_range,
                        data.description,
                        id
                    ]
                );

                // Hapus rekomendasi lama karena
                // informasi laporan telah berubah.

                await client.query(
                    `DELETE FROM recommendations
                     WHERE report_id = $1`,
                    [id]
                );

                return result.rows[0];
            }
        );

        // Jalankan pencocokan ulang setelah
        // transaksi berhasil disimpan.

        const ai = await matching();

        return res.status(200).json({
            success: true,
            message: "Laporan berhasil diperbarui",
            data: report,
            matching: ai
        });

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENYELESAIKAN LAPORAN KEHILANGAN
// ==========================================

const closeReport = async (req, res, next) => {
    try {
        const id = getId(req);

        const report = await transaction(
            async (client) => {

                const current = await lockReport(
                    client,
                    id
                );

                // Laporan harus sudah disetujui
                // dan masih aktif.

                if (
                    current.verification_status !== "approved" ||
                    !["pending", "matched"].includes(current.status)
                ) {
                    fail(
                        409,
                        "Hanya laporan aktif yang telah disetujui dapat ditutup"
                    );
                }

                const result = await client.query(
                    `UPDATE reports
                     SET
                        status = 'closed',
                        updated_at = NOW()
                     WHERE id = $1
                     RETURNING *`,
                    [id]
                );

                // Hentikan rekomendasi laporan
                // yang sudah diselesaikan.

                await client.query(
                    `DELETE FROM recommendations
                     WHERE report_id = $1`,
                    [id]
                );

                // Berikan notifikasi kepada
                // pemilik laporan.

                await client.query(
                    `INSERT INTO notifications (
                        user_id,
                        title,
                        message,
                        type,
                        is_read
                    )
                    VALUES (
                        $1,
                        $2,
                        $3,
                        'system',
                        FALSE
                    )`,
                    [
                        current.user_id,
                        "Laporan Selesai",
                        `Laporan ${current.item_name} telah ditutup oleh petugas.`
                    ]
                );

                return result.rows[0];
            }
        );

        return res.status(200).json({
            success: true,
            message: "Laporan berhasil ditutup",
            data: report
        });

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGHAPUS LAPORAN KEHILANGAN
// ==========================================

const deleteReport = async (req, res, next) => {
    try {
        const id = getId(req);

        await transaction(
            async (client) => {

                const current = await lockReport(
                    client,
                    id
                );

                // Laporan hanya dapat dihapus jika
                // belum diverifikasi atau ditolak.

                const eligible =
                    (
                        current.verification_status === "pending" &&
                        ["pending", "matched"].includes(current.status)
                    ) ||
                    (
                        current.verification_status === "rejected" &&
                        current.status === "rejected"
                    );

                if (!eligible) {
                    fail(
                        409,
                        "Laporan yang sudah disetujui atau selesai harus dipertahankan dalam riwayat"
                    );
                }

                // Hapus rekomendasi terkait.

                await client.query(
                    `DELETE FROM recommendations
                     WHERE report_id = $1`,
                    [id]
                );

                // Hapus laporan.

                await client.query(
                    `DELETE FROM reports
                     WHERE id = $1`,
                    [id]
                );
            }
        );

        return res.status(200).json({
            success: true,
            message: "Laporan berhasil dihapus",
            data: {
                id
            }
        });

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// MENGARSIPKAN BARANG TEMUAN
// ==========================================

const archiveItem = async (req, res, next) => {
    try {
        const id = getId(req);

        const item = await transaction(
            async (client) => {

                // Kunci data barang agar perubahan
                // status tidak berlangsung bersamaan.

                const current = await client.query(
                    `SELECT id, status
                     FROM items
                     WHERE id = $1
                     FOR UPDATE`,
                    [id]
                );

                if (!current.rowCount) {
                    fail(
                        404,
                        "Barang tidak ditemukan"
                    );
                }

                if (
                    current.rows[0].status !== "available"
                ) {
                    fail(
                        409,
                        "Barang tidak dapat diarsipkan"
                    );
                }

                // Periksa seluruh riwayat klaim
                // yang berkaitan dengan barang.

                const claims = await client.query(
                    `SELECT 1
                     FROM claims
                     WHERE item_id = $1
                     LIMIT 1`,
                    [id]
                );

                if (claims.rowCount) {
                    fail(
                        409,
                        "Barang mempunyai riwayat klaim dan tidak dapat diarsipkan melalui menu ini"
                    );
                }

                // Arsipkan tanpa menghapus data
                // barang dari database.

                const result = await client.query(
                    `UPDATE items
                     SET
                        status = 'archived',
                        updated_at = NOW()

                     WHERE id = $1

                     RETURNING *`,
                    [id]
                );

                // Hapus rekomendasi yang mengarah
                // pada barang yang diarsipkan.

                await client.query(
                    `DELETE FROM recommendations
                     WHERE item_id = $1`,
                    [id]
                );

                return result.rows[0];
            }
        );

        // Perbarui rekomendasi barang lain.

        const ai = await matching();

        return res.status(200).json({
            success: true,
            message: "Barang berhasil diarsipkan",
            data: item,
            matching: ai
        });

    } catch (error) {
        return next(error);
    }
};

// ==========================================
// EXPORT CONTROLLER
// ==========================================

module.exports = {
    updateReport,
    closeReport,
    deleteReport,
    archiveItem
};
