import { useState, useEffect } from 'react'
import {
  X,
  AlertTriangle,
  CircleCheck,
  Clock,
  Sparkles,
  RefreshCw,
  BrainCircuit,
  Copy,
  Check,
  Download,
  CheckSquare,
  Square,
  Cpu,
  Zap,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { StatusPill } from './Panel.jsx'
import ErrorBanner from './ErrorBanner.jsx'
import LoadingSpinner from './LoadingSpinner.jsx'
import GeminiConfigCard from './GeminiConfigCard.jsx'
import { getSessionGeminiConfig } from '../api/ai.js'
import {
  acknowledgeIncident,
  resolveIncident,
  diagnoseIncident,
  fetchDiagnosis,
} from '../api/incidents.js'
import {
  generateRemediationPlan,
  fetchRemediationPlans,
  approveRemediationPlan,
  rejectRemediationPlan,
  executeRemediationPlan,
} from '../api/remediations.js'
import { playChirp } from '../utils/audio.js'
import { voiceEngine } from '../services/voiceEngine.js'

export default function IncidentDetailModal({
  incident,
  onClose,
  onIncidentUpdated,
}) {
  const [updatedIncident, setUpdatedIncident] = useState(null)
  const currentIncident = updatedIncident || incident

  const [diagnosis, setDiagnosis] = useState(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagError, setDiagError] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [copiedCmd, setCopiedCmd] = useState(null)
  const [checkedSteps, setCheckedSteps] = useState({})
  const [remediationPlan, setRemediationPlan] = useState(null)
  const [remLoading, setRemLoading] = useState(false)
  const [remError, setRemError] = useState(null)
  const [showGeminiSetup, setShowGeminiSetup] = useState(false)
  const [hasSessionKey, setHasSessionKey] = useState(() => Boolean(getSessionGeminiConfig().apiKey))

  // Load existing diagnosis and remediation plan if available
  useEffect(() => {
    let ignore = false
    if (incident?.id) {
      fetchDiagnosis(incident.id)
        .then((data) => {
          if (!ignore) setDiagnosis(data)
        })
        .catch(() => {
          if (!ignore) setDiagnosis(null)
        })

      fetchRemediationPlans({ incident_id: incident.id })
        .then((res) => {
          if (!ignore && res.items?.length > 0) {
            setRemediationPlan(res.items[0])
          }
        })
        .catch(() => {})
    }
    return () => {
      ignore = true
    }
  }, [incident?.id])

  if (!currentIncident) return null

  const handleAcknowledge = async () => {
    setActionLoading(true)
    setActionError(null)
    try {
      const updated = await acknowledgeIncident(currentIncident.id)
      setUpdatedIncident(updated)
      playChirp('success')
      if (onIncidentUpdated) onIncidentUpdated(updated)
    } catch (err) {
      setActionError(err.response?.data?.detail || err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleResolve = async () => {
    setActionLoading(true)
    setActionError(null)
    try {
      const updated = await resolveIncident(currentIncident.id)
      setUpdatedIncident(updated)
      playChirp('success')
      voiceEngine.announceEvent('recovery')
      if (onIncidentUpdated) onIncidentUpdated(updated)
    } catch (err) {
      setActionError(err.response?.data?.detail || err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleDiagnose = async (refresh = false, requireAi = false) => {
    setDiagLoading(true)
    setDiagError(null)
    try {
      playChirp('ping')
      voiceEngine.announceEvent('ai_analysis')
      const data = await diagnoseIncident(currentIncident.id, refresh, requireAi)
      setDiagnosis(data)
      playChirp('success')
    } catch (err) {
      const msg = err.response?.data?.detail || err.message
      setDiagError(msg)
      setActionError(msg)
    } finally {
      setDiagLoading(false)
    }
  }

  const handleCopyCommand = (cmd) => {
    navigator.clipboard.writeText(cmd)
    setCopiedCmd(cmd)
    playChirp('click')
    setTimeout(() => setCopiedCmd(null), 2000)
  }

  const toggleStep = (index) => {
    setCheckedSteps((prev) => ({
      ...prev,
      [index]: !prev[index],
    }))
    playChirp('click')
  }

  const handleGeneratePlan = async () => {
    setRemLoading(true)
    setRemError(null)
    try {
      playChirp('ping')
      const plan = await generateRemediationPlan(currentIncident.id)
      setRemediationPlan(plan)
      playChirp('success')
      if (plan.status === 'pending_approval') {
        voiceEngine.announceEvent('remediation')
      } else if (plan.status === 'succeeded') {
        voiceEngine.announceEvent('recovery')
        const resolved = { ...currentIncident, status: 'resolved' }
        setUpdatedIncident(resolved)
        if (onIncidentUpdated) onIncidentUpdated(resolved)
      }
    } catch (err) {
      setRemError(err.response?.data?.detail || err.message)
    } finally {
      setRemLoading(false)
    }
  }

  const handleApproveAndExecute = async () => {
    if (!remediationPlan) return
    setRemLoading(true)
    setRemError(null)
    try {
      playChirp('click')
      if (remediationPlan.status === 'pending_approval') {
        await approveRemediationPlan(remediationPlan.id, 'sre-operator', 'Approved via OpsSentinel AI console')
      }
      voiceEngine.announceEvent('remediation_executing')
      const executed = await executeRemediationPlan(remediationPlan.id, false, 'sre-operator')
      setRemediationPlan(executed)
      playChirp('success')
      if (executed.status === 'succeeded') {
        voiceEngine.announceEvent('recovery')
        const resolved = { ...currentIncident, status: 'resolved' }
        setUpdatedIncident(resolved)
        if (onIncidentUpdated) onIncidentUpdated(resolved)
      }
    } catch (err) {
      setRemError(err.response?.data?.detail || err.message)
    } finally {
      setRemLoading(false)
    }
  }

  const handleRejectPlan = async () => {
    if (!remediationPlan) return
    setRemLoading(true)
    setRemError(null)
    try {
      playChirp('click')
      const rejected = await rejectRemediationPlan(remediationPlan.id, 'sre-operator', 'Rejected by operator in console')
      setRemediationPlan(rejected)
    } catch (err) {
      setRemError(err.response?.data?.detail || err.message)
    } finally {
      setRemLoading(false)
    }
  }

  const handleExportPostMortem = () => {
    const content = `# Incident Post-Mortem Report: ${currentIncident.id}
**Title:** ${currentIncident.title}
**Severity:** ${currentIncident.severity.toUpperCase()}
**Status:** ${currentIncident.status.toUpperCase()}
**Namespace:** ${currentIncident.namespace}
**Resource:** ${currentIncident.resource_type}/${currentIncident.resource_name}
**Rule Type:** ${currentIncident.rule_type}
**Fingerprint:** \`${currentIncident.fingerprint}\`
**First Seen:** ${currentIncident.first_seen_at}
**Last Seen:** ${currentIncident.last_seen_at}
**Occurrences:** ${currentIncident.occurrence_count}

---

## AI Root-Cause Analysis
**Confidence Score:** ${diagnosis?.confidence_score || 'N/A'}%
**Diagnosis Provider:** ${diagnosis?.provider || 'N/A'}
**Probable Root Cause:**
${diagnosis?.probable_root_cause || 'Diagnosis pending'}

### Supporting Evidence:
${diagnosis?.evidence_summary?.map((e) => `- ${e}`).join('\n') || '- None recorded'}

### Operational Impact & Risk:
${diagnosis?.impact_and_risk || 'None recorded'}

### Investigation Steps:
${diagnosis?.investigation_steps?.map((s, i) => `${i + 1}. \`${s}\``).join('\n') || 'None'}

### Recommended Remediation:
${diagnosis?.recommended_remediation?.map((r, i) => `${i + 1}. ${r}`).join('\n') || 'None'}

---
*Generated by OpsSentinel AI Autonomous Reliability Platform*
`
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `incident-${currentIncident.id}-postmortem.md`
    link.click()
    URL.revokeObjectURL(url)
    playChirp('success')
  }

  const statusTone =
    currentIncident.status === 'resolved'
      ? 'success'
      : currentIncident.status === 'acknowledged'
        ? 'info'
        : 'critical'

  const severityTone =
    currentIncident.severity === 'critical'
      ? 'critical'
      : currentIncident.severity === 'high'
        ? 'critical'
        : currentIncident.severity === 'medium'
          ? 'warning'
          : 'info'

  const confidenceScore = diagnosis?.confidence_score || 0
  const confidenceColor =
    confidenceScore >= 90
      ? 'var(--green)'
      : confidenceScore >= 70
        ? 'var(--amber)'
        : 'var(--red)'

  return (
    <div className="incident-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="incident-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="incident-modal-header">
          <div className="incident-modal-title-area">
            <div className="incident-modal-badges">
              <StatusPill tone={severityTone}>
                <span className="status-dot" /> {currentIncident.severity.toUpperCase()}
              </StatusPill>
              <StatusPill tone={statusTone}>
                <span className="status-dot" /> {currentIncident.status.toUpperCase()}
              </StatusPill>
              <span className="incident-id-tag">#{currentIncident.id}</span>
              <span className="incident-occurrence-tag">Occurrences: {currentIncident.occurrence_count}</span>
            </div>
            <h2 className="incident-modal-title">{currentIncident.title}</h2>
          </div>
          <div className="incident-modal-header-actions">
            <button
              type="button"
              className="incident-export-btn"
              onClick={handleExportPostMortem}
              title="Export Markdown Post-Mortem Report"
            >
              <Download size={15} /> Export Report
            </button>
            <button
              type="button"
              className="incident-modal-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="incident-modal-body">
          {actionError && <ErrorBanner message={actionError} />}

          {/* Quick Context Strip */}
          <div className="incident-context-strip">
            <div className="context-item">
              <span className="context-label">Namespace</span>
              <strong className="context-value">{currentIncident.namespace}</strong>
            </div>
            <div className="context-item">
              <span className="context-label">Resource</span>
              <strong className="context-value">{currentIncident.resource_type}/{currentIncident.resource_name}</strong>
            </div>
            <div className="context-item">
              <span className="context-label">Rule Type</span>
              <strong className="context-value code-font">{currentIncident.rule_type}</strong>
            </div>
            <div className="context-item">
              <span className="context-label">Fingerprint</span>
              <strong className="context-value code-font" title={currentIncident.fingerprint}>
                {currentIncident.fingerprint?.substring(0, 12)}...
              </strong>
            </div>
          </div>

          {/* AI Diagnosis Hero Section */}
          <div className="ai-diagnosis-hero">
            <div className="ai-diagnosis-hero-header">
              <div className="ai-hero-branding">
                <div className="ai-spark-halo">
                  <BrainCircuit size={20} />
                </div>
                <div>
                  <h3 className="ai-hero-title">AI Incident Copilot & Root-Cause Analysis</h3>
                  <span className="ai-hero-sub">
                    Gemini AI root-cause diagnosis &amp; grounded Kubernetes evidence engine
                  </span>
                </div>
              </div>

              <div className="d-flex align-items-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-info font-mono"
                  onClick={() => setShowGeminiSetup((prev) => !prev)}
                >
                  <i className="bi bi-key me-1" />
                  {hasSessionKey ? 'Gemini Key Active' : 'Configure Gemini Key'}
                </button>

                {diagnosis ? (
                  <div className="ai-confidence-pill">
                  <div className="ai-radial-mini">
                    <svg viewBox="0 0 36 36" className="circular-chart">
                      <path
                        className="circle-bg"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="circle"
                        strokeDasharray={`${confidenceScore}, 100`}
                        style={{ stroke: confidenceColor }}
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                  </div>
                  <div className="ai-confidence-text">
                    <strong>{confidenceScore}%</strong>
                    <small>CONFIDENCE</small>
                  </div>
                </div>
                ) : null}
              </div>
            </div>

            {showGeminiSetup && (
              <div className="mb-3">
                <GeminiConfigCard
                  compact
                  onConfigured={(cfg) => {
                    setHasSessionKey(Boolean(cfg?.configured))
                    if (cfg?.configured) {
                      setShowGeminiSetup(false)
                      handleDiagnose(true, true)
                    }
                  }}
                />
              </div>
            )}

            {diagLoading ? (
              <div className="ai-loading-stage">
                <div className="neural-scan-line" />
                <LoadingSpinner message="Synthesizing pod logs, Kubernetes events, and container states..." />
              </div>
            ) : diagError ? (
              <ErrorBanner message={`Diagnosis failed: ${diagError}`} onRetry={() => handleDiagnose(true)} />
            ) : diagnosis ? (
              <div className="ai-diagnosis-content">
                <div className="ai-meta-tag-row">
                  <span className="ai-provider-badge">
                    <Cpu size={12} /> Provider: {diagnosis.provider}
                  </span>
                  <span className="ai-timestamp-badge">
                    <Clock size={12} /> Diagnosed: {new Date(diagnosis.diagnosed_at).toLocaleTimeString()}
                  </span>
                </div>

                <div className="ai-probable-cause-card">
                  <div className="ai-cause-icon"><AlertTriangle size={18} /></div>
                  <div className="ai-cause-body">
                    <h4>Probable Root Cause</h4>
                    <p>{diagnosis.probable_root_cause}</p>
                  </div>
                </div>

                {diagnosis.impact_and_risk && (
                  <div className="ai-impact-card">
                    <div className="ai-impact-badge">OPERATIONAL RISK</div>
                    <p>{diagnosis.impact_and_risk}</p>
                  </div>
                )}

                {diagnosis.evidence_summary?.length > 0 && (
                  <div className="ai-evidence-box">
                    <div className="ai-section-heading">Supporting Cluster Evidence ({diagnosis.evidence_summary.length})</div>
                    <ul className="evidence-list">
                      {diagnosis.evidence_summary.map((item, idx) => (
                        <li key={idx} className="evidence-item">
                          <span className="evidence-bullet">▸</span>
                          <span className="evidence-text">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Interactive Investigation Playbook */}
                {diagnosis.investigation_steps?.length > 0 && (
                  <div className="ai-playbook-box">
                    <div className="ai-section-heading">Investigation Steps (Interactive Checklist)</div>
                    <div className="playbook-steps">
                      {diagnosis.investigation_steps.map((step, idx) => {
                        const isChecked = !!checkedSteps[idx]
                        const isCmd = step.startsWith('kubectl')
                        return (
                          <div
                            key={idx}
                            className={`playbook-step-row ${isChecked ? 'completed' : ''}`}
                            onClick={() => toggleStep(idx)}
                          >
                            <button
                              type="button"
                              className="step-check-btn"
                              aria-label="Toggle step completion"
                            >
                              {isChecked ? <CheckSquare size={16} className="checked-icon" /> : <Square size={16} />}
                            </button>
                            <span className="step-number">{idx + 1}.</span>
                            <div className="step-content">
                              {isCmd ? (
                                <div className="step-cmd-line">
                                  <code>{step}</code>
                                  <button
                                    type="button"
                                    className="copy-cmd-btn"
                                    title="Copy command to clipboard"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleCopyCommand(step)
                                    }}
                                  >
                                    {copiedCmd === step ? <Check size={14} className="copied" /> : <Copy size={14} />}
                                    <span>{copiedCmd === step ? 'Copied' : 'Copy'}</span>
                                  </button>
                                </div>
                              ) : (
                                <span className="step-desc">{step}</span>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {diagnosis.recommended_remediation?.length > 0 && (
                  <div className="ai-remediation-box">
                    <div className="ai-section-heading">Recommended Safe Remediation</div>
                    <div className="remediation-steps">
                      {diagnosis.recommended_remediation.map((rem, idx) => (
                        <div key={idx} className="remediation-step">
                          <div className="remediation-idx">{idx + 1}</div>
                          <div className="remediation-text">{rem}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Autonomous Self-Healing Execution Deck */}
                <div className="self-healing-deck">
                  <div className="self-healing-header">
                    <div className="d-flex align-items-center gap-2">
                      <div className="self-healing-icon"><ShieldCheck size={18} /></div>
                      <div>
                        <h4>Autonomous Self-Healing Policy & Execution</h4>
                        <span className="self-healing-sub">Governed remediation engine with blast-radius protection</span>
                      </div>
                    </div>

                    {!remediationPlan && (
                      <button
                        type="button"
                        className="btn-generate-plan"
                        onClick={handleGeneratePlan}
                        disabled={remLoading}
                      >
                        <Zap size={14} className={remLoading ? 'animate-spin' : ''} />
                        <span>{remLoading ? 'Evaluating Policy...' : 'Evaluate & Generate Remediation Plan'}</span>
                      </button>
                    )}
                  </div>

                  {remError && <ErrorBanner message={remError} />}

                  {remediationPlan && (
                    <div className="remediation-plan-box">
                      <div className="plan-meta-row">
                        <span className="plan-tag action">Action: <strong>{remediationPlan.action_type.toUpperCase()}</strong></span>
                        <span className={`plan-tag risk ${remediationPlan.risk_level}`}>
                          Risk: <strong>{remediationPlan.risk_level.toUpperCase()}</strong>
                        </span>
                        <span className="plan-tag mode">Mode: <strong>{remediationPlan.execution_mode.toUpperCase()}</strong></span>
                        <span className={`plan-tag status ${remediationPlan.status}`}>
                          Status: <strong>{remediationPlan.status.toUpperCase()}</strong>
                        </span>
                      </div>

                      {/* Safety Checks List */}
                      {remediationPlan.safety_checks?.length > 0 && (
                        <div className="plan-safety-checks">
                          <span className="safety-title">Safety & Policy Validations:</span>
                          <ul>
                            {remediationPlan.safety_checks.map((check, idx) => (
                              <li key={idx}><ShieldCheck size={13} className="text-emerald-400" /> {check}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Action Details / Payload */}
                      {remediationPlan.action_payload && Object.keys(remediationPlan.action_payload).length > 0 && (
                        <div className="plan-payload-box">
                          <span className="payload-title">Execution Parameters:</span>
                          <pre>{JSON.stringify(remediationPlan.action_payload, null, 2)}</pre>
                        </div>
                      )}

                      {/* Execution Output if any */}
                      {remediationPlan.execution_output && (
                        <div className="plan-output-box">
                          <span className="output-label">Execution & Verification Telemetry:</span>
                          <pre>{remediationPlan.execution_output}</pre>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="plan-action-bar">
                        {remediationPlan.status === 'pending_approval' && (
                          <div className="d-flex align-items-center gap-2">
                            <button
                              type="button"
                              className="btn-approve-exec"
                              onClick={handleApproveAndExecute}
                              disabled={remLoading}
                            >
                              <CheckCircle2 size={16} />
                              <span>{remLoading ? 'Executing Mutation...' : 'Approve & Execute Self-Healing'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn-reject-plan"
                              onClick={handleRejectPlan}
                              disabled={remLoading}
                            >
                              <XCircle size={16} />
                              <span>Reject Plan</span>
                            </button>
                          </div>
                        )}

                        {remediationPlan.status === 'approved' && (
                          <button
                            type="button"
                            className="btn-approve-exec"
                            onClick={handleApproveAndExecute}
                            disabled={remLoading}
                          >
                            <Zap size={16} />
                            <span>{remLoading ? 'Executing...' : 'Execute Remediation Plan'}</span>
                          </button>
                        )}

                        {remediationPlan.status === 'succeeded' && (
                          <div className="plan-success-badge">
                            <CheckCircle2 size={16} className="text-emerald-400" />
                            <span>Remediation Verified · Workload Recovered · Incident Auto-Resolved</span>
                          </div>
                        )}

                        {(remediationPlan.status === 'failed' || remediationPlan.status === 'rejected') && (
                          <button
                            type="button"
                            className="btn-generate-plan"
                            onClick={handleGeneratePlan}
                            disabled={remLoading}
                          >
                            <RefreshCw size={14} className={remLoading ? 'animate-spin' : ''} />
                            <span>{remLoading ? 'Re-evaluating...' : 'Re-generate Remediation Plan'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="ai-re-diagnose-row d-flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="ai-re-diagnose-btn"
                    onClick={() => handleDiagnose(true, false)}
                    disabled={diagLoading}
                  >
                    <RefreshCw size={14} className={diagLoading ? 'spin' : ''} />
                    <span>Re-evaluate Diagnosis</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-info font-mono"
                    onClick={() => handleDiagnose(true, true)}
                    disabled={diagLoading}
                  >
                    <Sparkles size={13} className="me-1" />
                    Re-run Strictly with Gemini AI
                  </button>
                </div>
              </div>
            ) : (
              <div className="ai-uninitialized">
                <BrainCircuit size={32} className="ai-idle-icon" />
                <div className="ai-idle-title">AI Diagnosis Not Yet Generated</div>
                <p>Run the diagnosis engine to analyze container states, warning events, and isolate the exact root cause.</p>
                <button
                  type="button"
                  className="ai-diagnose-cta"
                  onClick={() => handleDiagnose(false)}
                  disabled={diagLoading}
                >
                  <Sparkles size={16} /> Run AI Diagnosis Engine
                </button>
              </div>
            )}
          </div>

          {/* Raw Structured Evidence Tab / Accordion */}
          {currentIncident.evidence && (
            <div className="raw-evidence-section">
              <div className="raw-evidence-heading">Structured Incident Evidence</div>
              <pre className="raw-evidence-json">
                {JSON.stringify(currentIncident.evidence, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="incident-modal-footer">
          <div className="timeline-info">
            <span>First seen: {new Date(currentIncident.first_seen_at).toLocaleTimeString()}</span>
            <span>·</span>
            <span>Last seen: {new Date(currentIncident.last_seen_at).toLocaleTimeString()}</span>
          </div>

          <div className="modal-actions">
            {currentIncident.status === 'open' && (
              <button
                type="button"
                className="btn-modal-ack"
                onClick={handleAcknowledge}
                disabled={actionLoading}
              >
                <CircleCheck size={16} />
                <span>{actionLoading ? 'Saving...' : 'Acknowledge Incident'}</span>
              </button>
            )}

            {currentIncident.status !== 'resolved' && (
              <button
                type="button"
                className="btn-modal-resolve"
                onClick={handleResolve}
                disabled={actionLoading}
              >
                <Check size={16} />
                <span>{actionLoading ? 'Resolving...' : 'Resolve Incident'}</span>
              </button>
            )}

            <button type="button" className="btn-modal-cancel" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
