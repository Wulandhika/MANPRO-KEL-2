
// ==================================================
// FINDIT AI - TEXT PREPROCESSING
// ==================================================

// Kata umum yang tidak berpengaruh signifikan
// terhadap identitas barang.

const STOP_WORDS = new Set([
    "yang", "dan", "di", "ke", "dari", "dengan",
    "ada", "ini", "itu", "pada", "sebuah", "barang",
    "saya", "aku", "kami", "kita", "tersebut",
    "untuk", "oleh", "saat", "ketika", "telah",
    "sudah", "juga", "atau", "adalah", "merupakan",
    "sekitar", "milik", "berada", "suatu",
    "kehilangan", "hilang", "ditemukan", "menemukan"
]);

// ==================================================
// KAMUS SINONIM
// ==================================================

const SYNONYMS = {

    // Kacamata

    glasses: "kacamata",
    eyeglasses: "kacamata",
    spectacles: "kacamata",

    // Handphone

    smartphone: "handphone",
    ponsel: "handphone",
    hp: "handphone",
    cellphone: "handphone",

    // Barang lainnya

    notebook: "laptop",
    wallet: "dompet",
    backpack: "ransel",
    headset: "headphone",
    flashdrive: "flashdisk",

    // Kategori

    accessory: "aksesori",
    accessories: "aksesori",
    aksesoris: "aksesori",

    // Warna

    black: "hitam",
    white: "putih",
    blue: "biru",
    red: "merah",
    green: "hijau",
    yellow: "kuning",
    brown: "cokelat",
    coklat: "cokelat",
    grey: "abuabu",
    gray: "abuabu",
    purple: "ungu",
    orange: "oranye",

    // Lokasi

    library: "perpustakaan",
    parkiran: "parkir",

    // Deskripsi barang

    bermerek: "merek",
    berwarna: "warna",
    goresan: "gores",
    tergores: "gores"
};

// ==================================================
// NORMALISASI TEKS
// ==================================================

const normalizeText = (value) => {

    return String(value ?? "")

        // Menyamakan karakter Unicode.

        .normalize("NFKC")

        // Mengubah huruf menjadi lowercase.

        .toLowerCase()

        // Menghilangkan tanda baca dan simbol,
        // tetapi tetap mempertahankan angka.

        .replace(/[^\p{L}\p{N}\s]/gu, " ")

        // Menyamakan variasi penulisan kacamata.

        .replace(/\bkaca\s+mata\b/g, "kacamata")

        .replace(/\beye\s+glasses\b/g, "kacamata")

        // Menyamakan variasi penulisan handphone.

        .replace(/\bhand\s+phone\b/g, "handphone")

        .replace(/\bsmart\s+phone\b/g, "smartphone")

        .replace(/\bcell\s+phone\b/g, "cellphone")

        // Menyamakan penulisan iPhone.

        .replace(/\bi\s+phone\b/g, "iphone")

        // Menyamakan penulisan barang elektronik.

        .replace(/\bpower\s+bank\b/g, "powerbank")

        .replace(/\bflash\s+(disk|drive)\b/g, "flashdisk")

        // Menyamakan penulisan warna.

        .replace(/\babu\s+abu\b/g, "abuabu")

        // Menghilangkan spasi berlebih.

        .replace(/\s+/g, " ")

        .trim();
};

// ==================================================
// NORMALISASI KATA
// ==================================================

const normalizeWord = (word) => {

    return Object.prototype.hasOwnProperty.call(
        SYNONYMS,
        word
    )
        ? SYNONYMS[word]
        : word;
};

// ==================================================
// TOKENIZATION
// ==================================================

const tokenize = (text) => {

    const normalized = normalizeText(text);

    if (!normalized) {
        return [];
    }

    return normalized

        .split(" ")

        .map(normalizeWord)

        .filter((word) => {

            return word.length > 0 &&
                !STOP_WORDS.has(word);
        });
};

// ==================================================
// TEXT PREPROCESSING
// ==================================================

const preprocessText = (text) => {

    return tokenize(text).join(" ");
};

// ==================================================
// MENGAMBIL KATA UNIK
// ==================================================

const extractUniqueWords = (text) => {

    return [...new Set(tokenize(text))];
};

// ==================================================
// EXPORT
// ==================================================

module.exports = {
    STOP_WORDS,
    SYNONYMS,
    normalizeText,
    normalizeWord,
    tokenize,
    preprocessText,
    extractUniqueWords
};
