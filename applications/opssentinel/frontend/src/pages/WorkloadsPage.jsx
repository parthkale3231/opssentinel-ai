import { Box, CircleCheck, Layers, RefreshCw, TriangleAlert } from 'lucide-react'
import ErrorBanner from '../components/ErrorBanner.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PodClusterMatrix from '../components/PodClusterMatrix.jsx'
import ServiceDependencyGraph from '../components/dashboard/ServiceDependencyGraph.jsx'
import PageHeader from './PageHeader.jsx'

export default function WorkloadsPage({
  clusterData,
  podsData,
  filteredPods,
  podsLoading,
  podsError,
  fetchPods,
  deploymentsData,
  filteredDeployments,
  deploymentsLoading,
  deploymentsError,
  fetchDeployments,
  incidentsData,
  onSelectIncident,
  search,
  lastRefreshed,
  playChirp,
}) {
  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="WORKLOAD TOPOLOGY"
        lastRefreshed={lastRefreshed}
        subtitle="Service dependency graph, live pods, deployments, and namespace matrix."
        title="Workloads & Dependency Network"
      />

      <Panel
        className="mb-3"
        subtitle="Interactive React Flow topology bound to live deployments and incident states"
        title="Live Service Dependency Graph"
      >
        <ServiceDependencyGraph
          deployments={deploymentsData}
          incidents={incidentsData}
          pods={podsData}
        />
      </Panel>

      <PodClusterMatrix
        incidents={incidentsData}
        onSelectPodIncident={(inc) => {
          onSelectIncident(inc)
          playChirp('ping')
        }}
        pods={podsData}
      />

      <div className="content-grid operations-grid">
        <Panel
          action={
            <button
              className="action-pill-btn"
              onClick={() => {
                playChirp('ping')
                fetchPods()
              }}
              type="button"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          }
          className="workloads-panel"
          subtitle="Live pods across all Kubernetes namespaces"
          title="Workloads (Pods)"
        >
          {podsError && <ErrorBanner message={`Pods API error: ${podsError}`} onRetry={fetchPods} />}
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
                          <span className={`resource-value ${pod.restarts > 20 ? 'text-amber-400 fw-bold' : ''}`}>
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
            <span>Showing {filteredPods.length} of {podsData.length} cluster pods</span>
          </div>
        </Panel>

        <Panel
          action={
            <button
              className="action-pill-btn"
              onClick={() => {
                playChirp('ping')
                fetchDeployments()
              }}
              type="button"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          }
          className="workloads-panel"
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
                    const isHealthy = dep.ready_replicas >= dep.desired_replicas && dep.desired_replicas > 0
                    const tone = isHealthy ? 'success' : dep.ready_replicas > 0 ? 'warning' : 'critical'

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
            <span>Showing {filteredDeployments.length} of {deploymentsData.length} cluster deployments</span>
          </div>
        </Panel>
      </div>
    </>
  )
}
