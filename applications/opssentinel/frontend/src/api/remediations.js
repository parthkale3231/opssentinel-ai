import api from './client.js'

export async function generateRemediationPlan(incidentId) {
  const resp = await api.post(`/api/v1/remediations/plan/${incidentId}`)
  return resp.data
}

export async function fetchRemediationPlans(params = {}) {
  const resp = await api.get('/api/v1/remediations/plans', { params })
  return resp.data
}

export async function fetchRemediationPlan(planId) {
  const resp = await api.get(`/api/v1/remediations/plans/${planId}`)
  return resp.data
}

export async function approveRemediationPlan(planId, operatorName = 'sre-operator', comment = '') {
  const resp = await api.post(`/api/v1/remediations/plans/${planId}/approve`, {
    operator_name: operatorName,
    comment,
  })
  return resp.data
}

export async function rejectRemediationPlan(planId, operatorName = 'sre-operator', reason = '') {
  const resp = await api.post(`/api/v1/remediations/plans/${planId}/reject`, {
    operator_name: operatorName,
    reason,
  })
  return resp.data
}

export async function executeRemediationPlan(planId, dryRun = false, operatorName = 'sre-operator') {
  const resp = await api.post(`/api/v1/remediations/plans/${planId}/execute`, null, {
    params: { dry_run: dryRun, operator_name: operatorName },
  })
  return resp.data
}

export async function fetchRemediationAuditLogs(params = {}) {
  const resp = await api.get('/api/v1/remediations/audit-logs', { params })
  return resp.data
}

export async function fetchKillSwitchStatus() {
  const resp = await api.get('/api/v1/remediations/kill-switch')
  return resp.data
}

export async function engageKillSwitch() {
  const resp = await api.post('/api/v1/remediations/kill-switch/engage')
  return resp.data
}

export async function disengageKillSwitch() {
  const resp = await api.post('/api/v1/remediations/kill-switch/disengage')
  return resp.data
}

