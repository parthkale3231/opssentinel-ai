import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import api from './api/client.js'
import {
  fetchIncidents,
  scanIncidents,
} from './api/incidents.js'
import ErrorBanner from './components/ErrorBanner.jsx'
import IncidentDetailModal from './components/IncidentDetailModal.jsx'
import LoadingSpinner from './components/LoadingSpinner.jsx'
import MetricCard from './components/MetricCard.jsx'
import Panel, { StatusPill } from './components/Panel.jsx'
import Sidebar from './components/Sidebar.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import PodClusterMatrix from './components/PodClusterMatrix.jsx'
import SelfHealingDeck from './components/SelfHealingDeck.jsx'
import { setSoundEnabled, playChirp } from './utils/audio.js'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Box,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Cpu,
  Database,
  Download,
  Layers,
  Menu,
  Palette,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import './dashboard.css'

const ResourceChart = lazy(() => import('./components/ResourceChart.jsx'))

function App() {
  const [activeItem, setActiveItem] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [range, setRange] = useState('24h')
  const [search, setSearch] = useState('')
  const [visibleSeries, setVisibleSeries] = useState({ cpu: true, memory: true })
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState(null)

  // Futuristic Theme Engine (Obsidian, Tokyo, Terminal, Quantum)
  const [currentTheme, setCurrentTheme] = useState(() => {
    return localStorage.getItem('opssentinel-theme') || 'obsidian'
  })

  // Web Audio Synthesizer State
  const [soundActive, setSoundActive] = useState(false)

  // Command Palette State (Ctrl+K)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)

  // Live Telemetry Auto-Refresh & Countdown Engine
  const [refreshInterval, setRefreshInterval] = useState(15)
  const [countdown, setCountdown] = useState(15)
  const [latencyMs, setLatencyMs] = useState(null)

  // API Data States
  const [clusterData, setClusterData] = useState(null)
  const [clusterLoading, setClusterLoading] = useState(true)
  const [clusterError, setClusterError] = useState(null)

  const [nodesData, setNodesData] = useState([])
  const [nodesLoading, setNodesLoading] = useState(true)
  const [nodesError, setNodesError] = useState(null)

  const [podsData, setPodsData] = useState([])
  const [podsLoading, setPodsLoading] = useState(true)
  const [podsError, setPodsError] = useState(null)

  const [deploymentsData, setDeploymentsData] = useState([])
  const [deploymentsLoading, setDeploymentsLoading] = useState(true)
  const [deploymentsError, setDeploymentsError] = useState(null)

  const [metricsOverview, setMetricsOverview] = useState(null)
  const [metricsLoading, setMetricsLoading] = useState(true)

  const [historyData, setHistoryData] = useState(null)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState(null)

  // Incident Management States
  const [incidentsData, setIncidentsData] = useState([])
  const [incidentsLoading, setIncidentsLoading] = useState(true)
  const [incidentsError, setIncidentsError] = useState(null)
  const [isScanning, setIsScanning] = useState(false)
  const [scanNotice, setScanNotice] = useState(null)
  const [selectedIncident, setSelectedIncident] = useState(null)

  // Incident Filters
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [namespaceFilter, setNamespaceFilter] = useState('all')

  // Dynamic Activity Stream
  const [activities, setActivities] = useState([
    {
      id: 'act-1',
      icon: Check,
      tone: 'success',
      title: 'Cluster control plane connected',
      detail: 'kind-kind-kubemind API operational',
      time: 'Live connection',
    },
    {
      id: 'act-2',
      icon: Zap,
      tone: 'info',
      title: 'Telemetry stream initialized',
      detail: 'Pods and deployments synchronized',
      time: 'Auto-refresh active',
    },
  ])

  // Fetch Handlers
  const fetchCluster = useCallback(async () => {
    try {
      const resp = await api.get('/api/v1/cluster/overview')
      setClusterData(resp.data)
      setClusterError(null)
    } catch (err) {
      setClusterError(err.response?.data?.detail || err.message)
    } finally {
      setClusterLoading(false)
    }
  }, [])

  const fetchNodes = useCallback(async () => {
    try {
      const resp = await api.get('/api/v1/nodes')
      setNodesData(resp.data?.items || [])
      setNodesError(null)
    } catch (err) {
      setNodesError(err.response?.data?.detail || err.message)
    } finally {
      setNodesLoading(false)
    }
  }, [])

  const fetchPods = useCallback(async () => {
    try {
      const resp = await api.get('/api/v1/workloads/pods')
      setPodsData(resp.data?.items || [])
      setPodsError(null)
    } catch (err) {
      setPodsError(err.response?.data?.detail || err.message)
    } finally {
      setPodsLoading(false)
    }
  }, [])

  const fetchDeployments = useCallback(async () => {
    try {
      const resp = await api.get('/api/v1/workloads/deployments')
      setDeploymentsData(resp.data?.items || [])
      setDeploymentsError(null)
    } catch (err) {
      setDeploymentsError(err.response?.data?.detail || err.message)
    } finally {
      setDeploymentsLoading(false)
    }
  }, [])

  const fetchMetricsOverview = useCallback(async () => {
    try {
      const resp = await api.get('/api/v1/metrics/overview')
      setMetricsOverview(resp.data)
    } catch {
      setMetricsOverview({ available: false, error: 'Metrics endpoint unreachable' })
    } finally {
      setMetricsLoading(false)
    }
  }, [])

  const fetchHistory = useCallback(async (selectedRange) => {
    setHistoryLoading(true)
    try {
      const resp = await api.get(`/api/v1/metrics/history?range=${selectedRange}`)
      setHistoryData(resp.data)
      setHistoryError(null)
    } catch (err) {
      setHistoryError(err.response?.data?.detail || err.message)
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  const loadIncidents = useCallback(async () => {
    try {
      const data = await fetchIncidents({ limit: 200 })
      setIncidentsData(data.items || [])
      setIncidentsError(null)
    } catch (err) {
      setIncidentsError(err.response?.data?.detail || err.message)
    } finally {
      setIncidentsLoading(false)
    }
  }, [])

  // Theme sync effect
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme)
    localStorage.setItem('opssentinel-theme', currentTheme)
  }, [currentTheme])

  // Sound toggle handler
  const toggleSound = () => {
    const next = !soundActive
    setSoundActive(next)
    setSoundEnabled(next)
    if (next) playChirp('ping')
  }

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
      } else if (
        e.key === '/' &&
        document.activeElement.tagName !== 'INPUT' &&
        document.activeElement.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault()
        setCommandPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true)
    const t0 = performance.now()
    await Promise.allSettled([
      fetchCluster(),
      fetchNodes(),
      fetchPods(),
      fetchDeployments(),
      fetchMetricsOverview(),
      fetchHistory(range),
      loadIncidents(),
    ])
    const dt = Math.round(performance.now() - t0)
    setLatencyMs(dt)
    setLastRefreshed(new Date().toLocaleTimeString())
    setIsRefreshing(false)
  }, [fetchCluster, fetchNodes, fetchPods, fetchDeployments, fetchMetricsOverview, fetchHistory, loadIncidents, range])

  // Live Auto-Refresh Countdown Engine
  useEffect(() => {
    if (refreshInterval === 0) return

    const intervalTimer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          refreshAll()
          return refreshInterval
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(intervalTimer)
  }, [refreshInterval, refreshAll])

  // Cluster Incident Scan Trigger
  const handleScanCluster = async () => {
    setIsScanning(true)
    setScanNotice(null)
    playChirp('ping')
    try {
      const result = await scanIncidents()
      await loadIncidents()
      playChirp('success')
      setScanNotice(`Scanned ${result.detected_count} signals (${result.new_incidents} new, ${result.updated_incidents} updated)`)
      setActivities((prev) => [
        {
          id: `scan-${Date.now()}`,
          icon: ShieldAlert,
          tone: result.new_incidents > 0 ? 'warning' : 'info',
          title: 'Cluster incident scan completed',
          detail: `Detected ${result.detected_count} operational anomalies (${result.new_incidents} new)`,
          time: 'Just now',
        },
        ...prev.slice(0, 5),
      ])
    } catch (err) {
      setIncidentsError(err.response?.data?.detail || err.message)
      playChirp('alert')
    } finally {
      setIsScanning(false)
    }
  }

  // Export Comprehensive Markdown Incident Report
  const handleExportAllIncidents = () => {
    const content = `# OpsSentinel AI — Comprehensive Cluster Incidents Audit Report
**Generated:** ${new Date().toISOString()}
**Cluster Context:** ${clusterData?.context || 'kind-kind-kubemind'}
**Kubernetes Version:** ${clusterData?.version || 'v1.36.1'}
**Total Discovered Signals:** ${incidentsData.length}
**Open Incidents:** ${incidentStats.open} (Critical: ${incidentStats.critical}, High: ${incidentStats.high})

---

## Active & Historical Incident Inventory

${incidentsData.map((inc, i) => `### ${i + 1}. [${inc.severity.toUpperCase()}] ${inc.title}
- **Incident ID:** \`${inc.id}\`
- **Status:** ${inc.status.toUpperCase()}
- **Namespace:** ${inc.namespace || 'cluster'}
- **Resource:** ${inc.resource_type}/${inc.resource_name}
- **Rule Type:** \`${inc.rule_type}\`
- **Fingerprint:** \`${inc.fingerprint}\`
- **Occurrences:** ${inc.occurrence_count}
- **First Seen:** ${inc.first_seen_at}
- **Last Seen:** ${inc.last_seen_at}
- **Description:** ${inc.description}
`).join('\n\n')}

---
*Report generated by OpsSentinel AI Autonomous Reliability Platform*
`
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `opssentinel-incident-audit-${Date.now()}.md`
    a.click()
    URL.revokeObjectURL(url)
    playChirp('success')
  }

  // Update specific incident in state
  const handleIncidentUpdated = (updated) => {
    setIncidentsData((prev) =>
      prev.map((inc) => (inc.id === updated.id ? updated : inc)),
    )
    setActivities((prev) => [
      {
        id: `inc-act-${Date.now()}`,
        icon: updated.status === 'resolved' ? CircleCheck : Clock3,
        tone: updated.status === 'resolved' ? 'success' : 'warning',
        title: `Incident ${updated.status}`,
        detail: `${updated.resource_name} (${updated.namespace || 'cluster'})`,
        time: 'Just now',
      },
      ...prev.slice(0, 5),
    ])
  }

  // Initial fetch on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      refreshAll()
    }, 0)
    return () => clearTimeout(timer)
  }, [refreshAll])

  const toggleSeries = (series) => {
    setVisibleSeries((current) => ({ ...current, [series]: !current[series] }))
  }

  // Filtered Pods
  const filteredPods = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return podsData
    return podsData.filter((pod) =>
      `${pod.name} ${pod.namespace} ${pod.node || ''} ${pod.phase}`.toLowerCase().includes(query),
    )
  }, [search, podsData])

  // Filtered Deployments
  const filteredDeployments = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return deploymentsData
    return deploymentsData.filter((dep) =>
      `${dep.name} ${dep.namespace} ${dep.strategy}`.toLowerCase().includes(query),
    )
  }, [search, deploymentsData])

  // Unique Namespaces for Incident Filter
  const uniqueNamespaces = useMemo(() => {
    const set = new Set()
    incidentsData.forEach((inc) => {
      if (inc.namespace) set.add(inc.namespace)
    })
    return Array.from(set).sort()
  }, [incidentsData])

  // Filtered Incidents
  const filteredIncidents = useMemo(() => {
    return incidentsData.filter((inc) => {
      if (severityFilter !== 'all' && inc.severity !== severityFilter) return false
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false
      if (namespaceFilter !== 'all' && (inc.namespace || 'cluster') !== namespaceFilter) return false
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const text = `${inc.title} ${inc.description} ${inc.namespace || ''} ${inc.resource_name} ${inc.rule_type}`.toLowerCase()
        if (!text.includes(q)) return false
      }
      return true
    })
  }, [incidentsData, severityFilter, statusFilter, namespaceFilter, search])

  // Incident Statistics
  const incidentStats = {
    total: incidentsData.length,
    open: incidentsData.filter((i) => i.status === 'open').length,
    critical: incidentsData.filter((i) => i.severity === 'critical' && i.status === 'open').length,
    high: incidentsData.filter((i) => i.severity === 'high' && i.status === 'open').length,
    acknowledged: incidentsData.filter((i) => i.status === 'acknowledged').length,
    resolved: incidentsData.filter((i) => i.status === 'resolved').length,
  }

  // Highest priority incident for the AI Operations panel
  const topCriticalIncident = useMemo(() => {
    const openCritical = incidentsData.find((i) => i.severity === 'critical' && i.status === 'open')
    if (openCritical) return openCritical
    const openHigh = incidentsData.find((i) => i.severity === 'high' && i.status === 'open')
    if (openHigh) return openHigh
    return incidentsData[0] || null
  }, [incidentsData])

  // Health calculation
  const totalNodes = clusterData?.nodes?.total ?? 0
  const readyNodes = clusterData?.nodes?.ready ?? 0
  const totalPods = clusterData?.pods?.total ?? 0
  const runningPods = clusterData?.pods?.running ?? 0
  const pendingPods = clusterData?.pods?.pending ?? 0
  const failedPods = clusterData?.pods?.failed ?? 0

  const clusterHealthScore = useMemo(() => {
    if (!totalNodes || !totalPods) return 100
    const nodeFactor = (readyNodes / totalNodes) * 50
    const podFactor = (runningPods / totalPods) * 50
    return Math.round(nodeFactor + podFactor)
  }, [totalNodes, readyNodes, totalPods, runningPods])

  const handleNavigate = (label) => {
    setActiveItem(label)
    const targetMap = {
      Overview: 'overview',
      Cluster: 'cluster',
      Workloads: 'workloads',
      Metrics: 'metrics',
      'AI Operations': 'ai-operations',
      'Self-Healing': 'self-healing',
      Alerts: 'incidents',
      'Activity Logs': 'activity',
    }
    const targetId = targetMap[label]
    if (targetId) {
      const el = document.getElementById(targetId)
      if (el) el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeItem={activeItem}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleNavigate}
        clusterData={clusterData}
        openIncidentsCount={incidentStats.open}
        currentTheme={currentTheme}
        onSetTheme={(t) => {
          setCurrentTheme(t)
          playChirp('click')
        }}
        soundEnabled={soundActive}
        onToggleSound={toggleSound}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="topbar-context">
            <button
              aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
              className="mobile-menu-button"
              onClick={() => setSidebarOpen((open) => !open)}
              type="button"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <div className="breadcrumbs">
                <span>Workspace</span>
                <ChevronRight size={14} />
                <strong>{activeItem}</strong>
              </div>
              <p className="topbar-caption">Kubernetes AI operations console</p>
            </div>
          </div>

          <div className="topbar-actions">
            {/* Live Telemetry Pulse & Rate Controller */}
            <div className="telemetry-sync-ctrl">
              <div className="sync-pulse-badge">
                <span className="snapshot-dot animate-ping-dot" />
                <span>{refreshInterval > 0 ? `${countdown}s` : 'PAUSED'}</span>
              </div>
              <select
                aria-label="Telemetry polling rate"
                className="sync-rate-select"
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setRefreshInterval(val)
                  setCountdown(val)
                }}
                value={refreshInterval}
              >
                <option value={5}>Live 5s</option>
                <option value={15}>Normal 15s</option>
                <option value={30}>Eco 30s</option>
                <option value={0}>Pause</option>
              </select>
              {latencyMs !== null && (
                <span className="latency-indicator" title="Round-trip API Latency">
                  {latencyMs}ms
                </span>
              )}
            </div>

            {/* Global Search & Command Palette Launcher */}
            <label
              className="search-box cursor-pointer"
              onClick={() => setCommandPaletteOpen(true)}
            >
              <Search aria-hidden="true" size={17} />
              <input
                aria-label="Search workloads and incidents"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search or press Ctrl+K..."
                value={search}
              />
              <kbd>Ctrl+K</kbd>
            </label>

            {/* Instant Manual Refresh */}
            <button
              aria-label="Refresh data"
              className={`icon-button ${isRefreshing ? 'opacity-70' : ''}`}
              onClick={() => {
                playChirp('ping')
                refreshAll()
              }}
              title={lastRefreshed ? `Last refreshed: ${lastRefreshed}` : 'Refresh live data'}
              type="button"
            >
              <RefreshCw className={isRefreshing ? 'animate-spin text-sky-400' : ''} size={16} />
            </button>

            {/* Web Audio Toggle */}
            <button
              aria-label={soundActive ? 'Mute operational sound FX' : 'Enable operational sound FX'}
              className="icon-button"
              onClick={toggleSound}
              title={soundActive ? 'Mute audio' : 'Enable audio'}
              type="button"
            >
              {soundActive ? <Volume2 className="text-sky-400" size={16} /> : <VolumeX size={16} />}
            </button>

            {/* Quick Theme Cycler */}
            <button
              aria-label="Cycle theme"
              className="icon-button"
              onClick={() => {
                const themes = ['obsidian', 'tokyo', 'terminal', 'quantum']
                const nextIdx = (themes.indexOf(currentTheme) + 1) % themes.length
                setCurrentTheme(themes[nextIdx])
                playChirp('click')
              }}
              title={`Active Theme: ${currentTheme.toUpperCase()} (Click to cycle)`}
              type="button"
            >
              <Palette className="text-sky-400" size={16} />
            </button>

            {/* Notifications / Incidents Badge */}
            <a aria-label="View incidents" className="icon-button notification-button" href="#incidents">
              <Bell size={18} />
              {incidentStats.open > 0 && <span className="notification-dot" />}
            </a>

            <span aria-hidden="true" className="topbar-divider" />
            <div className="profile-chip">
              <div className="profile-avatar">OS</div>
              <div className="profile-copy">
                <strong>Ops Team</strong>
                <span>Administrator</span>
              </div>
              <ChevronDown aria-hidden="true" className="profile-chevron" size={15} />
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <section className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-mark" /> CLUSTER OVERVIEW</div>
              <h1>Infrastructure overview</h1>
              <p>Live Kubernetes health, workload telemetry, and AI-assisted incident diagnosis.</p>
            </div>
            <div className="snapshot-indicator">
              <span className="snapshot-dot" />
              <span>LIVE CLUSTER</span>
              <span className="snapshot-separator">·</span>
              <span>{clusterData?.context || 'kind-kind-kubemind'}</span>
              {lastRefreshed && (
                <>
                  <span className="snapshot-separator">·</span>
                  <span>Sync {lastRefreshed}</span>
                </>
              )}
            </div>
          </section>

          {/* KPI Grid */}
          <section aria-label="Cluster key performance indicators" className="metric-grid">
            <MetricCard
              change={
                clusterLoading
                  ? 'Connecting...'
                  : `${readyNodes} of ${totalNodes} ready`
              }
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

          {/* Overview Grid: Chart & Cluster Health */}
          <div className="content-grid overview-grid">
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
                    <span className="sr-only">Chart time range</span>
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
              className="resource-panel"
              id="metrics"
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
                <span>
                  {historyData?.available
                    ? 'Percentage of allocatable node capacity'
                    : 'Configure Prometheus at port 9090 for telemetry'}
                </span>
              </div>
            </Panel>

            <Panel
              action={<a className="text-link" href="#nodes">View nodes <ArrowUpRight size={14} /></a>}
              className="cluster-panel"
              id="cluster"
              subtitle={clusterData?.context || 'kind-kind-kubemind'}
              title="Cluster health"
            >
              {clusterError && (
                <ErrorBanner message={`Cluster API error: ${clusterError}`} onRetry={fetchCluster} />
              )}
              {nodesError && (
                <ErrorBanner message={`Nodes API error: ${nodesError}`} onRetry={fetchNodes} />
              )}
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
                  <strong>{clusterData?.version || 'v1.30'}</strong>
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

          {/* Real-Time Pod Matrix Visualization */}
          <PodClusterMatrix
            pods={podsData}
            incidents={incidentsData}
            onSelectPodIncident={(inc) => {
              setSelectedIncident(inc)
              playChirp('ping')
            }}
          />

          {/* Operations Grid: Workloads Table & Deployments Table */}
          <div className="content-grid operations-grid">
            <Panel
              action={<a className="text-link" href="#workloads">Refresh <ArrowRight size={14} /></a>}
              className="workloads-panel"
              id="workloads"
              subtitle="Live pods across all Kubernetes namespaces"
              title="Workloads (Pods)"
            >
              {podsError && (
                <ErrorBanner message={`Pods API error: ${podsError}`} onRetry={fetchPods} />
              )}
              {podsLoading ? (
                <LoadingSpinner message="Querying cluster pods..." />
              ) : (
                <div className="table-scroll">
                  <table className="workload-table">
                    <thead>
                      <tr>
                        <th scope="col">Pod</th>
                        <th scope="col">Namespace</th>
                        <th scope="col">Containers</th>
                        <th scope="col">Restarts</th>
                        <th scope="col">Node</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPods.map((pod) => {
                        const readyCount = (pod.containers || []).filter((c) => c.ready).length
                        const totalCount = (pod.containers || []).length
                        const isRunning = pod.phase === 'Running'
                        const isPending = pod.phase === 'Pending'
                        const isFailed = pod.phase === 'Failed'
                        const isSucceeded = pod.phase === 'Succeeded'

                        let tone = 'neutral'
                        if (isFailed) tone = 'critical'
                        else if (isPending) tone = 'warning'
                        else if (isSucceeded) tone = 'neutral'
                        else if (isRunning) tone = pod.restarts > 50 ? 'warning' : 'success'

                        return (
                          <tr key={`${pod.namespace}-${pod.name}`}>
                            <td>
                              <div className="deployment-name">
                                <span className="deployment-icon"><Box size={15} /></span>
                                <strong title={pod.name}>{pod.name}</strong>
                              </div>
                            </td>
                            <td><span className="namespace-label">{pod.namespace}</span></td>
                            <td className="pods-cell">{readyCount} / {totalCount}</td>
                            <td>
                              <span className={`resource-value ${pod.restarts > 20 ? 'text-amber-400 font-bold' : ''}`}>
                                {pod.restarts}
                              </span>
                            </td>
                            <td><span className="resource-value text-xs">{pod.node || 'unassigned'}</span></td>
                            <td>
                              <StatusPill tone={tone}>
                                {isRunning && pod.restarts <= 50 ? (
                                  <CircleCheck size={12} />
                                ) : (
                                  <TriangleAlert size={12} />
                                )}
                                {pod.phase}
                              </StatusPill>
                            </td>
                          </tr>
                        )
                      })}
                      {filteredPods.length === 0 && (
                        <tr>
                          <td className="empty-table" colSpan="6">
                            {search ? `No pods match “${search}”.` : 'No pods discovered in cluster.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="table-footer">
                <span>
                  Showing {filteredPods.length} of {podsData.length} cluster pods
                </span>
                <a className="text-link" href="#workloads">
                  View all pods <ArrowRight size={14} />
                </a>
              </div>
            </Panel>

            <Panel
              action={<a className="text-link" href="#deployments">Refresh <ArrowRight size={14} /></a>}
              className="workloads-panel"
              id="deployments"
              subtitle="Deployments monitored across cluster"
              title="Deployments"
            >
              {deploymentsError && (
                <ErrorBanner message={`Deployments API error: ${deploymentsError}`} onRetry={fetchDeployments} />
              )}
              {deploymentsLoading ? (
                <LoadingSpinner message="Querying cluster deployments..." />
              ) : (
                <div className="table-scroll">
                  <table className="workload-table">
                    <thead>
                      <tr>
                        <th scope="col">Deployment</th>
                        <th scope="col">Namespace</th>
                        <th scope="col">Replicas</th>
                        <th scope="col">Updated</th>
                        <th scope="col">Strategy</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDeployments.map((dep) => {
                        const isHealthy =
                          dep.ready_replicas >= dep.desired_replicas && dep.desired_replicas > 0
                        const tone = isHealthy
                          ? 'success'
                          : dep.ready_replicas > 0
                            ? 'warning'
                            : 'critical'

                        return (
                          <tr key={`${dep.namespace}-${dep.name}`}>
                            <td>
                              <div className="deployment-name">
                                <span className="deployment-icon"><Layers size={15} /></span>
                                <strong title={dep.name}>{dep.name}</strong>
                              </div>
                            </td>
                            <td><span className="namespace-label">{dep.namespace}</span></td>
                            <td className="pods-cell">{dep.ready_replicas} / {dep.desired_replicas}</td>
                            <td><span className="resource-value">{dep.updated_replicas}</span></td>
                            <td><span className="resource-value text-xs">{dep.strategy}</span></td>
                            <td>
                              <StatusPill tone={tone}>
                                {isHealthy ? <CircleCheck size={12} /> : <TriangleAlert size={12} />}
                                {isHealthy ? 'Healthy' : 'Degraded'}
                              </StatusPill>
                            </td>
                          </tr>
                        )
                      })}
                      {filteredDeployments.length === 0 && (
                        <tr>
                          <td className="empty-table" colSpan="6">
                            {search ? `No deployments match “${search}”.` : 'No deployments discovered.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="table-footer">
                <span>
                  Showing {filteredDeployments.length} of {deploymentsData.length} cluster deployments
                </span>
                <a className="text-link" href="#deployments">
                  Deployment explorer <ArrowRight size={14} />
                </a>
              </div>
            </Panel>
          </div>

          {/* Self-Healing Operations Console & Kill-Switch Deck */}
          <SelfHealingDeck onRefreshParent={refreshAll} playChirp={playChirp} />

          {/* Bottom Grid: Live AI Operations & Active Incident Management */}
          <div className="content-grid bottom-grid">
            {/* 1. AI Operations Panel */}
            <Panel
              action={
                <div className="flex items-center gap-2">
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
              id="ai-operations"
              subtitle="Live cluster incident detection and root-cause intelligence"
              title="AI Operations"
            >
              {/* Incident Metrics Bar */}
              <div className="insight-metrics mb-3">
                <div>
                  <span>Open</span>
                  <strong className={incidentStats.open > 0 ? 'text-rose-400' : 'text-slate-200'}>
                    {incidentStats.open}
                  </strong>
                </div>
                <div>
                  <span>Critical</span>
                  <strong className={incidentStats.critical > 0 ? 'text-red-400 font-bold' : 'text-slate-200'}>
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

              {/* Priority Incident AI Diagnosis Preview */}
              {topCriticalIncident ? (
                <div className="insight-card">
                  <div className="insight-icon"><BrainCircuit size={19} /></div>
                  <div className="insight-content">
                    <div className="insight-category flex items-center justify-between">
                      <span>{topCriticalIncident.rule_type}</span>
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                        topCriticalIncident.severity === 'critical'
                          ? 'bg-red-950 text-red-300'
                          : 'bg-amber-950 text-amber-300'
                      }`}>
                        {topCriticalIncident.severity}
                      </span>
                    </div>
                    <h3>{topCriticalIncident.title}</h3>
                    <p className="line-clamp-2">{topCriticalIncident.description}</p>
                  </div>
                </div>
              ) : (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-900/40 rounded-lg border border-slate-800">
                  <CircleCheck size={20} className="mx-auto text-emerald-400 mb-1.5" />
                  No open incidents detected. Control plane is fully operational.
                </div>
              )}

              {topCriticalIncident && (
                <button
                  className="insight-action w-full mt-2 justify-center"
                  onClick={() => {
                    setSelectedIncident(topCriticalIncident)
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

            {/* 2. Active Incidents Panel (Replaces Mock Alerts) */}
            <Panel
              action={
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Severity Filter */}
                  <label className="filter-select">
                    <span className="sr-only">Filter by Severity</span>
                    <select
                      onChange={(e) => setSeverityFilter(e.target.value)}
                      value={severityFilter}
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                    <ChevronDown size={12} />
                  </label>

                  {/* Status Filter */}
                  <label className="filter-select">
                    <span className="sr-only">Filter by Status</span>
                    <select
                      onChange={(e) => setStatusFilter(e.target.value)}
                      value={statusFilter}
                    >
                      <option value="all">All Statuses</option>
                      <option value="open">Open</option>
                      <option value="acknowledged">Acknowledged</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <ChevronDown size={12} />
                  </label>

                  {/* Namespace Filter */}
                  {uniqueNamespaces.length > 0 && (
                    <label className="filter-select">
                      <span className="sr-only">Filter by Namespace</span>
                      <select
                        onChange={(e) => setNamespaceFilter(e.target.value)}
                        value={namespaceFilter}
                      >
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
              id="incidents"
              subtitle="Live detected incidents and operational conditions"
              title="Active Incidents"
            >
              {scanNotice && (
                <div className="p-2 mb-2 bg-sky-950/40 border border-sky-800/60 rounded text-xs text-sky-200 flex items-center justify-between">
                  <span>{scanNotice}</span>
                  <button
                    className="text-slate-400 hover:text-white"
                    onClick={() => setScanNotice(null)}
                    type="button"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {incidentsError && (
                <ErrorBanner message={`Incidents error: ${incidentsError}`} onRetry={loadIncidents} />
              )}

              {incidentsLoading ? (
                <LoadingSpinner message="Querying cluster incidents..." />
              ) : (
                <div className="alert-list">
                  {filteredIncidents.slice(0, 8).map((inc) => {
                    const isCrit = inc.severity === 'critical'
                    return (
                      <div
                        className={`alert-item clickable severity-${inc.severity} status-${inc.status}`}
                        key={inc.id}
                        onClick={() => setSelectedIncident(inc)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            setSelectedIncident(inc)
                          }
                        }}
                      >
                        <div className={`alert-symbol ${isCrit ? 'critical' : 'warning'}`}>
                          <TriangleAlert size={16} />
                        </div>
                        <div className="alert-copy">
                          <div className="alert-title-row">
                            <strong title={inc.title}>{inc.title}</strong>
                            <StatusPill tone={inc.status === 'resolved' ? 'success' : isCrit ? 'critical' : 'warning'}>
                              {inc.status}
                            </StatusPill>
                            {inc.occurrence_count > 1 && (
                              <span className="incident-count-chip">
                                {inc.occurrence_count}x
                              </span>
                            )}
                          </div>
                          <div className="alert-meta">
                            <span>{inc.namespace || 'cluster'}</span>
                            <span className="meta-separator">·</span>
                            <span>{inc.resource_type}/{inc.resource_name}</span>
                            <span className="meta-separator">·</span>
                            <span>{new Date(inc.last_seen_at).toLocaleTimeString()}</span>
                          </div>
                        </div>
                        <ChevronRight aria-hidden="true" className="row-chevron" size={17} />
                      </div>
                    )
                  })}
                  {filteredIncidents.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-400">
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

            {/* 3. System Activity Stream */}
            <Panel
              action={<span className="activity-period">STATUS</span>}
              className="activity-panel"
              id="activity"
              subtitle="Operations audit stream"
              title="System activity"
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
                <span>Auto-refresh active (30s interval)</span>
                <span className="text-xs text-slate-400">Sync status: OK</span>
              </div>
            </Panel>
          </div>

          <footer className="dashboard-footer">
            <span><span className="footer-status-dot" /> Kubernetes cluster connected</span>
            <span>OpsSentinel AI <span className="footer-separator">·</span> Incident Management & AI Diagnosis</span>
          </footer>
        </div>
      </main>

      {/* Incident Details & AI Diagnosis Modal */}
      {selectedIncident && (
        <IncidentDetailModal
          incident={selectedIncident}
          onClose={() => setSelectedIncident(null)}
          onIncidentUpdated={handleIncidentUpdated}
        />
      )}

      {/* Global Command Center HUD (Ctrl+K) */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onScan={handleScanCluster}
        onNavigate={handleNavigate}
        onSetTheme={(t) => {
          setCurrentTheme(t)
          playChirp('click')
        }}
        currentTheme={currentTheme}
        incidents={incidentsData}
        pods={podsData}
        onSelectIncident={(inc) => {
          setSelectedIncident(inc)
          playChirp('ping')
        }}
        soundEnabled={soundActive}
        onToggleSound={toggleSound}
        onExportReport={handleExportAllIncidents}
      />
    </div>
  )
}

export default App
