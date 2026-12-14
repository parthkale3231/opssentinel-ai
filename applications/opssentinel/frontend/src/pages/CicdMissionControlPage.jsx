import { useMemo } from 'react'
import { Background, Controls, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import Panel, { StatusPill } from '../components/Panel.jsx'
import PageHeader from './PageHeader.jsx'

const PIPELINES = [
  {
    name: 'GitHub Actions — Validate',
    file: '.github/workflows/validate.yml',
    triggers: 'PR & Push (main, develop)',
    stages: 'pytest (demostore + opssentinel), oxlint + Vite build, Terraform fmt/validate, Kustomize + Helm lint, Trivy FS, Checkov',
    status: 'Configured',
  },
  {
    name: 'GitHub Actions — DemoStore CI',
    file: '.github/workflows/demostore-ci.yml',
    triggers: 'applications/demostore/backend/**',
    stages: 'pytest, Docker build, Trivy image scan, OIDC ECR push & GitOps bump',
    status: 'Configured',
  },
  {
    name: 'GitHub Actions — OpsSentinel CI',
    file: '.github/workflows/opssentinel-ci.yml',
    triggers: 'applications/opssentinel/**',
    stages: 'Backend pytest, Frontend lint/build, Matrix Docker build + Trivy scan, OIDC ECR push & GitOps bump',
    status: 'Configured',
  },
  {
    name: 'Jenkins Declarative Pipeline',
    file: 'ci-cd/jenkins/Jenkinsfile',
    triggers: 'Multibranch / Manual',
    stages: 'Parallel tests, Terraform validate, Trivy FS/image, SonarQube (opt), AWS ECR digest push, GitOps commit',
    status: 'Configured',
  },
]

export default function CicdMissionControlPage({ clusterData, lastRefreshed }) {
  const { nodes, edges } = useMemo(() => {
    const flowNodes = [
      { id: 'git', position: { x: 20, y: 120 }, data: { label: 'GitHub (main)' }, style: { background: '#080F1E', color: '#00E5FF', border: '1px solid #00E5FF', borderRadius: 8, fontSize: 11 } },
      { id: 'ci', position: { x: 220, y: 120 }, data: { label: 'CI: Tests + Trivy + Build' }, style: { background: '#080F1E', color: '#8B5CF6', border: '1px solid #8B5CF6', borderRadius: 8, fontSize: 11, width: 175 } },
      { id: 'ecr', position: { x: 440, y: 120 }, data: { label: 'ECR / Kind Cache' }, style: { background: '#080F1E', color: '#FFB800', border: '1px solid #FFB800', borderRadius: 8, fontSize: 11 } },
      { id: 'argocd', position: { x: 640, y: 120 }, data: { label: 'ArgoCD GitOps Sync' }, style: { background: '#080F1E', color: '#00FF9D', border: '1px solid #00FF9D', borderRadius: 8, fontSize: 11 } },
    ]
    const flowEdges = [
      { id: 'c1', source: 'git', target: 'ci', animated: true, style: { stroke: '#00E5FF' } },
      { id: 'c2', source: 'ci', target: 'ecr', animated: true, style: { stroke: '#8B5CF6' } },
      { id: 'c3', source: 'ecr', target: 'argocd', animated: true, style: { stroke: '#00FF9D' } },
    ]
    return { nodes: flowNodes, edges: flowEdges }
  }, [])

  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="CI/CD & GITOPS MISSION CONTROL"
        lastRefreshed={lastRefreshed}
        subtitle="Automated build, security gates, immutable container tags, and ArgoCD reconciliation."
        title="CI/CD Mission Control"
      />

      <Panel
        action={<StatusPill tone="info">GitOps Active</StatusPill>}
        className="mb-3"
        subtitle="End-to-end delivery flow from Git commit to ArgoCD cluster sync"
        title="Delivery Pipeline Flow"
      >
        <div className="omega-flow-wrap" style={{ height: 280 }}>
          <ReactFlow fitView nodes={nodes} edges={edges} nodesConnectable={false} nodesDraggable>
            <Background color="rgba(0, 229, 255, 0.12)" gap={20} />
            <Controls />
          </ReactFlow>
        </div>
      </Panel>

      <Panel subtitle="Pipelines defined in .github/workflows/ and ci-cd/jenkins/" title="Configured CI/CD Pipelines">
        <div className="table-scroll">
          <table className="workload-table">
            <thead>
              <tr>
                <th scope="col">Pipeline</th>
                <th scope="col">Source File</th>
                <th scope="col">Trigger</th>
                <th scope="col">Stages</th>
                <th scope="col">State</th>
              </tr>
            </thead>
            <tbody>
              {PIPELINES.map((p) => (
                <tr key={p.file}>
                  <td><strong>{p.name}</strong></td>
                  <td><span className="namespace-label">{p.file}</span></td>
                  <td className="resource-value">{p.triggers}</td>
                  <td className="resource-value" style={{ whiteSpace: 'normal', minWidth: 280 }}>{p.stages}</td>
                  <td><StatusPill tone="success">{p.status}</StatusPill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
