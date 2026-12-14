import api from './client.js'

export const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Recommended)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest' },
  { id: 'gemini-pro-latest', label: 'Gemini Pro Latest' },
]

const KEY_STORAGE = 'opssentinel-gemini-key'
const MODEL_STORAGE = 'opssentinel-gemini-model'
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const VALID_MODEL_IDS = new Set(GEMINI_MODELS.map((m) => m.id))

export function getSessionGeminiConfig() {
  if (typeof window === 'undefined') return { apiKey: '', model: DEFAULT_MODEL }
  const storedModel = sessionStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL
  return {
    apiKey: sessionStorage.getItem(KEY_STORAGE) || '',
    model: VALID_MODEL_IDS.has(storedModel) ? storedModel : DEFAULT_MODEL,
  }
}

export function getGeminiHeaders() {
  const { apiKey, model } = getSessionGeminiConfig()
  const headers = {}
  if (apiKey) headers['X-Gemini-Api-Key'] = apiKey
  if (model) headers['X-Gemini-Model'] = model
  return headers
}

export function setSessionGeminiConfig(apiKey, model) {
  if (typeof window === 'undefined') return
  if (apiKey) sessionStorage.setItem(KEY_STORAGE, apiKey.trim())
  if (model) sessionStorage.setItem(MODEL_STORAGE, model.trim())
}

export function clearSessionGeminiConfig() {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(KEY_STORAGE)
  sessionStorage.removeItem(MODEL_STORAGE)
}

export async function fetchAiConfig() {
  const resp = await api.get('/api/v1/ai/config', {
    headers: getGeminiHeaders(),
  })
  return resp.data
}

export async function saveAiConfig({ api_key, model, verify = true }) {
  const resp = await api.post('/api/v1/ai/config', { api_key, model, verify })
  if (api_key) setSessionGeminiConfig(api_key, model || resp.data?.model)
  return resp.data
}

export async function clearAiConfig() {
  clearSessionGeminiConfig()
  const resp = await api.delete('/api/v1/ai/config')
  return resp.data
}

export async function askAiCopilot({ question, incident_id = null, cluster_context = null }) {
  const resp = await api.post(
    '/api/v1/ai/copilot',
    { question, incident_id, cluster_context },
    { headers: getGeminiHeaders(), timeout: 35000 },
  )
  return resp.data
}
