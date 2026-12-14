import { Clock3, RefreshCw } from 'lucide-react'
import Panel from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

export default function ActivityLogsPage({
  clusterData,
  activities,
  refreshInterval,
  latencyMs,
  isRefreshing,
  refreshAll,
  lastRefreshed,
}) {
  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="AUDIT & TELEMETRY STREAM"
        lastRefreshed={lastRefreshed}
        subtitle="Chronological control plane events, scans, and incident lifecycle transitions."
        title="System Activity Logs"
      />

      <Panel
        action={
          <button className="action-pill-btn" disabled={isRefreshing} onClick={refreshAll} type="button">
            <RefreshCw className={isRefreshing ? 'animate-spin' : ''} size={13} />
            <span>Sync Now</span>
          </button>
        }
        className="activity-panel"
        subtitle={`Auto-refresh: ${refreshInterval === 0 ? 'Manual' : `${refreshInterval}s`} · API Latency: ${latencyMs !== null ? `${latencyMs}ms` : '-'}`}
        title="Operations Audit Stream"
      >
        <div className="activity-list">
          {activities.map((item) => {
            const Icon = item.icon
            return (
              <div className="activity-item" key={item.id}>
                <div className={`activity-icon ${item.tone}`}><Icon size={15} /></div>
                <div className="activity-copy">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
                <span className="activity-time"><Clock3 size={12} /> {item.time}</span>
              </div>
            )
          })}
        </div>
        <div className="table-footer">
          <span>
            {refreshInterval === 0
              ? 'Auto-refresh paused (Manual mode)'
              : `Auto-refresh active (${refreshInterval}s interval)`}
          </span>
          <span className="text-xs text-slate-400">Sync status: OK</span>
        </div>
      </Panel>
    </>
  )
}
