import { twMerge } from 'tailwind-merge'

// Tata letak mengikuti keyboard Arab standar (Windows/101), ditambah baris harakat & tanda baca
const ROWS = [
  ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '٠'],
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'أ', 'إ', 'آ'],
]

// Harakat (tanda baca vokal) — ditampilkan di atas lingkaran putus-putus agar terlihat
const HARAKAT = [
  { ch: 'َ', label: 'Fathah' },
  { ch: 'ً', label: 'Fathatain' },
  { ch: 'ُ', label: 'Dhammah' },
  { ch: 'ٌ', label: 'Dhammatain' },
  { ch: 'ِ', label: 'Kasrah' },
  { ch: 'ٍ', label: 'Kasratain' },
  { ch: 'ْ', label: 'Sukun' },
  { ch: 'ّ', label: 'Syaddah' },
  { ch: 'ٰ', label: 'Alif khanjariyah' },
]
const PUNCT = ['،', '؛', '؟', '.', 'ـ']

const keyBase =
  'flex h-11 min-w-0 flex-1 cursor-pointer select-none items-center justify-center rounded-lg border-[1.2px] border-line bg-primary text-xl text-ink transition-colors hover:bg-page active:bg-th-blue active:text-th-blue-darker'

// Tombol tidak mengambil fokus dari kolom jawaban (kursor tetap di tempatnya)
const keepFocus = (e) => e.preventDefault()

function Key({ label, children, className = '', onPress }) {
  return (
    <button
      type="button"
      onMouseDown={keepFocus}
      onClick={onPress}
      aria-label={label}
      title={label}
      className={twMerge(keyBase, className)}
    >
      {children}
    </button>
  )
}

/**
 * Keyboard Arab di layar untuk kolom jawaban (textarea/input).
 * Tombol tidak mengambil fokus, sehingga huruf disisipkan tepat di posisi kursor.
 *
 * @param {Object} props
 * @param {React.RefObject<HTMLTextAreaElement|HTMLInputElement>} props.inputRef - kolom jawaban
 * @param {string} props.value - isi jawaban saat ini
 * @param {(v: string) => void} props.onChange
 * @param {boolean} [props.multiline] - tampilkan tombol Enter (baris baru)
 */
export function ArabicKeyboard({ inputRef, value = '', onChange, multiline = true, className = '' }) {
  const placeCaret = (pos) => {
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  const selection = () => {
    const el = inputRef.current
    const text = String(value ?? '')
    if (!el || el.selectionStart == null) return [text, text.length, text.length]
    return [text, el.selectionStart, el.selectionEnd]
  }

  const insert = (ch) => {
    const [text, start, end] = selection()
    onChange(text.slice(0, start) + ch + text.slice(end))
    placeCaret(start + ch.length)
  }

  const backspace = () => {
    const [text, start, end] = selection()
    if (start !== end) {
      onChange(text.slice(0, start) + text.slice(end))
      placeCaret(start)
    } else if (start > 0) {
      onChange(text.slice(0, start - 1) + text.slice(start))
      placeCaret(start - 1)
    }
  }

  return (
    <div
      dir="rtl"
      lang="ar"
      role="group"
      aria-label="Keyboard Arab"
      className={twMerge('flex w-full flex-col gap-1.5 rounded-2xl border-[1.2px] border-line bg-th-offwhite p-3', className)}
    >
      <div className="flex gap-1.5">
        {HARAKAT.map((h) => (
          <Key key={h.ch} label={h.label} onPress={() => insert(h.ch)}>
            <span className="text-3xl leading-none text-ink">{'◌' + h.ch}</span>
          </Key>
        ))}
        {PUNCT.map((p) => <Key key={p} label={p} onPress={() => insert(p)}>{p}</Key>)}
      </div>
      {ROWS.map((row, i) => (
        <div key={i} className="flex gap-1.5">
          {row.map((ch) => <Key key={ch} label={ch} onPress={() => insert(ch)}>{ch}</Key>)}
        </div>
      ))}
      <div className="flex gap-1.5">
        <Key onPress={backspace} label="Hapus" className="flex-[1.5] text-sm text-th-grey">
          <i className="fi fi-rr-delete -mb-1" aria-hidden="true" />
        </Key>
        <Key label="Spasi" onPress={() => insert(' ')} className="flex-[5] text-sm text-th-grey">مسافة</Key>
        {multiline && (
          <Key label="Baris baru" onPress={() => insert('\n')} className="flex-[1.5] text-sm text-th-grey">
            <i className="fi fi-rr-arrow-turn-down-left -mb-1" aria-hidden="true" />
          </Key>
        )}
      </div>
    </div>
  )
}
