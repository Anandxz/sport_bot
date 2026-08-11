export default function InteractiveReplyButtons({ options, disabled = false, label, onSelect }) {
  return (
    <div className="wa-replies" aria-label={label}>
      {options.map((option) => (
        <button
          className="wa-reply"
          type="button"
          key={String(option.value)}
          disabled={disabled || option.disabled}
          onClick={() => onSelect(option.value, option)}
        >
          {option.icon && <span aria-hidden="true">{option.icon}</span>}
          {option.label}
        </button>
      ))}
    </div>
  );
}
