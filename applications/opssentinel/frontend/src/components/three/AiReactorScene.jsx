import { Component, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Sparkles } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { detectWebGLSupport, GRAPHICS_PRESETS } from '../../services/graphicsPresets.js'

const STATE_PALETTES = {
  healthy: { primary: '#00FF9D', secondary: '#00E5FF', speed: 1.0, label: 'OPTIMAL · BREATHING' },
  critical: { primary: '#FF1744', secondary: '#FFB800', speed: 2.3, label: 'CRITICAL ANOMALY PULSE' },
  analyzing: { primary: '#8B5CF6', secondary: '#00E5FF', speed: 1.9, label: 'NEURAL ROOT-CAUSE SCAN' },
  pending: { primary: '#FFB800', secondary: '#2979FF', speed: 1.3, label: 'AWAITING AUTHORIZATION' },
  recovered: { primary: '#00FF9D', secondary: '#2979FF', speed: 1.6, label: 'STABILITY RESTORED' },
  offline: { primary: '#64748b', secondary: '#334155', speed: 0.25, label: 'CLUSTER OFFLINE' },
}

let sharedReactorGlowTexture = null
function getReactorGlowTexture() {
  if (typeof document === 'undefined') return null
  if (sharedReactorGlowTexture) return sharedReactorGlowTexture
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.35, 'rgba(0, 229, 255, 0.85)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  sharedReactorGlowTexture = new THREE.CanvasTexture(canvas)
  sharedReactorGlowTexture.needsUpdate = true
  return sharedReactorGlowTexture
}

class ReactorErrorBoundary extends Component {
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

function ReactorAssembly({ palette, detail, particleCount }) {
  const shroudRef = useRef()
  const outerRingRef = useRef()
  const midRingRef = useRef()
  const innerRingRef = useRef()
  const pulseRingRef = useRef()
  const coreRef = useRef()
  const pointsRef = useRef()

  const glowTexture = useMemo(() => getReactorGlowTexture(), [])

  const shroudSegments = useMemo(
    () =>
      Array.from({ length: 12 }, (_, idx) => {
        const angle = (idx / 12) * Math.PI * 2
        return {
          key: idx,
          position: [Math.cos(angle) * 2.02, Math.sin(angle) * 2.02, 0],
          rotation: [0, 0, angle],
        }
      }),
    [],
  )

  const particlePositions = useMemo(() => {
    const count = Math.max(80, Math.min(particleCount, 6000))
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const r = 1.65 + ((i * 73) % 100) * 0.015
      const theta = (i * 2.399963) % (Math.PI * 2)
      const phi = Math.acos(1 - (2 * ((i + 0.5) / count)))
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
      positions[i * 3 + 2] = r * Math.cos(phi)
    }
    return positions
  }, [particleCount])

  useEffect(() => {
    const pointsNode = pointsRef.current
    return () => {
      if (pointsNode?.geometry) {
        pointsNode.geometry.dispose()
      }
    }
  }, [particlePositions])

  useFrame((state, delta) => {
    if (document.hidden) return
    const spd = palette.speed
    const t = state.clock.elapsedTime
    if (shroudRef.current) {
      shroudRef.current.rotation.z -= delta * 0.14 * spd
      shroudRef.current.rotation.y = Math.sin(t * 0.35) * 0.18
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * 0.35 * spd
      outerRingRef.current.rotation.x = Math.sin(t * 0.4) * 0.28
    }
    if (midRingRef.current) {
      midRingRef.current.rotation.y += delta * 0.55 * spd
      midRingRef.current.rotation.x += delta * 0.22 * spd
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= delta * 0.85 * spd
      innerRingRef.current.rotation.y -= delta * 0.3 * spd
    }
    if (pulseRingRef.current) {
      const wave = (t * 0.45 * spd) % 1
      const scale = 0.85 + wave * 1.15
      pulseRingRef.current.scale.setScalar(scale)
      if (pulseRingRef.current.material) {
        pulseRingRef.current.material.opacity = Math.max(0.05, (1 - wave) * 0.55)
      }
    }
    if (coreRef.current) {
      const pulse = 1 + Math.sin(t * 2.4 * spd) * 0.06
      coreRef.current.scale.setScalar(pulse)
      coreRef.current.rotation.y += delta * 0.45
    }
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.12 * spd
    }
  })

  return (
    <group>
      {/* 12-Segment Machined Titanium Outer Turbine Shroud */}
      <group ref={shroudRef}>
        {shroudSegments.map((seg) => (
          <mesh key={seg.key} position={seg.position} rotation={seg.rotation}>
            <boxGeometry args={[0.16, 0.42, 0.1]} />
            <meshStandardMaterial
              color="#0f172a"
              metalness={0.94}
              roughness={0.18}
              emissive={palette.secondary}
              emissiveIntensity={seg.key % 3 === 0 ? 0.55 : 0.14}
            />
          </mesh>
        ))}
      </group>

      {/* State-Reactive Expanding Energy Pulse Halo */}
      <mesh ref={pulseRingRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -1.72, 0]}>
        <ringGeometry args={[1.18, 1.24, 64]} />
        <meshBasicMaterial
          color={palette.primary}
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Holographic Spatial Reference Grid */}
      <gridHelper args={[10, 24, palette.secondary, '#0b192e']} position={[0, -1.95, 0]} />

      {/* Metallic Outer Mechanical Gimbal */}
      <mesh ref={outerRingRef}>
        <torusGeometry args={[1.65, 0.045, 20, detail === 'detailed' ? 96 : 48]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.92}
          roughness={0.22}
          emissive={palette.secondary}
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Secondary Orbital Energy Ring */}
      <mesh ref={midRingRef} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[1.32, 0.032, 16, detail === 'detailed' ? 72 : 36]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.88}
          roughness={0.25}
          emissive={palette.primary}
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* Inner Neural Ring */}
      <mesh ref={innerRingRef} rotation={[0, Math.PI / 4, Math.PI / 5]}>
        <torusGeometry args={[1.0, 0.025, 16, 48]} />
        <meshStandardMaterial
          color={palette.secondary}
          metalness={0.75}
          roughness={0.2}
          emissive={palette.secondary}
          emissiveIntensity={1.1}
        />
      </mesh>

      {/* Emissive Neural Core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[0.58, detail === 'detailed' ? 2 : 1]} />
        <meshStandardMaterial
          color={palette.primary}
          emissive={palette.primary}
          emissiveIntensity={1.45}
          metalness={0.35}
          roughness={0.18}
          wireframe={detail === 'detailed'}
        />
      </mesh>

      {/* Inner Core Sphere */}
      <mesh>
        <sphereGeometry args={[0.4, 24, 24]} />
        <meshStandardMaterial
          color={palette.secondary}
          emissive={palette.primary}
          emissiveIntensity={1.8}
          roughness={0.1}
        />
      </mesh>

      {/* GPU Particle Cloud */}
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particlePositions.length / 3}
            array={particlePositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          map={glowTexture}
          color={palette.secondary}
          size={0.072}
          transparent
          opacity={0.78}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {detail === 'detailed' && (
        <Sparkles count={45} scale={3.6} size={2.2} speed={0.45 * palette.speed} color={palette.primary} />
      )}
    </group>
  )
}

function Reactor2DFallback({ palette, healthScore }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center h-100 p-4 text-center">
      <svg width="180" height="180" viewBox="0 0 180 180" aria-label="2D AI Reactor Fallback">
        <circle cx="90" cy="90" r="76" fill="none" stroke={palette.secondary} strokeWidth="2" strokeDasharray="8 6" opacity="0.6" />
        <circle cx="90" cy="90" r="56" fill="none" stroke={palette.primary} strokeWidth="3" opacity="0.85" />
        <circle cx="90" cy="90" r="32" fill={palette.primary} fillOpacity="0.22" stroke={palette.primary} strokeWidth="2" />
        <text x="90" y="94" textAnchor="middle" fill="#ecf6ff" fontSize="20" fontWeight="700" fontFamily="monospace">
          {healthScore}%
        </text>
      </svg>
      <div className="font-mono small text-info mt-2">2D REACTOR MODE · {palette.label}</div>
    </div>
  )
}

export default function AiReactorScene({
  systemState = 'healthy',
  healthScore = 100,
  graphicsPreset = 'high',
  cpuPercent = null,
  memoryPercent = null,
  openIncidents = 0,
}) {
  const [webglSupported] = useState(() => detectWebGLSupport())
  const preset = GRAPHICS_PRESETS[graphicsPreset] || GRAPHICS_PRESETS.high
  const palette = STATE_PALETTES[systemState] || STATE_PALETTES.healthy
  const use3D = webglSupported && preset.reactorDetail !== '2d'

  return (
    <div className="omega-3d-viewport reactor-stage">
      <div className="omega-stage-hud-top">
        <span className="omega-hud-chip">
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: palette.primary,
              boxShadow: `0 0 10px ${palette.primary}`,
            }}
          />
          AI REACTOR · {palette.label}
        </span>
        <span className="omega-hud-chip">
          PRESET: {preset.label.toUpperCase()} {use3D ? '· WebGL' : '· 2D FALLBACK'}
        </span>
      </div>

      {use3D ? (
        <ReactorErrorBoundary fallback={<Reactor2DFallback healthScore={healthScore} palette={palette} />}>
          <Canvas camera={{ position: [0, 0.45, 5.1], fov: 44 }} dpr={preset.dpr}>
            <color attach="background" args={['#02040a']} />
            <fog attach="fog" args={['#02040a', 6, 15]} />
            <ambientLight intensity={0.4} />
            <hemisphereLight args={[palette.secondary, '#0b1022', 0.8]} />
            <directionalLight position={[4, 6, 4]} intensity={1.5} color="#ffffff" />
            <directionalLight position={[-4, -2, 3]} intensity={0.95} color={palette.primary} />
            <pointLight position={[3, 4, 3]} intensity={2.4} color={palette.secondary} />
            <pointLight position={[-3, -2, 2]} intensity={1.8} color={palette.primary} />
            <ReactorAssembly
              detail={preset.reactorDetail}
              palette={palette}
              particleCount={preset.particles}
            />
            <OrbitControls enablePan={false} enableZoom minDistance={2.8} maxDistance={7.5} autoRotate autoRotateSpeed={0.6} />
            {preset.bloom && (
              <EffectComposer>
                <Bloom intensity={preset.bloomIntensity} luminanceThreshold={0.25} mipmapBlur />
              </EffectComposer>
            )}
          </Canvas>
        </ReactorErrorBoundary>
      ) : (
        <Reactor2DFallback healthScore={healthScore} palette={palette} />
      )}

      <div className="omega-stage-hud-bottom">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="omega-hud-chip">HEALTH: {healthScore}%</span>
          <span className="omega-hud-chip">CPU: {cpuPercent !== null ? `${cpuPercent}%` : 'N/A'}</span>
          <span className="omega-hud-chip">MEM: {memoryPercent !== null ? `${memoryPercent}%` : 'N/A'}</span>
        </div>
        <span className="omega-hud-chip">
          ACTIVE ANOMALIES: {openIncidents}
        </span>
      </div>
    </div>
  )
}
