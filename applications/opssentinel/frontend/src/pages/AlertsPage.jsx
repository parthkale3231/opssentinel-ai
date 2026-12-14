import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  TriangleAlert,
  X,
} from 'lucide-react'
import ErrorBanner from '../components/ErrorBanner.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

export default function AlertsPage({
  clusterData,
  incidentsData,
  filteredIncidents,
  incidentsLoading,
  incidentsError,
  loadIncidents,
  incidentStats,
  severityFilter,
  setSeverityFilter,
  statusFilter,
  setStatusFilter,
  namespaceFilter,
  setNamespaceFilter,
  uniqueNamespaces,
  scanNotice,
  setScanNotice,
  isScanning,
  handleScanCluster,
  onSelectIncident,
  lastRefreshed,
  playChirp,
}) {
  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="INCIDENT MANAGEMENT"
        lastRefreshed={lastRefreshed}
        subtitle="Deduplicated Kubernetes alerts, severity filters, and lifecycle triage."
        title="Active Incidents & Alerts"
      />

      <Panel
        action={
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              className="action-pill-btn primary"
              disabled={isScanning}
              onClick={handleScanCluster}
              type="button"
            >
              <RefreshCw className={isScanning ? 'animate-spin' : ''} size={13} />
              <span>Scan Cluster</span>
            </button>

            <label className="filter-select">
              <span className="visually-hidden">Filter by Severity</span>
              <select onChange={(e) => setSeverityFilter(e.target.value)} value={severityFilter}>
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <ChevronDown size={12} />
            </label>

            <label className="filter-select">
              <span className="visually-hidden">Filter by Status</span>
              <select onChange={(e) => setStatusFilter(e.target.value)} value={statusFilter}>
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
              <ChevronDown size={12} />
            </label>

            {uniqueNamespaces.length > 0 && (
              <label className="filter-select">
                <span className="visually-hidden">Filter by Namespace</span>
                <select onChange={(e) => setNamespaceFilter(e.target.value)} value={namespaceFilter}>
                  <option value="all">All Namespaces</option>
                  {uniqueNamespaces.map((ns) => (
                    <option key={ns} value={ns}>{ns}</option>
                  ))}
                </select>
                <ChevronDown size={12} />
              </label>
            )}
          </div>
        }
        className="alerts-panel"
        subtitle="Click any incident row to inspect cluster evidence, run AI diagnosis, or trigger remediation"
        title={`Incidents (${filteredIncidents.length})`}
      >
        {scanNotice && (
          <div className="p-2 mb-2 ops-scan-notice text-xs d-flex align-items-center justify-content-between">
            <span>{scanNotice}</span>
            <button
              className="btn btn-sm p-0 border-0 bg-transparent text-slate-400"
              onClick={() => setScanNotice(null)}
              type="button"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {incidentsError && <ErrorBanner message={`Incidents error: ${incidentsError}`} onRetry={loadIncidents} />}

        {incidentsLoading ? (
          <LoadingSpinner message="Querying cluster incidents..." />
        ) : (
          <div className="alert-list">
            {filteredIncidents.map((inc) => {
              const isCrit = inc.severity === 'critical'
              const statusTone =
                inc.status === 'resolved'
                  ? 'success'
                  : inc.status === 'acknowledged'
                    ? 'info'
                    : isCrit
                      ? 'critical'
                      : 'warning'
              return (
                <div
                  className={`alert-item clickable severity-${inc.severity} status-${inc.status}`}
                  key={inc.id}
                  onClick={() => {
                    onSelectIncident(inc)
                    playChirp('click')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectIncident(inc)
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <div className={`alert-symbol ${isCrit ? 'critical' : 'warning'}`}>
                    <TriangleAlert size={16} />
                  </div>
                  <div className="alert-copy">
                    <div className="alert-title-row">
                      <strong title={inc.title}>{inc.title}</strong>
                      <StatusPill tone={statusTone}>{inc.status}</StatusPill>
                      {inc.occurrence_count > 1 && (
                        <span className="incident-count-chip">×{inc.occurrence_count}</span>
                      )}
                    </div>
                    <div className="alert-meta">
                      <span>{inc.namespace || 'cluster'}</span>
                      <span className="meta-separator">·</span>
                      <span>{inc.resource_type}/{inc.resource_name}</span>
                      <span className="meta-separator">·</span>
                      <span>{inc.severity.toUpperCase()}</span>
                      <span className="meta-separator">·</span>
                      <span>{new Date(inc.last_seen_at).toLocaleTimeString()}</span>
                    </div>
                  </div>
                  <ChevronRight aria-hidden="true" className="row-chevron" size={17} />
                </div>
              )
            })}
            {filteredIncidents.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-400">
                No incidents match current filters.
              </div>
            )}
          </div>
        )}

        <div className="alerts-summary">
          <span>
            <span className="severity-dot critical-dot" /> {incidentStats.critical} critical
          </span>
          <span>
            <span className="severity-dot warning-dot" /> {incidentStats.high} high
          </span>
          <span className="alerts-summary-total">
            Showing {filteredIncidents.length} of {incidentsData.length} incidents
          </span>
        </div>
      </Panel>
    </>
  )
}
