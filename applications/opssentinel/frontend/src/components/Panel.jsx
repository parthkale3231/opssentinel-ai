function Panel({ action, children, className = '', id, subtitle, title }) {
  const titleId = id ? `${id}-title` : undefined

  return (
    <section aria-labelledby={titleId} className={`panel ${className}`} id={id}>
      <div className="panel-heading">
        <div className="panel-heading-copy">
          <h2 className="panel-title" id={titleId}>{title}</h2>
          {subtitle && <p className="panel-subtitle">{subtitle}</p>}
        </div>
        {action && <div className="panel-action">{action}</div>}
      </div>
      {children}
    </section>
  )
}

export function StatusPill({ children, tone = 'neutral' }) {
  return <span className={`status-pill status-${tone}`}>{children}</span>
}

export default Panel
