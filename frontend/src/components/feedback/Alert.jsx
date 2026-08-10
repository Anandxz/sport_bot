const titles = {
  info: 'Information',
  success: 'Success',
  warning: 'Attention',
  error: 'Something went wrong',
};

export default function Alert({ variant = 'info', title, children }) {
  const resolvedVariant = titles[variant] ? variant : 'info';
  return (
    <div
      className={`alert alert--${resolvedVariant}`}
      role={resolvedVariant === 'error' ? 'alert' : 'status'}
    >
      <span className="alert__mark" aria-hidden="true" />
      <div>
        <strong>{title || titles[resolvedVariant]}</strong>
        <div className="alert__content">{children}</div>
      </div>
    </div>
  );
}
