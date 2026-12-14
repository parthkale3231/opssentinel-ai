import { useEffect, useState } from 'react'
import { Button, Form } from 'react-bootstrap'
import { GRAPHICS_PRESETS, detectWebGLSupport } from '../services/graphicsPresets.js'
import { VOICE_PROFILES, voiceEngine } from '../services/voiceEngine.js'
import Panel, { StatusPill } from '../components/Panel.jsx'
import GeminiConfigCard from '../components/GeminiConfigCard.jsx'
import PageHeader from './PageHeader.jsx'

export default function SettingsPage({
  clusterData,
  lastRefreshed,
  currentTheme,
  setCurrentTheme,
  omegaSettings,
  updateOmegaSettings,
  onReplayBoot,
}) {
  const [voiceState, setVoiceState] = useState(() => voiceEngine.getSnapshot())
  const webglOk = detectWebGLSupport()

  useEffect(() => {
    return voiceEngine.subscribe(setVoiceState)
  }, [])

  const themeOptions = [
    { id: 'omega', label: 'OMEGA Holographic (Default)' },
    { id: 'obsidian', label: 'Obsidian Void' },
    { id: 'tokyo', label: 'Tokyo Cyberpunk' },
    { id: 'terminal', label: 'Phosphor Matrix' },
    { id: 'quantum', label: 'Quantum Deep' },
    { id: 'light', label: 'Daylight Crisp (Light)' },
  ]

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="SYSTEM PREFERENCES"
        lastRefreshed={lastRefreshed}
        subtitle="Configure WebGL graphics quality, SENTINEL AI voice profiles, accessibility, and themes."
        title="System Settings"
      />

      <div className="content-grid bottom-grid">
        <Panel
          action={<StatusPill tone={webglOk ? 'success' : 'warning'}>{webglOk ? 'WebGL Ready' : '2D Fallback'}</StatusPill>}
          subtitle="Tune 3D particle density, bloom post-processing, and startup motion"
          title="3D Graphics & Performance"
        >
          <div className="d-flex flex-column gap-3">
            <div>
              <Form.Label className="small font-mono text-secondary">GRAPHICS QUALITY PRESET</Form.Label>
              <Form.Select
                value={omegaSettings.graphicsPreset}
                onChange={(e) => updateOmegaSettings({ graphicsPreset: e.target.value })}
              >
                {Object.values(GRAPHICS_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} — {p.particles} particles · Bloom: {p.bloom ? 'On' : 'Off'} · Reactor: {p.reactorDetail.toUpperCase()}
                  </option>
                ))}
              </Form.Select>
            </div>

            <Form.Check
              checked={omegaSettings.reducedMotion}
              id="reduced-motion-switch"
              label="Reduced Motion Mode (shortens boot animation and minimizes motion)"
              onChange={(e) => updateOmegaSettings({ reducedMotion: e.target.checked })}
              type="switch"
            />

            <Form.Check
              checked={omegaSettings.silentStartup}
              id="silent-startup-switch"
              label="Silent Startup Mode (mute boot voice & SFX)"
              onChange={(e) => updateOmegaSettings({ silentStartup: e.target.checked })}
              type="switch"
            />

            <Form.Check
              checked={omegaSettings.skipBoot}
              id="skip-boot-switch"
              label="Skip Cinematic Boot Sequence on future visits"
              onChange={(e) => updateOmegaSettings({ skipBoot: e.target.checked })}
              type="switch"
            />

            <div>
              <Button variant="outline-info" size="sm" onClick={onReplayBoot}>
                <i className="bi bi-play-circle me-1" />
                Replay JARVIS Boot Sequence
              </Button>
            </div>
          </div>
        </Panel>

        <Panel
          action={<StatusPill tone={voiceState.muted ? 'warning' : 'info'}>{voiceState.profile.toUpperCase()}</StatusPill>}
          subtitle="Select SENTINEL voice synthesis profile, volume, and theme"
          title="SENTINEL AI Voice & Theme"
        >
          <div className="d-flex flex-column gap-3">
            <div>
              <Form.Label className="small font-mono text-secondary">VOICE PROFILE</Form.Label>
              <Form.Select
                value={voiceState.profile}
                onChange={(e) => {
                  voiceEngine.unlockAudio()
                  voiceEngine.setProfile(e.target.value)
                }}
              >
                {Object.values(VOICE_PROFILES).map((vp) => (
                  <option key={vp.id} value={vp.id}>
                    {vp.label} — {vp.description}
                  </option>
                ))}
              </Form.Select>
            </div>

            <div>
              <Form.Label className="small font-mono text-secondary">
                VOICE VOLUME ({Math.round(voiceState.volume * 100)}%)
              </Form.Label>
              <Form.Range
                min={0}
                max={1}
                step={0.05}
                value={voiceState.volume}
                onChange={(e) => {
                  voiceEngine.unlockAudio()
                  voiceEngine.setVolume(parseFloat(e.target.value))
                }}
              />
            </div>

            <Form.Check
              checked={!voiceState.muted}
              id="voice-enabled-switch"
              label="Enable Event-Based Voice Announcements"
              onChange={(e) => {
                voiceEngine.unlockAudio()
                voiceEngine.setMuted(!e.target.checked)
              }}
              type="switch"
            />

            <div className="d-flex gap-2">
              <Button
                variant="info"
                size="sm"
                onClick={() => {
                  voiceEngine.unlockAudio()
                  voiceEngine.announceEvent('startup')
                }}
              >
                <i className="bi bi-soundwave me-1" />
                Preview Startup Voice
              </Button>
              <Button
                variant="outline-secondary"
                size="sm"
                onClick={() => {
                  voiceEngine.unlockAudio()
                  voiceEngine.announceEvent('shutdown')
                }}
              >
                Sign Off Phrase
              </Button>
            </div>

            <div>
              <Form.Label className="small font-mono text-secondary">INTERFACE THEME</Form.Label>
              <Form.Select value={currentTheme} onChange={(e) => setCurrentTheme(e.target.value)}>
                {themeOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </Form.Select>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel
          subtitle="Connect your Google Gemini API key for live AI incident diagnosis and SENTINEL Copilot reasoning"
          title="Gemini AI Diagnosis Configuration"
        >
          <GeminiConfigCard />
        </Panel>
      </div>
    </>
  )
}
