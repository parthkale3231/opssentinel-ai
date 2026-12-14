import { Suspense, lazy } from 'react'
import { Check, CircleCheck, Server, TriangleAlert } from 'lucide-react'
import ErrorBanner from '../components/ErrorBanner.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PodClusterMatrix from '../components/PodClusterMatrix.jsx'
import PageHeader from './PageHeader.jsx'

const ClusterDigitalTwin = lazy(() => import('../components/three/ClusterDigitalTwin.jsx'))

export default function ClusterPage({
  clusterData,
  clusterLoading,
  clusterError,
  fetchCluster,
  nodesData,
  nodesLoading,
  nodesError,
  fetchNodes,
  deploymentsData,
  podsData,
  incidentsData,
  onSelectIncident,
  lastRefreshed,
  playChirp,
  graphicsPreset,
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

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="KUBERNETES DIGITAL TWIN"
        lastRefreshed={lastRefreshed}
        subtitle="3D interactive Kubernetes topology, node capacity, and live pod traffic."
        title="Kubernetes Digital Twin"
      />

      <div className="omega-holo-card p-3 mb-3">
        <Suspense
          fallback={
            <div className="omega-3d-viewport twin-stage d-flex align-items-center justify-content-center">
              <LoadingSpinner message="Constructing 3D Kubernetes Digital Twin..." />
            </div>
          }
        >
          <ClusterDigitalTwin
            graphicsPreset={graphicsPreset}
            incidents={incidentsData}
            nodes={nodesData}
            onSelectPodIncident={(inc) => {
              onSelectIncident(inc)
              playChirp('ping')
            }}
            pods={podsData}
          />
        </Suspense>
      </div>

      <div className="content-grid bottom-grid mb-3">
        <Panel
          className="cluster-panel"
          subtitle={clusterData?.context || 'kind-kind-kubemind'}
          title="Cluster health score"
        >
          {clusterError && <ErrorBanner message={`Cluster API error: ${clusterError}`} onRetry={fetchCluster} />}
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
              <span className="mini-label">Pods Running</span>
              <strong>{runningPods} / {totalPods}</strong>
            </div>
          </div>
        </Panel>

        <Panel
          subtitle="Registered Kubernetes nodes and allocatable capacity"
          title="Cluster Nodes"
        >
          {nodesError && <ErrorBanner message={`Nodes API error: ${nodesError}`} onRetry={fetchNodes} />}
          {nodesLoading ? (
            <LoadingSpinner message="Loading cluster nodes..." />
          ) : (
            <div className="table-scroll">
              <table className="workload-table">
                <thead>
                  <tr>
                    <th scope="col">Node</th>
                    <th scope="col">Roles</th>
                    <th scope="col">CPU</th>
                    <th scope="col">Memory</th>
                    <th scope="col">Pod Cap</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {nodesData.map((node) => (
                    <tr key={node.name}>
                      <td>
                        <div className="deployment-name">
                          <span className="deployment-icon"><Server size={14} /></span>
                          <strong>{node.name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className="namespace-label">
                          {(node.roles && node.roles.length > 0 ? node.roles : ['worker']).join(', ')}
                        </span>
                      </td>
                      <td className="pods-cell">{node.allocatable?.cpu || node.capacity?.cpu || '-'} cores</td>
                      <td className="resource-value">{node.allocatable?.memory || node.capacity?.memory || '-'}</td>
                      <td className="pods-cell">{node.allocatable?.pods || node.capacity?.pods || '-'}</td>
                      <td>
                        <StatusPill tone={node.ready ? 'success' : 'critical'}>
                          {node.ready ? <CircleCheck size={12} /> : <TriangleAlert size={12} />}
                          {node.ready ? 'Ready' : 'NotReady'}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                  {nodesData.length === 0 && (
                    <tr>
                      <td className="empty-table" colSpan="6">No Kubernetes nodes discovered.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <PodClusterMatrix
        incidents={incidentsData}
        onSelectPodIncident={(inc) => {
          onSelectIncident(inc)
          playChirp('ping')
        }}
        pods={podsData}
      />
    </>
  )
}
