
require("dotenv").config();

const pool = require("../config/db");

const {
    refreshAllMatching
} = require("../services/matchingService");

const {
    calculateMatchDetails,
    MATCH_THRESHOLD
} = require("../ai/weightedScoring");

// ==================================================
// PEMERIKSAAN DETAIL AI
// ==================================================

async function inspectReport(reportId) {

    const reportResult = await pool.query(
        `SELECT *,
            TO_CHAR(
                lost_date,
                'YYYY-MM-DD'
            ) AS lost_date
         FROM reports
         WHERE id = $1`,
        [reportId]
    );

    const report = reportResult.rows[0];

    if (!report) {
        console.log(
            "Laporan tidak ditemukan:",
            reportId
        );

        return;
    }

    console.log("\n=== LAPORAN KEHILANGAN ===");

    console.table([{
        ID: report.id,
        Barang: report.item_name,
        Kategori: report.category,
        Warna: report.color,
        Merek: report.brand,
        Lokasi: report.location,
        Tanggal: report.lost_date,
        Status: report.status,
        Verifikasi: report.verification_status
    }]);

    // ==============================================
    // MENGAMBIL BARANG TEMUAN
    // ==============================================

    const itemResult = await pool.query(`
        SELECT
            id,
            item_name,
            category,
            color,
            brand,
            location,
            description,
            status,

            TO_CHAR(
                found_date,
                'YYYY-MM-DD'
            ) AS found_date

        FROM items

        ORDER BY id ASC
    `);

    const reportActive =
        ["pending", "matched"].includes(
            report.status
        ) &&
        ["pending", "approved"].includes(
            report.verification_status
        );

    // ==============================================
    // MENGHITUNG SKOR SETIAP BARANG
    // ==============================================

    const results = itemResult.rows.map(item => {

        const result = calculateMatchDetails(
            report,
            item
        );

        let alasan;

        if (!reportActive) {
            alasan = "Laporan tidak aktif";

        } else if (item.status !== "available") {
            alasan = "Barang tidak tersedia";

        } else if (
            !item.found_date ||
            !report.lost_date
        ) {
            alasan = "Tanggal tidak tersedia";

        } else if (
            item.found_date < report.lost_date
        ) {
            alasan = "Ditemukan sebelum tanggal hilang";

        } else if (
            result.score < MATCH_THRESHOLD
        ) {
            alasan = "Skor di bawah threshold";

        } else {
            alasan = "Lolos kandidat";
        }

        return {
            ID: item.id,
            Barang: item.item_name,
            Kategori: item.category,
            Warna: item.color,
            Tanggal: item.found_date,
            Status: item.status,
            Skor: result.score,
            Coverage: result.coverage,
            Keterangan: alasan
        };
    });

    results.sort(
        (a, b) => b.Skor - a.Skor
    );

    console.log("\n=== HASIL ANALISIS AI ===");

    console.log(
        "Threshold:",
        MATCH_THRESHOLD
    );

    console.table(results);

    // ==============================================
    // MELIHAT REKOMENDASI YANG TERSIMPAN
    // ==============================================

    const savedResult = await pool.query(
        `SELECT
            r.report_id,
            r.item_id,
            i.item_name,
            r.similarity_score AS match_score

         FROM recommendations r

         INNER JOIN items i
            ON i.id = r.item_id

         WHERE r.report_id = $1

         ORDER BY
            r.similarity_score DESC`,
        [reportId]
    );

    console.log(
        "\n=== REKOMENDASI TERSIMPAN ==="
    );

    if (savedResult.rows.length === 0) {
        console.log(
            "Belum ada rekomendasi untuk laporan ini."
        );
    } else {
        console.table(savedResult.rows);
    }
}

// ==================================================
// MENJALANKAN PENCOCOKAN ULANG
// ==================================================

async function main() {

    try {

        const reportId = Number(
            process.argv[2] || 7
        );

        if (
            !Number.isInteger(reportId) ||
            reportId < 1 ||
            reportId > 2147483647
        ) {
            throw new Error(
                "ID laporan tidak valid."
            );
        }

        console.log(
            "\n===================================="
        );

        console.log(
            "FINDIT - REFRESH AI MATCHING"
        );

        console.log(
            "===================================="
        );

        // Memastikan database terhubung.

        await pool.query("SELECT 1");

        console.log(
            "[OK] Database terhubung."
        );

        console.log(
            "\nMemulai pencocokan ulang..."
        );

        const result =
            await refreshAllMatching();

        console.log(
            "\n=== HASIL REFRESH MATCHING ==="
        );

        console.table([result]);

        // Memeriksa laporan yang dipilih.

        await inspectReport(reportId);

        if (result.success !== true) {
            process.exitCode = 1;

            console.log(
                "\nPencocokan selesai dengan beberapa kegagalan."
            );
        } else {
            console.log(
                "\nPencocokan ulang selesai."
            );
        }

    } catch (error) {

        console.error(
            "\n[ERROR]",
            error.message
        );

        process.exitCode = 1;

    } finally {

        await pool.end();
    }
}

main();
