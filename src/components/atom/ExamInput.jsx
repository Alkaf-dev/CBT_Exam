import { useState } from 'react'
import { twMerge } from 'tailwind-merge'

function ExamInput({
  value,
  onChange,
  placeholder = 'Ketik Jawabanmu disini ...',
  multiline = true,
  rows = 3,
  className = '',
  inputRef, // ref ke textarea/input (dipakai keyboard Arab di layar)
  ...rest // readOnly, disabled, dll → diteruskan ke input/textarea
}) {
  const [isFocused, setIsFocused] = useState(false)
  const InputTag = multiline ? 'textarea' : 'input'
  const controlledProps = value !== undefined ? { value } : {}

  return (
    <div
      className={twMerge(
        `
          flex min-h-19 w-full items-center
          rounded-2xl
          border-[1.2px] bg-th-offwhite
          px-8 ${rest.readOnly ? 'py-6' : !multiline ? 'py-4' : 'py-8'}
          transition-colors duration-200 ease-in-out
          border-line
          ${isFocused && !rest.readOnly && 'bg-primary'}
        `,
        className
      )}
    >
      <InputTag
        ref={inputRef}
        // Arah teks mengikuti isinya: tulisan Arab otomatis kanan-ke-kiri
        dir="auto"
        {...rest}
        {...controlledProps}
        {...(multiline ? { rows } : { type: 'text' })}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className={twMerge(
          'w-full h-full border-0 bg-transparent p-0 outline-none focus:outline-none focus-visible:outline-none',
          rest.readOnly && multiline && 'resize-none'
        )}
      />
    </div>
  )
}

export { ExamInput }