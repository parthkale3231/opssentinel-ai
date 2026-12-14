// OpsSentinel Synthesized Audio Engine (Web Audio API - zero external assets)
let audioCtx = null
let soundEnabled = false

export function isSoundEnabled() {
  return soundEnabled
}

export function setSoundEnabled(enabled) {
  soundEnabled = enabled
  if (enabled && !audioCtx) {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (AudioContext) {
        audioCtx = new AudioContext()
      }
    } catch {
      // AudioContext not supported
    }
  }
}

function playTone(freq, type, duration, gainVal = 0.04) {
  if (!soundEnabled) return
  try {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (AudioContext) audioCtx = new AudioContext()
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume()
    }
    if (!audioCtx) return

    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime)

    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration)

    osc.connect(gain)
    gain.connect(audioCtx.destination)

    osc.start()
    osc.stop(audioCtx.currentTime + duration)
  } catch {
    // Ignore audio restrictions
  }
}

export function playChirp(type = 'ping') {
  if (!soundEnabled) return
  if (type === 'ping') {
    playTone(880, 'sine', 0.08, 0.03)
  } else if (type === 'success') {
    playTone(587.33, 'sine', 0.1, 0.04)
    setTimeout(() => playTone(880, 'sine', 0.15, 0.04), 80)
  } else if (type === 'alert' || type === 'alarm') {
    playTone(440, 'triangle', 0.12, 0.05)
    setTimeout(() => playTone(349.23, 'triangle', 0.18, 0.06), 100)
  } else if (type === 'click') {
    playTone(1200, 'sine', 0.03, 0.015)
  }
}
