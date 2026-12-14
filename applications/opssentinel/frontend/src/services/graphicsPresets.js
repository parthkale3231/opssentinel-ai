// Hardware-aware graphics & accessibility presets for Project OMEGA

export const GRAPHICS_PRESETS = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    particles: 6000,
    twinParticles: 1600,
    reflections: true,
    bloom: true,
    bloomIntensity: 0.9,
    shadows: true,
    reactorDetail: 'detailed',
    dpr: [1, 2],
    startupMode: 'full',
  },
  high: {
    id: 'high',
    label: 'High',
    particles: 2000,
    twinParticles: 650,
    reflections: true,
    bloom: true,
    bloomIntensity: 0.55,
    shadows: false,
    reactorDetail: 'detailed',
    dpr: [1, 1.5],
    startupMode: 'simplified',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    particles: 750,
    twinParticles: 250,
    reflections: false,
    bloom: false,
    bloomIntensity: 0,
    shadows: false,
    reactorDetail: 'simplified',
    dpr: [1, 1.25],
    startupMode: 'simplified',
  },
  low: {
    id: 'low',
    label: 'Low (2D)',
    particles: 200,
    twinParticles: 80,
    reflections: false,
    bloom: false,
    bloomIntensity: 0,
    shadows: false,
    reactorDetail: '2d',
    dpr: [1, 1],
    startupMode: 'minimal',
  },
}

export function detectWebGLSupport() {
  if (typeof window === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    )
  } catch {
    return false
  }
}

export function detectRecommendedPreset() {
  if (typeof window === 'undefined') return 'high'
  if (!detectWebGLSupport()) return 'low'
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduced) return 'low'
  const cores = navigator.hardwareConcurrency || 4
  const memory = navigator.deviceMemory || 8
  if (cores >= 12 && memory >= 8) return 'high'
  if (cores >= 6) return 'medium'
  return 'low'
}

const STORAGE_KEY = 'opssentinel-omega-settings'

export function loadOmegaSettings() {
  const defaults = {
    graphicsPreset: detectRecommendedPreset(),
    reducedMotion:
      typeof window !== 'undefined'
        ? Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
        : false,
    silentStartup: false,
    skipBoot: false,
    fullscreenMode: false,
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    return { ...defaults, ...JSON.parse(raw) }
  } catch {
    return defaults
  }
}

export function saveOmegaSettings(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors
  }
}
