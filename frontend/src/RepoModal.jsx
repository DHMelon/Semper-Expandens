import { useState } from "react";

/**
 * Overlay modal for launch input.
 * Also the progress bar.
 * @param {Object} props
 * @param {(url: string) => void} props.onSubmit - Called with trimmed URL.
 * @param {boolean} props.loading - Currently fetching flag.
 * @param {string|null} props.error - Error message to display.
 * @param {{ done: number, total: number }|null} props.progress - Fetch progress for loading bar.
 * @returns {JSX.Element}
 */
export default function RepoModal({ onSubmit, loading, error, progress }) {
  const [url, setUrl] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim() || loading) return;
    onSubmit(url.trim());
  }

  const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="repo-modal-overlay">
      <form className="repo-modal" onSubmit={handleSubmit}>
        <div className="repo-modal-head">
          <h2 className="repo-modal-heading">Repository</h2>
          <p className="repo-modal-subtitle">Paste a GitHub Repo URL.</p>
        </div>

        <input
          type="text"
          className="repo-input"
          placeholder="https://github.com/owner/repo"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          autoFocus
          spellCheck={false}
          autoComplete="off"
        />

        {error && <p className="repo-error">{error}</p>}

        <div className="repo-submit-wrap">
          <button
            type="submit"
            className="repo-submit"
            disabled={!url.trim() || loading}
          >
            {loading ? (progress ? `${pct}%` : "Loading") : "Visualize"}
          </button>

          {loading && (
            <div className="repo-progress-track">
              <div
                className={`repo-progress-fill${progress ? "" : " indeterminate"}`}
                style={progress ? { width: `${pct}%` } : undefined}
              />
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
