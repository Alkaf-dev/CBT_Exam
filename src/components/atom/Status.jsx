import { twMerge } from 'tailwind-merge'

function StatusUni({ children, className = '' }) {
  return (
    <span
      className={twMerge(
        `
          inline-flex items-center justify-center
          gap-1.5
          rounded-lg
          border-[1.2px]
          bg-th-blue
          px-3 py-1.5
          text-xs font-medium
          text-th-blue-darker
          whitespace-nowrap
        `,
        className
      )}
    >
      {children}
    </span>
  )
}

export { StatusUni }