import { useEffect, useState } from "react";
import GraphView from "./GraphView.jsx";
import RepoModal from "./RepoModal.jsx";
import Sidebar from "./Sidebar.jsx";
import { fetchGraph } from "./fetchGraph.js";

/**
 * Root app component.
 * @returns {JSX.Element}
 */
export default function App() {
  const [graph, setGraph] = useState(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  useEffect(() => {
    setSelectedNodeId(null);
  }, [graph]);

  async function load(url) {
    setLoading(true);
    setError(null);
    setProgress(null);
    try {
      const data = await fetchGraph(url, {
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setGraph(data);
      setRepoUrl(url);
    } catch (err) {
      setError(err.message || "Failed to load repository.");
    } finally {
      setLoading(false);
      setProgress(null);
    }
  }

  return (
    <>
      {!graph && (
        <div className="liquid-bg" aria-hidden="true">
          <div className="blob blob-1" />
          <div className="blob blob-2" />
          <div className="blob blob-3" />
          <div className="blob blob-4" />
        </div>
      )}
      <header className="app-navbar">
        <div className="app-title-wrap">
          <h1 className="app-title">Semper Expandens</h1>
          <div className="app-credit">by Lila Ozerdem</div>
        </div>
      </header>
      {graph && (
        <>
          <Sidebar
            graph={graph}
            selectedId={selectedNodeId}
            onSelect={setSelectedNodeId}
          />
          <GraphView
            graph={graph}
            key={repoUrl}
            selectedNodeId={selectedNodeId}
            onNodeSelect={setSelectedNodeId}
          />
        </>
      )}
      {!graph && (
        <RepoModal
          onSubmit={load}
          loading={loading}
          error={error}
          progress={progress}
        />
      )}
    </>
  );
}
