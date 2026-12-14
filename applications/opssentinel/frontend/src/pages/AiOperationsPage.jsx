import {
  ArrowRight,
  BrainCircuit,
  ChevronRight,
  CircleCheck,
  Download,
  RefreshCw,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import Panel, { StatusPill } from '../components/Panel.jsx'
import GeminiConfigCard from '../components/GeminiConfigCard.jsx'
import PageHeader from './PageHeader.jsx'

export default function AiOperationsPage({
  clusterData,
  incidentsData,
  incidentStats,
  topCriticalIncident,
  isScanning,
  handleScanCluster,
  handleExportAllIncidents,
  onSelectIncident,
  lastRefreshed,
  playChirp,
}) {
  const activeIncidents = incidentsData.filter((i) => i.status !== 'resolved')

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="AI OPERATIONS COPILOT"
        lastRefreshed={lastRefreshed}
        subtitle="Gemini-powered root-cause diagnosis, evidence synthesis, and cluster anomaly scanning."
        title="AI Operations & Diagnosis"
      />

      <div className="mb-3">
        <GeminiConfigCard compact />
      </div>

      <div className="content-grid bottom-grid">
        <Panel
          action={
            <div className="d-flex align-items-center gap-2">
              <button
                className="action-pill-btn"
                onClick={handleExportAllIncidents}
                title="Download complete Markdown incident audit report"
                type="button"
              >
                <Download size={13} />
                <span>Export Audit</span>
              </button>
              <button
                className="action-pill-btn primary"
                disabled={isScanning}
                onClick={handleScanCluster}
                type="button"
              >
                <RefreshCw className={isScanning ? 'animate-spin' : ''} size={13} />
                <span>Scan Cluster</span>
              </button>
            </div>
          }
          className="ai-panel"
          subtitle="Live cluster incident detection and root-cause intelligence"
          title="AI Diagnosis Spotlight"
        >
          <div className="insight-metrics mb-3">
            <div>
              <span>Open</span>
              <strong className={incidentStats.open > 0 ? 'text-rose-400' : 'text-slate-200'}>
                {incidentStats.open}
              </strong>
            </div>
            <div>
              <span>Critical</span>
              <strong className={incidentStats.critical > 0 ? 'text-red-400 fw-bold' : 'text-slate-200'}>
                {incidentStats.critical}
              </strong>
            </div>
            <div>
              <span>Acknowledged</span>
              <strong className="text-amber-400">{incidentStats.acknowledged}</strong>
            </div>
            <div>
              <span>Resolved</span>
              <strong className="text-emerald-400">{incidentStats.resolved}</strong>
            </div>
          </div>

          {topCriticalIncident ? (
            <div className="insight-card">
              <div className="insight-icon"><BrainCircuit size={19} /></div>
              <div className="insight-content">
                <div className="insight-category d-flex align-items-center justify-content-between">
                  <span>{topCriticalIncident.rule_type}</span>
                  <span className={`ops-severity-pill ${topCriticalIncident.severity === 'critical' ? 'critical' : 'high'}`}>
                    {topCriticalIncident.severity}
                  </span>
                </div>
                <h3>{topCriticalIncident.title}</h3>
                <p className="line-clamp-2">{topCriticalIncident.description}</p>
              </div>
            </div>
          ) : (
            <div className="p-4 text-center text-xs text-slate-400 ops-idle-card">
              <CircleCheck size={20} className="d-block mx-auto text-emerald-400 mb-2" />
              No open incidents detected. Control plane is fully operational.
            </div>
          )}

          {topCriticalIncident && (
            <button
              className="insight-action w-100 mt-2 justify-content-center"
              onClick={() => {
                onSelectIncident(topCriticalIncident)
                playChirp('click')
              }}
              type="button"
            >
              <Sparkles size={14} className="text-sky-400" />
              Inspect & Diagnose Root Cause <ArrowRight size={15} />
            </button>
          )}

          <p className="advisory-note">
            Root-cause intelligence is advisory only; safe remediation steps require operator authorization.
          </p>
        </Panel>

        <Panel
          subtitle="Click any incident to run AI root-cause analysis and remediation planning"
          title="Diagnosis Queue"
        >
          <div className="alert-list">
            {activeIncidents.map((inc) => {
              const isCrit = inc.severity === 'critical'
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
                      <StatusPill tone={isCrit ? 'critical' : 'warning'}>{inc.severity}</StatusPill>
                    </div>
                    <div className="alert-meta">
                      <span>{inc.namespace || 'cluster'}</span>
                      <span className="meta-separator">·</span>
                      <span>{inc.resource_type}/{inc.resource_name}</span>
                    </div>
                  </div>
                  <ChevronRight aria-hidden="true" className="row-chevron" size={17} />
                </div>
              )
            })}
            {activeIncidents.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-400">
                All cluster incidents have been resolved.
              </div>
            )}
          </div>
        </Panel>
      </div>
    </>
  )
}
