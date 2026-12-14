export default function ErrorBanner({ message, onRetry }) {
  if (!message) return null
  return (
    <div
      className="alert alert-danger d-flex align-items-center justify-content-between py-2 px-3 my-2 small font-mono"
      role="alert"
    >
      <span>{message}</span>
      {onRetry && (
        <button
          onClick={onRetry}
          type="button"
          className="btn btn-sm btn-outline-danger ms-3 py-1 px-2"
        >
          Retry
        </button>
      )}
    </div>
  )
}
