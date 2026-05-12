const PY = new Set([".py", ".pyi"]);
const JS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]);
const RS = new Set([".rs"]);
const JVM = new Set([".java", ".kt", ".kts", ".scala"]);
const CPP = new Set([".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".hxx", ".hh"]);
const CS = new Set([".cs"]);
const ALL = new Set([...PY, ...JS, ...RS, ...JVM, ...CPP, ...CS]);

const COLORS = ["blue", "pink", "white"];

/**
 * Returns the lowercase file extension.
 * @param {string} path - File path.
 * @returns {string}
 */
function ext(path) {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i).toLowerCase() : "";
}

/**
 * Shortens a file path to its last N segments.
 * @param {string} path - File path to shorten.
 * @param {number} [levels=2] - Number of trailing path segments to keep.
 * @returns {string} Shortened path, or the original if it has fewer segments than levels.
 */
function shorten(path, levels = 2) {
  const parts = path.split("/");
  return parts.length > levels ? parts.slice(-levels).join("/") : path;
}

/**
 * Matches Regex and returns first match group.
 * @param {string} pattern - Regex pattern.
 * @param {string} source - Text to search.
 * @returns {string[]} Array of first capture group values from each match.
 */
function findAll(pattern, source) {
  const out = [];
  let m;
  const re = new RegExp(pattern, "gm");
  while ((m = re.exec(source)) !== null) out.push(m[1]);
  return out;
}

/**
 * Extracts class names defined in Python.
 * @param {string} source - Raw Python text.
 * @returns {string[]} List of class names.
 */
function pyClasses(source) {
  return findAll(/^\s*class\s+([A-Za-z_][A-Za-z0-9_]*)/.source, source);
}

/**
 * Extracts class names, named React components, and capitalized constructor functions from JS/TS source.
 * @param {string} source - Raw JS/TS text.
 * @returns {string[]} Deduplicated list of names.
 */
function jsClasses(source) {
  const names = new Set();
  for (const pat of [
    /\bclass\s+([A-Za-z][A-Za-z0-9_]*)/.source,
    /\bfunction\s+([A-Z][A-Za-z0-9_]*)\s*\(/.source,
    /\bconst\s+([A-Z][A-Za-z0-9_]*)\s*=\s*(?:React\.(?:memo|forwardRef)\s*\(\s*)?(?:\([^)]*\)|[a-z_]\w*)\s*=>/
      .source,
  ]) {
    for (const n of findAll(pat, source)) names.add(n);
  }
  return [...names];
}

/**
 * Extracts class or type names from source.
 * @param {string} e - Lowercase file extension.
 * @param {string} source - Raw text.
 * @returns {string[]} List of extracted type names.
 */
function classesFor(e, source) {
  if (PY.has(e)) return pyClasses(source);
  if (JS.has(e)) return jsClasses(source);
  if (RS.has(e))
    return findAll(
      /\b(?:struct|enum|trait)\s+([A-Za-z][A-Za-z0-9_]*)/.source,
      source,
    );
  if (JVM.has(e))
    return findAll(
      /\b(?:class|interface|enum|object)\s+([A-Za-z][A-Za-z0-9_]*)/.source,
      source,
    );
  if (CPP.has(e))
    return findAll(
      /\b(?:class|struct|union)\s+([A-Za-z][A-Za-z0-9_]*)\b(?:\s*:[^{;]*)?\s*\{/
        .source,
      source,
    );
  if (CS.has(e))
    return findAll(
      /\b(?:class|interface|struct|enum|record(?:\s+(?:class|struct))?)\s+([A-Za-z][A-Za-z0-9_]*)/
        .source,
      source,
    );
  return [];
}

/**
 * Counts occurrences of a name in source text.
 * @param {string} name - To search for.
 * @param {string} source - Text to search.
 * @returns {number} Number of occurrences.
 */
function countRefs(name, source) {
  return (
    source.match(
      new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"),
    ) || []
  ).length;
}

/**
 * Scans a map of source files and builds a class reference graph.
 * NODE => CLASS
 * EDGE => REFERENCE
 * @param {Record<string, string>} files - Map of file path to content.
 * @returns {{ nodes: object[], edges: object[] }} The created graph.
 */
export function scanObjectMode(files) {
  const seen = new Set();
  const classMeta = new Map();

  for (const [path, content] of Object.entries(files).sort()) {
    const e = ext(path);
    if (!ALL.has(e)) continue;
    for (const name of classesFor(e, content)) {
      if (!seen.has(name)) {
        classMeta.set(name, { path, uid: `${path}::${name}` });
        seen.add(name);
      }
    }
  }

  const classNames = [...classMeta.keys()].sort();
  if (classNames.length === 0) return { nodes: [], edges: [] };

  const nameToUid = new Map(classNames.map((n) => [n, classMeta.get(n).uid]));

  const nodes = classNames.map((name, i) => ({
    id: nameToUid.get(name),
    title: name,
    subtitle: shorten(classMeta.get(name).path),
    color: COLORS[i % COLORS.length],
  }));

  const edgeMap = new Map();

  for (const [path, content] of Object.entries(files)) {
    const e = ext(path);
    if (!ALL.has(e)) continue;

    const here = new Set(
      classesFor(e, content).filter((n) => nameToUid.has(n)),
    );

    for (const target of classNames) {
      if (here.has(target)) continue;
      const nRefs = countRefs(target, content);
      if (nRefs === 0) continue;
      const toUid = nameToUid.get(target);
      for (const src of here) {
        const key = `${nameToUid.get(src)}\0${toUid}`;
        edgeMap.set(key, (edgeMap.get(key) || 0) + nRefs);
      }
    }
  }

  const edges = [...edgeMap.entries()]
    .filter(([, c]) => c > 0)
    .map(([key, count]) => {
      const sep = key.indexOf("\0");
      return {
        from: key.slice(0, sep),
        to: key.slice(sep + 1),
        label: String(count),
        count,
      };
    });

  return { nodes, edges };
}
