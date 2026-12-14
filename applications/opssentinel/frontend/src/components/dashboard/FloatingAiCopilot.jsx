import { useState } from 'react'
import { Alert, Badge, Button, Form, InputGroup, ListGroup, Offcanvas } from 'react-bootstrap'
import { askAiCopilot } from '../../api/ai.js'
import { voiceEngine } from '../../services/voiceEngine.js'

export default function FloatingAiCopilot({
  show,
  onHide,
  incidents = [],
  topCriticalIncident,
  onSelectIncident,
  onScanCluster,
  isScanning,
  clusterData,
}) {
  const openCount = incidents.filter((i) => i.status === 'open').length
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [copilotReply, setCopilotReply] = useState(null)
  const [copilotError, setCopilotError] = useState(null)

  const handleAsk = async (e) => {
    e.preventDefault()
    if (!question.trim()) return
    setAsking(true)
    setCopilotError(null)
    try {
      const res = await askAiCopilot({
        question: question.trim(),
        incident_id: topCriticalIncident?.id || null,
        cluster_context: {
          context: clusterData?.context,
          nodes_ready: clusterData?.nodes?.ready,
          nodes_total: clusterData?.nodes?.total,
          pods_running: clusterData?.pods?.running,
          pods_total: clusterData?.pods?.total,
        },
      })
      setCopilotReply(res)
    } catch (err) {
      setCopilotError(err.response?.data?.detail || err.message)
    } finally {
      setAsking(false)
    }
  }

  return (
    <Offcanvas show={show} onHide={onHide} placement="end" className="bg-dark text-light border-start border-info">
      <Offcanvas.Header closeButton closeVariant="white">
        <Offcanvas.Title className="d-flex align-items-center gap-2 font-mono">
          <i className="bi bi-cpu-fill text-info" />
          SENTINEL AI COPILOT
        </Offcanvas.Title>
      </Offcanvas.Header>
      <Offcanvas.Body className="d-flex flex-column gap-3">
        <div className="omega-holo-card p-3">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="font-mono small text-info">LIVE CLUSTER CONTEXT</span>
            <Badge bg={openCount > 0 ? 'danger' : 'success'}>{openCount} OPEN</Badge>
          </div>
          <div className="small text-secondary">
            Context: <strong className="text-light">{clusterData?.context || 'kind-kind-kubemind'}</strong>
            <br />
            Pods Running: <strong className="text-light">{clusterData?.pods?.running ?? 0} / {clusterData?.pods?.total ?? 0}</strong>
          </div>
          <div className="d-flex gap-2 mt-3">
            <Button
              size="sm"
              variant="info"
              disabled={isScanning}
              onClick={() => {
                voiceEngine.unlockAudio()
                voiceEngine.announceEvent('ai_analysis')
                onScanCluster()
              }}
            >
              <i className={`bi bi-radar me-1 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning...' : 'Run Cluster Scan'}
            </Button>
            <Button
              size="sm"
              variant="outline-info"
              onClick={() => {
                voiceEngine.unlockAudio()
                voiceEngine.announceEvent('startup')
              }}
            >
              <i className="bi bi-volume-up me-1" />
              Test Voice
            </Button>
          </div>
        </div>

        <div className="omega-holo-card p-3">
          <div className="font-mono small text-info mb-2">ASK GEMINI SRE COPILOT</div>
          <Form onSubmit={handleAsk}>
            <InputGroup size="sm">
              <Form.Control
                placeholder="Ask about pod failures, root cause, kubectl..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <Button type="submit" variant="info" disabled={asking || !question.trim()}>
                {asking ? '...' : 'Ask'}
              </Button>
            </InputGroup>
          </Form>
          {copilotError && (
            <Alert variant="danger" className="mt-2 mb-0 py-1 px-2 small">
              {copilotError}
            </Alert>
          )}
          {copilotReply && (
            <div className="mt-2 p-2 rounded bg-black bg-opacity-50 border border-info-subtle small">
              <div className="font-mono text-info mb-1" style={{ fontSize: '10px' }}>
                PROVIDER: {copilotReply.provider}
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{copilotReply.answer}</div>
            </div>
          )}
        </div>

        {topCriticalIncident && (
          <div className="omega-holo-card p-3 omega-state-analyzing">
            <div className="small font-mono text-info mb-1">PRIORITY ROOT-CAUSE TARGET</div>
            <div className="fw-semibold small mb-1">{topCriticalIncident.title}</div>
            <div className="text-xs text-secondary mb-2">{topCriticalIncident.description}</div>
            <Button
              size="sm"
              variant="outline-info"
              className="w-100"
              onClick={() => {
                onSelectIncident(topCriticalIncident)
                onHide()
              }}
            >
              Open AI Diagnosis & Remediation <i className="bi bi-arrow-right ms-1" />
            </Button>
          </div>
        )}

        <div>
          <div className="font-mono small text-secondary mb-2">ACTIVE ANOMALY STREAM</div>
          <ListGroup variant="flush">
            {incidents
              .filter((i) => i.status !== 'resolved')
              .slice(0, 6)
              .map((inc) => (
                <ListGroup.Item
                  key={inc.id}
                  action
                  className="bg-transparent text-light border-secondary d-flex justify-content-between align-items-start py-2 px-1"
                  onClick={() => {
                    onSelectIncident(inc)
                    onHide()
                  }}
                >
                  <div className="me-2" style={{ minWidth: 0 }}>
                    <div className="small fw-semibold text-truncate">{inc.title}</div>
                    <div className="text-xs text-secondary font-mono">
                      {inc.namespace}/{inc.resource_name}
                    </div>
                  </div>
                  <Badge bg={inc.severity === 'critical' ? 'danger' : 'warning'}>{inc.severity}</Badge>
                </ListGroup.Item>
              ))}
          </ListGroup>
        </div>
      </Offcanvas.Body>
    </Offcanvas>
  )
}
