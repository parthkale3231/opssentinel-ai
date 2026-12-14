import { Howl, Howler } from 'howler'

const VOICE_STORAGE_KEY = 'opssentinel-sentinel-voice'

export const VOICE_PROFILES = {
  omega: {
    id: 'omega',
    label: 'OMEGA · Male',
    description: 'Deep cinematic AI command voice',
    pitch: 0.72,
    rate: 0.92,
    preferredNames: ['Daniel', 'Microsoft David', 'Google UK English Male', 'Alex', 'Arthur'],
  },
  nova: {
    id: 'nova',
    label: 'NOVA · Female',
    description: 'Calm futuristic neural AI voice',
    pitch: 1.08,
    rate: 0.96,
    preferredNames: ['Samantha', 'Microsoft Zira', 'Google UK English Female', 'Karen', 'Victoria'],
  },
}

export const VOICE_EVENTS = {
  startup: {
    file: 'startup.mp3',
    text: 'Initializing OpsSentinel protocol. Activating neural intelligence. Establishing infrastructure connections. Welcome, Commander. Your command center is ready.',
  },
  aws_connected: {
    file: 'connected.mp3',
    text: 'Cloud infrastructure connection established.',
  },
  kubernetes_connected: {
    file: 'connected.mp3',
    text: 'Kubernetes cluster synchronized.',
  },
  critical_incident: {
    file: 'critical.mp3',
    text: 'Commander, a critical infrastructure anomaly has been detected.',
  },
  ai_analysis: {
    file: 'analyzing.mp3',
    text: 'Initiating root cause analysis.',
  },
  remediation: {
    file: 'analyzing.mp3',
    text: 'Awaiting authorization for remediation.',
  },
  remediation_executing: {
    file: 'analyzing.mp3',
    text: 'Executing authorized remediation protocol.',
  },
  recovery: {
    file: 'recovery.mp3',
    text: 'Infrastructure stability restored.',
  },
  connection_failure: {
    file: 'critical.mp3',
    text: 'Warning. Infrastructure connection unavailable.',
  },
  shutdown: {
    file: 'shutdown.mp3',
    text: 'Sentinel signing off.',
  },
}

class SentinelVoiceEngine {
  constructor() {
    this.prefs = this.loadPrefs()
    this.queue = []
    this.speaking = false
    this.consentGranted = false
    this.listeners = new Set()
    this.lastEventText = 'Standby — Sentinel Voice Engine ready'
    this.availableLocalAudio = new Map()
    this.audioCtx = null
    this.currentHowl = null

    if (typeof window !== 'undefined') {
      Howler.volume(this.prefs.muted ? 0 : this.prefs.volume)
    }
  }

  loadPrefs() {
    const defaults = {
      profile: 'omega',
      volume: 0.85,
      muted: false,
      enabled: true,
    }
    try {
      const raw = localStorage.getItem(VOICE_STORAGE_KEY)
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults
    } catch {
      return defaults
    }
  }

  savePrefs() {
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(this.prefs))
    } catch {
      // Ignore storage errors
    }
  }

  subscribe(fn) {
    this.listeners.add(fn)
    fn(this.getSnapshot())
    return () => this.listeners.delete(fn)
  }

  emit() {
    const snap = this.getSnapshot()
    this.listeners.forEach((fn) => fn(snap))
  }

  getSnapshot() {
    return {
      profile: this.prefs.profile,
      volume: this.prefs.volume,
      muted: this.prefs.muted,
      enabled: this.prefs.enabled,
      speaking: this.speaking,
      consentGranted: this.consentGranted,
      lastEventText: this.lastEventText,
      queueLength: this.queue.length,
    }
  }

  unlockAudio() {
    this.consentGranted = true
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (AudioContext && !this.audioCtx) {
        this.audioCtx = new AudioContext()
      }
      if (this.audioCtx?.state === 'suspended') {
        this.audioCtx.resume()
      }
    } catch {
      // Ignore audio restriction
    }
    this.emit()
    this.processQueue()
  }

  setProfile(profile) {
    if (!VOICE_PROFILES[profile]) return
    this.prefs.profile = profile
    this.savePrefs()
    this.emit()
  }

  setVolume(volume) {
    this.prefs.volume = Math.max(0, Math.min(1, Number(volume)))
    Howler.volume(this.prefs.muted ? 0 : this.prefs.volume)
    this.savePrefs()
    this.emit()
  }

  setMuted(muted) {
    this.prefs.muted = Boolean(muted)
    Howler.volume(this.prefs.muted ? 0 : this.prefs.volume)
    if (this.prefs.muted) {
      this.stopCurrent()
    }
    this.savePrefs()
    this.emit()
  }

  setEnabled(enabled) {
    this.prefs.enabled = Boolean(enabled)
    if (!this.prefs.enabled) {
      this.clearQueue()
      this.stopCurrent()
    }
    this.savePrefs()
    this.emit()
  }

  stopCurrent() {
    if (this.currentHowl) {
      this.currentHowl.stop()
      this.currentHowl = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    this.speaking = false
    this.emit()
  }

  clearQueue() {
    this.queue = []
    this.emit()
  }

  playEffect(type = 'boot') {
    if (this.prefs.muted || !this.prefs.enabled || !this.consentGranted) return
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (AudioContext && !this.audioCtx) {
        this.audioCtx = new AudioContext()
      }
      if (!this.audioCtx) return
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume()
      }

      const ctx = this.audioCtx
      const now = ctx.currentTime
      const vol = this.prefs.volume * 0.12

      if (type === 'boot') {
        // Deep bass swell + harmonic shimmer
        const sub = ctx.createOscillator()
        const subGain = ctx.createGain()
        sub.type = 'sine'
        sub.frequency.setValueAtTime(52, now)
        sub.frequency.exponentialRampToValueAtTime(98, now + 1.4)
        subGain.gain.setValueAtTime(0.001, now)
        subGain.gain.linearRampToValueAtTime(vol * 1.4, now + 0.4)
        subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6)
        sub.connect(subGain).connect(ctx.destination)
        sub.start(now)
        sub.stop(now + 1.65)
      } else if (type === 'alert') {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(520, now)
        osc.frequency.setValueAtTime(390, now + 0.12)
        gain.gain.setValueAtTime(vol * 0.6, now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.34)
      } else {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(type === 'transition' ? 680 : 880, now)
        osc.frequency.exponentialRampToValueAtTime(1120, now + 0.16)
        gain.gain.setValueAtTime(vol * 0.5, now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.22)
      }
    } catch {
      // Ignore audio errors
    }
  }

  announceEvent(eventKey, customText = null) {
    const spec = VOICE_EVENTS[eventKey]
    if (!spec && !customText) return
    const text = customText || spec.text
    const file = spec?.file || null

    if (!this.prefs.enabled || this.prefs.muted) {
      this.lastEventText = text
      this.emit()
      return
    }

    // Deduplicate back-to-back identical lines
    if (this.queue.some((item) => item.text === text)) return

    this.queue.push({ eventKey, text, file })
    this.emit()
    this.processQueue()
  }

  async processQueue() {
    if (this.speaking || this.queue.length === 0) return
    if (!this.consentGranted || this.prefs.muted || !this.prefs.enabled) return

    const item = this.queue.shift()
    this.speaking = true
    this.lastEventText = item.text
    this.emit()

    const playedLocal = await this.tryPlayLocalFile(item.file)
    if (!playedLocal) {
      await this.speakViaWebSpeech(item.text)
    }

    this.speaking = false
    this.emit()

    if (this.queue.length > 0) {
      setTimeout(() => this.processQueue(), 220)
    }
  }

  async tryPlayLocalFile(filename) {
    if (!filename) return false
    const profile = this.prefs.profile
    const src = `/audio/voices/${profile}/${filename}`
    const cached = this.availableLocalAudio.get(src)
    if (cached === false) return false

    if (cached === undefined) {
      try {
        const res = await fetch(src, { method: 'HEAD' })
        const contentType = res.headers.get('content-type') || ''
        if (!res.ok || contentType.includes('text/html')) {
          this.availableLocalAudio.set(src, false)
          return false
        }
        this.availableLocalAudio.set(src, true)
      } catch {
        this.availableLocalAudio.set(src, false)
        return false
      }
    }

    return new Promise((resolve) => {
      const howl = new Howl({
        src: [src],
        volume: this.prefs.muted ? 0 : this.prefs.volume,
        onend: () => {
          this.currentHowl = null
          resolve(true)
        },
        onloaderror: () => {
          this.availableLocalAudio.set(src, false)
          this.currentHowl = null
          resolve(false)
        },
        onplayerror: () => {
          this.currentHowl = null
          resolve(false)
        },
      })
      this.currentHowl = howl
      howl.play()
    })
  }

  speakViaWebSpeech(text) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTimeout(resolve, Math.min(3500, Math.max(1200, text.length * 45)))
        return
      }

      try {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        const cfg = VOICE_PROFILES[this.prefs.profile] || VOICE_PROFILES.omega
        utterance.pitch = cfg.pitch
        utterance.rate = cfg.rate
        utterance.volume = this.prefs.muted ? 0 : this.prefs.volume

        const voices = window.speechSynthesis.getVoices() || []
        const chosen =
          voices.find((v) => cfg.preferredNames.some((n) => v.name.includes(n))) ||
          voices.find((v) => v.lang.startsWith('en')) ||
          voices[0]
        if (chosen) utterance.voice = chosen

        let settled = false
        const finish = () => {
          if (!settled) {
            settled = true
            resolve()
          }
        }
        utterance.onend = finish
        utterance.onerror = finish
        // Safety timeout in case speechSynthesis hangs on headless browsers
        setTimeout(finish, Math.max(4000, text.length * 95))
        window.speechSynthesis.speak(utterance)
      } catch {
        resolve()
      }
    })
  }
}

export const voiceEngine = new SentinelVoiceEngine()
