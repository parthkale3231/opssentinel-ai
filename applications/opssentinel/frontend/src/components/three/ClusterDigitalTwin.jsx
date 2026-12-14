import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, Line, OrbitControls } from '@react-three/drei'
import { detectWebGLSupport, GRAPHICS_PRESETS } from '../../services/graphicsPresets.js'

function TrafficPacket({ start, end, color, speed = 1, offset = 0 }) {
  const ref = useRef()
  useFrame((state) => {
    if (!ref.current || document.hidden) return
    const t = ((state.clock.elapsedTime * 0.45 * speed) + offset) % 1
    ref.current.position.set(
      start[0] + (end[0] - start[0]) * t,
      start[1] + (end[1] - start[1]) * t + Math.sin(t * Math.PI) * 0.35,
      start[2] + (end[2] - start[2]) * t,
    )
  })
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.045, 10, 10]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.0} />
    </mesh>
  )
}

function PodNodeMesh({ pod, position, hasIncident, isSelected, onSelect }) {
  const meshRef = useRef()
  const isFailed = pod.phase === 'Failed' || hasIncident
  const isPending = pod.phase === 'Pending' || (pod.restarts && pod.restarts > 20)
  const color = isFailed ? '#FF1744' : isPending ? '#FFB800' : '#00FF9D'

  useFrame((state) => {
    if (!meshRef.current || document.hidden) return
    if (isFailed) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.14
      meshRef.current.scale.setScalar(s)
    } else {
      meshRef.current.rotation.y += 0.008
    }
  })

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation()
          onSelect(pod)
        }}
      >
        <boxGeometry args={[0.28, 0.28, 0.28]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isSelected ? 2.0 : isFailed ? 1.5 : 0.75}
          metalness={0.45}
          roughness={0.22}
        />
      </mesh>
      {isSelected && (
        <Html distanceFactor={8} position={[0, 0.38, 0]} center>
          <div className="omega-hud-chip" style={{ whiteSpace: 'nowrap' }}>
            {pod.namespace}/{pod.name} ({pod.phase})
          </div>
        </Html>
      )}
    </group>
  )
}

function TwinScene({ pods, incidents, selectedPodName, onSelectPod }) {
  const incidentPodSet = useMemo(() => {
    const s = new Set()
    for (const inc of incidents) {
      if (inc.status !== 'resolved' && inc.resource_name) {
        s.add(inc.resource_name)
      }
    }
    return s
  }, [incidents])

  const layout = useMemo(() => {
    const displayed = pods.slice(0, 28)
    const count = Math.max(1, displayed.length)
    return displayed.map((pod, idx) => {
      const ring = idx < 10 ? 1.7 : 2.95
      const idxInRing = idx < 10 ? idx : idx - 10
      const countInRing = idx < 10 ? Math.min(10, count) : Math.max(1, count - 10)
      const angle = (idxInRing / countInRing) * Math.PI * 2
      const pos = [Math.cos(angle) * ring, 0.25, Math.sin(angle) * ring]
      return { pod, pos, hasIncident: incidentPodSet.has(pod.name) }
    })
  }, [pods, incidentPodSet])

  const hubPos = [0, 0.65, 0]

  return (
    <group>
      {/* Holographic Floor Grid */}
      <gridHelper args={[10, 24, '#00E5FF', '#0e2444']} position={[0, -0.2, 0]} />

      {/* Kubernetes Control Plane Hub */}
      <mesh position={hubPos}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial
          color="#00E5FF"
          emissive="#2979FF"
          emissiveIntensity={1.3}
          metalness={0.8}
          roughness={0.18}
        />
      </mesh>

      {/* Pods & Traffic Beams */}
      {layout.map(({ pod, pos, hasIncident }, idx) => {
        const lineColor = hasIncident ? '#FF1744' : pod.phase === 'Pending' ? '#FFB800' : '#00E5FF'
        return (
          <group key={`${pod.namespace}-${pod.name}`}>
            <Line points={[hubPos, pos]} color={lineColor} transparent opacity={0.35} lineWidth={1} />
            {idx % 2 === 0 && (
              <TrafficPacket start={hubPos} end={pos} color={lineColor} offset={(idx * 0.17) % 1} />
            )}
            <PodNodeMesh
              hasIncident={hasIncident}
              isSelected={selectedPodName === pod.name}
              onSelect={onSelectPod}
              pod={pod}
              position={pos}
            />
          </group>
        )
      })}
    </group>
  )
}

export default function ClusterDigitalTwin({
  pods = [],
  nodes = [],
  incidents = [],
  graphicsPreset = 'high',
  onSelectPodIncident,
}) {
  const [selectedPod, setSelectedPod] = useState(null)
  const webglOk = detectWebGLSupport()
  const preset = GRAPHICS_PRESETS[graphicsPreset] || GRAPHICS_PRESETS.high
  const use3D = webglOk && preset.reactorDetail !== '2d'

  const incidentByPod = useMemo(() => {
    const map = new Map()
    for (const inc of incidents) {
      if (inc.status !== 'resolved' && inc.resource_name) {
        map.set(inc.resource_name, inc)
      }
    }
    return map
  }, [incidents])

  const handleSelectPod = (pod) => {
    setSelectedPod(pod)
  }

  return (
    <div className="omega-3d-viewport twin-stage">
      <div className="omega-stage-hud-top">
        <span className="omega-hud-chip">
          KUBERNETES 3D DIGITAL TWIN · {nodes.length} NODE(S) · {pods.length} PODS
        </span>
        {selectedPod && incidentByPod.has(selectedPod.name) && onSelectPodIncident && (
          <button
            type="button"
            className="btn btn-sm btn-danger font-mono"
            onClick={() => onSelectPodIncident(incidentByPod.get(selectedPod.name))}
          >
            <i className="bi bi-exclamation-triangle-fill me-1" />
            Diagnose {selectedPod.name}
          </button>
        )}
      </div>

      {use3D ? (
        <Canvas camera={{ position: [0, 3.6, 5.4], fov: 46 }} dpr={preset.dpr}>
          <color attach="background" args={['#02040a']} />
          <ambientLight intensity={0.45} />
          <pointLight position={[4, 6, 4]} intensity={2.0} color="#00E5FF" />
          <pointLight position={[-4, 3, -4]} intensity={1.2} color="#8B5CF6" />
          <TwinScene
            incidents={incidents}
            onSelectPod={handleSelectPod}
            pods={pods}
            selectedPodName={selectedPod?.name}
          />
          <OrbitControls enablePan maxDistance={10} minDistance={2.8} autoRotate autoRotateSpeed={0.35} />
        </Canvas>
      ) : (
        <div className="d-flex flex-column align-items-center justify-content-center h-100 p-4">
          <div className="font-mono text-info small mb-2">
            2D CLUSTER TOPOLOGY FALLBACK ({pods.length} Pods / {nodes.length} Nodes)
          </div>
          <div className="d-flex flex-wrap justify-content-center gap-2" style={{ maxWidth: 680 }}>
            {pods.slice(0, 24).map((p) => {
              const hasInc = incidentByPod.has(p.name)
              const cls = hasInc
                ? 'border-danger text-danger'
                : p.phase === 'Pending'
                  ? 'border-warning text-warning'
                  : 'border-success text-success'
              return (
                <button
                  key={`${p.namespace}-${p.name}`}
                  type="button"
                  className={`btn btn-sm bg-dark border ${cls} font-mono`}
                  style={{ fontSize: '11px' }}
                  onClick={() => {
                    handleSelectPod(p)
                    if (hasInc && onSelectPodIncident) onSelectPodIncident(incidentByPod.get(p.name))
                  }}
                >
                  {p.name.slice(0, 18)}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="omega-stage-hud-bottom">
        <div className="d-flex gap-2 flex-wrap">
          <span className="omega-hud-chip"><span style={{ color: '#00FF9D' }}>●</span> Healthy</span>
          <span className="omega-hud-chip"><span style={{ color: '#FFB800' }}>●</span> Pending / High Restarts</span>
          <span className="omega-hud-chip"><span style={{ color: '#FF1744' }}>●</span> Incident Pulse</span>
        </div>
        <span className="omega-hud-chip">
          {selectedPod ? `Selected: ${selectedPod.namespace}/${selectedPod.name}` : 'Click any 3D pod node to inspect'}
        </span>
      </div>
    </div>
  )
}
