import { useMemo } from 'react'
import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

export default function ServiceDependencyGraph({ deployments = [], pods = [], incidents = [] }) {
  const { nodes, edges } = useMemo(() => {
    const activeIncidentTargets = new Set(
      incidents.filter((i) => i.status !== 'resolved').map((i) => i.resource_name),
    )

    const baseNodes = [
      {
        id: 'ingress',
        position: { x: 40, y: 150 },
        data: { label: 'Ingress / LoadBalancer' },
        style: {
          background: '#080F1E',
          color: '#00E5FF',
          border: '1px solid #00E5FF',
          borderRadius: 8,
          fontSize: 12,
        },
      },
      {
        id: 'prometheus',
        position: { x: 310, y: 20 },
        data: { label: `Prometheus Telemetry (${pods.length} pods)` },
        style: {
          background: '#080F1E',
          color: '#8B5CF6',
          border: '1px solid #8B5CF6',
          borderRadius: 8,
          fontSize: 12,
        },
      },
      {
        id: 'opssentinel',
        position: { x: 610, y: 20 },
        data: { label: `OpsSentinel AI (${activeIncidentTargets.size} open alerts)` },
        style: {
          background: '#080F1E',
          color: activeIncidentTargets.size > 0 ? '#FF1744' : '#00FF9D',
          border: `1px solid ${activeIncidentTargets.size > 0 ? '#FF1744' : '#00FF9D'}`,
          borderRadius: 8,
          fontSize: 12,
        },
      },
    ]

    const depNodes = deployments.slice(0, 6).map((dep, idx) => {
      const degraded = dep.ready_replicas < dep.desired_replicas || dep.desired_replicas === 0
      const col = idx % 2
      const row = Math.floor(idx / 2)
      return {
        id: `dep-${dep.namespace}-${dep.name}`,
        position: { x: 310 + col * 300, y: 120 + row * 86 },
        data: {
          label: `${dep.namespace}/${dep.name} (${dep.ready_replicas}/${dep.desired_replicas})`,
        },
        style: {
          background: '#080F1E',
          color: degraded ? '#FFB800' : '#00FF9D',
          border: `1px solid ${degraded ? '#FFB800' : '#00FF9D'}`,
          borderRadius: 8,
          fontSize: 11,
        },
      }
    })

    const graphEdges = [
      { id: 'e-prom-ops', source: 'prometheus', target: 'opssentinel', animated: true, style: { stroke: '#8B5CF6' } },
      ...depNodes.map((dn) => ({
        id: `e-ing-${dn.id}`,
        source: 'ingress',
        target: dn.id,
        animated: true,
        style: { stroke: '#00E5FF' },
      })),
    ]

    return { nodes: [...baseNodes, ...depNodes], edges: graphEdges }
  }, [deployments, pods.length, incidents])

  return (
    <div className="omega-flow-wrap">
      <ReactFlow fitView nodes={nodes} edges={edges} nodesConnectable={false} nodesDraggable>
        <Background color="rgba(0, 229, 255, 0.12)" gap={20} />
        <Controls />
        <MiniMap nodeColor="#00E5FF" maskColor="rgba(2, 4, 10, 0.72)" />
      </ReactFlow>
    </div>
  )
}
