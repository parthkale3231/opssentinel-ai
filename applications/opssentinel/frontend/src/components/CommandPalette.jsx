import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Search,
  Zap,
  Activity,
  Layers,
  Palette,
  Volume2,
  VolumeX,
  FileDown,
  X,
  ShieldAlert,
  Server,
  Command,
} from 'lucide-react'

export default function CommandPalette({
  isOpen,
  onClose,
  onScan,
  onNavigate,
  onSetTheme,
  currentTheme,
  incidents = [],
  pods = [],
  onSelectIncident,
  soundEnabled,
  onToggleSound,
  onExportReport,
}) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef(null)

  const handleClose = () => {
    setQuery('')
    setSelectedIndex(0)
    onClose()
  }

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 50)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  // System actions
  const systemActions = useMemo(() => [
    {
      id: 'scan',
      category: 'Command',
      title: 'Trigger Cluster Incident Scan',
      subtitle: 'Scans Kubernetes workloads and warning events',
      icon: Zap,
      action: () => {
        onScan()
        onClose()
      },
    },
    {
      id: 'theme-omega',
      category: 'Theme',
      title: 'Switch Theme: Project OMEGA',
      subtitle: 'Holographic deep-space cyan & electric blue command center',
      icon: Palette,
      active: currentTheme === 'omega',
      action: () => {
        onSetTheme('omega')
        onClose()
      },
    },
    {
      id: 'theme-obsidian',
      category: 'Theme',
      title: 'Switch Theme: Obsidian Void',
      subtitle: 'Deep black canvas with neon emerald and cyan telemetry',
      icon: Palette,
      active: currentTheme === 'obsidian',
      action: () => {
        onSetTheme('obsidian')
        onClose()
      },
    },
    {
      id: 'theme-tokyo',
      category: 'Theme',
      title: 'Switch Theme: Tokyo Cyberpunk',
      subtitle: 'Deep violet indigo with electric magenta & amber glow',
      icon: Palette,
      active: currentTheme === 'tokyo',
      action: () => {
        onSetTheme('tokyo')
        onClose()
      },
    },
    {
      id: 'theme-terminal',
      category: 'Theme',
      title: 'Switch Theme: Phosphor Matrix',
      subtitle: 'Monochrome hacker terminal with phosphor CRT scanlines',
      icon: Palette,
      active: currentTheme === 'terminal',
      action: () => {
        onSetTheme('terminal')
        onClose()
      },
    },
    {
      id: 'theme-quantum',
      category: 'Theme',
      title: 'Switch Theme: Quantum Deep',
      subtitle: 'Cosmic navy with bright titanium holographic highlights',
      icon: Palette,
      active: currentTheme === 'quantum',
      action: () => {
        onSetTheme('quantum')
        onClose()
      },
    },
    {
      id: 'theme-light',
      category: 'Theme',
      title: 'Switch Theme: Daylight Crisp',
      subtitle: 'Clean high-contrast light workspace for bright environments',
      icon: Palette,
      active: currentTheme === 'light',
      action: () => {
        onSetTheme('light')
        onClose()
      },
    },
    {
      id: 'sound',
      category: 'Audio',
      title: soundEnabled ? 'Mute Telemetry Sound FX' : 'Enable Telemetry Sound FX',
      subtitle: 'Web Audio synthesized operational chirps and alerts',
      icon: soundEnabled ? VolumeX : Volume2,
      action: () => {
        onToggleSound()
        onClose()
      },
    },
    {
      id: 'export',
      category: 'Audit',
      title: 'Export Incident Post-Mortem Report',
      subtitle: 'Download complete Markdown incident audit summary',
      icon: FileDown,
      action: () => {
        onExportReport()
        onClose()
      },
    },
    {
      id: 'nav-self-healing',
      category: 'Navigation',
      title: 'Go to Self-Healing Console',
      subtitle: 'Inspect autonomous plans, emergency kill switch and remediation engine',
      icon: ShieldAlert,
      action: () => {
        onNavigate('Self-Healing')
        onClose()
      },
    },
    {
      id: 'nav-overview',
      category: 'Navigation',
      title: 'Go to Infrastructure Overview',
      subtitle: 'High-level cluster health and KPI summary',
      icon: Server,
      action: () => {
        onNavigate('Overview')
        onClose()
      },
    },
    {
      id: 'nav-workloads',
      category: 'Navigation',
      title: 'Go to Workloads Topology',
      subtitle: 'Inspect live pods, namespaces and replica states',
      icon: Layers,
      action: () => {
        onNavigate('Workloads')
        onClose()
      },
    },
    {
      id: 'nav-cluster',
      category: 'Navigation',
      title: 'Go to Cluster Health & Nodes',
      subtitle: 'Node capacity, roles, and cluster health score',
      icon: Server,
      action: () => {
        onNavigate('Cluster')
        onClose()
      },
    },
    {
      id: 'nav-metrics',
      category: 'Navigation',
      title: 'Go to Prometheus Metrics',
      subtitle: 'CPU/Memory history and per-pod container usage',
      icon: Activity,
      action: () => {
        onNavigate('Metrics')
        onClose()
      },
    },
    {
      id: 'nav-alerts',
      category: 'Navigation',
      title: 'Go to Active Alerts',
      subtitle: 'Triage, filter, and diagnose Kubernetes incidents',
      icon: ShieldAlert,
      action: () => {
        onNavigate('Alerts')
        onClose()
      },
    },
    {
      id: 'nav-ai-ops',
      category: 'Navigation',
      title: 'Go to AI Operations',
      subtitle: 'Root-cause diagnosis spotlight and scan controls',
      icon: Zap,
      action: () => {
        onNavigate('AI Operations')
        onClose()
      },
    },
    {
      id: 'nav-activity',
      category: 'Navigation',
      title: 'Go to Activity Logs',
      subtitle: 'Operations audit stream and sync status',
      icon: Activity,
      action: () => {
        onNavigate('Activity Logs')
        onClose()
      },
    },
    {
      id: 'nav-infra',
      category: 'Navigation',
      title: 'Go to Infrastructure Universe',
      subtitle: 'Declared Terraform AWS DAG and live cluster mapping',
      icon: Server,
      action: () => {
        onNavigate('Infrastructure')
        onClose()
      },
    },
    {
      id: 'nav-cicd',
      category: 'Navigation',
      title: 'Go to CI/CD Mission Control',
      subtitle: 'GitHub Actions, Jenkinsfile, and ArgoCD GitOps flow',
      icon: Zap,
      action: () => {
        onNavigate('CI/CD')
        onClose()
      },
    },
    {
      id: 'nav-security',
      category: 'Navigation',
      title: 'Go to Security Operations',
      subtitle: 'Container integrity, RBAC, and kill-switch posture',
      icon: ShieldAlert,
      action: () => {
        onNavigate('Security')
        onClose()
      },
    },
    {
      id: 'nav-settings',
      category: 'Navigation',
      title: 'Go to System Settings',
      subtitle: 'Graphics presets, SENTINEL voice profiles, and boot sequence',
      icon: Palette,
      action: () => {
        onNavigate('Settings')
        onClose()
      },
    },
  ], [currentTheme, soundEnabled, onScan, onSetTheme, onToggleSound, onExportReport, onNavigate, onClose])

  // Filtered items
  const filteredItems = useMemo(() => {
    const q = query.toLowerCase().trim()
    if (!q) {
      return systemActions
    }

    const matchedActions = systemActions.filter(
      (a) => a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
    )

    const matchedIncidents = incidents
      .filter((i) => i.title.toLowerCase().includes(q) || i.namespace.toLowerCase().includes(q) || i.resource_name.toLowerCase().includes(q))
      .slice(0, 5)
      .map((i) => ({
        id: `inc-${i.id}`,
        category: 'Incident',
        title: i.title,
        subtitle: `${i.namespace} · ${i.severity.toUpperCase()} · ${i.rule_type}`,
        icon: ShieldAlert,
        action: () => {
          onSelectIncident(i)
          onClose()
        },
      }))

    const matchedPods = pods
      .filter((p) => p.name.toLowerCase().includes(q) || p.namespace.toLowerCase().includes(q))
      .slice(0, 5)
      .map((p) => ({
        id: `pod-${p.name}`,
        category: 'Workload',
        title: p.name,
        subtitle: `Namespace: ${p.namespace} · Phase: ${p.phase} · Restarts: ${p.restarts || 0}`,
        icon: Activity,
        action: () => {
          onNavigate('Workloads')
          onClose()
        },
      }))

    return [...matchedActions, ...matchedIncidents, ...matchedPods]
  }, [query, systemActions, incidents, pods, onSelectIncident, onNavigate, onClose])

  const activeIndex = selectedIndex < filteredItems.length ? selectedIndex : 0

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = filteredItems[activeIndex]
      if (item && item.action) {
        item.action()
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      handleClose()
    }
  }

  if (!isOpen) return null

  return (
    <div className="command-palette-backdrop" onClick={handleClose} role="dialog" aria-modal="true">
      <div className="command-palette-modal" onClick={(e) => e.stopPropagation()}>
        <div className="command-palette-input-wrap">
          <Search size={18} className="command-palette-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="command-palette-input"
            placeholder="Type a command, search pods, incidents, or switch themes..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={handleKeyDown}
          />
          <button className="command-palette-close-btn" onClick={handleClose} aria-label="Close command palette">
            <X size={16} />
          </button>
        </div>

        <div className="command-palette-results">
          {filteredItems.length === 0 ? (
            <div className="command-palette-empty">
              No results found for "{query}". Try "theme", "scan", or pod name.
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const Icon = item.icon
              const isSelected = index === activeIndex
              return (
                <div
                  key={item.id}
                  className={`command-palette-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <div className="command-palette-item-icon-box">
                    <Icon size={16} />
                  </div>
                  <div className="command-palette-item-info">
                    <div className="command-palette-item-title">
                      {item.title}
                      {item.active && <span className="theme-active-tag">Active</span>}
                    </div>
                    <div className="command-palette-item-subtitle">{item.subtitle}</div>
                  </div>
                  <span className="command-palette-item-badge">{item.category}</span>
                </div>
              )
            })
          )}
        </div>

        <div className="command-palette-footer">
          <div className="command-palette-hints">
            <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
            <span><kbd>↵</kbd> Select</span>
            <span><kbd>ESC</kbd> Close</span>
          </div>
          <div className="command-palette-brand">
            <Command size={12} />
            <span>OpsSentinel HUD</span>
          </div>
        </div>
      </div>
    </div>
  )
}
