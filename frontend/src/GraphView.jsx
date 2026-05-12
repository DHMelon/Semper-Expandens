import { useEffect, useRef, useMemo } from "react";
import {
  ReactFlow,
  Controls,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import CustomNode from "./CustomNode.jsx";
import CustomEdge from "./CustomEdge.jsx";

const nodeTypes = { card: CustomNode };
const edgeTypes = { custom: CustomEdge };

const NODE_SIZE_BASE = 220;
const NODE_SIZE_PER_REF = 45;

const PERF_NODE_THRESHOLD = 80;

/**
 * Rendered diameter of rendered node.
 * @param {number} Number of edges connected to this node.
 * @returns {number} Diameter.
 */
function nodeSize(degree) {
  return Math.round(NODE_SIZE_BASE + degree * NODE_SIZE_PER_REF);
}

const NODE_COLORS = ["blue", "pink", "white"];

/**
 * ID based color determination, protect the dolls.
 * @param {object[]} nodes - Array of node objects.
 * @returns {Record<string, string>} Map of ID => Color.
 */
function buildColorMap(nodes) {
  const scored = nodes.map((n) => {
    let h = 0;
    for (let i = 0; i < n.id.length; i++)
      h = (Math.imul(31, h) + n.id.charCodeAt(i)) | 0;
    return { id: n.id, h };
  });
  scored.sort((a, b) => a.h - b.h);
  const map = {};
  scored.forEach(({ id }, i) => {
    map[id] = NODE_COLORS[i % 3];
  });
  return map;
}

/**
 * Computes the degree for every node.
 * @param {{ nodes: object[], edges: { from: string, to: string }[] }} graph
 * @returns {Record<string, number>} Map of ID => degree.
 */
function buildDegrees(graph) {
  const deg = {};
  for (const n of graph.nodes) deg[n.id] = 0;
  for (const e of graph.edges) {
    deg[e.from] = (deg[e.from] || 0) + 1;
    deg[e.to] = (deg[e.to] || 0) + 1;
  }
  return deg;
}

/**
 * Force directed sim to compute 2D positions for nodes.
 * Utilizes: spring forces, pairwise repulsion, gravity, and a hard-separation pass.
 * I know this is slightly overkill but the graph would just NOT look good no matter
 * what and this combo is what I settled on
 * @param {object[]} nodes - Array of nodes with their IDs.
 * @param {Record<string, number>} degrees - Map of node ID => degree.
 * @param {{ edges: { from: string, to: string }[] }} graph - Edge list graph.
 * @returns {Record<string, { x: number, y: number }>} Map of node ID => position.
 */
function computePositions(nodes, degrees, graph) {
  if (nodes.length === 0) return {};
  if (nodes.length === 1) return { [nodes[0].id]: { x: 0, y: 0 } };

  const n = nodes.length;
  const SPRING_LENGTH = Math.max(2600, 420 * Math.log(n + 1));
  const SPRING_K = 0.012;
  const REPULSION = 6000000;
  const GRAVITY = 0.0006;
  const DAMPING = 0.72;
  const ITERS = n > 150 ? 100 : n > 80 ? 160 : 220;

  const pos = {};
  const vel = {};
  const initR = (SPRING_LENGTH * Math.sqrt(n)) / (2 * Math.PI);
  const maxDegVal =
    nodes.reduce((m, nd) => Math.max(m, degrees[nd.id] || 0), 0) || 1;
  nodes.forEach((node, i) => {
    const deg = degrees[node.id] || 0;
    const rf = 0.25 + 0.75 * (1 - deg / maxDegVal);
    const angle = (2 * Math.PI * i) / n;
    pos[node.id] = {
      x: initR * rf * Math.cos(angle),
      y: initR * rf * Math.sin(angle),
    };
    vel[node.id] = { x: 0, y: 0 };
  });

  const edgePairs = [];
  const edgeSeen = new Set();
  for (const e of graph.edges) {
    if (!pos[e.from] || !pos[e.to]) continue;
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (!edgeSeen.has(key)) {
      edgeSeen.add(key);
      edgePairs.push([e.from, e.to]);
    }
  }

  for (let iter = 0; iter < ITERS; iter++) {
    const cooling = 1 - iter / ITERS;
    const forces = {};
    nodes.forEach((nd) => {
      forces[nd.id] = { x: 0, y: 0 };
    });

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = nodes[i].id,
          b = nodes[j].id;
        const dx = pos[b].x - pos[a].x;
        const dy = pos[b].y - pos[a].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ra = nodeSize(degrees[a] || 0) / 2;
        const rb = nodeSize(degrees[b] || 0) / 2;
        const surface = Math.max(1, dist - ra - rb);
        const f = REPULSION / (surface * surface);
        const fx = (dx / dist) * f,
          fy = (dy / dist) * f;
        forces[a].x -= fx;
        forces[a].y -= fy;
        forces[b].x += fx;
        forces[b].y += fy;
      }
    }

    for (const [from, to] of edgePairs) {
      const dx = pos[to].x - pos[from].x;
      const dy = pos[to].y - pos[from].y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = SPRING_K * (dist - SPRING_LENGTH);
      const fx = (dx / dist) * f,
        fy = (dy / dist) * f;
      forces[from].x += fx;
      forces[from].y += fy;
      forces[to].x -= fx;
      forces[to].y -= fy;
    }

    nodes.forEach((nd) => {
      const degG = GRAVITY * (1 + Math.log1p(degrees[nd.id] || 0));
      forces[nd.id].x -= pos[nd.id].x * degG;
      forces[nd.id].y -= pos[nd.id].y * degG;
    });

    const maxStep = 120 * cooling + 10;
    nodes.forEach((nd) => {
      vel[nd.id].x = (vel[nd.id].x + forces[nd.id].x) * DAMPING;
      vel[nd.id].y = (vel[nd.id].y + forces[nd.id].y) * DAMPING;
      const speed = Math.sqrt(vel[nd.id].x ** 2 + vel[nd.id].y ** 2);
      if (speed > maxStep) {
        vel[nd.id].x = (vel[nd.id].x / speed) * maxStep;
        vel[nd.id].y = (vel[nd.id].y / speed) * maxStep;
      }
      pos[nd.id].x += vel[nd.id].x;
      pos[nd.id].y += vel[nd.id].y;
    });
  }

  const MIN_GAP = 420;
  for (let pass = 0; pass < 60; pass++) {
    let anyMoved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = nodes[i].id,
          b = nodes[j].id;
        const sa = nodeSize(degrees[a] || 0);
        const sb = nodeSize(degrees[b] || 0);
        const minDist = (sa + sb) / 2 + MIN_GAP;
        const dx = pos[b].x - pos[a].x;
        const dy = pos[b].y - pos[a].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (dist < minDist) {
          const push = (minDist - dist) / 2;
          const nx = dx / dist,
            ny = dy / dist;
          pos[a].x -= nx * push;
          pos[a].y -= ny * push;
          pos[b].x += nx * push;
          pos[b].y += ny * push;
          anyMoved = true;
        }
      }
    }
    if (!anyMoved) break;
  }

  return pos;
}

/**
 * Removes duplicate edges.
 * @param {{ from: string, to: string }[]} edges - Edge list.
 * @returns {{ from: string, to: string }[]} New edge list.
 */
function filterEdges(edges) {
  const seen = new Set();
  const kept = [];
  for (const e of edges) {
    const key = `${e.from}→${e.to}`;
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(e);
    }
  }
  return kept;
}

/**
 * Raw scanner input to actual React Flow graph.
 * @param {{ nodes: object[], edges: object[] }} graph - Raw scanner graph.
 * @returns {{ nodes: object[], edges: object[], perfMode: boolean }}
 */
function buildFlowData(graph) {
  const degrees = buildDegrees(graph);
  const activeNodes = graph.nodes.filter((n) => (degrees[n.id] || 0) > 0);
  const N = activeNodes.length;
  const perfMode = N > PERF_NODE_THRESHOLD;
  const activeIds = new Set(activeNodes.map((n) => n.id));
  const positions = computePositions(activeNodes, degrees, graph);
  const filtered = filterEdges(
    graph.edges.filter((e) => activeIds.has(e.from) && activeIds.has(e.to)),
  );
  const colorMap = buildColorMap(activeNodes);

  const nodes = activeNodes.map((n, i) => {
    const size = nodeSize(degrees[n.id] || 0);
    const pos = positions[n.id];
    return {
      id: n.id,
      type: "card",
      position: { x: pos.x - size / 2, y: pos.y - size / 2 },
      data: {
        title: n.title,
        subtitle: n.subtitle,
        color: colorMap[n.id],
        size,
        degree: degrees[n.id] || 0,
        animate: !perfMode,
        floatDelay: `${((i * 0.83) % 9).toFixed(2)}s`,
        floatDur: `${(6 + ((i * 1.7 + (n.id.charCodeAt(0) ?? 0)) % 5)).toFixed(1)}s`,
      },
    };
  });

  const edgeKeySet = new Set(filtered.map((e) => `${e.from}→${e.to}`));

  const edges = filtered.map((e, i) => {
    const bidir = edgeKeySet.has(`${e.to}→${e.from}`);
    const bidirSide = bidir ? (e.from < e.to ? 1 : -1) : 0;
    return {
      id: `${e.from}->${e.to}-${i}`,
      type: "custom",
      source: e.from,
      target: e.to,
      ...(e.label && e.label !== "0" && { label: e.label }),
      data: { bidirSide },
    };
  });

  return { nodes, edges, perfMode };
}

/**
 * ReactFlow canvas that renders the class reference graph, then applies highlight effects
 * @param {Object} props
 * @param {{ nodes: object[], edges: object[] }} props.graph - Scanned graph data.
 * @param {string|null} props.selectedNodeId - Currently selected node ID.
 * @param {(id: string|null) => void} [props.onNodeSelect] - Called when a clicked on node.
 * @returns {JSX.Element}
 */
export default function GraphView({ graph, selectedNodeId, onNodeSelect }) {
  const rfRef = useRef(null);

  const {
    nodes: initialNodes,
    edges: initialEdges,
    perfMode,
  } = useMemo(() => buildFlowData(graph), [graph]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
    const t = setTimeout(
      () => rfRef.current?.fitView({ padding: 0.08, duration: 600 }),
      120,
    );
    return () => clearTimeout(t);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  const connectedIds = useMemo(() => {
    if (!selectedNodeId) return null;
    const set = new Set([selectedNodeId]);
    for (const e of initialEdges) {
      if (e.source === selectedNodeId) set.add(e.target);
      if (e.target === selectedNodeId) set.add(e.source);
    }
    return set;
  }, [selectedNodeId, initialEdges]);

  useEffect(() => {
    setNodes((ns) =>
      ns.map((n) => ({
        ...n,
        className: !connectedIds
          ? ""
          : n.id === selectedNodeId
            ? "rf-highlight"
            : connectedIds.has(n.id)
              ? "rf-related"
              : "rf-dim",
      })),
    );
    setEdges((es) =>
      es.map((e) => {
        const active =
          e.source === selectedNodeId || e.target === selectedNodeId;
        const dim = !!connectedIds && !active;
        return {
          ...e,
          className: !connectedIds
            ? ""
            : active
              ? "rf-edge-highlight"
              : "rf-edge-dim",
          data: { ...e.data, dim },
        };
      }),
    );
  }, [connectedIds, selectedNodeId, setNodes, setEdges]);

  return (
    <div className={`graph-canvas${perfMode ? " perf-mode" : ""}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={(_, n) =>
          onNodeSelect?.(n.id === selectedNodeId ? null : n.id)
        }
        onPaneClick={() => onNodeSelect?.(null)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable
        nodesConnectable={false}
        nodesFocusable={false}
        edgesReconnectable={false}
        edgesFocusable={false}
        elementsSelectable
        deleteKeyCode={null}
        minZoom={0.02}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        onInit={(instance) => {
          rfRef.current = instance;
        }}
      >
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}
