import SelfHealingDeck from '../components/SelfHealingDeck.jsx'
import PageHeader from './PageHeader.jsx'

export default function SelfHealingPage({
  clusterData,
  lastRefreshed,
  refreshAll,
  playChirp,
}) {
  return (
    <>
      <PageHeader
        clusterContext={clusterData?.context}
        eyebrow="POLICY-GATED REMEDIATION"
        lastRefreshed={lastRefreshed}
        subtitle="Governed remediation plans, emergency kill switch, dry-run checks, and audit trail."
        title="Autonomous Self-Healing Console"
      />
      <SelfHealingDeck onRefreshParent={refreshAll} playChirp={playChirp} />
    </>
  )
}
