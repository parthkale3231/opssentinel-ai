import { useEffect, useRef, useState } from 'react'
import { VOICE_PROFILES, voiceEngine } from '../../services/voiceEngine.js'

export default function VoiceWaveformHud({ compact = false }) {
  const [voiceState, setVoiceState] = useState(() => voiceEngine.getSnapshot())
  const canvasRef = useRef(null)

  useEffect(() => {
    return voiceEngine.subscribe(setVoiceState)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let rafId = null
    let phase = 0

    const draw = () => {
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      const bars = 24
      const barWidth = w / bars
      const isSpeaking = voiceState.speaking && !voiceState.muted && voiceState.enabled
      const profileColor = voiceState.profile === 'nova' ? '#8B5CF6' : '#00E5FF'

      for (let i = 0; i < bars; i++) {
        const amp = isSpeaking
          ? 0.25 + 0.72 * Math.abs(Math.sin(phase * 1.4 + i * 0.45) * Math.cos(phase * 0.7 - i * 0.2))
          : 0.14 + 0.08 * Math.sin(phase * 0.4 + i * 0.5)
        const barH = Math.max(3, amp * (h - 4))
        const x = i * barWidth + 1
        const y = (h - barH) / 2

        ctx.fillStyle = voiceState.muted ? '#64748b' : profileColor
        ctx.fillRect(x, y, Math.max(2, barWidth - 2), barH)
      }

      phase += isSpeaking ? 0.18 : 0.05
      if (!document.hidden) {
        rafId = requestAnimationFrame(draw)
      }
    }

    rafId = requestAnimationFrame(draw)
    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(draw)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [voiceState.speaking, voiceState.muted, voiceState.enabled, voiceState.profile])

  const profileInfo = VOICE_PROFILES[voiceState.profile] || VOICE_PROFILES.omega

  return (
    <div className="omega-voice-hud">
      <canvas ref={canvasRef} width={128} height={32} className="omega-waveform-canvas" />

      <div className="flex-grow-1" style={{ minWidth: 0 }}>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="badge rounded-pill text-bg-info font-mono" style={{ fontSize: '10px' }}>
            SENTINEL · {profileInfo.label}
          </span>
          <span className="text-xs font-mono text-slate-400">
            {voiceState.muted
              ? 'MUTED'
              : voiceState.speaking
                ? 'TRANSMITTING'
                : voiceState.consentGranted
                  ? 'ONLINE'
                  : 'STANDBY'}
          </span>
        </div>
        {!compact && (
          <div className="text-xs text-truncate mt-1" title={voiceState.lastEventText}>
            {voiceState.lastEventText}
          </div>
        )}
      </div>

      <div className="d-flex align-items-center gap-1 flex-shrink-0">
        {!voiceState.consentGranted && (
          <button
            type="button"
            className="btn btn-sm btn-outline-info font-mono"
            onClick={() => {
              voiceEngine.unlockAudio()
              voiceEngine.playEffect('transition')
            }}
            title="Enable browser audio for SENTINEL Voice Engine"
          >
            <i className="bi bi-mic-fill me-1" />
            Initialize
          </button>
        )}

        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => {
            voiceEngine.unlockAudio()
            voiceEngine.setProfile(voiceState.profile === 'omega' ? 'nova' : 'omega')
          }}
          title="Switch SENTINEL Voice Profile (OMEGA / NOVA)"
        >
          {voiceState.profile === 'omega' ? 'OMEGA' : 'NOVA'}
        </button>

        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => {
            voiceEngine.unlockAudio()
            voiceEngine.setMuted(!voiceState.muted)
          }}
          aria-label={voiceState.muted ? 'Unmute Sentinel Voice' : 'Mute Sentinel Voice'}
          title={voiceState.muted ? 'Unmute Voice' : 'Mute Voice'}
        >
          <i className={`bi ${voiceState.muted ? 'bi-volume-mute-fill text-danger' : 'bi-volume-up-fill text-info'}`} />
        </button>
      </div>
    </div>
  )
}
