import { twMerge } from 'tailwind-merge'

function CardUni({ children, className = '' }) {
  return (
    <div
      className={twMerge(
        `
          flex h-38 flex-col
          rounded-2xl
          border-0
          bg-primary
          p-4
        `,
        className
      )}
    >
      {children}
    </div>
  )
}

export { CardUni }