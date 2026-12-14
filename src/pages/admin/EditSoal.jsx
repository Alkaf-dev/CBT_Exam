  import { useEffect, useRef, useState } from 'react'
  import { useParams, useSearchParams } from 'react-router'
  import { ButtonUni } from '../../components/atom/Button'
  import { CardUni } from '../../components/atom/Card'
  import { OptionSelectionDot } from '../../components/atom/OptionSelectionDot'
  import { SegmentedControl, SegmentedOption } from '../../components/atom/SegmentControl'
  import { useTransitionNavigate } from '../../context/TransitionContext'
  import { useCBTStore } from '../../data/store/useCBTStore'
  import { apiRequest } from '../../api/client'
  import { isStaffRole } from '../../data/roles'
  
  const questionTypes = ['Pilihan Ganda', 'Pilihan Ganda Kompleks', 'Isian Singkat', 'Isian Paragraf']
  const tabs = ['pertanyaan', 'jawaban', 'setelan']
  const tabLabels = { pertanyaan: 'Pertanyaan', jawaban: 'Jawaban', setelan: 'Setelan' }
  const inputClassName = 'h-10 w-full rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey'
  
  const editorTypeToDb = {
    'Pilihan Ganda': 'pg',
    'Pilihan Ganda Kompleks': 'pg-kompleks',
    'Isian Singkat': 'isian',
    'Isian Paragraf': 'esai',
  }
  const dbTypeToEditor = {
    pg: 'Pilihan Ganda',
    'pg-kompleks': 'Pilihan Ganda Kompleks',
    isian: 'Isian Singkat',
    esai: 'Isian Paragraf',
  }
  
  
  function createQuestion(id) {
    return {
      id,
      title: 'Pertanyaan Tanpa Judul',
      type: 'Pilihan Ganda',
      options: ['Opsi 1', 'Opsi 2', 'Opsi 3', 'Opsi 4'],
      correctOptions: [0],
      answer: '',
      points: 10,
      image: '',
    }
  }
  
  function QuestionEditorCard({
    question,
    index,
    pointsOnly = false,
    onUpdate,
    onUpdateOption,
    onToggleCorrect,
    onAddOption,
    onRemoveOption,
    onDuplicate,
    onDelete,
    onImage,
  }) {
    const isChoice = question.type === 'Pilihan Ganda' || question.type === 'Pilihan Ganda Kompleks'
    const imageInputId = `question-image-${question.id}`
  
    return (
      <CardUni className="h-max overflow-hidden rounded-2xl p-0">
        {/* Sudah ada peserta: isi soal terkunci, hanya poin yang bisa diubah */}
        <fieldset disabled={pointsOnly} className="contents">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-primary text-sm text-th-grey">
            {index + 1}
          </span>
          <input
            aria-label={`Pertanyaan ${index + 1}`}
            value={question.title}
            onChange={(event) => onUpdate({ title: event.target.value })}
            className="h-10 min-w-32 flex-1 border-b border-line bg-page px-3 text-sm text-ink outline-none focus:border-th-blue"
          />
          <input
            id={imageInputId}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => onImage(event.target.files?.[0])}
          />
          <label
            htmlFor={imageInputId}
            title="Tambah gambar"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-th-grey hover:bg-page"
          >
            <i className="fi fi-rr-picture" aria-hidden="true" />
          </label>
          <select
            aria-label={`Jenis soal ${index + 1}`}
            value={question.type}
            onChange={(event) => onUpdate({ type: event.target.value })}
            className="h-10 min-w-40 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
          >
            {questionTypes.map((type) => <option key={type}>{type}</option>)}
          </select>
        </div>
  
        <div className="flex flex-col border-b border-line">
          {question.image && (
            <div className="p-4">
              <img src={question.image} alt="Gambar soal" className="max-h-64 w-full rounded-xl object-contain" />
            </div>
          )}
  
          {isChoice ? (
            <div className="flex flex-col py-2">
              {question.options.map((option, optionIndex) => {
                const isCorrect = question.correctOptions.includes(optionIndex)
                return (
                  <div
                    key={`${question.id}-${optionIndex}`}
                    className={`relative group flex min-h-10 items-center gap-3 px-8 transition-colors hover: ${
                      isCorrect ? 'bg-th-blue/15' : ''
                    }`}
                  >
                    <i className="fi fi-sr-grip-dots-vertical text-xs text-th-grey opacity-0 absolute left-3 group-hover:opacity-100" aria-hidden="true" />
                    <OptionSelectionDot
                      as="button"
                      type="button"
                      isSelected={isCorrect}
                      aria-label={`${isCorrect ? 'Hapus' : 'Tandai'} ${option} sebagai jawaban benar`}
                      onClick={() => onToggleCorrect(optionIndex)}
                    />
                    <span className="min-w-0 flex-1 flex items-center group-hover:border-b border-line has-focus:border-th-blue">
                      <input
                        aria-label={`Opsi ${optionIndex + 1}`}
                        value={option}
                        size={Math.max(option.length, 1)}
                        onChange={(event) => onUpdateOption(optionIndex, event.target.value)}
                        className="h-10 w-auto max-w-full min-w-0 bg-transparent px-1 text-sm text-th-grey outline-none"
                      />
                      {isCorrect && <i className="fi fi-rr-check text-xs text-th-blue-dark" aria-hidden="true" />}
                    </span>
                    <button
                      type="button"
                      aria-label={`Hapus opsi ${optionIndex + 1}`}
                      onClick={() => onRemoveOption(optionIndex)}
                      className="flex size-7 shrink-0 items-center justify-center text-lg text-ink"
                    >
                      <i className='fi fi-rr-cross-small'></i>
                    </button>
                  </div>
                )
              })}
              <button
                type="button"
                onClick={onAddOption}
                className="flex h-10 items-center gap-3 px-8 text-sm text-th-offgrey hover:text-th-grey"
              >
                <span className="size-4 rounded-full border border-line" />
                Tambahkan opsi
              </button>
            </div>
          ) : question.type === 'Isian Singkat' ? (
            <input
              aria-label={`Jawaban soal ${index + 1}`}
              value={question.answer}
              onChange={(event) => onUpdate({ answer: event.target.value })}
              placeholder="Teks Jawaban Singkat"
              className="m-4 h-14 rounded-xl border border-line bg-primary px-5 text-sm outline-none focus:border-th-blue"
            />
          ) : (
            <textarea
              aria-label={`Jawaban soal ${index + 1}`}
              value={question.answer}
              onChange={(event) => onUpdate({ answer: event.target.value })}
              placeholder="Teks Jawaban Panjang"
              className="m-4 min-h-20 resize-y rounded-xl border border-line bg-primary px-5 py-4 text-sm outline-none focus:border-th-blue"
            />
          )}
        </div>
        </fieldset>
  
        <footer className="flex items-center justify-between p-4">
          <label className="flex items-center gap-2 text-sm text-th-grey">
            <input
              aria-label={`Poin pertanyaan ${index + 1}`}
              type="number"
              min="0"
              step="any"
              value={question.points}
              onChange={(event) => onUpdate({ points: Number(event.target.value) || 0 })}
              className="w-16 border-b border-line bg-transparent text-center text-sm outline-none focus:border-th-blue"
            />
            Poin
          </label>
          {!pointsOnly && <div className="flex items-center gap-3">
            <button type="button" aria-label="Duplikasi soal" onClick={onDuplicate} className="text-lg text-th-grey hover:text-ink">
              <i className="fi fi-rr-copy" aria-hidden="true" />
            </button>
            <button type="button" aria-label="Hapus soal" onClick={onDelete} className="text-lg text-th-grey hover:text-th-rose-darker">
              <i className="fi fi-rr-trash" aria-hidden="true" />
            </button>
          </div>}
        </footer>
      </CardUni>
    )
  }
  
  function EditSoal() {
    const { examId = 'new' } = useParams()
    const [searchParams, setSearchParams] = useSearchParams()
    const transitionNavigate = useTransitionNavigate()
    const setPreviewExam = useCBTStore((state) => state.setPreviewExam)
    const userData = useCBTStore((state) => state.userData)
    // Semua staf yang bisa membuka halaman ini boleh mengatur ujiannya (guru: hanya ujian miliknya, dicek server)
    const isSuperAdmin = isStaffRole(userData?.role)
    const availableTabs = isSuperAdmin ? tabs : ['pertanyaan', 'jawaban']
    const requestedTab = searchParams.get('tab')
    const tab = availableTabs.includes(requestedTab) ? requestedTab : 'pertanyaan'
  
    const [examMeta, setExamMeta] = useState({ title: 'Memuat...', subtitle: '', status: 'draft', subject_id: 0, class_ids: [] })
    const [subjects, setSubjects] = useState([])
    const [classes, setClasses] = useState([])
    const [questions, setQuestions] = useState(() => [createQuestion(1)])
    const [nextQuestionId, setNextQuestionId] = useState(2)
    const [saveMsg, setSaveMsg] = useState('')
    // Sudah ada santri yang mengerjakan: hanya poin per soal yang bisa diubah
    const [pointsOnly, setPointsOnly] = useState(false)
    // Simpan otomatis: 'idle' | 'saving' | 'saved' | 'error'
    const [autoState, setAutoState] = useState('idle')
    const [autoError, setAutoError] = useState('')
    const [lastSavedAt, setLastSavedAt] = useState(null)
    // Isi soal terakhir yang sama dengan database (null = belum dimuat)
    const [savedSnapshot, setSavedSnapshot] = useState(null)
  
    const [participants, setParticipants] = useState([])
    const [selectedSessionId, setSelectedSessionId] = useState('')
    const [reviewQuestions, setReviewQuestions] = useState([])
    const [reviewFilter, setReviewFilter] = useState('essay')
    // Mapel IT: nilai = Pilgan + Essai + Praktek (nilai praktek diisi saat koreksi per santri)
    const [isPraktek, setIsPraktek] = useState(false)
    const [praktekMaks, setPraktekMaks] = useState('')
    const [praktekScore, setPraktekScore] = useState('')
    const [praktekError, setPraktekError] = useState('')
  
    const [settings, setSettings] = useState({
      subject_id: '',
      class_id: '',
      tipe: 'STS',
      judul: '',
      date: '',
      startTime: '07:30',
      endTime: '09:30',
      durasi: 90,
      kkm: 75,
      status: 'draft',
    })
    const [settingsMessage, setSettingsMessage] = useState('')
  
    const loadExamData = async () => {
      if (!examId || examId === 'new') return
      const [resExams, resMaster, resQuestions, resResults] = await Promise.all([
        apiRequest('/exams/manage.php'),
        apiRequest('/academic/master.php'),
        apiRequest(`/exams/questions.php?exam_id=${examId}`),
        apiRequest(`/sessions/results.php?exam_id=${examId}`),
      ])
  
      const allSubjects = resMaster.data?.subjects || []
      const allClasses = resMaster.data?.classes || []
      setSubjects(allSubjects)
      setClasses(allClasses)
  
      const found = (resExams.data || []).find((e) => String(e.id) === String(examId))
      if (found) {
        setIsPraktek(String(found.kode || '').trim().toUpperCase() === 'IT')
        setPraktekMaks(Number(found.poin_praktek_maks) > 0 ? String(Number(found.poin_praktek_maks)) : '')
        const firstClassName = (found.kelas || '').split(',')[0].trim()
        const matchedClass = allClasses.find((c) => c.name === firstClassName)
  
        setExamMeta({
          title: found.mapel,
          subtitle: `${found.tipe}-${found.kode}-${found.kelas || '12'}-${String(found.tanggal).slice(0, 4)}-Semester ${found.semester}`,
          status: found.status,
        })
        setSettings({
          subject_id: String(found.subject_id || ''),
          class_id: String(matchedClass?.id || allClasses[0]?.id || ''),
          tipe: found.tipe || 'STS',
          judul: found.judul || '',
          date: found.tanggal || '',
          startTime: found.jam_mulai || '07:30',
          endTime: found.jam_selesai || '09:30',
          durasi: found.durasi || 90,
          kkm: found.kkm || 75,
          status: found.status || 'draft',
        })
      }
  
      setPointsOnly(Boolean(found) && Number(found.jumlah_peserta) > 0)

      const dbQuestions = resQuestions.data || []
      if (dbQuestions.length > 0) {
        const mapped = dbQuestions.map((q, idx) => {
          const opts = Array.isArray(q.opsi) && q.opsi.length > 0 ? q.opsi : ['Opsi 1', 'Opsi 2', 'Opsi 3', 'Opsi 4']
          let correctOptions = []
          if (q.tipe === 'pg') {
            const i = opts.indexOf(q.kunci)
            correctOptions = i >= 0 ? [i] : [0]
          } else if (q.tipe === 'pg-kompleks' && Array.isArray(q.kunci)) {
            correctOptions = q.kunci.map((k) => opts.indexOf(k)).filter((i) => i >= 0)
          }
          return {
            id: q.id || idx + 1,
            title: q.pertanyaan || '',
            type: dbTypeToEditor[q.tipe] || 'Pilihan Ganda',
            options: opts,
            correctOptions,
            answer: typeof q.kunci === 'string' ? q.kunci : '',
            points: Number(q.poin ?? 10),
            image: q.gambar || '',
          }
        })
        setQuestions(mapped)
        setNextQuestionId(Math.max(...mapped.map((m) => Number(m.id) || 0), 0) + 1)
        setSavedSnapshot(JSON.stringify(mapped))
      } else {
        setSavedSnapshot(JSON.stringify([createQuestion(1)]))
      }
  
      const listResults = resResults.data || []
      setParticipants(listResults)
      if (listResults.length > 0) {
        const firstSess = String(listResults[0].session_id)
        setSelectedSessionId(firstSess)
        setPraktekScore(praktekOf(listResults, firstSess))
        loadStudentReview(firstSess)
      }
    }
  
    const praktekOf = (list, sessId) => {
      const p = list.find((row) => String(row.session_id) === String(sessId))
      return p && p.poin_praktek !== null && p.poin_praktek !== undefined ? String(Number(p.poin_praktek)) : ''
    }

    const loadStudentReview = async (sessId) => {
      if (!sessId) return
      const res = await apiRequest(`/sessions/results.php?session_id=${sessId}`)
      const ansList = (res.data?.answers || []).map((a) => ({
        id: a.question_id,
        title: a.pertanyaan,
        type: dbTypeToEditor[a.tipe] || 'Pilihan Ganda',
        options: (a.options || []).map((o) => o.teks_opsi),
        correctOption: (a.options || []).findIndex((o) => Number(o.is_correct) === 1),
        selectedOption: (a.options || []).findIndex((o) => (a.selected_option_ids || []).includes(Number(o.id))),
        answer: a.answer_text || '',
        points: Number(a.max_poin ?? 10),
        score: a.poin_diperoleh !== null ? String(a.poin_diperoleh) : '',
      }))
      setReviewQuestions(ansList)
    }
  
    useEffect(() => {
      const init = async () => {
        try {
          await loadExamData()
        } catch (err) {
          // Mis. guru membuka tautan ujian milik guru lain: tampilkan alasannya, jangan macet di "Memuat..."
          setExamMeta((m) => ({ ...m, title: 'Ujian tidak dapat dibuka', subtitle: err.message || 'Gagal memuat ujian.' }))
        }
      }
      init()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [examId])
  
    const exam = examMeta
    const soalPoints = questions.reduce((total, question) => total + Number(question.points || 0), 0)
    const totalPoints = soalPoints + (isPraktek ? Number(praktekMaks) || 0 : 0)
    const studentScore = reviewQuestions.reduce((total, question) => total + (Number(question.score) || 0), 0)
      + (isPraktek ? Number(praktekScore) || 0 : 0)
    const currentParticipantIndex = participants.findIndex(
      (p) => String(p.session_id) === String(selectedSessionId)
    )
    const filteredReviewQuestions = reviewQuestions.filter((q) =>
      reviewFilter === 'essay'
        ? q.type === 'Isian Singkat' || q.type === 'Isian Paragraf'
        : q.type === 'Pilihan Ganda' || q.type === 'Pilihan Ganda Kompleks'
    )
  
    const changeTab = (nextTab) => {
      setSearchParams({ tab: nextTab })
    }
  
    const updateQuestion = (questionId, updates) => {
      setQuestions((current) => current.map((question) =>
        question.id === questionId ? { ...question, ...updates } : question
      ))
    }
  
    const updateOption = (questionId, optionIndex, value) => {
      setQuestions((current) => current.map((question) => {
        if (question.id !== questionId) return question
        return {
          ...question,
          options: question.options.map((option, index) => index === optionIndex ? value : option),
        }
      }))
    }
  
    const toggleCorrectOption = (questionId, optionIndex) => {
      setQuestions((current) => current.map((question) => {
        if (question.id !== questionId) return question
        const currentCorrect = question.correctOptions
        const correctOptions = question.type === 'Pilihan Ganda Kompleks'
          ? currentCorrect.includes(optionIndex)
            ? currentCorrect.filter((index) => index !== optionIndex)
            : [...currentCorrect, optionIndex]
          : [optionIndex]
        return { ...question, correctOptions }
      }))
    }
  
    const addQuestion = () => {
      setQuestions((current) => [...current, createQuestion(nextQuestionId)])
      setNextQuestionId((current) => current + 1)
    }
  
    const duplicateQuestion = (question) => {
      setQuestions((current) => {
        const index = current.findIndex((item) => item.id === question.id)
        const duplicate = { ...question, id: nextQuestionId, options: [...question.options], correctOptions: [...question.correctOptions] }
        return [...current.slice(0, index + 1), duplicate, ...current.slice(index + 1)]
      })
      setNextQuestionId((current) => current + 1)
    }
  
    const removeQuestion = (questionId) => {
      setQuestions((current) => current.filter((question) => question.id !== questionId))
    }
  
    const addQuestionImage = async (questionId, file) => {
      if (!file) return
      const fd = new FormData()
      fd.append('image', file)
      const res = await apiRequest('/exams/upload_image.php', { method: 'POST', body: fd })
      updateQuestion(questionId, { image: res.data.url })
    }
  
    const saveInFlight = useRef(false)
    const saveAllQuestions = async ({ silent = false } = {}) => {
      if (saveInFlight.current) return
      saveInFlight.current = true
      const snapshot = JSON.stringify(questions)
      const payloadQuestions = questions.map((q) => {
        const tipe = editorTypeToDb[q.type] || 'pg'
        let kunci = q.answer
        if (tipe === 'pg') {
          kunci = q.options[q.correctOptions[0]] || ''
        } else if (tipe === 'pg-kompleks') {
          kunci = q.correctOptions.map((idx) => q.options[idx]).filter(Boolean)
        }
        return {
          tipe,
          pertanyaan: q.title,
          gambar: q.image || null,
          opsi: q.type.startsWith('Pilihan Ganda') ? q.options : [],
          kunci,
          poin: Number(q.points) || 0,
        }
      })
      setAutoState('saving')
      try {
        await apiRequest('/exams/questions.php', {
          method: 'POST',
          body: { exam_id: Number(examId), questions: payloadQuestions },
        })
        setSavedSnapshot(snapshot)
        setLastSavedAt(new Date())
        setAutoError('')
        setAutoState('saved')
        if (!silent) {
          setSaveMsg('Seluruh soal tersimpan.')
          setTimeout(() => setSaveMsg(''), 4000)
        }
      } catch (err) {
        setAutoError(err.message || 'Gagal menyimpan soal.')
        setAutoState('error')
        if (err.status === 409) {
          // Santri baru saja mulai: tampilkan lagi soal yang tersimpan di server, hanya poin yang bisa diubah
          setPointsOnly(true)
          await loadExamData().catch(() => {})
        }
      } finally {
        saveInFlight.current = false
      }
    }

    // Poin soal yang diubah setelah ada peserta: [{ question_id, poin }]
    const changedPoints = () => {
      const saved = new Map(JSON.parse(savedSnapshot || '[]').map((q) => [q.id, Number(q.points)]))
      return questions
        .filter((q) => saved.has(q.id) && saved.get(q.id) !== Number(q.points))
        .map((q) => ({ question_id: q.id, poin: Number(q.points) }))
    }

    const savePoints = async () => {
      const poin = changedPoints()
      if (saveInFlight.current || poin.length === 0) return
      const invalid = questions.findIndex((q) => poin.some((p) => p.question_id === q.id && !(p.poin > 0)))
      if (invalid >= 0) {
        setAutoError(`poin soal nomor ${invalid + 1} harus lebih dari 0.`)
        setAutoState('error')
        return
      }
      if (!window.confirm(`Ubah poin ${poin.length} soal? Nilai semua santri yang sudah mengumpulkan akan menyesuaikan. Jawaban santri tidak berubah.`)) return
      saveInFlight.current = true
      setAutoState('saving')
      try {
        const res = await apiRequest('/exams/questions.php', { method: 'PUT', body: { exam_id: Number(examId), poin } })
        setSavedSnapshot(JSON.stringify(questions))
        setLastSavedAt(new Date())
        setAutoError('')
        setAutoState('saved')
        setSaveMsg(`Poin tersimpan, nilai ${res.data?.santri_dihitung_ulang ?? 0} santri dihitung ulang.`)
        setTimeout(() => setSaveMsg(''), 8000)
        // Tab Jawaban ikut memakai poin & nilai yang baru
        if (selectedSessionId) await loadStudentReview(selectedSessionId).catch(() => {})
      } catch (err) {
        setAutoError(err.message || 'Gagal mengubah poin.')
        setAutoState('error')
      } finally {
        saveInFlight.current = false
      }
    }

    // Simpan otomatis 2 detik setelah perubahan terakhir — HANYA untuk ujian draft.
    // Ujian yang sudah aktif disimpan manual agar santri tidak mendapat soal setengah jadi.
    // Hanya dipicu oleh perubahan soal: setelah gagal tidak mengulang sampai ada ketikan baru.
    const autoSaveEnabled = examMeta.status === 'draft' && !pointsOnly
    const latestSave = useRef(saveAllQuestions)
    useEffect(() => {
      latestSave.current = saveAllQuestions
    })
    useEffect(() => {
      if (!autoSaveEnabled || savedSnapshot === null) return undefined
      if (JSON.stringify(questions) === savedSnapshot) return undefined
      const timer = setTimeout(() => latestSave.current({ silent: true }), 2000)
      return () => clearTimeout(timer)
    }, [questions, savedSnapshot, autoSaveEnabled])

    const isDirty = savedSnapshot !== null && JSON.stringify(questions) !== savedSnapshot

    // Peringatkan bila menutup tab saat ada perubahan yang belum tersimpan
    useEffect(() => {
      if (!isDirty) return undefined
      const warn = (event) => {
        event.preventDefault()
        event.returnValue = ''
      }
      window.addEventListener('beforeunload', warn)
      return () => window.removeEventListener('beforeunload', warn)
    }, [isDirty])

    const saveStatusText = autoState === 'error'
        ? `Gagal menyimpan: ${autoError}`
        : autoState === 'saving'
          ? 'Menyimpan...'
          : pointsOnly
            ? (isDirty
              ? 'Ada poin yang belum disimpan, klik Simpan Poin'
              : 'Sudah ada santri yang mengerjakan: hanya poin yang bisa diubah, nilai santri otomatis menyesuaikan')
          : isDirty
            ? (autoSaveEnabled
              ? 'Ada perubahan, menyimpan otomatis...'
              : 'Ujian sudah aktif: ada perubahan yang belum disimpan, klik Simpan Sekarang')
            : lastSavedAt
              ? `Tersimpan pukul ${lastSavedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
              : autoSaveEnabled ? 'Perubahan tersimpan otomatis' : 'Semua perubahan tersimpan'
  
    const updateReviewQuestion = (questionId, updates) => {
      setReviewQuestions((current) => current.map((question) =>
        question.id === questionId ? { ...question, ...updates } : question
      ))
    }
  
    const saveStudentGrades = async () => {
      if (!selectedSessionId) return
      setPraktekError('')
      if (isPraktek) {
        const maks = praktekMaks === '' ? 0 : Number(praktekMaks)
        const nilai = praktekScore === '' ? null : Number(praktekScore)
        if (!Number.isFinite(maks) || maks < 0 || maks > 1000) {
          setPraktekError('Poin maksimal praktek harus antara 0 dan 1000.')
          return
        }
        if (nilai !== null && (!Number.isFinite(nilai) || nilai < 0 || nilai > maks)) {
          setPraktekError(maks > 0 ? `Nilai praktek harus antara 0 dan ${maks}.` : 'Isi dulu poin maksimal praktek.')
          return
        }
      }
      await apiRequest('/sessions/results.php', {
        method: 'PUT',
        body: {
          session_id: Number(selectedSessionId),
          grades: reviewQuestions.map((q) => ({
            question_id: q.id,
            poin_diperoleh: Number(q.score) || 0,
          })),
        },
      })
      if (isPraktek) {
        try {
          const res = await apiRequest('/sessions/praktek.php', {
            method: 'PUT',
            body: {
              exam_id: Number(examId),
              poin_praktek_maks: praktekMaks === '' ? 0 : Number(praktekMaks),
              nilai: [{ session_id: Number(selectedSessionId), poin_praktek: praktekScore === '' ? null : Number(praktekScore) }],
            },
          })
          const byId = new Map((res.data?.peserta || []).map((row) => [String(row.session_id), row.poin_praktek]))
          setParticipants((current) => current.map((p) => (
            byId.has(String(p.session_id)) ? { ...p, poin_praktek: byId.get(String(p.session_id)) } : p
          )))
        } catch (err) {
          setPraktekError(err.message || 'Gagal menyimpan nilai praktek.')
          return
        }
      }
      setSaveMsg('Nilai santri berhasil diperbarui!')
      setTimeout(() => setSaveMsg(''), 4000)
    }
  
    const selectStudent = (nextSessionId) => {
      setSelectedSessionId(nextSessionId)
      setPraktekScore(praktekOf(participants, nextSessionId))
      setPraktekError('')
      loadStudentReview(nextSessionId)
    }
  
    const clearStudentAnswers = () => {
      setReviewQuestions((current) => current.map((question) => ({
        ...question,
        selectedOption: null,
        answer: '',
        score: '',
      })))
    }
  
    const saveSettings = async () => {
      await apiRequest('/exams/manage.php', {
        method: 'PUT',
        body: {
          id: Number(examId),
          subject_id: Number(settings.subject_id),
          class_ids: settings.class_id ? [Number(settings.class_id)] : [],
          tipe: settings.tipe,
          judul: settings.judul,
          durasi: Number(settings.durasi) || 90,
          kkm: Number(settings.kkm) || 75,
        },
      })
      setSettingsMessage('Pengaturan ujian berhasil disimpan.')
      loadExamData()
    }
  
    const deleteExam = async () => {
      if (!window.confirm('Yakin ingin menghapus ujian ini?')) return
      await apiRequest(`/exams/manage.php?id=${examId}`, { method: 'DELETE' })
      transitionNavigate('/admin/daftar-ujian')
    }
  
    const openExamPreview = () => {
      const previewQuestions = questions.map((question) => ({
        id: `preview-soal-${question.id}`,
        tipe: editorTypeToDb[question.type] || 'pg',
        pertanyaan: question.title,
        gambar: question.image || null,
        opsi: question.type.startsWith('Pilihan Ganda') ? question.options : [],
        kunci: question.correctOptions.map((optionIndex) => question.options[optionIndex]).filter(Boolean),
        poin: Number(question.points) || 0,
      }))
  
      setPreviewExam({
        id: `preview-${examId}`,
        adminExamId: examId,
        mapel: exam.title,
        judul: settings.judul || exam.title,
        tipe: settings.tipe || 'STS',
        kelas: '12',
        tanggal: settings.date,
        durasi: Number(settings.durasi) || 60,
        status: 'aktif',
        soal: previewQuestions,
        isAdminPreview: true,
      })
      transitionNavigate('/ujian/preview')
    }
  
    return (
      <>
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
          <div>
            <h1 className="text-4xl font-bold font-title">{exam.title}</h1>
            <p className="mt-1 text-lg text-th-grey">{exam.subtitle}</p>
          </div>
          <SegmentedControl value={tab} onChange={changeTab} className="h-12 w-auto gap-1 text-base">
            {availableTabs.map((value) => (
              <SegmentedOption key={value} value={value}>{tabLabels[value]}</SegmentedOption>
            ))}
          </SegmentedControl>
        </header>
  
        {tab === 'pertanyaan' && (
          <>
            <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-primary px-5 py-3 shadow-sm">
              <div className="flex flex-col">
                <p className="text-sm font-medium text-ink">
                  {questions.length} soal · Total poin {totalPoints}
                  {saveMsg && <span className="ml-3 text-xs text-th-green-dark">• {saveMsg}</span>}
                </p>
                <p
                  role="status"
                  className={`flex items-center gap-1.5 text-xs ${autoState === 'error' ? 'text-th-rose-darker' : 'text-th-grey'}`}
                >
                  <i
                    className={`fi ${autoState === 'error' ? 'fi-rr-exclamation' : autoState === 'saving' || isDirty ? 'fi-rr-refresh' : 'fi-rr-cloud-check'} text-[11px]`}
                    aria-hidden="true"
                  />
                  {saveStatusText}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openExamPreview}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-xs font-medium text-th-grey hover:bg-page"
                >
                  <i className="fi fi-rr-eye" aria-hidden="true" /> Preview
                </button>
                {!pointsOnly && <button
                  type="button"
                  onClick={addQuestion}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-xs font-medium text-th-grey hover:bg-page"
                >
                  <i className="fi fi-rr-plus" aria-hidden="true" /> Tambah Soal
                </button>}
                <ButtonUni
                  type="button"
                  disabled={autoState === 'saving' || (pointsOnly && !isDirty)}
                  onClick={() => (pointsOnly ? savePoints() : saveAllQuestions())}
                  className="h-9 rounded-lg border border-th-blue-dark bg-th-blue px-4 text-xs font-bold text-th-blue-darker disabled:opacity-50"
                >
                  {pointsOnly ? 'Simpan Poin' : 'Simpan Sekarang'}
                </ButtonUni>
              </div>
            </div>
  
  
            <section className="flex flex-col gap-4">
              {questions.map((question, index) => (
                <QuestionEditorCard
                  key={question.id}
                  question={question}
                  index={index}
                  pointsOnly={pointsOnly}
                  onUpdate={(updates) => updateQuestion(question.id, updates)}
                  onUpdateOption={(optionIndex, value) => updateOption(question.id, optionIndex, value)}
                  onToggleCorrect={(optionIndex) => toggleCorrectOption(question.id, optionIndex)}
                  onAddOption={() => updateQuestion(question.id, {
                    options: [...question.options, `Opsi ${question.options.length + 1}`],
                  })}
                  onRemoveOption={(optionIndex) => updateQuestion(question.id, {
                    options: question.options.filter((_, index) => index !== optionIndex),
                    correctOptions: question.correctOptions
                      .filter((index) => index !== optionIndex)
                      .map((index) => index > optionIndex ? index - 1 : index),
                  })}
                  onDuplicate={() => duplicateQuestion(question)}
                  onDelete={() => removeQuestion(question.id)}
                  onImage={(file) => addQuestionImage(question.id, file)}
                />
              ))}
              {!pointsOnly && <ButtonUni type="button" onClick={addQuestion} className="mx-auto gap-3 border border-line bg-primary px-6 py-3 text-sm text-th-grey">
                Tambah Pertanyaan <i className="fi fi-rr-plus" aria-hidden="true" />
              </ButtonUni>}
            </section>
          </>
        )}
  
        {tab === 'jawaban' && (
          <div className="flex flex-col gap-4 mb-auto">
            {/* Baris 1: Navigasi Siswa (< 1 dari N >) & Hapus Jawaban */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-3">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  aria-label="Santri sebelumnya"
                  disabled={currentParticipantIndex <= 0}
                  onClick={() => {
                    const prev = participants[currentParticipantIndex - 1]
                    if (prev) selectStudent(String(prev.session_id))
                  }}
                  className="text-th-grey disabled:text-th-offgrey cursor-pointer disabled:cursor-default"
                >
                  <i className="fi fi-rr-angle-left" aria-hidden="true" />
                </button>
                <span className="text-sm text-th-grey">
                  {participants.length > 0 ? currentParticipantIndex + 1 : 0}{' '}
                  <span className="mx-2">dari</span> {participants.length}
                </span>
                <button
                  type="button"
                  aria-label="Santri berikutnya"
                  disabled={currentParticipantIndex < 0 || currentParticipantIndex >= participants.length - 1}
                  onClick={() => {
                    const next = participants[currentParticipantIndex + 1]
                    if (next) selectStudent(String(next.session_id))
                  }}
                  className="text-th-grey disabled:text-th-offgrey cursor-pointer disabled:cursor-default"
                >
                  <i className="fi fi-rr-angle-right" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => transitionNavigate(`/admin/daftar-ujian/${examId}/koreksi`)}
                className="ml-auto flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm text-th-grey hover:bg-page"
              >
                <i className="fi fi-rr-list-check" aria-hidden="true" /> Koreksi per Soal
              </button>
              <button
                type="button"
                aria-label="Hapus jawaban santri"
                onClick={clearStudentAnswers}
                className="text-lg text-th-grey hover:text-th-rose-darker cursor-pointer"
              >
                <i className="fi fi-rr-trash" aria-hidden="true" />
              </button>
            </div>
  
            {/* Baris 2: Kiri (Dropdown Siswa + Simpan) | Tengah (Total Poin) | Kanan (PG / Essay) */}
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
              <div className="flex flex-wrap items-center gap-2 justify-self-start">
                <div className="relative flex items-center">
                  <select
                    aria-label="Pilih santri"
                    value={selectedSessionId}
                    onChange={(event) => selectStudent(event.target.value)}
                    className="h-10 w-56 rounded-lg border border-line bg-primary pl-3 pr-10 text-sm text-th-grey outline-none focus:border-th-grey"
                  >
                    {participants.length > 0 ? participants.map((p) => (
                      <option key={p.session_id} value={p.session_id}>{p.nama_santri}</option>
                    )) : <option value="">Belum ada peserta mengumpulkan</option>}
                  </select>
                  <span
                    aria-label={reviewQuestions.some((question) => question.score === '') ? 'Belum dinilai' : 'Sudah dinilai'}
                    className={`absolute right-8 size-2.5 rounded-full pointer-events-none ${
                      reviewQuestions.some((question) => question.score === '') ? 'bg-th-rose' : ''
                    }`}
                  />
                </div>
                {participants.length > 0 && (
                  <ButtonUni
                    type="button"
                    onClick={saveStudentGrades}
                    className="h-10 shrink-0 rounded-lg bg-th-blue px-3.5 text-xs font-bold text-th-blue-darker"
                  >
                    Simpan
                  </ButtonUni>
                )}
              </div>
  
              <p className="text-sm font-medium text-th-blue-dark whitespace-nowrap md:justify-self-center">
                {studentScore} dari {totalPoints} poin {saveMsg && <span className="ml-2 text-xs text-ink">• {saveMsg}</span>}
              </p>
  
              <SegmentedControl
                value={reviewFilter}
                onChange={setReviewFilter}
                className="w-auto md:justify-self-end"
              >
                <SegmentedOption className="whitespace-nowrap px-4" value="pg">Pilihan Ganda</SegmentedOption>
                <SegmentedOption className="whitespace-nowrap px-4" value="essay">Essay</SegmentedOption>
              </SegmentedControl>
            </div>
  
            {/* Baris 3: Daftar Seluruh Soal Terfilter (Scrollable ke Bawah) */}
            {isPraktek && participants.length > 0 && (
              <CardUni className="h-max rounded-2xl p-5">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-primary text-th-grey">
                      <i className="fi fi-rr-computer" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-medium text-th-grey">Nilai Praktek</h2>
                      <p className="text-xs text-th-offgrey">Nilai akhir = Pilgan + Essai + Praktek. Klik Simpan setelah mengisi.</p>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-th-grey">
                    Poin maksimal
                    <input
                      aria-label="Poin maksimal praktek"
                      type="number"
                      min="0"
                      max="1000"
                      value={praktekMaks}
                      onChange={(event) => setPraktekMaks(event.target.value)}
                      className="w-16 rounded-lg border border-line bg-primary px-2 py-1 text-center text-sm text-th-grey outline-none focus:border-th-blue"
                    />
                  </label>
                  <div className="flex items-center gap-2 text-sm text-th-grey">
                    <input
                      aria-label="Nilai praktek santri"
                      type="number"
                      min="0"
                      max={praktekMaks || undefined}
                      value={praktekScore}
                      placeholder="-"
                      onChange={(event) => setPraktekScore(event.target.value)}
                      className="w-14 border-b border-line bg-transparent text-center text-sm text-th-grey outline-none focus:border-th-blue"
                    />
                    <span>/ {Number(praktekMaks) || 0}</span>
                  </div>
                </div>
                {praktekError && <p className="mt-3 text-xs text-th-rose-darker">{praktekError}</p>}
              </CardUni>
            )}

            {participants.length === 0 ? (
              <p className="rounded-2xl bg-primary py-10 text-center text-sm text-th-grey">
                Belum ada santri yang mengumpulkan ujian ini.
              </p>
            ) : filteredReviewQuestions.length === 0 ? (
              <p className="rounded-2xl bg-primary py-10 text-center text-sm text-th-grey">
                Tidak ada soal {reviewFilter === 'essay' ? 'Essay / Isian' : 'Pilihan Ganda'} pada ujian ini.
              </p>
            ) : (
              <section className="flex flex-col gap-5 pb-10">
                {filteredReviewQuestions.map((item, idx) => {
                  const isWrongAnswer = item.score !== '' && Number(item.score) < item.points
                  const isFullScore = item.score !== '' && Number(item.score) >= item.points
                  return (
                    <CardUni key={item.id} className="h-max overflow-hidden rounded-2xl p-0">
                      <header className="flex items-center justify-between gap-4 border-b border-line p-5">
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-medium ${
                              isWrongAnswer
                                ? 'bg-th-rose text-th-rose-darker'
                                : isFullScore
                                ? 'bg-th-blue text-th-blue-darker'
                                : 'border border-line bg-primary text-th-grey'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <h2 className="min-w-0 flex-1 text-sm font-medium text-th-grey">
                            {item.title}
                          </h2>
                        </div>
  
                        <div className="flex shrink-0 items-center gap-2 text-sm text-th-grey">
                          <input
                            aria-label={`Nilai soal ${idx + 1}`}
                            type="number"
                            min="0"
                            max={item.points}
                            value={item.score !== '' ? Number(item.score) : ''}
                            onChange={(event) => updateReviewQuestion(item.id, { score: event.target.value })}
                            className="w-12 border-b border-line bg-transparent text-center text-sm text-th-grey outline-none focus:border-th-blue"
                          />
                          <span>/ {item.points}</span>
                        </div>
                      </header>
  
  
                      {item.type === 'Pilihan Ganda' || item.type === 'Pilihan Ganda Kompleks' ? (
                        <div className="flex flex-col py-2">
                          {item.options.map((option, optionIndex) => {
                            const isCorrect = optionIndex === item.correctOption
                            const isSelected = optionIndex === item.selectedOption
                            const isWrong = isSelected && !isCorrect
                            return (
                              <div
                                key={`${item.id}-${optionIndex}`}
                                className={`flex min-h-10 items-center gap-3 px-8 text-sm ${
                                  isWrong
                                    ? 'bg-th-rose/15 text-th-rose-darker'
                                    : isSelected && isCorrect
                                    ? 'bg-th-blue/15 text-th-blue-darker'
                                    : 'text-th-grey'
                                }`}
                              >
                                <OptionSelectionDot isSelected={isSelected} isWrong={isWrong} />
                                <span className="flex-1">{option}</span>
                                {isWrong && <i className="fi fi-rr-cross-small text-lg" aria-label="Jawaban salah" />}
                                {isCorrect && <i className="fi fi-rr-check text-th-blue-dark" aria-label="Jawaban benar" />}
                              </div>
                            )
                          })}
                        </div>
                      ) : item.answer ? (
                        item.type === 'Isian Singkat' ? (
                          <p className="m-4 h-14 rounded-xl border border-line bg-primary px-5 py-4 text-sm leading-6 text-th-grey">
                            {item.answer}
                          </p>
                        ) : (
                          <p className="m-4 min-h-20 rounded-xl border border-line bg-primary px-5 py-4 text-sm leading-relaxed text-th-grey whitespace-pre-wrap">
                            {item.answer}
                          </p>
                        )
                      ) : (
                        <p className="m-4 h-14 rounded-xl border border-line bg-primary px-5 py-4 text-sm leading-6 text-th-offgrey">
                          Santri tidak menjawab soal ini.
                        </p>
                      )}
                    </CardUni>
                  )
                })}
              </section>
            )}
          </div>
        )}
  
        {isSuperAdmin && tab === 'setelan' && (
          <>
            <section className="grid gap-5 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm text-th-grey">
                Mata Pelajaran
                <select
                  value={settings.subject_id}
                  onChange={(event) => setSettings({ ...settings, subject_id: event.target.value })}
                  className={inputClassName}
                >
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-2 text-sm text-th-grey">
                Kelas
                <select
                  value={settings.class_id}
                  onChange={(event) => setSettings({ ...settings, class_id: event.target.value })}
                  className={inputClassName}
                >
                  {classes.map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-2 text-sm text-th-grey">
                Tipe Ujian
                <select
                  value={settings.tipe}
                  onChange={(event) => setSettings({ ...settings, tipe: event.target.value })}
                  className={inputClassName}
                >
                  <option value="STS">STS</option>
                  <option value="SAS">SAS</option>
                  <option value="UH">UH</option>
                </select>
              </label>
            </section>

            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-page px-3 py-2 text-xs text-th-grey">
              <span><i className="fi fi-rr-calendar-clock mr-1.5" aria-hidden="true" />Status: <b className="text-ink">{{ draft: 'Draft', aktif: 'Aktif', selesai: 'Selesai' }[settings.status] || settings.status}</b></span>
              <span>Jadwal: <b className="text-ink">{settings.date || '-'} · {String(settings.startTime).slice(0, 5)}–{String(settings.endTime).slice(0, 5)}</b></span>
              <span>Aktivasi & jadwal diatur Super Admin lewat tombol <b>Aktivasi</b> di halaman Daftar Ujian.</span>
            </p>
  
            {settingsMessage && <p role="status" className="text-sm text-th-blue-dark">{settingsMessage}</p>}
  
            <footer className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <ButtonUni
                  type="button"
                  onClick={() => transitionNavigate('/admin/daftar-ujian')}
                  className="border border-line bg-transparent text-th-grey"
                >
                  Batal
                </ButtonUni>
                <ButtonUni type="button" onClick={saveSettings}>Simpan</ButtonUni>
              </div>
              <ButtonUni
                type="button"
                onClick={deleteExam}
                className="gap-2 bg-th-rose text-th-rose-darker"
              >
                Delete Ujian <i className="fi fi-rr-trash" aria-hidden="true" />
              </ButtonUni>
            </footer>
          </>
        )}
  
      </>
    )
  }
  
  export default EditSoal
