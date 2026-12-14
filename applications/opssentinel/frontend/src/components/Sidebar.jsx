import { Link, NavLink } from 'react-router-dom'
import {
  Activity,
  Bell,
  Box,
  BrainCircuit,
  Gauge,
  GitBranch,
  Globe,
  LayoutDashboard,
  Network,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
  Command,
} from 'lucide-react'

const navigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Infrastructure', to: '/infrastructure', icon: Globe },
  { label: 'Cluster', to: '/cluster', icon: Network },
  { label: 'Workloads', to: '/workloads', icon: Box },
  { label: 'Metrics', to: '/metrics', icon: Gauge },
  { label: 'AI Operations', to: '/ai-operations', icon: BrainCircuit },
  { label: 'Self-Healing', to: '/self-healing', icon: ShieldAlert },
  { label: 'Alerts', to: '/alerts', icon: Bell },
  { label: 'CI/CD', to: '/cicd', icon: GitBranch },
  { label: 'Security', to: '/security', icon: Shield },
  { label: 'Activity Logs', to: '/activity', icon: Activity },
  { label: 'Settings', to: '/settings', icon: Settings },
]

function Sidebar({
  isOpen,
  onClose,
  onNavigate,
  clusterData,
  openIncidentsCount = 0,
  currentTheme = 'obsidian',
  onSetTheme,
  soundEnabled,
  onToggleSound,
  onOpenCommandPalette,
}) {
  const clusterName = clusterData?.context || 'kind-kind-kubemind'
  const nodeCount = clusterData?.nodes?.total || 1
  const k8sVersion = clusterData?.version || 'v1.36.1'

  const themeList = [
    { id: 'omega', name: 'OMEGA', icon: '⚡' },
    { id: 'obsidian', name: 'Obsidian', icon: '🌌' },
    { id: 'tokyo', name: 'Tokyo', icon: '🌆' },
    { id: 'terminal', name: 'Matrix', icon: '📟' },
    { id: 'quantum', name: 'Quantum', icon: '⚛️' },
    { id: 'light', name: 'Light', icon: '☀️' },
  ]

  return (
    <>
      <button
        aria-label="Close navigation"
        className={`sidebar-backdrop ${isOpen ? 'visible' : ''}`}
        onClick={onClose}
        tabIndex={isOpen ? 0 : -1}
        type="button"
      />
      <aside aria-label="Primary navigation" className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
        <Link aria-label="OpsSentinel AI home" className="brand" to="/" onClick={() => { if (onNavigate) onNavigate('Overview'); onClose() }}>
          <span className="brand-mark"><ShieldCheck aria-hidden="true" size={21} /></span>
          <span className="brand-copy">
            <strong>OpsSentinel</strong>
            <small>AI OPERATIONS</small>
          </span>
        </Link>

        {/* Quick Command Palette Button */}
        <button
          type="button"
          className="sidebar-command-trigger"
          onClick={onOpenCommandPalette}
          title="Open Command Center (Ctrl+K)"
        >
          <Command size={14} />
          <span>Quick Actions</span>
          <kbd>Ctrl+K</kbd>
        </button>

        <div className="workspace-switcher">
          <span className="workspace-icon"><Server size={15} /></span>
          <span className="workspace-copy"><small>WORKSPACE</small><strong>Platform Team</strong></span>
          <span className="workspace-caret">⌄</span>
        </div>

        <div className="nav-section-label">PLATFORM</div>
        <nav className="primary-nav">
          {navigation.map((item) => {
            const Icon = item.icon
            const badgeCount = item.label === 'Alerts' ? openIncidentsCount : null
            return (
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                end={item.to === '/'}
                key={item.label}
                onClick={() => {
                  if (onNavigate) onNavigate(item.label)
                  onClose()
                }}
                to={item.to}
              >
                <Icon aria-hidden="true" size={18} />
                <span>{item.label}</span>
                {badgeCount > 0 && <span className="nav-badge pulse">{badgeCount}</span>}
              </NavLink>
            )
          })}
        </nav>

        {/* Interactive Theme Switcher in Sidebar */}
        <div className="sidebar-theme-section">
          <div className="nav-section-label">THEME ENGINE</div>
          <div className="theme-chips-grid">
            {themeList.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`theme-chip-btn ${currentTheme === t.id ? 'active' : ''}`}
                onClick={() => onSetTheme(t.id)}
                title={`Switch to ${t.name}`}
              >
                <span className="theme-emoji">{t.icon}</span>
                <span className="theme-chip-label">{t.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-bottom">
          {/* Active Live Cluster Card */}
          <div className="cluster-switch-card">
            <div className="cluster-switch-heading">
              <span className="cluster-switch-icon"><Network size={15} /></span>
              <span>LIVE CLUSTER</span>
              <span className="connected-dot animate-ping-dot" />
            </div>
            <strong className="cluster-name-text">{clusterName}</strong>
            <span className="cluster-switch-subtitle">
              {nodeCount} node{nodeCount > 1 ? 's' : ''} <span>·</span> Kubernetes {k8sVersion}
            </span>
            <div className="cluster-card-actions">
              <a href="#cluster" onClick={() => onNavigate('Cluster')}>Cluster details <span>↗</span></a>
              <button
                type="button"
                className="sound-toggle-btn"
                onClick={onToggleSound}
                title={soundEnabled ? 'Mute telemetry audio' : 'Enable telemetry audio'}
              >
                {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              </button>
            </div>
          </div>

          <div className="sidebar-user">
            <div className="user-avatar">OS</div>
            <div className="user-details">
              <strong>SRE Operator</strong>
              <span>sentinel@cluster.local</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
