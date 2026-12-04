function FilterCheckbox({ label, checked, onChange }) {
  return (
    <label className="text-sm flex items-center gap-2 cursor-pointer select-none">
      <span className="relative flex size-5">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer appearance-none size-5 border-2 border-line rounded-sm bg-primary checked:bg-th-blue checked:border-th-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-th-blue-dark transition-all duration-200 cursor-pointer"
        />
        <i className="fi fi-rr-check absolute inset-0 size-5 flex items-center justify-center text-th-blue-darker pointer-events-none scale-0 peer-checked:scale-100 transition-transform duration-200" />
      </span>
      {label}
    </label>
  )
}

export { FilterCheckbox }