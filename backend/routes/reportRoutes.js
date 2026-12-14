
const express = require("express");
const multer = require("multer");

const authMiddleware = require(
    "../middleware/authMiddleware"
);

const {
    validateRequired
} = require("../middleware/validationMiddleware");

const {
    createReport,
    getMyReports,
    getReportDetail,
    updateReport,
    deleteReport
} = require("../controllers/reportController");

const router = express.Router();

// ==========================================
// KONFIGURASI UPLOAD FOTO
// ==========================================

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
        fields: 20,
        fieldSize: 16384
    },

    fileFilter: (req, file, cb) => {
        if (!allowedTypes.includes(file.mimetype)) {
            const error = new Error(
                "Foto harus berformat JPG, PNG, atau WebP"
            );

            error.status = 400;

            return cb(error);
        }

        cb(null, true);
    }
});

// ==========================================
// PENANGANAN ERROR UPLOAD FOTO
// ==========================================

function uploadPhoto(req, res, next) {
    upload.single("photo")(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {

            if (error.code === "LIMIT_FILE_SIZE") {
                return res.status(413).json({
                    success: false,
                    message: "Ukuran foto maksimal 5 MB"
                });
            }

            if (
                error.code === "LIMIT_UNEXPECTED_FILE" ||
                error.code === "LIMIT_FILE_COUNT"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Hanya satu foto barang yang diperbolehkan"
                });
            }

            return res.status(400).json({
                success: false,
                message: "Data upload melebihi batas yang diizinkan"
            });
        }

        return next(error);
    });
}

// ==========================================
// PEMERIKSAAN FORMAT FOTO
// ==========================================

function detectImageType(buffer) {
    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length < 12
    ) {
        return null;
    }

    // JPEG

    if (
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    // PNG

    if (
        buffer.subarray(0, 8).equals(
            Buffer.from([
                0x89,
                0x50,
                0x4e,
                0x47,
                0x0d,
                0x0a,
                0x1a,
                0x0a
            ])
        )
    ) {
        return "image/png";
    }

    // WEBP

    if (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

// ==========================================
// VALIDASI ID LAPORAN
// ==========================================

function validateReportId(req, res, next) {
    const rawId = String(req.params.id);
    const id = Number(rawId);

    if (
        !/^\d+$/.test(rawId) ||
        !Number.isInteger(id) ||
        id < 1 ||
        id > 2147483647
    ) {
        return res.status(400).json({
            success: false,
            message: "ID laporan tidak valid"
        });
    }

    next();
}

// ==========================================
// VALIDASI REQUEST BODY
// ==========================================

function validateBody(req, res, next) {
    if (
        !req.body ||
        typeof req.body !== "object" ||
        Array.isArray(req.body)
    ) {
        return res.status(400).json({
            success: false,
            message: "Data laporan tidak valid"
        });
    }

    next();
}

// ==========================================
// PERSIAPAN FOTO LAPORAN
// ==========================================

function preparePhoto(req, res, next) {

    // Foto hanya diterima melalui upload file.
    // URL foto tidak boleh dimasukkan langsung.

    delete req.body.image_url;

    // Foto bersifat opsional.

    if (!req.file) {
        req.body.image_url = null;

        return next();
    }

    // Validasi ukuran foto.

    if (
        req.file.size === 0 ||
        req.file.size > MAX_FILE_SIZE
    ) {
        return res.status(400).json({
            success: false,
            message: "Ukuran foto tidak valid"
        });
    }

    // Memeriksa kesesuaian format foto.

    const actualType = detectImageType(
        req.file.buffer
    );

    if (
        !actualType ||
        actualType !== req.file.mimetype
    ) {
        return res.status(400).json({
            success: false,
            message: "Format isi foto tidak valid"
        });
    }

    // Konversi foto menjadi Base64
    // untuk disimpan di PostgreSQL.

    req.body.image_url =
        `data:${actualType};base64,` +
        req.file.buffer.toString("base64");

    next();
}

// ==========================================
// VALIDASI DATA LAPORAN
// ==========================================

const reportValidation = validateRequired(
    "category",
    "item_name",
    "location",
    "lost_date",
    "time_range"
);

// ==========================================
// MELINDUNGI DATA YANG DIKELOLA SERVER
// ==========================================

function protectReportFields(req, res, next) {
    // Pengguna tidak boleh menentukan sendiri
    // pemilik laporan atau keputusan verifikasi.

    delete req.body.id;
    delete req.body.user_id;
    delete req.body.status;
    delete req.body.verification_status;
    delete req.body.verified_at;
    delete req.body.verified_by;
    delete req.body.created_at;
    delete req.body.updated_at;

    next();
}

// ==========================================
// VALIDASI EDIT LAPORAN
// ==========================================

function prepareUpdate(req, res, next) {

    // Penggantian foto laporan kehilangan
    // belum didukung oleh reportModel.update.
    // Foto lama harus tetap dipertahankan.

    if (
        req.is("multipart/form-data") ||
        req.body.image_url != null ||
        req.body.photo_url != null ||
        req.body.photoUpload != null
    ) {
        return res.status(400).json({
            success: false,
            message: "Penggantian foto laporan belum tersedia"
        });
    }

    delete req.body.image_url;
    delete req.body.photo_url;
    delete req.body.photoUpload;

    next();
}

// ==========================================
// SEMUA ENDPOINT WAJIB LOGIN
// ==========================================

router.use(authMiddleware);

// ==========================================
// MEMBUAT LAPORAN KEHILANGAN
// ==========================================

// Mendukung laporan dengan atau tanpa foto.

router.post(
    "/",
    uploadPhoto,
    validateBody,
    protectReportFields,
    preparePhoto,
    reportValidation,
    createReport
);

// ==========================================
// MENGAMBIL LAPORAN SENDIRI
// ==========================================

router.get(
    "/my",
    getMyReports
);

// ==========================================
// MELIHAT DETAIL LAPORAN
// ==========================================

router.get(
    "/:id",
    validateReportId,
    getReportDetail
);

// ==========================================
// MEMPERBARUI LAPORAN
// ==========================================

router.put(
    "/:id",
    validateReportId,
    validateBody,
    protectReportFields,
    prepareUpdate,
    reportValidation,
    updateReport
);

// ==========================================
// MENGHAPUS LAPORAN
// ==========================================

router.delete(
    "/:id",
    validateReportId,
    deleteReport
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
