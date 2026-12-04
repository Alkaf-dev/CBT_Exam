function OptionSelectionDot({
  isSelected = false,
  isWrong = false,
  as: Component = 'span',
  className = '',
  ...props
}) {
  const selectedColor = isWrong
    ? 'border-th-rose bg-th-rose'
    : 'border-th-blue-dark bg-th-blue'
  const innerColor = isWrong ? 'bg-th-rose-darker' : 'bg-th-blue-dark'

  return (
    <Component
      className={`flex size-5 shrink-0 items-center justify-center rounded-lg border-[1.2px] ${
        isSelected ? selectedColor : 'border-line bg-primary'
      } ${className}`}
      {...props}
    >
      {isSelected && <span className={`size-2 rounded-sm ${innerColor}`} aria-hidden="true" />}
    </Component>
  )
}

export { OptionSelectionDot }
