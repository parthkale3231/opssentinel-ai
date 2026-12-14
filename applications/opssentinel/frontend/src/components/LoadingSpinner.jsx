export default function LoadingSpinner({ message = 'Loading...' }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center p-4 gap-2 text-slate-400">
      <div className="spinner-border text-info" role="status" style={{ width: '1.5rem', height: '1.5rem' }}>
        <span className="visually-hidden">Loading...</span>
      </div>
      <span className="text-xs font-mono">{message}</span>
    </div>
  )
}
