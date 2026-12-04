import React, { useState } from 'react'
import { twMerge } from 'tailwind-merge'

function SegmentedControl({ children, value, onChange, className = '' }) {
  const [internalValue, setInternalValue] = useState(() => {
    const firstChild = React.Children.toArray(children).find(React.isValidElement)
    return firstChild?.props.value ?? 0
  })
  const isControlled = value !== undefined
  const currentValue = isControlled ? value : internalValue

  const handleChange = (childValue) => {
    if (!isControlled) setInternalValue(childValue)
    onChange?.(childValue)
  }

  return (
    <div
      className={twMerge(
        `
          flex w-55.25 items-center justify-between
          rounded-lg border border-line
          bg-white p-1
        `,
        className
      )}
    >
      {React.Children.map(children, (child, index) => {
        if (!React.isValidElement(child)) return child

        const childValue = child.props.value ?? index
        return React.cloneElement(child, {
          isActive: currentValue === childValue,
          onClick: () => handleChange(childValue),
        })
      })}
    </div>
  )
}

function SegmentedOption({ children, isActive, onClick, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={twMerge(
        `
          flex h-7.5 items-center justify-center
          rounded-md px-4
          text-sm font-medium
          transition-colors duration-200 ease-in-out cursor-pointer
          ${
            isActive
              ? 'bg-[#A0CBDF] text-th-blue-darker'
              : 'bg-transparent text-th-blue-darker'
          }
        `,
        className
      )}
    >
      {children}
    </button>
  )
}

export { SegmentedControl, SegmentedOption }