import { twMerge } from 'tailwind-merge'

function ButtonUni({ children, className = '', onClick, ...rest }) {
  return (
    <button
      {...rest}
      onClick={onClick}
      className={twMerge(
        `
          flex items-center justify-center
          rounded-lg cursor-pointer
          bg-th-blue
          px-4 py-2
          text-sm font-medium
          text-th-blue-darker
          leading-[100%]
          transition-all duration-200
          disabled:opacity-40 disabled:cursor-not-allowed
        `,
        className
      )}
    >
      {children}
    </button>
  )
}

export { ButtonUni }