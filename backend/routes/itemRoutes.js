const express = require("express");
const multer = require("multer");

const authMiddleware = require(
    "../middleware/authMiddleware"
);

const {
    adminOnly
} = require("../middleware/roleMiddleware");

const {
    createItem,
    getAllItems,
    getItemDetail,
    updateItem
} = require("../controllers/itemController");

const {
    archiveItem
} = require("../controllers/adminManagementController");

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
// PENANGANAN UPLOAD FOTO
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
// VALIDASI ID BARANG
// ==========================================

function validateItemId(req, res, next) {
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
            message: "ID barang tidak valid"
        });
    }

    next();
}

// ==========================================
// PERSIAPAN DATA BARANG
// ==========================================

function prepareItem(req, res, next) {
    req.body = req.body || {};

    if (
        typeof req.body !== "object" ||
        Array.isArray(req.body)
    ) {
        return res.status(400).json({
            success: false,
            message: "Data barang tidak valid"
        });
    }

    // Foto hanya diterima melalui upload file.
    // Pengguna tidak dapat memasukkan image_url
    // secara langsung.

    delete req.body.image_url;

    // ======================================
    // PEMROSESAN FOTO
    // ======================================

    if (req.file) {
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

        if (
            req.file.size === 0 ||
            req.file.size > MAX_FILE_SIZE
        ) {
            return res.status(400).json({
                success: false,
                message: "Ukuran foto tidak valid"
            });
        }

        req.body.image_url =
            `data:${actualType};base64,` +
            req.file.buffer.toString("base64");
    }

    // ======================================
    // VALIDASI DATA TAMBAHAN
    // ======================================

    const optionalFields = {
        private_description: 1500,
        finder_name: 100
    };

    for (const [field, max] of Object.entries(
        optionalFields
    )) {
        if (req.body[field] == null) {
            continue;
        }

        if (
            typeof req.body[field] !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Format data tambahan tidak valid"
            });
        }

        req.body[field] =
            req.body[field].trim();

        if (req.body[field].length > max) {
            return res.status(400).json({
                success: false,

                message:
                    field === "private_description"
                        ? "Ciri khusus maksimal 1500 karakter"
                        : "Nama penemu maksimal 100 karakter"
            });
        }
    }

    next();
}

// ==========================================
// SEMUA ENDPOINT WAJIB LOGIN
// ==========================================

router.use(authMiddleware);

// ==========================================
// ENDPOINT USER DAN ADMIN
// ==========================================

// Menampilkan katalog barang temuan

router.get(
    "/",
    getAllItems
);

// Mencari barang temuan

router.get(
    "/search",
    getAllItems
);

// Melihat detail barang temuan

router.get(
    "/:id",
    validateItemId,
    getItemDetail
);

// Melaporkan barang ditemukan
// Mendukung laporan dengan atau tanpa foto

router.post(
    "/",
    uploadPhoto,
    prepareItem,
    createItem
);

// ==========================================
// ENDPOINT KHUSUS ADMIN
// ==========================================

// Memperbarui data barang temuan

router.put(
    "/:id",
    adminOnly,
    validateItemId,
    uploadPhoto,
    prepareItem,
    updateItem
);

// Mengarsipkan barang temuan
// Menggunakan aturan pengarsipan yang sama
// dengan adminRoutes.js.

router.delete(
    "/:id",
    adminOnly,
    validateItemId,
    archiveItem
);

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
