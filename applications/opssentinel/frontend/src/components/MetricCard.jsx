import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

function MetricCard({ change, icon: Icon, label, meta, tone, trend, value }) {
  const TrendIcon = trend === 'negative' ? ArrowDownRight : ArrowUpRight

  return (
    <article className={`metric-card tone-${tone}`}>
      <div className="metric-card-top">
        <div className="metric-icon"><Icon aria-hidden="true" size={18} /></div>
        <span className={`metric-change ${trend}`}>
          {trend !== 'neutral' && <TrendIcon aria-hidden="true" size={14} />}
          {change}
        </span>
      </div>
      <p className="metric-label">{label}</p>
      <div className="metric-value">{value}</div>
      <p className="metric-meta"><span className="metric-meta-dot" />{meta}</p>
    </article>
  )
}

export default MetricCard
