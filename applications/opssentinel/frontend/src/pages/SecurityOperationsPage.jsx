import { useEffect, useState } from 'react'
import { fetchKillSwitchStatus } from '../api/remediations.js'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

export default function SecurityOperationsPage({
  clusterData,
  podsData,
  incidentsData,
  lastRefreshed,
}) {
  const [killSwitch, setKillSwitch] = useState(null)

  useEffect(() => {
    let ignore = false
    fetchKillSwitchStatus()
      .then((res) => {
        if (!ignore) setKillSwitch(res)
      })
      .catch(() => {})
    return () => {
      ignore = true
    }
  }, [])

  const securityIncidents = incidentsData.filter(
    (i) => i.status !== 'resolved' && (i.severity === 'critical' || i.severity === 'high'),
  )
  const failingImageOrConfigPods = podsData.filter((p) =>
    (p.containers || []).some(
      (c) =>
        c.reason === 'CreateContainerConfigError' ||
        c.reason === 'ImagePullBackOff' ||
        c.reason === 'ErrImagePull',
    ),
  )

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="DEVSECOPS & POLICY POSTURE"
        lastRefreshed={lastRefreshed}
        subtitle="Live container security signals, remediation guardrails, and high-severity anomalies."
        title="Security Operations"
      />

      <div className="row g-3 mb-3">
        <div className="col-md-4">
          <div className={`omega-holo-card p-3 h-100 ${killSwitch?.kill_switch_active ? 'omega-state-critical' : 'omega-state-healthy'}`}>
            <div className="font-mono small text-info mb-1">EMERGENCY KILL SWITCH</div>
            <h3 className="h5 fw-bold mb-1">
              {killSwitch?.kill_switch_active ? 'ENGAGED (HALTED)' : 'DISENGAGED (GUARDED)'}
            </h3>
            <p className="small text-secondary">
              Autonomous mode: {killSwitch?.autonomous_enabled ? 'Enabled' : 'Manual Approval Default'} · Rate cap:{' '}
              {killSwitch?.max_autonomous_actions_per_hour ?? 5}/hr
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className={`omega-holo-card p-3 h-100 ${securityIncidents.length > 0 ? 'omega-state-pending' : 'omega-state-healthy'}`}>
            <div className="font-mono small text-info mb-1">HIGH / CRITICAL ANOMALIES</div>
            <h3 className="h5 fw-bold mb-1">{securityIncidents.length} Open Signals</h3>
            <p className="small text-secondary">
              Derived directly from active `/api/v1/incidents` cluster detection.
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className="omega-holo-card p-3 h-100">
            <div className="font-mono small text-info mb-1">IMAGE & SECRET INTEGRITY</div>
            <h3 className="h5 fw-bold mb-1">{failingImageOrConfigPods.length} Blocked Pods</h3>
            <p className="small text-secondary">
              Pods waiting on `ImagePullBackOff`, `ErrImagePull`, or `CreateContainerConfigError`.
            </p>
          </div>
        </div>
      </div>

      <Panel
        action={<StatusPill tone={securityIncidents.length > 0 ? 'warning' : 'success'}>Live Cluster Audit</StatusPill>}
        subtitle="Pods experiencing image pull or config/secret mounting errors"
        title="Security & Runtime Integrity Findings"
      >
        <div className="table-scroll">
          <table className="workload-table">
            <thead>
              <tr>
                <th scope="col">Pod</th>
                <th scope="col">Namespace</th>
                <th scope="col">Phase</th>
                <th scope="col">Waiting Reasons</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {failingImageOrConfigPods.map((pod) => {
                const reasons = (pod.containers || []).map((c) => c.reason).filter(Boolean).join(', ')
                return (
                  <tr key={`${pod.namespace}-${pod.name}`}>
                    <td><strong>{pod.name}</strong></td>
                    <td><span className="namespace-label">{pod.namespace}</span></td>
                    <td className="pods-cell">{pod.phase}</td>
                    <td className="resource-value">{reasons || 'Waiting'}</td>
                    <td><StatusPill tone="critical">Attention</StatusPill></td>
                  </tr>
                )
              })}
              {failingImageOrConfigPods.length === 0 && (
                <tr>
                  <td className="empty-table" colSpan="5">No image pull or secret config blocks detected.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
