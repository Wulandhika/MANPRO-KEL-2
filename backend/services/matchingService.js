
const pool = require("../config/db");

const {
    generateRecommendations,
    MATCH_THRESHOLD
} = require("./aiService");

// ==================================================
// FINDIT - AI MATCHING SERVICE
// Integrasi AI dengan PostgreSQL
// ==================================================

const ACTIVE_REPORT_STATUSES = [
    "pending",
    "matched"
];

const VALID_VERIFICATION_STATUSES = [
    "pending",
    "approved"
];

// ==================================================
// VALIDASI ID
// ==================================================

const validId = (value) => {
    const raw = String(value ?? "");
    const id = Number(raw);

    return (
        /^\d+$/.test(raw) &&
        Number.isInteger(id) &&
        id > 0 &&
        id <= 2147483647
    );
};

// ==================================================
// NORMALISASI TANGGAL
// ==================================================

const prepareDate = (value) => {
    if (!value) {
        return null;
    }

    if (value instanceof Date) {
        if (!Number.isFinite(value.getTime())) {
            return null;
        }

        const parts = new Intl.DateTimeFormat(
            "en-CA",
            {
                timeZone: "Asia/Jakarta",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }
        ).formatToParts(value);

        const get = (type) =>
            parts.find(
                part => part.type === type
            )?.value;

        return `${get("year")}-${get("month")}-${get("day")}`;
    }

    const date = String(value)
        .trim()
        .slice(0, 10);

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        date.startsWith("0000-") ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
    ) {
        return null;
    }

    return date;
};

// ==================================================
// MEMERIKSA STATUS LAPORAN
// ==================================================

const isActiveReport = (report) => {
    if (!report) {
        return false;
    }

    return (
        ACTIVE_REPORT_STATUSES.includes(
            report.status
        ) &&
        VALID_VERIFICATION_STATUSES.includes(
            report.verification_status
        )
    );
};

// ==================================================
// MEMPROSES REKOMENDASI LAPORAN
// ==================================================

const processReportMatching = async (report) => {

    // ==============================================
    // VALIDASI DATA LAPORAN
    // ==============================================

    if (
        !report ||
        !validId(report.id) ||
        !validId(report.user_id)
    ) {
        throw new Error(
            "Data laporan tidak valid"
        );
    }

    const client = await pool.connect();

    let transactionStarted = false;
    let releaseError;

    try {
        await client.query("BEGIN");

        transactionStarted = true;

        // ==========================================
        // MENGAMBIL DAN MENGUNCI DATA LAPORAN
        // ==========================================

        const reportResult = await client.query(
            `SELECT
                r.*,

                TO_CHAR(
                    r.lost_date,
                    'YYYY-MM-DD'
                ) AS matching_lost_date

             FROM reports r

             WHERE r.id = $1
             AND r.user_id = $2

             FOR UPDATE`,
            [
                report.id,
                report.user_id
            ]
        );

        const currentReport =
            reportResult.rows[0];

        if (!currentReport) {
            throw new Error(
                "Laporan tidak ditemukan"
            );
        }

        // ==========================================
        // MENCEGAH MATCHING LAPORAN NONAKTIF
        // ==========================================

        if (!isActiveReport(currentReport)) {

            // Hapus rekomendasi lama apabila
            // laporan sudah ditolak atau selesai.

            await client.query(
                `DELETE FROM recommendations

                 WHERE report_id = $1
                 AND user_id = $2`,
                [
                    currentReport.id,
                    currentReport.user_id
                ]
            );

            await client.query("COMMIT");

            transactionStarted = false;

            console.log(
                `[AI MATCHING SKIPPED] ` +
                `Report #${currentReport.id} | ` +
                `Status: ${currentReport.status} | ` +
                `Verifikasi: ${currentReport.verification_status}`
            );

            return {
                success: true,

                status: "skipped",

                report_id: currentReport.id,

                algorithm:
                    "TF-IDF + Cosine Similarity + Weighted Scoring",

                threshold: MATCH_THRESHOLD,

                total_candidates: 0,

                total_matches: 0,

                recommendations: [],

                message:
                    "Laporan sudah tidak aktif"
            };
        }

        // ==========================================
        // NORMALISASI TANGGAL KEHILANGAN
        // ==========================================

        const lostDate = prepareDate(
            currentReport.matching_lost_date
        );

        if (!lostDate) {
            throw new Error(
                "Tanggal kehilangan tidak valid"
            );
        }

        const normalizedReport = {
            ...currentReport,

            lost_date: lostDate
        };

        // ==========================================
        // MENGAMBIL BARANG TEMUAN
        // ==========================================

        // Kandidat hanya berasal dari barang
        // yang masih tersedia.
        //
        // Barang yang dikembalikan atau diarsipkan
        // tidak boleh direkomendasikan.
        //
        // Tanggal penemuan tidak boleh mendahului
        // tanggal kehilangan.

        const itemResult = await client.query(
            `SELECT
                id,
                item_name,
                category,
                color,
                brand,
                location,
                storage_location,

                TO_CHAR(
                    found_date,
                    'YYYY-MM-DD'
                ) AS found_date,

                found_time,
                description,
                status

             FROM items

             WHERE status = 'available'

             AND found_date >= $1::DATE

             ORDER BY id ASC

             FOR SHARE`,
            [lostDate]
        );

        // ==========================================
        // NORMALISASI DATA BARANG
        // ==========================================

        const candidates = itemResult.rows
            .map(item => ({
                ...item,

                found_date: prepareDate(
                    item.found_date
                )
            }))
            .filter(item =>
                item.status === "available" &&
                item.found_date !== null
            );

        // ==========================================
        // MENJALANKAN ALGORITMA AI
        // ==========================================

        const result = generateRecommendations(
            normalizedReport,
            candidates
        );

        if (
            !result ||
            result.success !== true ||
            !Array.isArray(result.recommendations)
        ) {
            throw new Error(
                "Hasil pencocokan AI tidak valid"
            );
        }

        // ==========================================
        // MENGHAPUS REKOMENDASI LAMA
        // ==========================================

        // Agar hasil rekomendasi tidak mengalami
        // duplikasi setelah pencocokan ulang.

        await client.query(
            `DELETE FROM recommendations

             WHERE report_id = $1
             AND user_id = $2`,
            [
                currentReport.id,
                currentReport.user_id
            ]
        );

        // ==========================================
        // MENYIAPKAN REKOMENDASI TERBAIK
        // ==========================================

        const savedRecommendations = [];

        const candidateIds = new Set(
            candidates.map(
                item => String(item.id)
            )
        );

        const uniqueItems = new Set();

        const recommendations = result.recommendations
            .filter(match => {

                const score = Number(
                    match.match_score
                );

                return (
                    validId(match.id) &&
                    candidateIds.has(
                        String(match.id)
                    ) &&
                    Number.isFinite(score) &&
                    score >= MATCH_THRESHOLD &&
                    score <= 100
                );
            })
            .sort(
                (a, b) =>
                    Number(b.match_score) -
                    Number(a.match_score)
            );

        // ==========================================
        // MENYIMPAN MAKSIMAL 5 REKOMENDASI
        // ==========================================

        for (const match of recommendations) {

            const itemId = String(match.id);

            if (uniqueItems.has(itemId)) {
                continue;
            }

            if (savedRecommendations.length >= 5) {
                break;
            }

            uniqueItems.add(itemId);

            const saved = await client.query(
                `INSERT INTO recommendations (
                    user_id,
                    report_id,
                    item_id,
                    similarity_score
                )

                VALUES (
                    $1,
                    $2,
                    $3,
                    $4
                )

                RETURNING *`,
                [
                    currentReport.user_id,
                    currentReport.id,
                    match.id,
                    match.match_score
                ]
            );

            const recommendation =
                saved.rows[0];

            savedRecommendations.push({

                recommendation_id:
                    recommendation.id,

                report_id:
                    currentReport.id,

                item_id:
                    match.id,

                item_name:
                    match.item_name,

                category:
                    match.category,

                color:
                    match.color,

                brand:
                    match.brand,

                location:
                    match.location,

                storage_location:
                    match.storage_location,

                found_date:
                    match.found_date,

                found_time:
                    match.found_time,

                similarity_score:
                    match.match_score,

                match_score:
                    match.match_score,

                match_level:
                    match.match_level,

                match_coverage:
                    match.match_coverage

            });
        }

        // ==========================================
        // SIMPAN TRANSAKSI
        // ==========================================

        await client.query("COMMIT");

        transactionStarted = false;

        // ==========================================
        // LOG HASIL PENCOCOKAN
        // ==========================================

        console.log(
            `[AI MATCHING] ` +
            `Report #${currentReport.id} | ` +
            `${currentReport.item_name} | ` +
            `${candidates.length} kandidat | ` +
            `${savedRecommendations.length} rekomendasi`
        );

        if (savedRecommendations.length > 0) {

            console.table(
                savedRecommendations.map(
                    item => ({
                        ID: item.item_id,

                        Barang: item.item_name,

                        Skor: item.match_score,

                        Coverage: item.match_coverage,

                        Level: item.match_level
                    })
                )
            );
        }

        // ==========================================
        // MENGEMBALIKAN HASIL MATCHING
        // ==========================================

        return {
            success: true,

            status: "completed",

            report_id:
                currentReport.id,

            algorithm:
                result.algorithm,

            threshold:
                result.threshold,

            total_candidates:
                candidates.length,

            total_matches:
                savedRecommendations.length,

            recommendations:
                savedRecommendations
        };

    } catch (error) {

        // ==========================================
        // ROLLBACK JIKA TERJADI ERROR
        // ==========================================

        if (transactionStarted) {
            try {
                await client.query(
                    "ROLLBACK"
                );

            } catch (rollbackError) {
                releaseError = rollbackError;

                console.error(
                    "[AI MATCHING ROLLBACK ERROR]",
                    rollbackError.message
                );
            }
        }

        console.error(
            "[AI MATCHING ERROR]",
            error.message
        );

        throw error;

    } finally {

        client.release(
            releaseError
        );
    }
};

// ==================================================
// MEMPERBARUI SELURUH REKOMENDASI AKTIF
// ==================================================

const refreshAllMatching = async () => {

    // ==============================================
    // MENGAMBIL SELURUH LAPORAN AKTIF
    // ==============================================

    const result = await pool.query(`
        SELECT
            id,
            user_id

        FROM reports

        WHERE status IN (
            'pending',
            'matched'
        )

        AND verification_status IN (
            'pending',
            'approved'
        )

        ORDER BY id ASC
    `);

    let processed = 0;
    let skipped = 0;
    let failed = 0;
    let totalMatches = 0;

    console.log(
        `[AI REFRESH] ` +
        `Memproses ${result.rows.length} laporan aktif`
    );

    // ==============================================
    // MENJALANKAN PENCOCOKAN ULANG
    // ==============================================

    for (const report of result.rows) {
        try {
            const matching =
                await processReportMatching(
                    report
                );

            if (matching.status === "skipped") {

                skipped++;

            } else {

                processed++;

                totalMatches +=
                    matching.total_matches;
            }

        } catch (error) {

            failed++;

            console.error(
                "[AUTO MATCHING ERROR]",
                report.id,
                error.message
            );
        }
    }

    // ==============================================
    // LOG HASIL REFRESH
    // ==============================================

    console.log(
        `[AI REFRESH COMPLETED] ` +
        `Berhasil: ${processed} | ` +
        `Dilewati: ${skipped} | ` +
        `Gagal: ${failed} | ` +
        `Total rekomendasi: ${totalMatches}`
    );

    return {
        success: failed === 0,

        status: failed === 0
            ? "completed"
            : "partial",

        processed_reports:
            processed,

        skipped_reports:
            skipped,

        failed_reports:
            failed,

        total_matches:
            totalMatches
    };
};

// ==================================================
// EXPORT
// ==================================================

module.exports = {
    processReportMatching,
    refreshAllMatching
};
