// ============================================================
// PETA DATA — Mock Data untuk CBT App (Diisi & Dirapikan)
// ============================================================

export const hariIni = new Date().toISOString().slice(0, 10)

export const santriData = {
  nama: {
    lengkap: 'Muhammad Akram Almairas',
    panggilan: 'Akram',
  },
  role: 'santri',
  nis: '222310045',
  email: 'akram@student.abudzar.sch.id',
  password: '123',
  kelas: 'XII',
  tahunAjaran: '2026/2027',
  semester: 1,
  avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
}

export const guruData = {
  nama: {
    lengkap: 'Ahmad Fauzan, S.Pd.',
    panggilan: 'Pak Fauzan',
  },
  nip: '198901012020011001',
  email: 'ahmad@abudzar.sch.id',
  password: '123',
  role: 'guru',
  mataPelajaran: ['Matematika'],
  kelas: ['XII'],
  avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
}

// SAMPLE SOAL DUMMY (Mencakup 4 Tipe Soal)
const soalMatematika = [
  {
    id: 'soal-mtk-1',
    tipe: 'pg',
    pertanyaan: 'Hasil dari 12 + 8 x 2 adalah ...',
    gambar: null,
    opsi: ['28', '40', '20', '32'],
    kunci: '28',
    poin: 20,
  },
  {
    id: 'soal-mtk-2',
    tipe: 'pg',
    pertanyaan: 'Perhatikan gambar di bawah ini. Sifat geometri apakah yang ditunjukkan?',
    gambar: 'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?w=800&auto=format&fit=crop&q=60',
    opsi: ['Simetri Lipat Arsitektur', 'Geometri Fraktal', 'Transformasi Rotasi', 'Translasi Garis'],
    kunci: 'Simetri Lipat Arsitektur',
    poin: 20,
  },
  {
    id: 'soal-mtk-3',
    tipe: 'isian',
    pertanyaan: 'Nilai dari 50% x 200 adalah ...',
    gambar: null,
    opsi: [],
    kunci: '100;seratus',
    poin: 20,
  },
  {
    id: 'soal-mtk-4',
    tipe: 'pg-kompleks',
    pertanyaan: 'Pilih semua pernyataan yang benar mengenai konsep kuadrat berikut:',
    gambar: null,
    opsi: [
      'Hasil dari 5 kuadrat adalah 25',
      'Akar kuadrat dari 81 adalah 9',
      'Semua bilangan kuadrat berbilangan negatif',
      'Akar kuadrat dari 100 adalah 10',
    ],
    kunci: [
      'Hasil dari 5 kuadrat adalah 25',
      'Akar kuadrat dari 81 adalah 9',
      'Akar kuadrat dari 100 adalah 10',
    ],
    poin: 20,
  },
  {
    id: 'soal-mtk-5',
    tipe: 'esai',
    pertanyaan: 'Jelaskan rumus cara menghitung luas segitiga beserta contoh perhitungannya!',
    gambar: null,
    opsi: [],
    kunci: 'Luas = 1/2 x alas x tinggi. Contoh: alas 6cm, tinggi 4cm -> Luas = 12 cm²',
    poin: 20,
  },
]

const soalBahasaIndonesia = [
  {
    id: 'soal-indo-1',
    tipe: 'pg',
    pertanyaan: 'Ide pokok dalam sebuah paragraf biasanya terletak pada ...',
    gambar: null,
    opsi: ['Kalimat utama', 'Kalimat penjelas', 'Kesimpulan', 'Judul'],
    kunci: 'Kalimat utama',
    poin: 50,
  },
  {
    id: 'soal-indo-2',
    tipe: 'isian',
    pertanyaan: 'Bentuk kata serapan baku dari "management" dalam bahasa Indonesia adalah ...',
    gambar: null,
    opsi: [],
    kunci: 'manajemen',
    poin: 50,
  },
]

const topikSAS = [
  'pengertian konsep dasar',
  'tujuan pembelajaran',
  'ciri-ciri utama',
  'fungsi dalam kehidupan sehari-hari',
  'hubungan antar konsep',
  'langkah penerapan',
  'kaidah yang berlaku',
  'contoh penerapan',
  'perbedaan dua konsep',
  'penyebab suatu peristiwa',
  'dampak yang ditimbulkan',
  'urutan proses',
  'makna istilah penting',
  'prinsip utama',
  'manfaat bagi masyarakat',
  'analisis kasus sederhana',
  'informasi pokok',
  'cara menyelesaikan masalah',
  'penerapan dalam konteks baru',
  'kesimpulan dari suatu materi',
]

function buatSoalSAS(kode, mapel, contohSoal = []) {
  const soalAwal = contohSoal.map((soal, index) => ({
    ...soal,
    id: `soal-${kode.toLowerCase()}-${index + 1}`,
    poin: 5,
  }))

  const soalTambahan = Array.from(
    { length: Math.max(0, 20 - soalAwal.length) },
    (_, index) => {
      const nomor = soalAwal.length + index + 1
      const topik = topikSAS[nomor - 1]
      const kunci = `Pernyataan yang sesuai dengan materi ${mapel} mengenai ${topik}.`

      return {
        id: `soal-${kode.toLowerCase()}-${nomor}`,
        tipe: 'pg',
        pertanyaan: `Dalam mata pelajaran ${mapel}, pernyataan yang tepat tentang ${topik} adalah ...`,
        gambar: null,
        opsi: [
          kunci,
          `Pernyataan yang mengabaikan kaidah ${mapel}.`,
          `Pernyataan yang bertentangan dengan konsep ${topik}.`,
          `Pernyataan yang tidak berkaitan dengan materi ${mapel}.`,
        ],
        kunci,
        poin: 5,
      }
    }
  )

  return [...soalAwal, ...soalTambahan]
}

function tanggalSetelah(tanggal, jumlahHari) {
  const [tahun, bulan, hari] = tanggal.split('-').map(Number)
  return new Date(Date.UTC(tahun, bulan - 1, hari + jumlahHari))
    .toISOString()
    .slice(0, 10)
}

const sasSubjects = [
  {
    id: 201,
    mapel: 'Matematika',
    kode: 'MTK',
    status: 'aktif',
    hariIni: true,
    jam: '07:30 - 10:00',
    contohSoal: soalMatematika,
  },
  {
    id: 203,
    mapel: 'Bahasa Arab',
    kode: 'BAR',
    status: 'draft',
    hariIni: true,
    jam: '10:00 - 11:30',
  },
  {
    id: 204,
    mapel: 'Bahasa Indonesia',
    kode: 'BIN',
    status: 'selesai',
    hariIni: true,
    jam: '07:30 - 09:00',
    contohSoal: soalBahasaIndonesia,
  },
  { id: 206, mapel: "Ilmu Syar'i", kode: 'SYR' },
  { id: 207, mapel: 'Ilmu Alat', kode: 'ALT' },
  { id: 208, mapel: 'IT', kode: 'IT' },
  { id: 209, mapel: 'IPS', kode: 'IPS' },
  { id: 210, mapel: 'IPA', kode: 'IPA' },
  { id: 211, mapel: 'Sejarah', kode: 'SEJ' },
  { id: 212, mapel: 'Ekonomi', kode: 'EKO' },
  { id: 213, mapel: 'Tajwid', kode: 'TJW' },
]

const sasExamsData = sasSubjects.map((subject, index) => {
  const soal = buatSoalSAS(subject.kode, subject.mapel, subject.contohSoal)

  return {
    id: subject.id,
    judul: `SAS ${subject.mapel} Kelas 12A`,
    mapel: subject.mapel,
    kode: subject.kode,
    tipe: 'SAS',
    semester: 1,
    kelas: '12',
    durasi: 90,
    totalSoal: soal.length,
    tanggal: subject.hariIni ? hariIni : tanggalSetelah(hariIni, index - 2),
    jam: subject.jam || '08:00 - 09:30',
    status: subject.status || 'draft',
    dibuatPada: '2026-09-01T08:00:00.000Z',
    deskripsi: `Sumatif Akhir Semester mata pelajaran ${subject.mapel}.`,
    soal,
  }
})

const stsExamsData = [
  {
    id: 202,
    judul: 'STS Bahasa Indonesia Kelas 12A',
    mapel: 'Bahasa Indonesia',
    kode: 'BIN',
    tipe: 'STS',
    semester: 1,
    kelas: '12',
    durasi: 60,
    totalSoal: soalBahasaIndonesia.length,
    tanggal: '2026-09-05',
    jam: '10:00 - 11:00',
    status: 'selesai',
    dibuatPada: '2026-09-05T08:00:00.000Z',
    deskripsi: 'Penilaian Tengah Semester Bahasa Indonesia.',
    soal: soalBahasaIndonesia,
  },
  {
    id: 205,
    judul: 'STS Kimia Kelas 12A',
    mapel: 'Kimia',
    kode: 'KIM',
    tipe: 'STS',
    semester: 1,
    kelas: '12',
    durasi: 90,
    totalSoal: 10,
    tanggal: '2026-09-18',
    jam: '10:00 - 11:30',
    status: 'selesai',
    dibuatPada: '2026-08-25T08:00:00.000Z',
    deskripsi: 'Materi Sifat Koligatif Larutan dan Redoks.',
    soal: [],
  },
]

export const examsData = [...sasExamsData, ...stsExamsData]

export const examsAnswersData = []

// HASIL UJIAN (Otomatis Merge Data Ujian Sesuai Schema)
const rawResults = [
  {
    id: 1,
    examId: 204,
    nilai: 88,
    kkm: 75,
    status: 'lulus',
  },
  {
    id: 2,
    examId: 205,
    nilai: 62,
    kkm: 75,
    status: 'remedial',
  },
]

export const resultsData = rawResults.map((result) => {
  const exam = examsData.find((e) => e.id === result.examId) || {}
  return {
    ...exam,
    ...result,
  }
})

export const remedialData = resultsData.filter((r) => r.status === 'remedial')

export const announcementsData = [
  {
    id: 1,
    judul: 'Pelaksanaan Ujian SAS Semester Ganjil 2026/2027',
    isi: 'Seluruh siswa diwajibkan mengunduh dan memastikan aplikasi CBT berjalan lancar sebelum ujian dimulai.',
    tanggal: '2026-09-10',
  },
  {
    id: 2,
    judul: 'Tata Tertib Ujian Online CBT',
    isi: 'Dilarang membuka halaman browser lain atau mengaktifkan mode split screen selama ujian berlangsung.',
    tanggal: '2026-09-12',
  },
]

// HELPER & UTILITY FUNCTIONS
const angkaRomawi = { 10: 'X', 11: 'XI', 12: 'XII' }

export const labelUjian = (exam) => {
  if (!exam) return ''
  const tipe = exam.tipe || 'STS'
  const kelasRomawi = angkaRomawi[parseInt(exam.kelas)] ?? exam.kelas ?? 'XII'
  const tahun = exam.tanggal ? exam.tanggal.slice(0, 4) : '2026'
  return `[${tipe}-${kelasRomawi}/${tahun}]`
}

export const isSelesai = (exam) => exam?.tanggal < hariIni || exam?.status === 'selesai'

export function formatTanggal(iso, options = {}) {
  if (!iso) return ''
  return new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...options,
  })
}

export const HURUF = ['A', 'B', 'C', 'D', 'E']

export function koreksiSoal(soal, jawabanUser) {
  if (soal.tipe === 'esai') return null
  if (jawabanUser === undefined || jawabanUser === null || jawabanUser === '') return false
  if (soal.tipe === 'pg') return soal.opsi[jawabanUser] === soal.kunci
  if (soal.tipe === 'isian') {
    const normal = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ')
    return soal.kunci.split(';').map(normal).includes(normal(jawabanUser))
  }
  if (soal.tipe === 'pg-kompleks') {
    const kunci = Array.isArray(soal.kunci) ? [...soal.kunci].sort() : []
    const pilihan = Array.isArray(jawabanUser) ? jawabanUser.map((i) => soal.opsi[i]).sort() : []
    return pilihan.length === kunci.length && pilihan.every((t, i) => t === kunci[i])
  }
  return false
}