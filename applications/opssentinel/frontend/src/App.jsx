import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import api from './api/client.js'
import {
  fetchIncidents,
  scanIncidents,
} from './api/incidents.js'
import { fetchKillSwitchStatus } from './api/remediations.js'
import BootSequence from './components/cinematic/BootSequence.jsx'
import FloatingAiCopilot from './components/dashboard/FloatingAiCopilot.jsx'
import IncidentDetailModal from './components/IncidentDetailModal.jsx'
import Sidebar from './components/Sidebar.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import OverviewPage from './pages/OverviewPage.jsx'
import InfrastructureUniversePage from './pages/InfrastructureUniversePage.jsx'
import ClusterPage from './pages/ClusterPage.jsx'
import WorkloadsPage from './pages/WorkloadsPage.jsx'
import MetricsPage from './pages/MetricsPage.jsx'
import AiOperationsPage from './pages/AiOperationsPage.jsx'
import SelfHealingPage from './pages/SelfHealingPage.jsx'
import AlertsPage from './pages/AlertsPage.jsx'
import CicdMissionControlPage from './pages/CicdMissionControlPage.jsx'
import SecurityOperationsPage from './pages/SecurityOperationsPage.jsx'
import ActivityLogsPage from './pages/ActivityLogsPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import { loadOmegaSettings, saveOmegaSettings } from './services/graphicsPresets.js'
import { voiceEngine } from './services/voiceEngine.js'
import { setSoundEnabled, playChirp } from './utils/audio.js'
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Maximize2,
  Menu,
  Minimize2,
  Palette,
  RefreshCw,
  Search,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'

const ROUTE_LABELS = {
  '/': 'Overview',
  '/infrastructure': 'Infrastructure',
  '/cluster': 'Cluster',
  '/workloads': 'Workloads',
  '/metrics': 'Metrics',
  '/ai-operations': 'AI Operations',
  '/self-healing': 'Self-Healing',
  '/alerts': 'Alerts',
  '/cicd': 'CI/CD',
  '/security': 'Security',
  '/activity': 'Activity Logs',
  '/settings': 'Settings',
}

const LABEL_ROUTES = {
  Overview: '/',
  Infrastructure: '/infrastructure',
  Cluster: '/cluster',
  Workloads: '/workloads',
  Metrics: '/metrics',
  'AI Operations': '/ai-operations',
  'Self-Healing': '/self-healing',
  Alerts: '/alerts',
  'CI/CD': '/cicd',
  Security: '/security',
  'Activity Logs': '/activity',
  Settings: '/settings',
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const activeItem = ROUTE_LABELS[location.pathname] || 'Overview'
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [range, setRange] = useState('24h')
  const [search, setSearch] = useState('')
  const [visibleSeries, setVisibleSeries] = useState({ cpu: true, memory: true })
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState(null)

  // Project OMEGA Preferences & Boot Sequence
  const [omegaSettings, setOmegaSettings] = useState(() => loadOmegaSettings())
  const [showBoot, setShowBoot] = useState(() => !loadOmegaSettings().skipBoot)
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [killSwitchActive, setKillSwitchActive] = useState(false)
  const [recentRecovery, setRecentRecovery] = useState(false)
  const announcedK8sRef = useRef(false)
  const announcedFailRef = useRef(false)

  const updateOmegaSettings = useCallback((patch) => {
    setOmegaSettings((prev) => {
      const next = { ...prev, ...patch }
      saveOmegaSettings(next)
      return next
    })
  }, [])

  // Futuristic Theme Engine (OMEGA, Obsidian, Tokyo, Terminal, Quantum, Light)
  const [currentTheme, setCurrentTheme] = useState(() => {
    return localStorage.getItem('opssentinel-theme') || 'omega'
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
      announcedFailRef.current = false
      if (!announcedK8sRef.current) {
        announcedK8sRef.current = true
        voiceEngine.announceEvent('kubernetes_connected')
      }
    } catch (err) {
      setClusterError(err.response?.data?.detail || err.message)
      if (!announcedFailRef.current) {
        announcedFailRef.current = true
        voiceEngine.announceEvent('connection_failure')
      }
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
    document.documentElement.setAttribute('data-bs-theme', currentTheme === 'light' ? 'light' : 'dark')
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
      fetchKillSwitchStatus().then((ks) => setKillSwitchActive(Boolean(ks?.kill_switch_active))).catch(() => {}),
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
      const hasCritical = (result.items || []).some((i) => i.severity === 'critical' && i.status === 'open')
      if (result.new_incidents > 0 && hasCritical) {
        voiceEngine.playEffect('alert')
        voiceEngine.announceEvent('critical_incident')
      }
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
    if (updated.status === 'resolved') {
      setRecentRecovery(true)
      setTimeout(() => setRecentRecovery(false), 4500)
    }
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

  const handleNavigate = useCallback(
    (label) => {
      const targetPath = LABEL_ROUTES[label] || '/'
      navigate(targetPath)
    },
    [navigate],
  )

  const handleBootComplete = useCallback(() => {
    setShowBoot(false)
  }, [])

  return (
    <div className={`app-shell ${omegaSettings.fullscreenMode ? 'omega-fullscreen' : ''}`}>
      {showBoot && (
        <BootSequence
          diagnostics={{
            apiOk: Boolean(clusterData) && !clusterError,
            k8sOk: Boolean(clusterData?.version),
            promOk: Boolean(metricsOverview?.available),
            killSwitchActive,
          }}
          graphicsPreset={omegaSettings.graphicsPreset}
          onComplete={handleBootComplete}
          reducedMotion={omegaSettings.reducedMotion}
          silentStartup={omegaSettings.silentStartup}
        />
      )}

      <Sidebar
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
              className={`icon-button ${isRefreshing ? 'opacity-75' : ''}`}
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
                const themes = ['omega', 'obsidian', 'tokyo', 'terminal', 'quantum', 'light']
                const nextIdx = (themes.indexOf(currentTheme) + 1) % themes.length
                setCurrentTheme(themes[nextIdx])
                playChirp('click')
              }}
              title={`Active Theme: ${currentTheme.toUpperCase()} (Click to cycle)`}
              type="button"
            >
              <Palette className="text-sky-400" size={16} />
            </button>

            {/* Full-Screen Command Center Toggle */}
            <button
              aria-label={omegaSettings.fullscreenMode ? 'Exit fullscreen command center' : 'Enter fullscreen command center'}
              className="icon-button"
              onClick={() => updateOmegaSettings({ fullscreenMode: !omegaSettings.fullscreenMode })}
              title={omegaSettings.fullscreenMode ? 'Show sidebar' : 'Full-screen Command Center'}
              type="button"
            >
              {omegaSettings.fullscreenMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            {/* Notifications / Incidents Badge */}
            <Link aria-label="View incidents" className="icon-button notification-button" to="/alerts">
              <Bell size={18} />
              {incidentStats.open > 0 && <span className="notification-dot" />}
            </Link>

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
          <Routes>
            <Route
              element={
                <OverviewPage
                  clusterData={clusterData}
                  clusterError={clusterError}
                  clusterLoading={clusterLoading}
                  deploymentsData={deploymentsData}
                  fetchCluster={fetchCluster}
                  fetchHistory={fetchHistory}
                  fetchNodes={fetchNodes}
                  graphicsPreset={omegaSettings.graphicsPreset}
                  historyData={historyData}
                  historyError={historyError}
                  historyLoading={historyLoading}
                  incidentsData={incidentsData}
                  incidentStats={incidentStats}
                  isScanning={isScanning}
                  lastRefreshed={lastRefreshed}
                  metricsLoading={metricsLoading}
                  metricsOverview={metricsOverview}
                  nodesData={nodesData}
                  nodesError={nodesError}
                  nodesLoading={nodesLoading}
                  onSelectIncident={setSelectedIncident}
                  playChirp={playChirp}
                  range={range}
                  recentRecovery={recentRecovery}
                  setRange={setRange}
                  toggleSeries={toggleSeries}
                  topCriticalIncident={topCriticalIncident}
                  visibleSeries={visibleSeries}
                />
              }
              path="/"
            />
            <Route
              element={
                <InfrastructureUniversePage
                  clusterData={clusterData}
                  lastRefreshed={lastRefreshed}
                  nodesData={nodesData}
                />
              }
              path="/infrastructure"
            />
            <Route
              element={
                <ClusterPage
                  clusterData={clusterData}
                  clusterError={clusterError}
                  clusterLoading={clusterLoading}
                  deploymentsData={deploymentsData}
                  fetchCluster={fetchCluster}
                  fetchNodes={fetchNodes}
                  graphicsPreset={omegaSettings.graphicsPreset}
                  incidentsData={incidentsData}
                  lastRefreshed={lastRefreshed}
                  nodesData={nodesData}
                  nodesError={nodesError}
                  nodesLoading={nodesLoading}
                  onSelectIncident={setSelectedIncident}
                  playChirp={playChirp}
                  podsData={podsData}
                />
              }
              path="/cluster"
            />
            <Route
              element={
                <WorkloadsPage
                  clusterData={clusterData}
                  deploymentsData={deploymentsData}
                  deploymentsError={deploymentsError}
                  deploymentsLoading={deploymentsLoading}
                  fetchDeployments={fetchDeployments}
                  fetchPods={fetchPods}
                  filteredDeployments={filteredDeployments}
                  filteredPods={filteredPods}
                  incidentsData={incidentsData}
                  lastRefreshed={lastRefreshed}
                  onSelectIncident={setSelectedIncident}
                  playChirp={playChirp}
                  podsData={podsData}
                  podsError={podsError}
                  podsLoading={podsLoading}
                  search={search}
                />
              }
              path="/workloads"
            />
            <Route
              element={
                <MetricsPage
                  clusterData={clusterData}
                  fetchHistory={fetchHistory}
                  historyData={historyData}
                  historyError={historyError}
                  historyLoading={historyLoading}
                  lastRefreshed={lastRefreshed}
                  metricsLoading={metricsLoading}
                  metricsOverview={metricsOverview}
                  range={range}
                  search={search}
                  setRange={setRange}
                  toggleSeries={toggleSeries}
                  visibleSeries={visibleSeries}
                />
              }
              path="/metrics"
            />
            <Route
              element={
                <AiOperationsPage
                  clusterData={clusterData}
                  handleExportAllIncidents={handleExportAllIncidents}
                  handleScanCluster={handleScanCluster}
                  incidentsData={incidentsData}
                  incidentStats={incidentStats}
                  isScanning={isScanning}
                  lastRefreshed={lastRefreshed}
                  onSelectIncident={setSelectedIncident}
                  playChirp={playChirp}
                  topCriticalIncident={topCriticalIncident}
                />
              }
              path="/ai-operations"
            />
            <Route
              element={
                <SelfHealingPage
                  clusterData={clusterData}
                  lastRefreshed={lastRefreshed}
                  playChirp={playChirp}
                  refreshAll={refreshAll}
                />
              }
              path="/self-healing"
            />
            <Route
              element={
                <AlertsPage
                  clusterData={clusterData}
                  filteredIncidents={filteredIncidents}
                  handleScanCluster={handleScanCluster}
                  incidentsData={incidentsData}
                  incidentsError={incidentsError}
                  incidentsLoading={incidentsLoading}
                  incidentStats={incidentStats}
                  isScanning={isScanning}
                  lastRefreshed={lastRefreshed}
                  loadIncidents={loadIncidents}
                  namespaceFilter={namespaceFilter}
                  onSelectIncident={setSelectedIncident}
                  playChirp={playChirp}
                  scanNotice={scanNotice}
                  setNamespaceFilter={setNamespaceFilter}
                  setScanNotice={setScanNotice}
                  setSeverityFilter={setSeverityFilter}
                  setStatusFilter={setStatusFilter}
                  severityFilter={severityFilter}
                  statusFilter={statusFilter}
                  uniqueNamespaces={uniqueNamespaces}
                />
              }
              path="/alerts"
            />
            <Route
              element={
                <CicdMissionControlPage
                  clusterData={clusterData}
                  lastRefreshed={lastRefreshed}
                />
              }
              path="/cicd"
            />
            <Route
              element={
                <SecurityOperationsPage
                  clusterData={clusterData}
                  incidentsData={incidentsData}
                  lastRefreshed={lastRefreshed}
                  podsData={podsData}
                />
              }
              path="/security"
            />
            <Route
              element={
                <ActivityLogsPage
                  activities={activities}
                  clusterData={clusterData}
                  isRefreshing={isRefreshing}
                  lastRefreshed={lastRefreshed}
                  latencyMs={latencyMs}
                  refreshAll={refreshAll}
                  refreshInterval={refreshInterval}
                />
              }
              path="/activity"
            />
            <Route
              element={
                <SettingsPage
                  clusterData={clusterData}
                  currentTheme={currentTheme}
                  lastRefreshed={lastRefreshed}
                  omegaSettings={omegaSettings}
                  onReplayBoot={() => setShowBoot(true)}
                  setCurrentTheme={setCurrentTheme}
                  updateOmegaSettings={updateOmegaSettings}
                />
              }
              path="/settings"
            />
            <Route element={<Navigate replace to="/" />} path="*" />
          </Routes>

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

      {/* Floating AI Copilot Launcher & Drawer */}
      <button
        type="button"
        className="omega-copilot-fab"
        onClick={() => {
          voiceEngine.unlockAudio()
          setCopilotOpen(true)
        }}
        title="Open SENTINEL Floating AI Copilot"
      >
        <i className="bi bi-stars" />
        <span>SENTINEL Copilot</span>
      </button>

      <FloatingAiCopilot
        clusterData={clusterData}
        incidents={incidentsData}
        isScanning={isScanning}
        onHide={() => setCopilotOpen(false)}
        onScanCluster={handleScanCluster}
        onSelectIncident={setSelectedIncident}
        show={copilotOpen}
        topCriticalIncident={topCriticalIncident}
      />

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
