import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Activity, ChevronDown, Cpu, Database, RefreshCw } from 'lucide-react'
import api from '../api/client.js'
import ErrorBanner from '../components/ErrorBanner.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import MetricCard from '../components/MetricCard.jsx'
import Panel from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

const ResourceChart = lazy(() => import('../components/ResourceChart.jsx'))

function formatMemory(bytes) {
  if (!bytes) return '0 MiB'
  const mib = bytes / (1024 * 1024)
  if (mib >= 1024) return `${(mib / 1024).toFixed(2)} GiB`
  return `${mib.toFixed(1)} MiB`
}

export default function MetricsPage({
  clusterData,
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
  search,
  lastRefreshed,
}) {
  const [podMetrics, setPodMetrics] = useState([])
  const [podMetricsLoading, setPodMetricsLoading] = useState(true)
  const [podMetricsError, setPodMetricsError] = useState(null)

  const loadPodMetrics = useCallback(async () => {
    setPodMetricsLoading(true)
    try {
      const resp = await api.get('/api/v1/metrics/pods')
      setPodMetrics(resp.data?.items || [])
      setPodMetricsError(resp.data?.available === false ? resp.data?.error : null)
    } catch (err) {
      setPodMetricsError(err.response?.data?.detail || err.message)
    } finally {
      setPodMetricsLoading(false)
    }
  }, [])

  useEffect(() => {
    let ignore = false
    api
      .get('/api/v1/metrics/pods')
      .then((resp) => {
        if (ignore) return
        setPodMetrics(resp.data?.items || [])
        setPodMetricsError(resp.data?.available === false ? resp.data?.error : null)
      })
      .catch((err) => {
        if (!ignore) setPodMetricsError(err.response?.data?.detail || err.message)
      })
      .finally(() => {
        if (!ignore) setPodMetricsLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  const filteredPodMetrics = podMetrics.filter((item) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      item.pod?.toLowerCase().includes(q) ||
      item.namespace?.toLowerCase().includes(q)
    )
  })

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="PROMETHEUS TELEMETRY"
        lastRefreshed={lastRefreshed}
        subtitle="Real-time cluster CPU & memory utilization series and per-pod container usage."
        title="Metrics & resource telemetry"
      />

      <section className="metric-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <MetricCard
          change={metricsOverview?.available && metricsOverview.cpu_percent !== null ? 'Cluster average' : '-'}
          icon={Cpu}
          label="CPU utilization"
          meta={metricsLoading ? 'Querying...' : metricsOverview?.available ? 'Prometheus live' : 'Unavailable'}
          tone="cyan"
          trend="neutral"
          value={
            metricsOverview?.available && metricsOverview.cpu_percent !== null
              ? `${metricsOverview.cpu_percent}%`
              : 'Unavailable'
          }
        />
        <MetricCard
          change={metricsOverview?.available && metricsOverview.memory_percent !== null ? 'Working set' : '-'}
          icon={Database}
          label="Memory utilization"
          meta={metricsLoading ? 'Querying...' : metricsOverview?.available ? 'Prometheus live' : 'Unavailable'}
          tone="amber"
          trend="neutral"
          value={
            metricsOverview?.available && metricsOverview.memory_percent !== null
              ? `${metricsOverview.memory_percent}%`
              : 'Unavailable'
          }
        />
      </section>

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
        title="Cluster resource utilization"
      >
        <div aria-label="CPU and memory utilization chart" className="chart-wrap" role="img" style={{ height: '320px' }}>
          {historyLoading ? (
            <LoadingSpinner message="Querying Prometheus telemetry..." />
          ) : historyError ? (
            <ErrorBanner message={`Prometheus error: ${historyError}`} onRetry={() => fetchHistory(range)} />
          ) : !historyData?.available || !historyData?.series || historyData.series.length === 0 ? (
            <div className="chart-unavailable">
              <Activity size={28} />
              <div className="chart-unavailable-title">Metrics unavailable</div>
              <p className="chart-unavailable-desc">
                {historyData?.error || 'Prometheus server is unreachable.'}
              </p>
            </div>
          ) : (
            <Suspense fallback={<div className="chart-loading">Rendering chart...</div>}>
              <ResourceChart data={historyData.series} visibleSeries={visibleSeries} />
            </Suspense>
          )}
        </div>
      </Panel>

      <Panel
        action={
          <button className="action-pill-btn" onClick={loadPodMetrics} type="button">
            <RefreshCw className={podMetricsLoading ? 'animate-spin' : ''} size={13} />
            <span>Refresh Pod Metrics</span>
          </button>
        }
        subtitle="Container CPU cores & working-set memory per pod from cAdvisor"
        title="Per-Pod Resource Usage"
      >
        {podMetricsError && <ErrorBanner message={`Pod metrics error: ${podMetricsError}`} onRetry={loadPodMetrics} />}
        {podMetricsLoading ? (
          <LoadingSpinner message="Fetching container metrics from Prometheus..." />
        ) : (
          <div className="table-scroll">
            <table className="workload-table">
              <thead>
                <tr>
                  <th scope="col">Pod</th>
                  <th scope="col">Namespace</th>
                  <th scope="col">CPU Usage (cores)</th>
                  <th scope="col">Memory Usage</th>
                </tr>
              </thead>
              <tbody>
                {filteredPodMetrics.map((m) => (
                  <tr key={`${m.namespace}-${m.pod}`}>
                    <td><strong>{m.pod}</strong></td>
                    <td><span className="namespace-label">{m.namespace}</span></td>
                    <td className="pods-cell">{m.cpu_cores.toFixed(4)} cores</td>
                    <td className="resource-value">{formatMemory(m.memory_bytes)}</td>
                  </tr>
                ))}
                {filteredPodMetrics.length === 0 && (
                  <tr>
                    <td className="empty-table" colSpan="4">
                      {search ? `No pod metrics match “${search}”.` : 'No pod metrics reported.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
