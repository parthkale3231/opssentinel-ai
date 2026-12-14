import { useState, useEffect, useCallback } from 'react'
import {
  AlertOctagon,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RotateCw,
  Terminal,
  Zap,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Play,
  Check,
  X,
  Lock,
} from 'lucide-react'
import {
  fetchKillSwitchStatus,
  engageKillSwitch,
  disengageKillSwitch,
  fetchRemediationPlans,
  approveRemediationPlan,
  rejectRemediationPlan,
  executeRemediationPlan,
  fetchRemediationAuditLogs,
} from '../api/remediations.js'

export default function SelfHealingDeck({ onRefreshParent, playChirp }) {
  const [killSwitchState, setKillSwitchState] = useState(null)
  const [plans, setPlans] = useState([])
  const [totalPlans, setTotalPlans] = useState(0)
  const [auditLogs, setAuditLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [showConfirmDisengage, setShowConfirmDisengage] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [planFilter, setPlanFilter] = useState('all')
  const [dryRunMode, setDryRunMode] = useState(false)

  // 1. Fetch live status & plans
  const loadData = useCallback(async () => {
    try {
      setError(null)
      const [ksData, plansData, logsData] = await Promise.all([
        fetchKillSwitchStatus(),
        fetchRemediationPlans({ limit: 50 }),
        fetchRemediationAuditLogs({ limit: 20 }),
      ])
      setKillSwitchState(ksData)
      setPlans(plansData.items || [])
      setTotalPlans(plansData.total || 0)
      setAuditLogs(logsData.items || [])
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load self-healing status')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const init = async () => {
      try {
        const [ksData, plansData, logsData] = await Promise.all([
          fetchKillSwitchStatus(),
          fetchRemediationPlans({ limit: 50 }),
          fetchRemediationAuditLogs({ limit: 20 }),
        ])
        if (isMounted) {
          setKillSwitchState(ksData)
          setPlans(plansData.items || [])
          setTotalPlans(plansData.total || 0)
          setAuditLogs(logsData.items || [])
          setLoading(false)
        }
      } catch (err) {
        if (isMounted) {
          setError(err?.response?.data?.detail || err.message || 'Failed to load self-healing status')
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      isMounted = false
    }
  }, [])

  // 2. Emergency Stop (Engage)
  const handleEngageKillSwitch = async () => {
    try {
      setActionLoading(true)
      if (playChirp) playChirp('alarm')
      const updated = await engageKillSwitch()
      setKillSwitchState(updated)
      await loadData()
      if (onRefreshParent) onRefreshParent()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to engage emergency stop')
    } finally {
      setActionLoading(false)
    }
  }

  // 3. Disengage Emergency Stop (Confirmed)
  const handleConfirmDisengage = async () => {
    try {
      setActionLoading(true)
      setShowConfirmDisengage(false)
      if (playChirp) playChirp('click')
      const updated = await disengageKillSwitch()
      setKillSwitchState(updated)
      await loadData()
      if (onRefreshParent) onRefreshParent()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to disengage emergency stop')
    } finally {
      setActionLoading(false)
    }
  }

  // 4. Operator Approval
  const handleApprove = async (planId) => {
    try {
      setActionLoading(true)
      if (playChirp) playChirp('click')
      await approveRemediationPlan(planId, 'sre-lead', 'Approved via Self-Healing Deck')
      await loadData()
      if (onRefreshParent) onRefreshParent()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Approval failed')
    } finally {
      setActionLoading(false)
    }
  }

  // 5. Operator Rejection
  const handleReject = async (planId) => {
    try {
      setActionLoading(true)
      if (playChirp) playChirp('click')
      await rejectRemediationPlan(planId, 'sre-lead', 'Rejected by operator in console')
      await loadData()
      if (onRefreshParent) onRefreshParent()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Rejection failed')
    } finally {
      setActionLoading(false)
    }
  }

  // 6. Manual Plan Execution
  const handleExecute = async (planId) => {
    try {
      setActionLoading(true)
      if (playChirp) playChirp('click')
      await executeRemediationPlan(planId, dryRunMode, 'sre-operator')
      await loadData()
      if (onRefreshParent) onRefreshParent()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Execution failed')
    } finally {
      setActionLoading(false)
    }
  }

  // Status statistics computation
  const stats = {
    total: totalPlans,
    succeeded: plans.filter((p) => p.status === 'succeeded').length,
    failed: plans.filter((p) => p.status === 'failed' || p.status === 'rejected').length,
    pending: plans.filter((p) => p.status === 'pending_approval').length,
    executing: plans.filter((p) => p.status === 'executing' || p.status === 'verifying').length,
  }

  const filteredPlans = plans.filter((p) => {
    if (planFilter === 'all') return true
    if (planFilter === 'succeeded') return p.status === 'succeeded'
    if (planFilter === 'failed') return p.status === 'failed' || p.status === 'rejected'
    if (planFilter === 'pending') return p.status === 'pending_approval'
    if (planFilter === 'executing') return p.status === 'executing' || p.status === 'verifying'
    return true
  })

  const isKillSwitchActive = killSwitchState?.kill_switch_active
  const isAutonomousEnabled = killSwitchState?.autonomous_enabled

  return (
    <section className="self-healing-deck" id="self-healing" aria-label="Self-Healing Operations Console">
      {/* Header & Kill-Switch Controller */}
      <div className={`sh-header-card ${isKillSwitchActive ? 'kill-switch-active' : ''}`}>
        <div className="sh-status-left">
          <div className="sh-title-row">
            <span className="sh-icon-wrap">
              {isKillSwitchActive ? (
                <AlertOctagon size={24} className="text-rose-500 animate-pulse" />
              ) : isAutonomousEnabled ? (
                <Zap size={24} className="text-emerald-400" />
              ) : (
                <ShieldCheck size={24} className="text-cyan-400" />
              )}
            </span>
            <div>
              <h2>Self-Healing & Remediation Engine</h2>
              <p className="sh-subtitle">
                Policy-governed autonomous workload recovery with Kubernetes blast-radius boundaries
              </p>
            </div>
          </div>

          <div className="sh-status-badges">
            <div className={`sh-badge ${isKillSwitchActive ? 'badge-danger' : 'badge-safe'}`}>
              <span className="badge-dot" />
              <span>{isKillSwitchActive ? 'EMERGENCY STOP ENGAGED' : 'KILL SWITCH DISENGAGED'}</span>
            </div>

            <div className={`sh-badge ${isAutonomousEnabled ? 'badge-active' : 'badge-neutral'}`}>
              <Lock size={12} />
              <span>
                AUTONOMOUS MODE:{' '}
                <strong>{isAutonomousEnabled ? 'ENABLED (LOW-RISK ALLOWLIST)' : 'DISABLED (OFF BY DEFAULT)'}</strong>
              </span>
            </div>

            <div className="sh-badge badge-neutral">
              <span>HOURLY CAP: <strong>{killSwitchState?.max_autonomous_actions_per_hour || 5} ACTIONS / HR</strong></span>
            </div>
          </div>
        </div>

        {/* Emergency Stop Control Trigger */}
        <div className="sh-controls-right">
          {isKillSwitchActive ? (
            <button
              type="button"
              className="sh-btn-disengage"
              onClick={() => setShowConfirmDisengage(true)}
              disabled={actionLoading}
            >
              <RotateCw size={15} className={actionLoading ? 'animate-spin' : ''} />
              <span>Disengage Emergency Stop</span>
            </button>
          ) : (
            <button
              type="button"
              className="sh-btn-emergency"
              onClick={handleEngageKillSwitch}
              disabled={actionLoading}
              title="Immediately halts all automated remediations across the cluster"
            >
              <AlertOctagon size={18} />
              <span>EMERGENCY STOP (KILL SWITCH)</span>
            </button>
          )}

          <button
            type="button"
            className="icon-button sh-refresh-btn"
            onClick={loadData}
            disabled={loading || actionLoading}
            title="Refresh remediation state"
          >
            <RotateCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Disengage Confirmation Dialog */}
      {showConfirmDisengage && (
        <div className="sh-modal-backdrop" role="dialog" aria-modal="true">
          <div className="sh-confirm-card">
            <div className="sh-confirm-header">
              <AlertTriangle size={24} className="text-amber-400" />
              <h3>Confirm Emergency Stop Disengagement</h3>
            </div>
            <p className="sh-confirm-body">
              Disengaging the emergency stop will restore automated policy evaluation for explicitly allowlisted low-risk remediation actions.
              High-risk actions and non-allowlisted operations will continue to require human operator sign-off.
            </p>
            <div className="sh-confirm-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowConfirmDisengage(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger-confirm"
                onClick={handleConfirmDisengage}
                disabled={actionLoading}
              >
                {actionLoading ? 'Disengaging...' : 'Confirm & Disengage'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="sh-error-banner" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="sh-error-close">
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="sh-kpi-grid">
        <div className="sh-kpi-card" onClick={() => setPlanFilter('all')} role="button" tabIndex={0}>
          <div className="sh-kpi-label">Total Plans</div>
          <div className="sh-kpi-val text-white">{stats.total}</div>
          <div className="sh-kpi-sub">All remediation plans</div>
        </div>

        <div className={`sh-kpi-card ${planFilter === 'succeeded' ? 'kpi-active' : ''}`} onClick={() => setPlanFilter('succeeded')} role="button" tabIndex={0}>
          <div className="sh-kpi-label text-emerald-400">Recovered & Verified</div>
          <div className="sh-kpi-val text-emerald-400">{stats.succeeded}</div>
          <div className="sh-kpi-sub">Auto-resolved incidents</div>
        </div>

        <div className={`sh-kpi-card ${planFilter === 'executing' ? 'kpi-active' : ''}`} onClick={() => setPlanFilter('executing')} role="button" tabIndex={0}>
          <div className="sh-kpi-label text-sky-400">In Flight</div>
          <div className="sh-kpi-val text-sky-400">{stats.executing}</div>
          <div className="sh-kpi-sub">Executing or verifying</div>
        </div>

        <div className={`sh-kpi-card ${planFilter === 'pending' ? 'kpi-active' : ''}`} onClick={() => setPlanFilter('pending')} role="button" tabIndex={0}>
          <div className="sh-kpi-label text-amber-400">Pending Approval</div>
          <div className="sh-kpi-val text-amber-400">{stats.pending}</div>
          <div className="sh-kpi-sub">Awaiting operator sign-off</div>
        </div>

        <div className={`sh-kpi-card ${planFilter === 'failed' ? 'kpi-active' : ''}`} onClick={() => setPlanFilter('failed')} role="button" tabIndex={0}>
          <div className="sh-kpi-label text-rose-400">Failed / Rejected</div>
          <div className="sh-kpi-val text-rose-400">{stats.failed}</div>
          <div className="sh-kpi-sub">Execution blocked or failed</div>
        </div>
      </div>

      {/* Main Content Split: Plans Feed & Audit Logs */}
      <div className="sh-deck-body">
        {/* Left Side: Remediation Plans Explorer */}
        <div className="sh-plans-panel">
          <div className="sh-panel-header">
            <div className="flex items-center gap-2">
              <Terminal size={17} className="text-sky-400" />
              <h3>Remediation Plans & Policy Decisions</h3>
            </div>
            <div className="sh-filter-tabs">
              {['all', 'succeeded', 'pending', 'executing', 'failed'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`sh-filter-pill ${planFilter === f ? 'active' : ''}`}
                  onClick={() => setPlanFilter(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="sh-dry-run-toggle">
            <label className="dry-run-checkbox">
              <input
                type="checkbox"
                checked={dryRunMode}
                onChange={(e) => setDryRunMode(e.target.checked)}
              />
              <span>Simulate only (`dry_run=true`) when executing manual plans</span>
            </label>
          </div>

          {loading && plans.length === 0 ? (
            <div className="sh-empty-state">
              <RotateCw className="animate-spin text-sky-400" size={24} />
              <p>Loading remediation plans...</p>
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="sh-empty-state">
              <CheckCircle2 size={32} className="text-slate-500" />
              <p>No remediation plans matching filter <strong>{planFilter.toUpperCase()}</strong></p>
            </div>
          ) : (
            <div className="sh-plans-list">
              {filteredPlans.map((plan) => {
                const isSelected = selectedPlanId === plan.id
                return (
                  <div
                    key={plan.id}
                    className={`sh-plan-card ${isSelected ? 'selected' : ''} ${plan.status}`}
                  >
                    <div
                      className="sh-plan-summary"
                      onClick={() => setSelectedPlanId(isSelected ? null : plan.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="sh-plan-tags">
                        <span className={`plan-badge action`}>{plan.action_type}</span>
                        <span className={`plan-badge risk-${plan.risk_level}`}>RISK: {plan.risk_level.toUpperCase()}</span>
                        <span className={`plan-badge mode-${plan.execution_mode}`}>{plan.execution_mode.toUpperCase()}</span>
                        <span className={`plan-badge status-${plan.status}`}>{plan.status.toUpperCase()}</span>
                        {plan.verification_status && (
                          <span className={`plan-badge verify-${plan.verification_status}`}>
                            VERIFY: {plan.verification_status.toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="sh-plan-target">
                        <strong>{plan.target_resource_type}/{plan.target_resource_name}</strong>
                        <span className="sh-plan-ns">ns: <code>{plan.target_namespace}</code></span>
                        <span className="sh-plan-time">{new Date(plan.created_at).toLocaleTimeString()}</span>
                      </div>

                      <div className="sh-plan-expand">
                        {isSelected ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </div>

                    {/* Expanded Plan Inspector */}
                    {isSelected && (
                      <div className="sh-plan-details">
                        <div className="sh-detail-section">
                          <div className="sh-section-label">Policy Decisions & Safety Checks:</div>
                          <ul className="sh-safety-list">
                            {plan.safety_checks?.map((check, idx) => (
                              <li key={idx}>
                                <Check size={12} className="text-emerald-400 shrink-0" />
                                <span>{check}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {plan.action_payload && Object.keys(plan.action_payload).length > 0 && (
                          <div className="sh-detail-section">
                            <div className="sh-section-label">Payload Parameters:</div>
                            <pre className="sh-json-block">{JSON.stringify(plan.action_payload, null, 2)}</pre>
                          </div>
                        )}

                        {plan.execution_output && (
                          <div className="sh-detail-section">
                            <div className="sh-section-label">Execution & Verification Output:</div>
                            <pre className="sh-log-block">{plan.execution_output}</pre>
                          </div>
                        )}

                        {/* Interactive Operator Controls */}
                        <div className="sh-plan-actions">
                          {plan.status === 'pending_approval' && (
                            <>
                              <button
                                type="button"
                                className="btn-approve"
                                onClick={() => handleApprove(plan.id)}
                                disabled={actionLoading}
                              >
                                <Check size={14} />
                                <span>Approve Plan</span>
                              </button>
                              <button
                                type="button"
                                className="btn-reject"
                                onClick={() => handleReject(plan.id)}
                                disabled={actionLoading}
                              >
                                <X size={14} />
                                <span>Reject Plan</span>
                              </button>
                            </>
                          )}

                          {plan.status === 'approved' && (
                            <button
                              type="button"
                              className="btn-execute"
                              onClick={() => handleExecute(plan.id)}
                              disabled={actionLoading}
                            >
                              <Play size={14} />
                              <span>{dryRunMode ? 'Simulate (Dry-Run)' : 'Execute Remediation Plan'}</span>
                            </button>
                          )}

                          {plan.status === 'succeeded' && (
                            <div className="sh-success-chip">
                              <CheckCircle2 size={15} className="text-emerald-400" />
                              <span>Verified recovered in Kubernetes cluster</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right Side: Live Remediation Audit Trail */}
        <div className="sh-audit-panel">
          <div className="sh-panel-header">
            <div className="flex items-center gap-2">
              <ShieldAlert size={17} className="text-emerald-400" />
              <h3>Remediation Audit Trail</h3>
            </div>
            <span className="sh-audit-count">{auditLogs.length} events</span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="sh-empty-state">
              <Clock size={28} className="text-slate-500" />
              <p>No audit trail records logged yet</p>
            </div>
          ) : (
            <div className="sh-audit-timeline">
              {auditLogs.map((log) => {
                let badgeClass = 'text-cyan-400 border-cyan-500/30'
                if (log.event_type.includes('fail') || log.event_type.includes('reject') || log.event_type.includes('kill_switch')) {
                  badgeClass = 'text-rose-400 border-rose-500/30 bg-rose-500/10'
                } else if (log.event_type.includes('pass') || log.event_type.includes('success') || log.event_type.includes('resolve')) {
                  badgeClass = 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                } else if (log.event_type.includes('approve') || log.event_type.includes('start')) {
                  badgeClass = 'text-amber-400 border-amber-500/30 bg-amber-500/10'
                }

                return (
                  <div key={log.id} className="sh-audit-item">
                    <div className="sh-audit-meta">
                      <span className={`sh-audit-event ${badgeClass}`}>{log.event_type.replace('_', ' ').toUpperCase()}</span>
                      <span className="sh-audit-actor">{log.actor}</span>
                      <span className="sh-audit-time">{new Date(log.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="sh-audit-details">{log.details}</div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
