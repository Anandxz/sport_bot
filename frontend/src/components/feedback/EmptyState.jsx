export default function EmptyState({ title, description, action, icon }) {
  return (
    <section className="empty-state">
      {icon && <div className="empty-state__icon" aria-hidden="true">{icon}</div>}
      <div className="empty-state__copy">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action && <div className="empty-state__action">{action}</div>}
    </section>
  );
}
