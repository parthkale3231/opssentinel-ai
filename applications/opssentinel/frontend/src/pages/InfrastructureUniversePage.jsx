import { useMemo } from 'react'
import { Background, Controls, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

export default function InfrastructureUniversePage({ clusterData, nodesData, lastRefreshed }) {
  const { nodes, edges } = useMemo(() => {
    const tfNodes = [
      {
        id: 'vpc',
        position: { x: 40, y: 140 },
        data: { label: 'AWS VPC Module (2 AZ Subnets + NAT + S3 GW)' },
        style: { background: '#080F1E', color: '#00E5FF', border: '1px solid #00E5FF', borderRadius: 8, fontSize: 11, width: 230 },
      },
      {
        id: 'iam',
        position: { x: 320, y: 40 },
        data: { label: 'IAM & GitHub OIDC Role' },
        style: { background: '#080F1E', color: '#8B5CF6', border: '1px solid #8B5CF6', borderRadius: 8, fontSize: 11, width: 190 },
      },
      {
        id: 'ecr',
        position: { x: 320, y: 240 },
        data: { label: 'ECR (demostore, opssentinel, frontend)' },
        style: { background: '#080F1E', color: '#FFB800', border: '1px solid #FFB800', borderRadius: 8, fontSize: 11, width: 220 },
      },
      {
        id: 'eks',
        position: { x: 580, y: 120 },
        data: { label: `Kubernetes Target (${clusterData?.context || 'kind-kind-kubemind'} · ${clusterData?.version || 'v1.36.1'})` },
        style: { background: '#080F1E', color: '#00FF9D', border: '1px solid #00FF9D', borderRadius: 8, fontSize: 11, width: 260 },
      },
      {
        id: 'irsa',
        position: { x: 580, y: 250 },
        data: { label: 'IRSA Module (Scoped Workload Secrets)' },
        style: { background: '#080F1E', color: '#00E5FF', border: '1px solid #00E5FF', borderRadius: 8, fontSize: 11, width: 240 },
      },
    ]

    const tfEdges = [
      { id: 'e1', source: 'vpc', target: 'eks', animated: true, style: { stroke: '#00E5FF' } },
      { id: 'e2', source: 'iam', target: 'eks', animated: true, style: { stroke: '#8B5CF6' } },
      { id: 'e3', source: 'ecr', target: 'eks', animated: true, style: { stroke: '#FFB800' } },
      { id: 'e4', source: 'eks', target: 'irsa', animated: true, style: { stroke: '#00FF9D' } },
    ]
    return { nodes: tfNodes, edges: tfEdges }
  }, [clusterData?.context, clusterData?.version])

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="INFRASTRUCTURE UNIVERSE"
        lastRefreshed={lastRefreshed}
        subtitle="Declared Terraform AWS DAG architecture mapped to the active Kubernetes runtime."
        title="Infrastructure Universe"
      />

      <div className="alert alert-info font-mono small mb-3" role="status">
        <i className="bi bi-info-circle-fill me-2" />
        AWS Terraform modules are displayed from declared IaC (`infrastructure/terraform/`); runtime node and pod telemetry reflects your active local cluster (`{clusterData?.context || 'kind-kind-kubemind'}`).
      </div>

      <Panel
        action={<StatusPill tone="success">DAG Validated</StatusPill>}
        className="mb-3"
        subtitle="VPC + IAM + ECR → EKS 1.36 → IRSA dependency graph"
        title="Cloud & Cluster Architecture Topology"
      >
        <div className="omega-flow-wrap">
          <ReactFlow fitView nodes={nodes} edges={edges} nodesConnectable={false} nodesDraggable>
            <Background color="rgba(0, 229, 255, 0.12)" gap={20} />
            <Controls />
          </ReactFlow>
        </div>
      </Panel>

      <div className="row g-3">
        <div className="col-md-4">
          <div className="omega-holo-card p-3 h-100">
            <div className="font-mono small text-info mb-1">TERRAFORM MODULES</div>
            <h3 className="h5 fw-bold mb-2">5 Modular Layers</h3>
            <p className="small text-secondary">
              `vpc`, `iam`, `eks`, `irsa`, and `ecr` configured across `dev` and `showcase` environments in `ap-south-1`.
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className="omega-holo-card p-3 h-100">
            <div className="font-mono small text-info mb-1">IMMUTABLE REGISTRIES</div>
            <h3 className="h5 fw-bold mb-2">3 ECR Repositories</h3>
            <p className="small text-secondary">
              `opssentinel-dev/demostore`, `opssentinel-dev/opssentinel`, and `opssentinel-dev/opssentinel-frontend` with scan-on-push.
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className="omega-holo-card p-3 h-100">
            <div className="font-mono small text-info mb-1">ACTIVE RUNTIME</div>
            <h3 className="h5 fw-bold mb-2">{nodesData.length} Ready Node(s)</h3>
            <p className="small text-secondary">
              Kubernetes {clusterData?.version || 'v1.36.1'} running {clusterData?.pods?.total ?? 0} discovered pods.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
