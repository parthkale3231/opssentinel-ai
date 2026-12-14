import { Suspense, lazy } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Box,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Cpu,
  Database,
  Server,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import ErrorBanner from '../components/ErrorBanner.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import MetricCard from '../components/MetricCard.jsx'
import Panel, { StatusPill } from '../components/Panel.jsx'
import VoiceWaveformHud from '../components/voice/VoiceWaveformHud.jsx'
import PageHeader from './PageHeader.jsx'

const ResourceChart = lazy(() => import('../components/ResourceChart.jsx'))
const AiReactorScene = lazy(() => import('../components/three/AiReactorScene.jsx'))

export default function OverviewPage({
  clusterData,
  clusterLoading,
  clusterError,
  fetchCluster,
  nodesData,
  nodesLoading,
  nodesError,
  fetchNodes,
  deploymentsData,
  metricsOverview,
  metricsLoading,
  historyData,
  historyLoading,
  historyError,
  fetchHistory,
  range,
  setRange,
  visibleSeries,
  toggleSeries,
  incidentsData,
  incidentStats,
  topCriticalIncident,
  onSelectIncident,
  lastRefreshed,
  playChirp,
  graphicsPreset,
  isScanning,
  recentRecovery,
}) {
  const totalNodes = clusterData?.nodes?.total ?? 0
  const readyNodes = clusterData?.nodes?.ready ?? 0
  const totalPods = clusterData?.pods?.total ?? 0
  const runningPods = clusterData?.pods?.running ?? 0
  const pendingPods = clusterData?.pods?.pending ?? 0
  const failedPods = clusterData?.pods?.failed ?? 0

  const clusterHealthScore = (() => {
    if (!totalNodes || !totalPods) return 100
    const nodeFactor = (readyNodes / totalNodes) * 50
    const podFactor = (runningPods / totalPods) * 50
    return Math.round(nodeFactor + podFactor)
  })()

  const reactorState = (() => {
    if (clusterError) return 'offline'
    if (isScanning) return 'analyzing'
    if (recentRecovery) return 'recovered'
    if (incidentStats.critical > 0 || failedPods > 0) return 'critical'
    if (incidentStats.open > 0 || pendingPods > 0) return 'pending'
    return 'healthy'
  })()

  const recentOpenIncidents = incidentsData
    .filter((i) => i.status !== 'resolved')
    .slice(0, 4)

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="PROJECT OMEGA · COMMAND CENTER"
        lastRefreshed={lastRefreshed}
        subtitle="Autonomous infrastructure intelligence, 3D neural core telemetry, and real-time incident radar."
        title="Infrastructure Command Center"
      />

      {/* SENTINEL AI Voice Waveform HUD */}
      <div className="mb-3">
        <VoiceWaveformHud />
      </div>

      {/* Central 3D AI Reactor + Cluster Health Ring */}
      <div className="content-grid overview-grid mb-3">
        <div
          className={`omega-holo-card p-3 ${
            reactorState === 'critical'
              ? 'omega-state-critical'
              : reactorState === 'analyzing'
                ? 'omega-state-analyzing'
                : reactorState === 'pending'
                  ? 'omega-state-pending'
                  : reactorState === 'offline'
                    ? 'omega-state-offline'
                    : 'omega-state-healthy'
          }`}
        >
          <Suspense
            fallback={
              <div className="omega-3d-viewport reactor-stage d-flex align-items-center justify-content-center">
                <LoadingSpinner message="Initializing 3D AI Neural Reactor..." />
              </div>
            }
          >
            <AiReactorScene
              cpuPercent={metricsOverview?.cpu_percent ?? null}
              graphicsPreset={graphicsPreset}
              healthScore={clusterHealthScore}
              memoryPercent={metricsOverview?.memory_percent ?? null}
              openIncidents={incidentStats.open}
              systemState={reactorState}
            />
          </Suspense>
        </div>

        <Panel
          action={
            <Link className="text-link" to="/cluster">
              3D Digital Twin <ArrowUpRight size={14} />
            </Link>
          }
          className="cluster-panel"
          subtitle={clusterData?.context || 'kind-kind-kubemind'}
          title="Cluster health & radar"
        >
          {clusterError && <ErrorBanner message={`Cluster API error: ${clusterError}`} onRetry={fetchCluster} />}
          {nodesError && <ErrorBanner message={`Nodes API error: ${nodesError}`} onRetry={fetchNodes} />}
          <div className="cluster-summary">
            <div aria-label={`Cluster health score ${clusterHealthScore} percent`} className="health-ring">
              <div className="health-ring-center">
                <strong>{clusterLoading ? '...' : clusterHealthScore}</strong>
                <span>HEALTH</span>
              </div>
            </div>
            <div className="cluster-summary-copy">
              {failedPods > 0 || clusterData?.nodes?.not_ready > 0 ? (
                <StatusPill tone="critical"><span className="status-dot" /> Critical attention</StatusPill>
              ) : pendingPods > 0 ? (
                <StatusPill tone="warning"><span className="status-dot" /> Needs attention</StatusPill>
              ) : (
                <StatusPill tone="success"><span className="status-dot" /> Healthy</StatusPill>
              )}
              <h3>
                {clusterLoading
                  ? 'Connecting...'
                  : clusterHealthScore >= 90
                    ? 'Control plane healthy'
                    : 'Workload degradation'}
              </h3>
              <p>
                {clusterLoading
                  ? 'Contacting Kubernetes cluster...'
                  : failedPods > 0
                    ? `${failedPods} failed pod(s) detected across namespaces.`
                    : pendingPods > 0
                      ? `${pendingPods} pending pod(s) waiting for schedule.`
                      : 'All cluster nodes and monitored pods operational.'}
              </p>
            </div>
          </div>

          <div className="cluster-stat-grid">
            <div>
              <span className="mini-label">Kubernetes</span>
              <strong>{clusterData?.version || 'v1.36.1'}</strong>
            </div>
            <div>
              <span className="mini-label">Deployments</span>
              <strong>{deploymentsData.length} active</strong>
            </div>
            <div>
              <span className="mini-label">Control plane</span>
              <strong>
                <span className="tiny-check"><Check size={10} /></span> Ready
              </strong>
            </div>
            <div>
              <span className="mini-label">Context</span>
              <strong>{clusterData?.context || 'in-cluster'}</strong>
            </div>
          </div>

          <div className="cluster-panel-footer">
            <div aria-hidden="true" className="node-avatars">
              {nodesData.slice(0, 3).map((node, i) => (
                <span key={node.name} title={node.name}>N{i + 1}</span>
              ))}
              {nodesData.length > 3 && <span>+{nodesData.length - 3}</span>}
            </div>
            <span>
              {clusterLoading || nodesLoading
                ? 'Loading nodes...'
                : `${readyNodes} of ${totalNodes} nodes ready`}
            </span>
            <CircleCheck aria-hidden="true" className="footer-check" size={16} />
          </div>
        </Panel>
      </div>

      {/* KPI Grid */}
      <section aria-label="Cluster key performance indicators" className="metric-grid">
        <MetricCard
          change={clusterLoading ? 'Connecting...' : `${readyNodes} of ${totalNodes} ready`}
          icon={Server}
          label="Cluster nodes"
          meta={
            clusterData?.nodes?.not_ready && clusterData.nodes.not_ready > 0
              ? `${clusterData.nodes.not_ready} node not ready`
              : 'All nodes healthy'
          }
          tone="blue"
          trend={clusterData?.nodes?.not_ready > 0 ? 'negative' : 'positive'}
          value={clusterLoading ? '...' : `${readyNodes} / ${totalNodes}`}
        />
        <MetricCard
          change={
            clusterLoading
              ? 'Connecting...'
              : `${runningPods} running (${pendingPods} pend, ${failedPods} fail)`
          }
          icon={Box}
          label="Running pods"
          meta={clusterData?.version ? `Kubernetes ${clusterData.version}` : 'Cluster workloads'}
          tone="violet"
          trend={failedPods > 0 ? 'negative' : 'neutral'}
          value={clusterLoading ? '...' : `${runningPods} / ${totalPods}`}
        />
        <MetricCard
          change={
            metricsOverview?.available && metricsOverview.cpu_percent !== null
              ? 'Cluster average'
              : '-'
          }
          icon={Cpu}
          label="CPU utilization"
          meta={
            metricsLoading
              ? 'Querying...'
              : metricsOverview?.available && metricsOverview.cpu_percent !== null
                ? 'Prometheus live'
                : 'Metrics unavailable'
          }
          tone="cyan"
          trend="neutral"
          value={
            metricsOverview?.available && metricsOverview.cpu_percent !== null
              ? `${metricsOverview.cpu_percent}%`
              : 'Unavailable'
          }
        />
        <MetricCard
          change={
            metricsOverview?.available && metricsOverview.memory_percent !== null
              ? 'Working set'
              : '-'
          }
          icon={Database}
          label="Memory utilization"
          meta={
            metricsLoading
              ? 'Querying...'
              : metricsOverview?.available && metricsOverview.memory_percent !== null
                ? 'Prometheus live'
                : 'Metrics unavailable'
          }
          tone="amber"
          trend="neutral"
          value={
            metricsOverview?.available && metricsOverview.memory_percent !== null
              ? `${metricsOverview.memory_percent}%`
              : 'Unavailable'
          }
        />
      </section>

      {/* Telemetry Chart & Priority AI / Alerts */}
      <Panel
        action={
          <div className="chart-controls">
            <button
              aria-pressed={visibleSeries.cpu}
              className={`series-toggle ${visibleSeries.cpu ? 'selected' : ''}`}
              onClick={() => toggleSeries('cpu')}
              type="button"
            >
              <span className="legend-dot cpu-dot" /> CPU
            </button>
            <button
              aria-pressed={visibleSeries.memory}
              className={`series-toggle ${visibleSeries.memory ? 'selected' : ''}`}
              onClick={() => toggleSeries('memory')}
              type="button"
            >
              <span className="legend-dot memory-dot" /> Memory
            </button>
            <label className="range-select">
              <span className="visually-hidden">Chart time range</span>
              <select
                onChange={(event) => {
                  const newRange = event.target.value
                  setRange(newRange)
                  fetchHistory(newRange)
                }}
                value={range}
              >
                <option value="1h">Last hour</option>
                <option value="6h">Last 6 hours</option>
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
              </select>
              <ChevronDown aria-hidden="true" size={14} />
            </label>
          </div>
        }
        className="resource-panel mb-3"
        subtitle="Telemetry collected from cluster Prometheus"
        title="Resource utilization"
      >
        <div aria-label="CPU and memory utilization chart" className="chart-wrap" role="img">
          {historyLoading ? (
            <LoadingSpinner message="Querying Prometheus telemetry..." />
          ) : historyError ? (
            <ErrorBanner
              message={`Prometheus error: ${historyError}`}
              onRetry={() => fetchHistory(range)}
            />
          ) : !historyData?.available || !historyData?.series || historyData.series.length === 0 ? (
            <div className="chart-unavailable">
              <Activity size={28} />
              <div className="chart-unavailable-title">Metrics unavailable</div>
              <p className="chart-unavailable-desc">
                {historyData?.error || 'Prometheus server is unreachable. Live resource metrics are offline.'}
              </p>
            </div>
          ) : (
            <Suspense fallback={<div className="chart-loading">Rendering chart...</div>}>
              <ResourceChart data={historyData.series} visibleSeries={visibleSeries} />
            </Suspense>
          )}
        </div>
        <div className="chart-footnote">
          <span>
            <Activity size={14} />{' '}
            {historyData?.available ? `Prometheus telemetry (${range})` : 'Prometheus offline'}
          </span>
          <Link className="text-link" to="/metrics">
            Full metrics explorer <ArrowRight size={13} />
          </Link>
        </div>
      </Panel>

      <div className="content-grid bottom-grid">
        <Panel
          action={
            <Link className="text-link" to="/ai-operations">
              AI Operations <ArrowRight size={14} />
            </Link>
          }
          className="ai-panel"
          subtitle="Priority incident spotlight"
          title="AI Copilot Summary"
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
              <span>Ack</span>
              <strong className="text-amber-400">{incidentStats.acknowledged}</strong>
            </div>
            <div>
              <span>Resolved</span>
              <strong className="text-emerald-400">{incidentStats.resolved}</strong>
            </div>
          </div>

          {topCriticalIncident ? (
            <>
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
            </>
          ) : (
            <div className="p-4 text-center text-xs text-slate-400 ops-idle-card">
              <CircleCheck size={20} className="d-block mx-auto text-emerald-400 mb-2" />
              No open incidents detected. Control plane is fully operational.
            </div>
          )}
        </Panel>

        <Panel
          action={
            <Link className="text-link" to="/alerts">
              View all ({incidentStats.open}) <ArrowRight size={14} />
            </Link>
          }
          className="alerts-panel"
          subtitle="Most recent active cluster alerts"
          title="Live Incident Radar"
        >
          <div className="alert-list">
            {recentOpenIncidents.map((inc) => {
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
            {recentOpenIncidents.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-400">
                No active open alerts.
              </div>
            )}
          </div>
          <div className="table-footer">
            <Link className="text-link" to="/workloads">
              Explore Workloads <ArrowRight size={13} />
            </Link>
            <Link className="text-link" to="/self-healing">
              Self-Healing Console <ArrowRight size={13} />
            </Link>
          </div>
        </Panel>
      </div>
    </motion.div>
  )
}
