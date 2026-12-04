import React, { useState } from 'react'
import { twMerge } from 'tailwind-merge'

function ExamOption({
  label,
  children,
  isSelected = false,
  status,          // 'correct' | 'wrong' | undefined (untuk tampilan hasil ujian)
  disabled = false, // read-only, tanpa hover & cursor pointer
  onClick,
  className = '',
}) {
  const isCorrect = status === 'correct' || (isSelected && !status)
  const isWrong = status === 'wrong'

  return (
    <div
      role={disabled ? undefined : 'button'}
      tabIndex={disabled ? -1 : 0}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onClick?.()
        }
      }}
      className={twMerge(
        `flex flex-row w-full items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all duration-200 ease-in-out bg-primary
          ${disabled ? 'cursor-default' : 'cursor-pointer'}
          ${
            isCorrect
              ? 'bg-th-blue border-[1.2px] border-th-blue-dark'
              : isWrong
                ? 'border-[1.2px] border-th-rose'
                : disabled
                  ? 'border-[1.2px] border-line'
                  : 'border-[1.2px] border-line'
          }
        `,
        className
      )}
    >
      {/* Kotak Huruf (A / B / C / D) atau Angka (1 / 2 / 3) */}
      <div
        className={`
          size-13 rounded-md shrink-0
          flex items-center justify-center
          text-base
          transition-all duration-200 ease-in-out font-medium
          ${
            isCorrect
              ? 'bg-primary text-th-blue border-[1.2px] border-th-blue-dark'
              : isWrong
                ? 'bg-th-rose text-th-rose-darker border-[1.2px] border-th-rose-dark'
                : 'bg-page border-[1.2px] border-line text-th-grey'
          }
        `}
      >
        {label}
      </div>

      {/* Isi Jawaban */}
      <span
        className={`
          text-base
          transition-colors duration-200 ease-in-out
          ${isCorrect ? 'text-primary' : 'text-ink'}
        `}
      >
        {children}
      </span>
    </div>
  )
}

function ExamOptions({
  children,
  className = '',
  value,            // controlled: index terpilih (single) ATAU array index (multiple)
  onChange,         // callback → menerima nilai terbaru
  multiple = false, // mode multi-select (untuk pg-kompleks)
  numbered = false, // label 1, 2, 3... alih-alih A, B, C...
}) {
  const [internalValue, setInternalValue] = useState(multiple ? [] : null)
  const isControlled = value !== undefined
  const currentValue = isControlled ? value : internalValue

  const childArray = React.Children.toArray(children)
  const labels = numbered
    ? childArray.map((_, i) => String(i + 1))
    : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

  const isSelected = (index) => {
    if (multiple) return Array.isArray(currentValue) && currentValue.includes(index)
    return currentValue === index
  }

  const handleClick = (index) => {
    let next
    if (multiple) {
      const arr = Array.isArray(currentValue) ? currentValue : []
      next = arr.includes(index) ? arr.filter((i) => i !== index) : [...arr, index]
    } else {
      next = index
    }
    if (!isControlled) setInternalValue(next)
    onChange?.(next)
  }

  return (
    <div className={twMerge('', className)}>
      {childArray.map((child, index) => {
        if (!React.isValidElement(child)) return child

        return React.cloneElement(child, {
          label: child.props.label ?? labels[index],
          isSelected: isSelected(index),
          onClick: () => handleClick(index),
        })
      })}
    </div>
  )
}

export { ExamOption, ExamOptions }