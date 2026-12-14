import api from './client.js'
import { getGeminiHeaders } from './ai.js'

export async function fetchIncidents(params = {}) {
  const resp = await api.get('/api/v1/incidents', { params })
  return resp.data
}

export async function fetchIncident(incidentId) {
  const resp = await api.get(`/api/v1/incidents/${incidentId}`)
  return resp.data
}

export async function scanIncidents() {
  const resp = await api.post('/api/v1/incidents/scan')
  return resp.data
}

export async function acknowledgeIncident(incidentId) {
  const resp = await api.post(`/api/v1/incidents/${incidentId}/acknowledge`)
  return resp.data
}

export async function resolveIncident(incidentId) {
  const resp = await api.post(`/api/v1/incidents/${incidentId}/resolve`)
  return resp.data
}

export async function diagnoseIncident(incidentId, refresh = false, requireAi = false) {
  const resp = await api.post(`/api/v1/incidents/${incidentId}/diagnose`, null, {
    params: { refresh, require_ai: requireAi },
    headers: getGeminiHeaders(),
    timeout: 35000,
  })
  return resp.data
}

export async function fetchDiagnosis(incidentId) {
  const resp = await api.get(`/api/v1/incidents/${incidentId}/diagnosis`)
  return resp.data
}
