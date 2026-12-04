import { twMerge } from 'tailwind-merge'

function MiniButtonUni({ children, className = '' }) {
  return (
    <button
      type="button"
      className={twMerge(
        `
          box-border
          flex h-12 w-12 shrink-0 aspect-square
          items-center justify-center
          rounded-lg
          border border-th-blue
          bg-th-blue
          p-4
          transition-colors duration-200 ease-in-out
          hover:bg-[#8FBFD5]
          active:bg-[#7FAFC6]
        `,
        className
      )}
    >
      {children}
    </button>
  )
}

export default MiniButtonUni