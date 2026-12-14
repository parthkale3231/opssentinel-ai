export default function ErrorBanner({ message, onRetry }) {
  if (!message) return null
  return (
    <div className="bg-rose-950/40 border border-rose-800/60 text-rose-300 px-4 py-2.5 rounded-lg my-2 flex items-center justify-between text-xs font-mono">
      <span>{message}</span>
      {onRetry && (
        <button
          onClick={onRetry}
          type="button"
          className="ml-3 px-2 py-1 bg-rose-900/60 hover:bg-rose-800 text-rose-200 rounded text-xs transition"
        >
          Retry
        </button>
      )}
    </div>
  )
}
