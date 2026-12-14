export default function PageHeader({ eyebrow, title, subtitle, clusterContext, lastRefreshed }) {
  return (
    <section className="page-heading">
      <div>
        <div className="eyebrow">
          <span className="eyebrow-mark" /> {eyebrow}
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="snapshot-indicator">
        <span className="snapshot-dot" />
        <span>LIVE CLUSTER</span>
        <span className="snapshot-separator">·</span>
        <span>{clusterContext || 'kind-kind-kubemind'}</span>
        {lastRefreshed && (
          <>
            <span className="snapshot-separator">·</span>
            <span>Sync {lastRefreshed}</span>
          </>
        )}
      </div>
    </section>
  )
}
