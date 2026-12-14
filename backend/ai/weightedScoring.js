
const {
    preprocessText,
    extractUniqueWords
} = require("./preprocessing");

const {
    calculateTextSimilarity
} = require("./cosineSimilarity");

// ==================================================
// KONFIGURASI AI
// ==================================================

const MATCH_THRESHOLD = 60;
const MIN_COVERAGE = 75;

const WEIGHTS = Object.freeze({
    name: 25,
    description: 25,
    category: 20,
    location: 10,
    color: 10,
    brand: 5,
    date: 5
});

const GENERIC_NAME_WORDS = new Set([
    "hitam", "putih", "merah", "biru",
    "hijau", "kuning", "cokelat", "abuabu",
    "pink", "ungu", "oranye", "silver",
    "emas", "warna", "merek", "besar",
    "kecil", "baru", "lama"
]);

// ==================================================
// VALIDASI DATA
// ==================================================

const hasValue = (value) => {
    return value !== null &&
        value !== undefined &&
        String(value).trim() !== "";
};

// ==================================================
// EXACT SIMILARITY
// ==================================================

const calculateExactSimilarity = (a, b) => {
    const first = preprocessText(a);
    const second = preprocessText(b);

    if (!first || !second) {
        return 0;
    }

    return first === second ? 1 : 0;
};

// ==================================================
// NORMALISASI KATEGORI BARANG
// ==================================================

const CATEGORY_ALIASES = new Map([
    ["aksesori", ["aksesori"]],
    ["aksesori kunci", ["aksesori", "kunci"]],
    ["kunci aksesori", ["aksesori", "kunci"]],
    ["kunci", ["kunci"]],

    ["elektronik", ["elektronik"]],
    ["barang elektronik", ["elektronik"]],

    ["dompet", ["dompet"]],
    ["tas", ["tas"]],
    ["ransel", ["tas"]],

    ["dokumen", ["dokumen"]],
    ["surat dokumen", ["dokumen"]],

    ["pakaian", ["pakaian"]],
    ["baju", ["pakaian"]],

    ["alat tulis", ["alat tulis"]],

    ["lainnya", ["lainnya"]],
    ["lain lain", ["lainnya"]]
]);

const normalizeCategory = (value) => {
    const category = preprocessText(value);

    if (!category) {
        return [];
    }

    return CATEGORY_ALIASES.get(category) ||
        [category];
};

// ==================================================
// CATEGORY SIMILARITY
// ==================================================

const calculateCategorySimilarity = (a, b) => {
    const first = normalizeCategory(a);
    const second = normalizeCategory(b);

    if (!first.length || !second.length) {
        return 0;
    }

    // Mendukung kategori yang digabung.
    // Contoh:
    // Aksesori dan Aksesoris & Kunci.

    const compatible = first.some(
        category => second.includes(category)
    );

    return compatible ? 1 : 0;
};

// ==================================================
// KEMIRIPAN NAMA BARANG
// ==================================================

const calculateNameSimilarity = (a, b) => {

    const normalizeName = (value) =>
        String(value ?? "").replace(
            /\bkaca[\s-]+mata\b/gi,
            "kacamata"
        );

    const first = normalizeName(a);
    const second = normalizeName(b);

    const wordsA = extractUniqueWords(first);
    const wordsB = extractUniqueWords(second);

    if (!wordsA.length || !wordsB.length) {
        return 0;
    }

    const setA = new Set(wordsA);
    const setB = new Set(wordsB);

    // Kesamaan warna saja tidak cukup.
    // Harus terdapat kemiripan identitas barang.

    const hasIdentityOverlap = wordsA.some(
        word =>
            setB.has(word) &&
            !GENERIC_NAME_WORDS.has(word)
    );

    if (!hasIdentityOverlap) {
        return 0;
    }

    // TF-IDF dan Cosine Similarity.

    const cosine = calculateTextSimilarity(
        first,
        second
    );

    // Mendukung nama barang yang lebih spesifik.
    // Contoh Kacamata dan Kacamata Hitam.

    const subset =
        wordsA.every(word => setB.has(word)) ||
        wordsB.every(word => setA.has(word));

    return subset
        ? Math.max(cosine, 0.85)
        : cosine;
};

// ==================================================
// KEMIRIPAN TANGGAL
// ==================================================

const calculateDateSimilarity = (
    lostDate,
    foundDate
) => {

    if (
        !hasValue(lostDate) ||
        !hasValue(foundDate)
    ) {
        return 0;
    }

    const first =
        new Date(lostDate).getTime();

    const second =
        new Date(foundDate).getTime();

    if (
        !Number.isFinite(first) ||
        !Number.isFinite(second)
    ) {
        return 0;
    }

    // Barang tidak mungkin ditemukan sebelum
    // tanggal barang tersebut hilang.

    if (second < first) {
        return 0;
    }

    const difference =
        (second - first) /
        (1000 * 60 * 60 * 24);

    if (difference === 0) return 1;
    if (difference <= 1) return 0.9;
    if (difference <= 3) return 0.7;
    if (difference <= 7) return 0.5;
    if (difference <= 14) return 0.3;

    return 0;
};

// ==================================================
// NORMALISASI ATRIBUT
// ==================================================

const getName = (data) =>
    data.item_name ??
    data.name ??
    data.title;

const getCategory = (data) =>
    data.category_id ??
    data.category;

const getReportDate = (data) =>
    data.lost_date ??
    data.date ??
    data.report_date;

const getItemDate = (data) =>
    data.found_date ??
    data.date ??
    data.discovery_date;

// ==================================================
// PERHITUNGAN DETAIL KECOCOKAN
// ==================================================

const calculateMatchDetails = (report, item) => {

    if (!report || !item) {
        return {
            score: 0,
            breakdown: {},
            coverage: 0
        };
    }

    const attributes = [
        {
            key: "name",
            a: getName(report),
            b: getName(item),
            compare: calculateNameSimilarity
        },
        {
            key: "description",
            a: report.description,
            b: item.description,
            compare: calculateTextSimilarity
        },
        {
            key: "category",
            a: getCategory(report),
            b: getCategory(item),
            compare: calculateCategorySimilarity
        },
        {
            key: "location",
            a: report.location,
            b: item.location,
            compare: calculateTextSimilarity
        },
        {
            key: "color",
            a: report.color,
            b: item.color,
            compare: calculateExactSimilarity
        },
        {
            key: "brand",
            a: report.brand,
            b: item.brand,
            compare: calculateExactSimilarity
        },
        {
            key: "date",
            a: getReportDate(report),
            b: getItemDate(item),
            compare: calculateDateSimilarity
        }
    ];

    const breakdown = {};

    let totalScore = 0;
    let coverage = 0;

    // ==============================================
    // WEIGHTED SCORING
    // ==============================================

    attributes.forEach(attribute => {

        const weight =
            WEIGHTS[attribute.key];

        const available =
            hasValue(attribute.a) &&
            hasValue(attribute.b);

        const similarity = available
            ? attribute.compare(
                attribute.a,
                attribute.b
            )
            : 0;

        const weightedScore =
            similarity * weight;

        if (available) {
            coverage += weight;
        }

        totalScore += weightedScore;

        breakdown[attribute.key] = {
            available,

            similarity: Number(
                similarity.toFixed(4)
            ),

            weight,

            score: Number(
                weightedScore.toFixed(2)
            )
        };
    });

    // ==============================================
    // NORMALISASI SKOR
    // ==============================================

    let score =
        (
            totalScore /
            Math.max(coverage, MIN_COVERAGE)
        ) * 100;

    // ==============================================
    // PENCEGAHAN REKOMENDASI TIDAK RELEVAN
    // ==============================================

    // Barang yang berbeda tidak boleh
    // direkomendasikan hanya karena memiliki
    // kategori, warna, atau lokasi yang sama.

    if (breakdown.name.similarity < 0.25) {
        score = Math.min(
            score,
            MATCH_THRESHOLD - 1
        );
    }

    const lostDate = new Date(
        getReportDate(report)
    ).getTime();

    const foundDate = new Date(
        getItemDate(item)
    ).getTime();

    if (
        hasValue(getReportDate(report)) &&
        hasValue(getItemDate(item)) &&
        Number.isFinite(lostDate) &&
        Number.isFinite(foundDate) &&
        foundDate < lostDate
    ) {
        score = 0;
    }

    // ==============================================
    // HASIL AKHIR
    // ==============================================

    return {
        score: Math.round(
            Math.min(
                100,
                Math.max(0, score)
            )
        ),

        coverage,

        breakdown
    };
};

// ==================================================
// MENGAMBIL SKOR KECOCOKAN
// ==================================================

const calculateMatchScore = (report, item) => {
    return calculateMatchDetails(
        report,
        item
    ).score;
};

// ==================================================
// LEVEL KECOCOKAN
// ==================================================

const getMatchLevel = (score) => {

    if (score >= 85) {
        return "very_high";
    }

    if (score >= 70) {
        return "high";
    }

    if (score >= MATCH_THRESHOLD) {
        return "medium";
    }

    return "low";
};

// ==================================================
// STATUS KECOCOKAN
// ==================================================

const isMatch = (report, item) => {
    return calculateMatchScore(
        report,
        item
    ) >= MATCH_THRESHOLD;
};

// ==================================================
// EXPORT
// ==================================================

module.exports = {
    WEIGHTS,
    MATCH_THRESHOLD,
    hasValue,
    normalizeCategory,
    calculateCategorySimilarity,
    calculateNameSimilarity,
    calculateExactSimilarity,
    calculateDateSimilarity,
    calculateMatchDetails,
    calculateMatchScore,
    getMatchLevel,
    isMatch
};
