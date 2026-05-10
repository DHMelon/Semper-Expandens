import { memo } from "react";
import { Handle, Position } from "@xyflow/react";

const TITLE_CHAR_W = 0.78;
const SUB_CHAR_W = 0.48;

/**
 * Calculates the largest font size that fits the longest word of a string within a max width.
 * @param {string} text - Text to fit.
 * @param {number} maxW - Maximum width.
 * @param {number} idealPx - Preferred font size.
 * @param {number} minPx - Minimum font size.
 * @param {number} charW - Estimated char width
 * @returns {number} Clamped font size.
 */
function fitFontSize(text, maxW, idealPx, minPx, charW) {
  const longest = text
    .split(/[\s/_-]/)
    .reduce((a, b) => (a.length > b.length ? a : b), text);
  const fitPx = Math.floor(maxW / Math.max(longest.length, 1) / charW);
  return Math.max(minPx, Math.min(idealPx, fitPx));
}

const GLOW_COLORS = {
  blue: ["91, 206, 250", "91, 206, 250", "91, 206, 250"],
  pink: ["245, 169, 184", "245, 169, 184", "245, 169, 184"],
  white: ["255, 255, 255", "255, 255, 255", "255, 255, 255"],
};

/**
 * Custom ReactFlow node rendered as a glowing circle.
 * @param {Object} props
 * @param {Object} props.data
 * @param {string} props.data.title - Primary label.
 * @param {string} [props.data.subtitle] - Secondary label.
 * @param {'blue'|'pink'|'white'} props.data.color - Glow color.
 * @param {number} props.data.size - Size of the circle.
 * @param {boolean} [props.data.animate] - Floating animation flag.
 * @param {string} [props.data.floatDelay] - CSS animation delay value for the float animation.
 * @param {string} [props.data.floatDur] - CSS animation duration value for the float animation.
 * @returns {JSX.Element}
 */
export default memo(function CustomNode({ data }) {
  const size = data.size ?? 90;
  const pad = Math.round(Math.max(12, size * 0.1));
  const maxW = Math.round(size * 0.62);
  const titleIdeal = Math.round(size * 0.13);
  const titlePx = fitFontSize(data.title, maxW, titleIdeal, 8, TITLE_CHAR_W);
  const subIdeal = Math.round(size * 0.085);
  const subPx = data.subtitle
    ? fitFontSize(data.subtitle, maxW, subIdeal, 7, SUB_CHAR_W)
    : 0;

  const borderWidth = Math.max(2, Math.round(size * 0.008));
  const [gc] = GLOW_COLORS[data.color] ?? GLOW_COLORS.white;
  const g1 = Math.round(size * 0.1);
  const g2 = Math.round(size * 0.25);
  const gi = Math.round(size * 0.04);
  const boxShadow = `0 0 ${g1}px rgba(${gc},0.85), 0 0 ${g2}px rgba(${gc},0.30), inset 0 0 ${gi}px rgba(${gc},0.08)`;

  const inner = (
    <div
      className={`circle-node ${data.color}`}
      style={{
        width: size,
        height: size,
        padding: pad,
        borderWidth,
        boxShadow,
      }}
    >
      <Handle
        type="source"
        id="c"
        position={Position.Top}
        isConnectable={false}
        className="handle-hidden"
        style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}
      />
      <Handle
        type="target"
        id="c"
        position={Position.Top}
        isConnectable={false}
        className="handle-hidden"
        style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}
      />

      <div
        className="circle-title"
        style={{ fontSize: titlePx, maxWidth: maxW }}
      >
        {data.title}
      </div>
      {data.subtitle && (
        <div
          className="circle-subtitle"
          style={{ fontSize: subPx, maxWidth: maxW }}
        >
          {data.subtitle}
        </div>
      )}
    </div>
  );

  if (data.animate === false) return inner;
  return (
    <div
      className="circle-float"
      style={{
        "--float-delay": data.floatDelay ?? "0s",
        "--float-dur": data.floatDur ?? "8s",
      }}
    >
      {inner}
    </div>
  );
});
