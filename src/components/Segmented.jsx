// A row of mutually exclusive buttons, e.g. Easy / Medium / Hard.
// Arrow keys move between options, like a native radio group.
export default function Segmented({ label, options, value, onChange, disabled }) {
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = options.findIndex((o) => o.value === value);
    const next = options[(at + step + options.length) % options.length];
    onChange(next.value);
    e.currentTarget.parentElement.children[options.indexOf(next)]?.focus();
  };
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const checked = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className={checked ? "active" : undefined}
            disabled={disabled}
            title={option.title}
            aria-label={option.ariaLabel}
            onKeyDown={onKeyDown}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
