import { twMerge } from 'tailwind-merge'

function SearchBar({
  className = '',
  placeholder = 'Cari Mapel...',
  ...props
}) {
  return (
    <div
      className={twMerge(
        `
          flex h-full w-70 items-center gap-2.5
          rounded-lg
          border border-line
          bg-white
          px-4
        `,
        className
      )}
    >
      {/* Icon Flaticon */}
      <i className="fi fi-br-search text-lg text-th-offgrey -mb-1.5"></i>

      {/* Input Text */}
      <input
        type="text"
        placeholder={placeholder}
        className="w-full border-none bg-transparent text-sm text-slate-900 outline-none placeholder:text-th-offgrey"
        {...props}
      />
    </div>
  )
}

export { SearchBar }