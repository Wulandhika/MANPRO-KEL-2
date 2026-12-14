
const pool = require("../config/db");

// ==========================================
// KOLOM YANG BOLEH DITAMPILKAN KE USER
// ==========================================

// Ciri rahasia dan nama penemu tidak
// disertakan dalam katalog publik.

const publicColumns = `
    id,
    item_name,
    category,
    color,
    brand,
    location,
    storage_location,
    found_date,
    found_time,
    description,
    image_url,
    status,
    created_by,
    created_at
`;

// ==========================================
// MENAMBAHKAN BARANG TEMUAN
// ==========================================

const create = async (data) => {
    const result = await pool.query(
        `INSERT INTO items (
            item_name,
            category,
            color,
            brand,
            location,
            storage_location,
            found_date,
            found_time,
            description,
            status,
            created_by,
            image_url,
            private_description,
            finder_name
        )
        VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10,
            $11, $12, $13, $14
        )
        RETURNING ${publicColumns}`,
        [
            data.item_name,
            data.category,
            data.color || "",
            data.brand || "",
            data.location,
            data.storage_location,
            data.found_date,
            data.found_time,
            data.description || "",
            "available",
            data.created_by,
            data.image_url || null,
            data.private_description || null,
            data.finder_name || null
        ]
    );

    return result.rows[0];
};

// ==========================================
// MENAMPILKAN DAN MENCARI BARANG
// ==========================================

const findAll = async (filters = {}) => {
    let query = `
        SELECT ${publicColumns}
        FROM items
        WHERE status = 'available'
    `;

    const values = [];

    // Pencarian berdasarkan kata kunci
    if (filters.search) {
        values.push(`%${filters.search}%`);

        query += `
            AND (
                item_name ILIKE $${values.length}
                OR category ILIKE $${values.length}
                OR color ILIKE $${values.length}
                OR brand ILIKE $${values.length}
                OR location ILIKE $${values.length}
                OR description ILIKE $${values.length}
            )
        `;
    }

    // Filter kategori
    if (filters.category) {
        values.push(filters.category);

        query += `
            AND category = $${values.length}
        `;
    }

    // Filter warna
    if (filters.color) {
        values.push(filters.color);

        query += `
            AND color = $${values.length}
        `;
    }

    // Filter merek
    if (filters.brand) {
        values.push(`%${filters.brand}%`);

        query += `
            AND brand ILIKE $${values.length}
        `;
    }

    // Filter lokasi
    if (filters.location) {
        values.push(filters.location);

        query += `
            AND location = $${values.length}
        `;
    }

    // Filter tanggal awal
    if (filters.start_date) {
        values.push(filters.start_date);

        query += `
            AND found_date >= $${values.length}
        `;
    }

    // Filter tanggal akhir
    if (filters.end_date) {
        values.push(filters.end_date);

        query += `
            AND found_date <= $${values.length}
        `;
    }

    // Pengurutan
    const sort =
        filters.sort === "oldest"
            ? "ASC"
            : "DESC";

    query += `
        ORDER BY found_date ${sort}, id ${sort}
    `;

    // Pagination
    const limit = Math.min(
        Math.max(
            parseInt(filters.limit, 10) || 9,
            1
        ),
        100
    );

    const page = Math.min(
        Math.max(
            parseInt(filters.page, 10) || 1,
            1
        ),
        10000
    );

    const offset = (page - 1) * limit;

    values.push(limit);

    query += `
        LIMIT $${values.length}
    `;

    values.push(offset);

    query += `
        OFFSET $${values.length}
    `;

    const result = await pool.query(
        query,
        values
    );

    return result.rows;
};

// ==========================================
// DETAIL BARANG TEMUAN
// ==========================================

const findById = async (id) => {
    const result = await pool.query(
        `SELECT ${publicColumns}
         FROM items
         WHERE id = $1
         AND status = 'available'`,
        [id]
    );

    return result.rows[0];
};

// ==========================================
// MEMPERBARUI BARANG TEMUAN
// ==========================================

const update = async (id, data) => {
    const result = await pool.query(
        `UPDATE items SET
            item_name = $1,
            category = $2,
            color = $3,
            brand = $4,
            location = $5,
            storage_location = $6,
            found_date = $7,
            found_time = $8,
            description = $9,

            image_url = COALESCE(
                $10,
                image_url
            ),

            private_description = COALESCE(
                $11,
                private_description
            ),

            finder_name = COALESCE(
                $12,
                finder_name
            )

         WHERE id = $13
         AND status = 'available'

         RETURNING ${publicColumns}`,
        [
            data.item_name,
            data.category,
            data.color || "",
            data.brand || "",
            data.location,
            data.storage_location,
            data.found_date,
            data.found_time,
            data.description || "",
            data.image_url ?? null,
            data.private_description ?? null,
            data.finder_name ?? null,
            id
        ]
    );

    return result.rows[0];
};

// ==========================================
// MENGARSIPKAN BARANG
// ==========================================

const remove = async (id) => {
    const result = await pool.query(
        `UPDATE items
         SET status = 'archived'
         WHERE id = $1
         AND status = 'available'
         RETURNING id`,
        [id]
    );

    return result.rows[0];
};

// ==========================================
// EXPORT MODEL
// ==========================================

module.exports = {
    create,
    findAll,
    findById,
    update,
    remove
};
