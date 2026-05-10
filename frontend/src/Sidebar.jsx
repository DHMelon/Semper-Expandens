import { useMemo, useState } from "react";

/**
 * The Sidebar
 * @param {Object} props
 * @param {{ nodes: object[], edges: object[] }} props.graph - The graph data.
 * @param {string|null} props.selectedId - Currently selected node ID.
 * @param {(id: string|null) => void} props.onSelect - Called when the user clicks a row.
 * @returns {JSX.Element}
 */
export default function Sidebar({ graph, selectedId, onSelect }) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const counts = {};
    for (const n of graph.nodes) counts[n.id] = 0;
    for (const e of graph.edges) {
      counts[e.from] = (counts[e.from] || 0) + 1;
      counts[e.to] = (counts[e.to] || 0) + 1;
    }
    return graph.nodes
      .map((n) => ({ ...n, count: counts[n.id] || 0 }))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
  }, [graph]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        (it.subtitle && it.subtitle.toLowerCase().includes(q)),
    );
  }, [items, query]);

  const activeIds = useMemo(() => {
    if (!selectedId) return null;
    const set = new Set([selectedId]);
    for (const e of graph.edges) {
      if (e.from === selectedId) set.add(e.to);
      if (e.to === selectedId) set.add(e.from);
    }
    return set;
  }, [selectedId, graph.edges]);

  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <button
        className="sidebar-toggle"
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? "Show node list" : "Hide node list"}
      >
        <span className="sidebar-toggle-arrow">‹</span>
      </button>
      {!collapsed && (
        <div className="sidebar-content">
          <div className="sidebar-header">
            <span className="sidebar-title">Nodes</span>
            <span className="sidebar-count">{items.length}</span>
          </div>
          <input
            className="sidebar-search"
            placeholder="Filter…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="sidebar-list">
            {filtered.map((item) => {
              const isSelected = selectedId === item.id;
              const isInactive = activeIds && !activeIds.has(item.id);
              return (
                <li
                  key={item.id}
                  className={`sidebar-item${isSelected ? " active" : ""}${isInactive ? " inactive" : ""}`}
                  onClick={() => onSelect(isSelected ? null : item.id)}
                >
                  <div className="sidebar-item-text">
                    <div className="sidebar-item-title">{item.title}</div>
                    {item.subtitle && (
                      <div className="sidebar-item-sub">{item.subtitle}</div>
                    )}
                  </div>
                  <div className="sidebar-item-count">{item.count}</div>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="sidebar-empty">No matches</li>
            )}
          </ul>
        </div>
      )}
    </aside>
  );
}
