import { Component, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import gsap from 'gsap'
import { detectWebGLSupport, GRAPHICS_PRESETS } from '../../services/graphicsPresets.js'
import { voiceEngine } from '../../services/voiceEngine.js'

const STAGES = [
  { id: 1, range: '00–02s', label: 'ENERGY INITIALIZATION', detail: 'Converging quantum particle vortex & igniting core' },
  { id: 2, range: '02–05s', label: 'AI CORE ACTIVATION', detail: 'Assembling PBR titanium gimbals & neural lattice' },
  { id: 3, range: '05–08s', label: 'INFRASTRUCTURE DIAGNOSTICS', detail: 'Handshaking FastAPI, Kubernetes API & Prometheus' },
  { id: 4, range: '08–11s', label: 'COMMAND CENTER ACTIVATION', detail: 'Engaging reactor fly-through & holographic HUD' },
]

let sharedGlowTexture = null
function getGlowTexture() {
  if (typeof document === 'undefined') return null
  if (sharedGlowTexture) return sharedGlowTexture
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.28, 'rgba(0, 229, 255, 0.88)')
  grad.addColorStop(0.65, 'rgba(41, 121, 255, 0.3)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  sharedGlowTexture = new THREE.CanvasTexture(canvas)
  sharedGlowTexture.needsUpdate = true
  return sharedGlowTexture
}

class WebGLStageBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback || null
    }
    return this.props.children
  }
}

function BootWebGLCore({ timelineStateRef, particleCount }) {
  const camRef = useRef()
  const coreGroupRef = useRef()
  const outerRingRef = useRef()
  const midRingRef = useRef()
  const innerRingRef = useRef()
  const shroudRef = useRef()
  const coreMeshRef = useRef()
  const shockwaveRef = useRef()
  const vortexRef = useRef()

  const { initialPos, targetPos, colors } = useMemo(() => {
    const count = Math.max(400, Math.min(particleCount, 2600))
    const init = new Float32Array(count * 3)
    const targ = new Float32Array(count * 3)
    const cols = new Float32Array(count * 3)
    const c1 = new THREE.Color('#00E5FF')
    const c2 = new THREE.Color('#2979FF')
    const c3 = new THREE.Color('#8B5CF6')

    for (let i = 0; i < count; i++) {
      // Wide swirling cloud -> tight orbital shell
      const angle = (i * 2.399963) % (Math.PI * 2)
      const spreadR = 4.8 + ((i * 37) % 100) * 0.055
      const spreadZ = (((i * 53) % 100) - 50) * 0.14
      init[i * 3] = Math.cos(angle) * spreadR
      init[i * 3 + 1] = Math.sin(angle) * spreadR * 0.65 + (((i * 19) % 40) - 20) * 0.08
      init[i * 3 + 2] = spreadZ

      const orbR = 1.55 + ((i * 29) % 100) * 0.011
      const phi = Math.acos(1 - (2 * ((i + 0.5) / count)))
      targ[i * 3] = orbR * Math.sin(phi) * Math.cos(angle)
      targ[i * 3 + 1] = orbR * Math.sin(phi) * Math.sin(angle)
      targ[i * 3 + 2] = orbR * Math.cos(phi)

      const mixCol = i % 5 === 0 ? c3 : i % 2 === 0 ? c1 : c2
      cols[i * 3] = mixCol.r
      cols[i * 3 + 1] = mixCol.g
      cols[i * 3 + 2] = mixCol.b
    }
    return { initialPos: init, targetPos: targ, colors: cols }
  }, [particleCount])

  const livePositions = useMemo(() => new Float32Array(initialPos), [initialPos])

  const shroudAngles = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => (idx / 12) * Math.PI * 2),
    [],
  )

  const glowTexture = useMemo(() => getGlowTexture(), [])

  useFrame((state, delta) => {
    const s = timelineStateRef.current
    const t = state.clock.elapsedTime

    // Camera fly-through driven smoothly by GSAP timeline state
    if (camRef.current) {
      camRef.current.position.set(
        Math.sin(t * 0.6) * 0.08 * (1 - s.flyProgress),
        Math.cos(t * 0.45) * 0.06 * (1 - s.flyProgress),
        s.cameraZ,
      )
      if (Math.abs(camRef.current.fov - s.cameraFov) > 0.05) {
        camRef.current.fov = s.cameraFov
        camRef.current.updateProjectionMatrix()
      }
    }

    if (coreGroupRef.current) {
      coreGroupRef.current.scale.setScalar(s.coreScale)
    }
    if (coreMeshRef.current) {
      coreMeshRef.current.rotation.y += delta * 0.9
      coreMeshRef.current.rotation.x += delta * 0.35
      const pulse = 1 + Math.sin(t * 4.5) * 0.06
      coreMeshRef.current.scale.setScalar(pulse)
    }
    if (outerRingRef.current) {
      outerRingRef.current.scale.setScalar(s.ringScale)
      outerRingRef.current.rotation.z += delta * 0.55
      outerRingRef.current.rotation.x = 0.35 + Math.sin(t * 0.7) * 0.25
    }
    if (midRingRef.current) {
      midRingRef.current.scale.setScalar(s.ringScale)
      midRingRef.current.rotation.y -= delta * 0.95
      midRingRef.current.rotation.x += delta * 0.42
    }
    if (innerRingRef.current) {
      innerRingRef.current.scale.setScalar(s.ringScale)
      innerRingRef.current.rotation.z += delta * 1.45
      innerRingRef.current.rotation.y += delta * 0.65
    }
    if (shroudRef.current) {
      shroudRef.current.scale.setScalar(s.ringScale)
      shroudRef.current.rotation.z -= delta * 0.25
    }
    if (shockwaveRef.current) {
      shockwaveRef.current.scale.setScalar(0.4 + s.shockwave * 4.8)
      shockwaveRef.current.material.opacity = Math.max(0, 0.75 * (1 - s.shockwave))
    }

    // Converge vortex particles -> orbit -> warp streak on fly-through
    if (vortexRef.current) {
      const attr = vortexRef.current.geometry.attributes.position
      const arr = attr.array
      const conv = s.converge
      const warp = s.flyProgress
      const count = arr.length / 3
      const rot = t * 0.45

      for (let i = 0; i < count; i++) {
        const ix = i * 3
        const bx = initialPos[ix] + (targetPos[ix] - initialPos[ix]) * conv
        const by = initialPos[ix + 1] + (targetPos[ix + 1] - initialPos[ix + 1]) * conv
        const bz = initialPos[ix + 2] + (targetPos[ix + 2] - initialPos[ix + 2]) * conv

        const cosR = Math.cos(rot)
        const sinR = Math.sin(rot)
        arr[ix] = bx * cosR - bz * sinR
        arr[ix + 1] = by
        arr[ix + 2] = bx * sinR + bz * cosR + warp * 5.5
      }
      attr.needsUpdate = true
    }
  })

  return (
    <group>
      <PerspectiveCamera makeDefault ref={camRef} position={[0, 0, 7.4]} fov={46} />
      {/* Vortex GPU Particle System */}
      <points ref={vortexRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={livePositions.length / 3}
            array={livePositions}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-color"
            count={colors.length / 3}
            array={colors}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          map={glowTexture}
          vertexColors
          size={0.11}
          transparent
          opacity={0.92}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Holographic Spatial Floor Grid */}
      <gridHelper args={[18, 36, '#00E5FF', '#0a1930']} position={[0, -2.5, 0]} />

      {/* Expanding Energy Shockwave Ring */}
      <mesh ref={shockwaveRef}>
        <ringGeometry args={[0.85, 0.96, 64]} />
        <meshBasicMaterial
          color="#00E5FF"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Central 3D Mechanical AI Reactor Assembly */}
      <group ref={coreGroupRef}>
        {/* Outer Segmented Titanium Shroud */}
        <group ref={shroudRef}>
          {shroudAngles.map((ang, i) => (
            <mesh
              key={i}
              position={[Math.cos(ang) * 2.05, Math.sin(ang) * 2.05, 0]}
              rotation={[0, 0, ang]}
            >
              <boxGeometry args={[0.16, 0.34, 0.14]} />
              <meshStandardMaterial
                color="#1e293b"
                metalness={0.95}
                roughness={0.18}
                emissive="#00E5FF"
                emissiveIntensity={i % 2 === 0 ? 0.55 : 0.2}
              />
            </mesh>
          ))}
        </group>

        {/* PBR Metallic Gimbal Rings */}
        <mesh ref={outerRingRef}>
          <torusGeometry args={[1.72, 0.048, 24, 96]} />
          <meshStandardMaterial
            color="#334155"
            metalness={0.94}
            roughness={0.16}
            emissive="#2979FF"
            emissiveIntensity={0.65}
          />
        </mesh>

        <mesh ref={midRingRef} rotation={[Math.PI / 3, 0, 0]}>
          <torusGeometry args={[1.38, 0.036, 20, 80]} />
          <meshStandardMaterial
            color="#475569"
            metalness={0.9}
            roughness={0.18}
            emissive="#00E5FF"
            emissiveIntensity={0.95}
          />
        </mesh>

        <mesh ref={innerRingRef} rotation={[0, Math.PI / 4, Math.PI / 5]}>
          <torusGeometry args={[1.05, 0.026, 16, 64]} />
          <meshStandardMaterial
            color="#8B5CF6"
            metalness={0.82}
            roughness={0.15}
            emissive="#8B5CF6"
            emissiveIntensity={1.25}
          />
        </mesh>

        {/* Geodesic Neural Lattice + Inner Plasma Core */}
        <mesh ref={coreMeshRef}>
          <icosahedronGeometry args={[0.56, 2]} />
          <meshStandardMaterial
            color="#00E5FF"
            emissive="#00E5FF"
            emissiveIntensity={1.7}
            wireframe
          />
        </mesh>

        <mesh>
          <sphereGeometry args={[0.36, 32, 32]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#00E5FF"
            emissiveIntensity={2.4}
            roughness={0.05}
          />
        </mesh>
      </group>
    </group>
  )
}

export default function BootSequence({
  onComplete,
  diagnostics = {},
  silentStartup = false,
  reducedMotion = false,
  graphicsPreset = 'high',
}) {
  const containerRef = useRef(null)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const timelineStateRef = useRef({
    converge: 0.22,
    coreScale: 0.52,
    ringScale: 0.44,
    shockwave: 0,
    cameraZ: 6.4,
    cameraFov: 46,
    flyProgress: 0,
  })

  const [started, setStarted] = useState(false)
  const [stageIndex, setStageIndex] = useState(0)
  const [elapsedSec, setElapsedSec] = useState('0.0')
  const [audioUnlocked, setAudioUnlocked] = useState(() => voiceEngine.getSnapshot().consentGranted)
  const [silent, setSilent] = useState(silentStartup)

  const webglOk = detectWebGLSupport()
  const preset = GRAPHICS_PRESETS[graphicsPreset] || GRAPHICS_PRESETS.high
  const use3D = webglOk && !reducedMotion && preset.reactorDetail !== '2d'

  useEffect(() => {
    if (!started) return undefined

    if (reducedMotion) {
      const timer = setTimeout(() => onCompleteRef.current?.(), 600)
      return () => clearTimeout(timer)
    }

    const startTs = performance.now()
    const ticker = setInterval(() => {
      setElapsedSec(((performance.now() - startTs) / 1000).toFixed(1))
    }, 100)

    const s = timelineStateRef.current
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          clearInterval(ticker)
          onCompleteRef.current?.()
        },
      })

      // 00-02s: Energy initialization — particles converge & core ignites
      tl.call(() => setStageIndex(0), null, 0)
      tl.to(s, { converge: 1, coreScale: 1, cameraZ: 5.4, duration: 2.1, ease: 'power3.out' }, 0)
      tl.to(s, { shockwave: 1, duration: 1.4, ease: 'power2.out' }, 1.2)

      // 02-05s: AI Core Activation — PBR mechanical rings snap into orbit
      tl.call(() => setStageIndex(1), null, 2.0)
      tl.to(s, { ringScale: 1, cameraZ: 4.5, duration: 1.6, ease: 'back.out(1.6)' }, 2.1)

      // 05-08s: Infrastructure Diagnostics
      tl.call(() => setStageIndex(2), null, 5.0)
      tl.to(s, { cameraZ: 4.0, duration: 2.8, ease: 'sine.inOut' }, 5.0)

      // 08-10.8s: Command Center Activation — fly straight through the AI reactor
      tl.call(() => setStageIndex(3), null, 8.0)
      tl.set(s, { shockwave: 0 }, 8.0)
      tl.to(s, { shockwave: 1, duration: 1.5, ease: 'power2.out' }, 8.0)
      tl.to(
        s,
        {
          cameraZ: 0.15,
          cameraFov: 76,
          flyProgress: 1,
          duration: 2.2,
          ease: 'power3.in',
        },
        8.2,
      )
      tl.to(
        containerRef.current,
        { opacity: 0, duration: 0.7, ease: 'power2.in' },
        10.0,
      )
    }, containerRef)

    return () => {
      clearInterval(ticker)
      ctx.revert()
    }
  }, [started, reducedMotion])

  const handleInitializeWithVoice = () => {
    setSilent(false)
    setAudioUnlocked(true)
    voiceEngine.unlockAudio()
    voiceEngine.setMuted(false)
    voiceEngine.playEffect('boot')
    voiceEngine.announceEvent('startup')
    setStarted(true)
  }

  const handleStartSilently = () => {
    setSilent(true)
    voiceEngine.setMuted(true)
    setStarted(true)
  }

  const handleEnableVoiceMidBoot = () => {
    setSilent(false)
    setAudioUnlocked(true)
    voiceEngine.unlockAudio()
    voiceEngine.setMuted(false)
    voiceEngine.playEffect('boot')
    voiceEngine.announceEvent('startup')
  }

  const handleToggleSilent = () => {
    const next = !silent
    setSilent(next)
    voiceEngine.setMuted(next)
  }

  const activeStage = STAGES[stageIndex] || STAGES[0]

  return (
    <div ref={containerRef} className="omega-boot-overlay" role="dialog" aria-label="Project OMEGA Startup Sequence">
      {/* Full-Screen 3D WebGL Reactor & Particle Vortex */}
      {use3D && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
          <WebGLStageBoundary fallback={<div className="omega-boot-grid-bg" />}>
            <Canvas camera={{ position: [0, 0, 6.4], fov: 46 }} dpr={preset.dpr}>
              <color attach="background" args={['#02040a']} />
              <fog attach="fog" args={['#02040a', 7, 18]} />
              <ambientLight intensity={0.45} />
              <hemisphereLight args={['#00E5FF', '#0b1022', 0.85]} />
              <directionalLight position={[4, 6, 4]} intensity={1.6} color="#ffffff" />
              <directionalLight position={[-5, -3, 2]} intensity={1.1} color="#8B5CF6" />
              <pointLight position={[4, 4, 4]} intensity={2.6} color="#00E5FF" />
              <pointLight position={[-4, -3, 3]} intensity={1.8} color="#2979FF" />
              <BootWebGLCore particleCount={Math.min(preset.particles, 2400)} timelineStateRef={timelineStateRef} />
              {preset.bloom && (
                <EffectComposer>
                  <Bloom intensity={Math.max(0.75, preset.bloomIntensity)} luminanceThreshold={0.2} mipmapBlur />
                </EffectComposer>
              )}
            </Canvas>
          </WebGLStageBoundary>
        </div>
      )}

      {/* Persistent Subtle Holographic Atmospheric Grid */}
      <div className="omega-boot-grid-bg" style={{ opacity: use3D ? 0.35 : 1, zIndex: 1 }} />

      {/* Top HUD Bar */}
      <div
        className="d-flex justify-content-between align-items-center w-100 position-absolute top-0 start-0 px-4 py-3"
        style={{ zIndex: 5 }}
      >
        <div className="d-flex align-items-center gap-3 font-mono small">
          <span className="omega-hud-chip">
            <span className={`spinner-grow spinner-grow-sm ${started ? 'text-info' : 'text-warning'} me-1`} style={{ width: 8, height: 8 }} />
            {started ? 'OMEGA // KERNEL BOOT' : 'OMEGA // STANDBY GATE'}
          </span>
          {started && (
            <span className="text-info d-none d-sm-inline">T+{elapsedSec}s / 10.7s</span>
          )}
        </div>

        <div className="d-flex align-items-center gap-2">
          {started && !audioUnlocked && !silent && (
            <button type="button" className="btn btn-sm btn-info fw-semibold font-mono" onClick={handleEnableVoiceMidBoot}>
              <i className="bi bi-soundwave me-1" />
              Unmute Sentinel Voice
            </button>
          )}
          {started && (
            <button type="button" className="btn btn-sm btn-outline-light font-mono" onClick={handleToggleSilent}>
              <i className={`bi ${silent ? 'bi-volume-mute' : 'bi-volume-up'} me-1`} />
              {silent ? 'Silent' : 'Audio Ready'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-info font-mono"
            onClick={() => {
              voiceEngine.playEffect('transition')
              onCompleteRef.current?.()
            }}
          >
            Skip <i className="bi bi-fast-forward-fill ms-1" />
          </button>
        </div>
      </div>

      {/* Center Spacer or Pre-Boot Initialize Trigger */}
      <div className="flex-grow-1 d-flex align-items-center justify-content-center position-relative" style={{ zIndex: 5 }}>
        {!started && (
          <div className="text-center px-3">
            <div className="font-mono text-info small mb-2" style={{ letterSpacing: '0.28em' }}>
              SENTINEL VOICE &amp; 3D KERNEL READY
            </div>
            <button
              type="button"
              className="btn btn-lg btn-info fw-bold font-mono omega-boot-standby-cta px-4 py-3"
              onClick={handleInitializeWithVoice}
            >
              <i className="bi bi-power me-2" />
              INITIALIZE SENTINEL PROTOCOL
            </button>
            <div className="d-flex justify-content-center gap-3 mt-3">
              <button
                type="button"
                className="btn btn-sm btn-outline-light font-mono"
                onClick={handleStartSilently}
              >
                <i className="bi bi-volume-mute me-1" />
                Start Silently
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary font-mono"
                onClick={() => onCompleteRef.current?.()}
              >
                Enter Dashboard Directly
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Holographic HUD Title & Live Diagnostics */}
      <div className="position-relative w-100 d-flex flex-column align-items-center pb-4" style={{ zIndex: 4 }}>
        <div className="text-center mb-3">
          <div className="font-mono text-info small mb-1" style={{ letterSpacing: '0.26em' }}>
            PROJECT OMEGA · AUTONOMOUS INFRASTRUCTURE OS
          </div>
          <h1 className="h2 fw-bold text-white mb-1" style={{ textShadow: '0 0 24px rgba(0, 229, 255, 0.45)' }}>
            OpsSentinel AI
          </h1>
          <div className="font-mono small text-info">
            {started ? (
              <>
                [{activeStage.range}] {activeStage.label} — <span className="text-light opacity-75">{activeStage.detail}</span>
              </>
            ) : (
              <span className="text-light opacity-75">Click Initialize above to engage 3D AI Core &amp; SENTINEL voice briefing</span>
            )}
          </div>
        </div>

        <div className="omega-boot-diagnostics" style={{ width: 'min(640px, 94vw)' }}>
          <div className="d-flex justify-content-between align-items-center mb-2 text-info">
            <span>SYSTEM INITIALIZATION TELEMETRY</span>
            <span>{started ? `STAGE ${stageIndex + 1} / ${STAGES.length}` : 'AWAITING INITIALIZATION'}</span>
          </div>

          <div className="progress mb-3" style={{ height: '5px', background: 'rgba(255,255,255,0.08)' }}>
            <div
              className="progress-bar progress-bar-striped progress-bar-animated bg-info"
              style={{
                width: `${started ? ((stageIndex + 1) / STAGES.length) * 100 : 12}%`,
                transition: 'width 0.5s ease',
              }}
            />
          </div>

          <div className="row g-2">
            <div className="col-12 col-sm-6 d-flex justify-content-between gap-2">
              <span className="text-secondary text-nowrap">FastAPI Control API:</span>
              <span className={`fw-semibold text-nowrap ${diagnostics.apiOk ? 'text-success' : 'text-warning'}`}>
                {diagnostics.apiOk ? 'ONLINE' : 'PROBING...'}
              </span>
            </div>
            <div className="col-12 col-sm-6 d-flex justify-content-between gap-2">
              <span className="text-secondary text-nowrap">Kubernetes Cluster:</span>
              <span className={`fw-semibold text-nowrap ${diagnostics.k8sOk ? 'text-success' : 'text-warning'}`}>
                {diagnostics.k8sOk ? 'SYNCHRONIZED' : 'PROBING...'}
              </span>
            </div>
            <div className="col-12 col-sm-6 d-flex justify-content-between gap-2">
              <span className="text-secondary text-nowrap">Prometheus Metrics:</span>
              <span className={`fw-semibold text-nowrap ${diagnostics.promOk ? 'text-success' : 'text-warning'}`}>
                {diagnostics.promOk ? 'STREAMING' : 'STANDBY'}
              </span>
            </div>
            <div className="col-12 col-sm-6 d-flex justify-content-between gap-2">
              <span className="text-secondary text-nowrap">Policy Safeguards:</span>
              <span className={`fw-semibold text-nowrap ${diagnostics.killSwitchActive ? 'text-danger' : 'text-info'}`}>
                {diagnostics.killSwitchActive ? 'KILL-SWITCH ON' : 'ARMED'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
