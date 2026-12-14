import { useEffect, useState } from 'react'
import { Alert, Button, Form, InputGroup } from 'react-bootstrap'
import {
  GEMINI_MODELS,
  clearAiConfig,
  fetchAiConfig,
  getSessionGeminiConfig,
  saveAiConfig,
} from '../api/ai.js'

export default function GeminiConfigCard({ compact = false, onConfigured }) {
  const [status, setStatus] = useState(null)
  const [apiKeyInput, setApiKeyInput] = useState(() => getSessionGeminiConfig().apiKey)
  const [modelInput, setModelInput] = useState(() => getSessionGeminiConfig().model)
  const [showKey, setShowKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    let active = true
    fetchAiConfig()
      .then((data) => {
        if (!active) return
        setStatus(data)
        if (data?.model && !getSessionGeminiConfig().apiKey) {
          setModelInput(data.model)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!apiKeyInput.trim() && !status?.configured) {
      setFeedback({ tone: 'danger', text: 'Enter your Google Gemini API key first.' })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const updated = await saveAiConfig({
        api_key: apiKeyInput.trim() || undefined,
        model: modelInput,
        verify: true,
      })
      setStatus(updated)
      setFeedback({
        tone: 'success',
        text: `Gemini AI verified and active (${updated.model}). Root-cause diagnosis & SENTINEL Copilot now use live Gemini reasoning.`,
      })
      onConfigured?.(updated)
    } catch (err) {
      setFeedback({
        tone: 'danger',
        text: err.response?.data?.detail || err.message || 'Gemini verification failed.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleClear = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const cleared = await clearAiConfig()
      setApiKeyInput('')
      setStatus(cleared)
      setFeedback({
        tone: 'warning',
        text: 'Runtime Gemini API key cleared. Using deterministic Kubernetes rule engine.',
      })
      onConfigured?.(cleared)
    } catch (err) {
      setFeedback({
        tone: 'danger',
        text: err.response?.data?.detail || err.message,
      })
    } finally {
      setSaving(false)
    }
  }

  const isGeminiActive = Boolean(status?.configured)

  return (
    <div className={`omega-gemini-card ${compact ? 'omega-gemini-card--compact' : ''}`}>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <div className="d-flex align-items-center gap-2">
          <i className={`bi ${isGeminiActive ? 'bi-stars text-info' : 'bi-cpu text-info'}`} />
          <strong className="small font-mono text-uppercase" style={{ letterSpacing: '0.06em' }}>
            Gemini AI Diagnosis Engine
          </strong>
        </div>
        <span
          className={`badge font-mono ${
            isGeminiActive
              ? 'bg-success-subtle text-success border border-success-subtle'
              : 'bg-secondary bg-opacity-25 text-secondary border border-secondary border-opacity-25'
          }`}
        >
          {isGeminiActive ? `ACTIVE · ${status.model} (${status.masked_key})` : 'DETERMINISTIC FALLBACK'}
        </span>
      </div>

      <p className="small text-secondary mb-3" style={{ lineHeight: 1.45 }}>
        Connect your Google Gemini API key (session memory only — never written to files) to run live LLM root-cause analysis and SENTINEL Copilot Q&amp;A.
      </p>

      {feedback && (
        <Alert variant={feedback.tone} className="py-2 px-3 small mb-3">
          {feedback.text}
        </Alert>
      )}

      <Form onSubmit={handleSave} className="row g-3 align-items-end">
        <div className={compact ? 'col-12 col-md-5' : 'col-12 col-lg-5'}>
          <Form.Label className="small font-mono text-secondary mb-1">GEMINI API KEY</Form.Label>
          <InputGroup size="sm">
            <Form.Control
              type={showKey ? 'text' : 'password'}
              placeholder={status?.masked_key ? `Active (${status.masked_key}) — paste to replace` : 'AIzaSy...'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              autoComplete="off"
            />
            <Button
              type="button"
              variant="outline-info"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
            >
              <i className={`bi ${showKey ? 'bi-eye-slash' : 'bi-eye'}`} />
            </Button>
          </InputGroup>
        </div>

        <div className={compact ? 'col-12 col-md-4' : 'col-12 col-lg-4'}>
          <Form.Label className="small font-mono text-secondary mb-1">GEMINI MODEL</Form.Label>
          <Form.Select size="sm" value={modelInput} onChange={(e) => setModelInput(e.target.value)}>
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Form.Select>
        </div>

        <div className={`d-flex gap-2 ${compact ? 'col-12 col-md-3' : 'col-12 col-lg-3'}`}>
          <Button type="submit" variant="info" size="sm" className="fw-semibold flex-grow-1 text-nowrap" disabled={saving}>
            {saving ? 'Verifying...' : 'Verify & Activate'}
          </Button>
          {isGeminiActive && (
            <Button
              type="button"
              variant="outline-danger"
              size="sm"
              onClick={handleClear}
              disabled={saving}
              title="Clear Gemini Key"
            >
              <i className="bi bi-trash" />
            </Button>
          )}
        </div>
      </Form>
    </div>
  )
}
