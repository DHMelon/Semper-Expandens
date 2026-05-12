import { memo } from "react";
import { EdgeLabelRenderer, useNodes } from "@xyflow/react";

const GAP = 8;
const LABEL_PERP = 72;

/**
 * Custom ReactFlow edge, draws a straight line between the circumference of two circular nodes.
 * @param {Object} props
 * @param {string} props.id - Edge ID.
 * @param {string} props.source - Source node ID.
 * @param {string} props.target - Target node ID.
 * @param {string} [props.label] - Optional label displayed at the edge midpoint.
 * @param {React.CSSProperties} [props.style] - SVG path style overrides.
 * @param {string} [props.markerEnd] - SVG marker reference for the arrowhead.
 * @param {Object} [props.data]
 * @param {number} [props.data.bidirSide] - -1, 0, or 1.
 * @param {boolean} [props.data.dim] - Dimming flag for the label to match edge ghosting.
 * @returns {JSX.Element|null}
 */
export default memo(function CustomEdge({
  id,
  source,
  target,
  label,
  style,
  markerEnd,
  data,
}) {
  const nodes = useNodes();
  const srcNode = nodes.find((n) => n.id === source);
  const tgtNode = nodes.find((n) => n.id === target);

  if (!srcNode || !tgtNode) return null;

  const srcR = (srcNode.data.size ?? 90) / 2;
  const tgtR = (tgtNode.data.size ?? 90) / 2;

  const scx = srcNode.position.x + srcR;
  const scy = srcNode.position.y + srcR;
  const tcx = tgtNode.position.x + tgtR;
  const tcy = tgtNode.position.y + tgtR;

  const angle = Math.atan2(tcy - scy, tcx - scx);

  const sx = scx + srcR * Math.cos(angle);
  const sy = scy + srcR * Math.sin(angle);
  const tx = tcx - tgtR * Math.cos(angle);
  const ty = tcy - tgtR * Math.sin(angle);

  const edgePath = `M ${sx} ${sy} L ${tx} ${ty}`;

  const bidirSide = data?.bidirSide ?? 0;
  const canonAngle = source < target ? angle : angle + Math.PI;
  const perpX = -Math.sin(canonAngle) * LABEL_PERP * bidirSide;
  const perpY = Math.cos(canonAngle) * LABEL_PERP * bidirSide;

  const labelX = (sx + tx) / 2 + perpX;
  const labelY = (sy + ty) / 2 + perpY;

  const half = (100 - GAP) / 2;
  const isDimmed = data?.dim === true;

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path"
        d={edgePath}
        style={style}
        markerEnd={markerEnd}
        {...(label && {
          pathLength: 100,
          strokeDasharray: `${half} ${GAP} ${half}`,
        })}
      />
      {label && (
        <EdgeLabelRenderer>
          <span
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "none",
              fontSize: 75,
              fontFamily: '"EB Garamond", Georgia, serif',
              fontWeight: 500,
              color: "rgba(255,255,255,0.82)",
              opacity: isDimmed ? 0.05 : 1,
              transition: "opacity .25s ease",
            }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
