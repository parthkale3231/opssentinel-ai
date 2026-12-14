import { useState, useMemo } from 'react'
import {
  Layers,
  Search,
  AlertTriangle,
  Sparkles,
} from 'lucide-react'

export default function PodClusterMatrix({
  pods = [],
  onSelectPodIncident,
  incidents = [],
}) {
  const [selectedNs, setSelectedNs] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [hoveredPod, setHoveredPod] = useState(null)

  // Map pod name to incident
  const podIncidentMap = useMemo(() => {
    const map = new Map()
    for (const inc of incidents) {
      if (inc.resource_name && inc.status !== 'resolved') {
        map.set(inc.resource_name, inc)
      }
    }
    return map
  }, [incidents])

  // Filter pods
  const filteredPods = useMemo(() => {
    return pods.filter((p) => {
      const matchNs = selectedNs === 'all' || p.namespace === selectedNs
      const isDegraded = p.phase !== 'Running' || (p.restarts && p.restarts > 0)
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'healthy' && p.phase === 'Running' && (!p.restarts || p.restarts === 0)) ||
        (statusFilter === 'degraded' && isDegraded) ||
        (statusFilter === 'pending' && p.phase === 'Pending')

      const matchSearch =
        !search ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.namespace.toLowerCase().includes(search.toLowerCase())

      return matchNs && matchStatus && matchSearch
    })
  }, [pods, selectedNs, statusFilter, search])

  // Distinct namespaces in pods
  const nsList = useMemo(() => {
    const set = new Set(pods.map((p) => p.namespace).filter(Boolean))
    return ['all', ...Array.from(set).sort()]
  }, [pods])

  return (
    <div className="pod-matrix-container">
      <div className="pod-matrix-header">
        <div className="pod-matrix-title-wrap">
          <div className="pod-matrix-icon-glow">
            <Layers size={18} />
          </div>
          <div>
            <h3 className="pod-matrix-title">Cluster Workload Matrix</h3>
            <span className="pod-matrix-subtitle">
              Live pods topology across {nsList.length - 1} active namespaces ({filteredPods.length} / {pods.length} pods displayed)
            </span>
          </div>
        </div>

        <div className="pod-matrix-controls">
          <div className="pod-matrix-search-box">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search pods..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pod-matrix-search-input"
            />
          </div>

          <select
            value={selectedNs}
            onChange={(e) => setSelectedNs(e.target.value)}
            className="pod-matrix-select"
          >
            {nsList.map((ns) => (
              <option key={ns} value={ns}>
                {ns === 'all' ? 'All Namespaces' : `ns: ${ns}`}
              </option>
            ))}
          </select>

          <div className="pod-matrix-tabs">
            <button
              type="button"
              className={`pod-matrix-tab ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All ({pods.length})
            </button>
            <button
              type="button"
              className={`pod-matrix-tab healthy ${statusFilter === 'healthy' ? 'active' : ''}`}
              onClick={() => setStatusFilter('healthy')}
            >
              Healthy
            </button>
            <button
              type="button"
              className={`pod-matrix-tab degraded ${statusFilter === 'degraded' ? 'active' : ''}`}
              onClick={() => setStatusFilter('degraded')}
            >
              Attention Needed
            </button>
          </div>
        </div>
      </div>

      <div className="pod-matrix-grid">
        {filteredPods.length === 0 ? (
          <div className="pod-matrix-empty">
            No pods match the selected namespace and status filters.
          </div>
        ) : (
          filteredPods.map((pod) => {
            const hasIncident = podIncidentMap.has(pod.name)
            const relatedIncident = podIncidentMap.get(pod.name)
            const isWarning = pod.phase === 'Pending' || (pod.restarts && pod.restarts > 0)
            const isDanger = pod.phase === 'Failed' || hasIncident || (pod.containers?.some(c => c.state === 'waiting' && c.reason !== 'ContainerCreating'))

            let statusTone = 'healthy'
            if (isDanger) statusTone = 'danger'
            else if (isWarning) statusTone = 'warning'

            return (
              <div
                key={`${pod.namespace}-${pod.name}`}
                className={`pod-chip ${statusTone} ${hasIncident ? 'has-incident' : ''}`}
                onClick={() => {
                  if (hasIncident && onSelectPodIncident) {
                    onSelectPodIncident(relatedIncident)
                  }
                }}
                onMouseEnter={() => setHoveredPod(pod)}
                onMouseLeave={() => setHoveredPod(null)}
              >
                <div className="pod-chip-dot" />
                <div className="pod-chip-content">
                  <span className="pod-chip-name">{pod.name}</span>
                  <div className="pod-chip-meta">
                    <span className="pod-chip-ns">{pod.namespace}</span>
                    {pod.restarts > 0 && (
                      <span className="pod-chip-restarts">↺ {pod.restarts}</span>
                    )}
                  </div>
                </div>
                {hasIncident && (
                  <span className="pod-chip-incident-badge" title="Active AI Incident Detected">
                    <Sparkles size={11} /> AI
                  </span>
                )}
              </div>
            )
          })
        )}
      </div>

      {hoveredPod && (
        <div className="pod-matrix-tooltip">
          <div className="pod-tooltip-header">
            <strong>{hoveredPod.name}</strong>
            <span className={`pod-tooltip-phase ${hoveredPod.phase.toLowerCase()}`}>
              {hoveredPod.phase}
            </span>
          </div>
          <div className="pod-tooltip-details">
            <div><span>Namespace:</span> {hoveredPod.namespace}</div>
            <div><span>Node:</span> {hoveredPod.node || 'control-plane'}</div>
            <div><span>IP:</span> {hoveredPod.ip || '10.244.x.x'}</div>
            <div><span>Restarts:</span> {hoveredPod.restarts || 0}</div>
            {podIncidentMap.has(hoveredPod.name) && (
              <div className="pod-tooltip-incident-callout">
                <AlertTriangle size={12} />
                <span>Incident: {podIncidentMap.get(hoveredPod.name).title} (Click to open AI diagnosis)</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
