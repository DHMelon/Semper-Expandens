const GITHUB_URL = /github\.com[:/]+([^/\s]+)\/([^/\s.]+?)(?:\.git)?(?:\/.*)?$/;

/**
 * Parses a Git URL into its owner and content.
 * @param {string} url - Git URL.
 * @returns {[string, string]} tuple => [owner, repo].
 * @throws {Error} if the fetch causes an error.
 */
export function parseRepoUrl(url) {
  const m = GITHUB_URL.exec(url.trim());
  if (!m) throw new Error(`Could not parse GitHub URL: ${url}`);
  return [m[1], m[2]];
}

/**
 * Builds the request header for Git.
 * @param {string} [token] - Access token no UI input yet.
 * @returns {Record<string, string>} Headers object.
 */
function ghHeaders(token) {
  const h = { Accept: "application/vnd.github+json" };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

/**
 * Fetches a GitHub API endpoint and returns parsed JSON response.
 * @param {string} url - The Git endpoint to fetch.
 * @param {string} [token] - Access token no UI input yet.
 * @returns {Promise<any>} JSON body.
 * @throws {Error}.
 */
async function ghFetch(url, token) {
  const res = await fetch(url, { headers: ghHeaders(token) });
  if (res.status === 403 || res.status === 429) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      data.message?.includes("rate limit")
        ? "GitHub API rate limit hit."
        : `GitHub API error ${res.status}: ${data.message || res.statusText}`,
    );
  }
  if (!res.ok)
    throw new Error(`GitHub API error ${res.status}: ${res.statusText}`);
  return res.json();
}

/**
 * Resolves the default branch of a repo.
 * @param {string} owner - Repo owner.
 * @param {string} repo - Repo name.
 * @param {string} [token] - Access token no UI input yet.
 * @returns {Promise<string>} Branch name.
 */
async function defaultBranch(owner, repo, token) {
  const data = await ghFetch(
    `https://api.github.com/repos/${owner}/${repo}`,
    token,
  );
  return data.default_branch || "main";
}

/**
 * Pulls the recursive file tree of a repo at ref.
 * @param {string} owner - Repo owner.
 * @param {string} repo - Repo name.
 * @param {string} ref - Branch, tag or SHA.
 * @param {string} [token] - Access token no UI input yet.
 * @returns {Promise<{ entries: { path: string, size: number }[], truncated: boolean }>} blob entries + truncation flag.
 */
async function listTree(owner, repo, ref, token) {
  const data = await ghFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`,
    token,
  );
  const entries = (data.tree || [])
    .filter((t) => t.type === "blob")
    .map((t) => ({ path: t.path, size: Number(t.size || 0) }));
  return { entries, truncated: Boolean(data.truncated) };
}

/**
 * Fetches the raw text of one file from a repo.
 * @param {string} owner - Repo owner.
 * @param {string} repo - Repo name.
 * @param {string} ref - Branch, tag or SHA.
 * @param {string} path - File path inside the repo.
 * @returns {Promise<string|null>} Raw text.
 */
async function fetchRawFile(owner, repo, ref, path) {
  const res = await fetch(
    `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${encodeURIComponent(path)}`,
  );
  if (!res.ok) return null;
  return res.text();
}

const CODE_EXTS = new Set([
  ".py",
  ".pyi",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".rs",
  ".java",
  ".kt",
  ".kts",
  ".scala",
  ".c",
  ".h",
  ".cpp",
  ".cc",
  ".cxx",
  ".hpp",
  ".hxx",
  ".hh",
  ".cs",
  ".swift",
  ".m",
  ".mm",
  ".rb",
  ".php",
  ".lua",
  ".pl",
  ".pm",
  ".r",
  ".dart",
  ".ex",
  ".exs",
  ".clj",
  ".cljs",
  ".hs",
  ".lhs",
  ".ml",
  ".mli",
  ".fs",
  ".fsx",
  ".vue",
  ".svelte",
  ".astro",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".sh",
  ".bash",
  ".zsh",
  ".fish",
  ".ps1",
  ".sql",
  ".graphql",
  ".gql",
  ".proto",
]);

const SKIP_DIRS = new Set([
  "node_modules",
  "vendor",
  "__pycache__",
  ".venv",
  "venv",
  "dist",
  "build",
  "target",
  ".next",
  ".cache",
  "out",
  "Plugins",
  "plugins",
]);

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_BUDGET_BYTES = 32 * 1024 * 1024;

/**
 * Pulls the file extension off a path.
 * @param {string} path - File path.
 * @returns {string} Lowercase extension with the dot.
 */
function fileExt(path) {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i).toLowerCase() : "";
}

/**
 * Checks if a path is under a skipped directory.
 * @param {string} path - File path.
 * @returns {boolean} Flag for skip directory.
 */
function isSkipped(path) {
  return path.split("/").some((p) => SKIP_DIRS.has(p));
}

/**
 * The filtered final fetch.
 * @param {string} repoUrl - Git URL.
 * @param {string} [token] - Access token no UI input yet.
 * @param {(done: number, total: number) => void} [onProgress] - Progress callback.
 * @returns {Promise<Record<string, string>>} path => raw content.
 * @throws {Error}.
 */
export async function fetchRepoFiles(repoUrl, token, onProgress) {
  const [owner, repo] = parseRepoUrl(repoUrl);
  const ref = await defaultBranch(owner, repo, token);
  const { entries, truncated } = await listTree(owner, repo, ref, token);

  if (truncated) {
    throw new Error("This repo is too large! Try a smaller one!");
  }

  const codeEntries = entries.filter(
    (e) =>
      CODE_EXTS.has(fileExt(e.path)) &&
      !isSkipped(e.path) &&
      e.size <= MAX_FILE_BYTES,
  );

  const totalBytes = codeEntries.reduce((s, e) => s + e.size, 0);
  if (totalBytes > MAX_BUDGET_BYTES) {
    throw new Error(
      `Code files total ${Math.round(totalBytes / 1024)} KB (max 32 MB). Try a smaller repo.`,
    );
  }

  let done = 0;
  const results = await Promise.allSettled(
    codeEntries.map(async (e) => {
      const content = await fetchRawFile(owner, repo, ref, e.path);
      onProgress?.(++done, codeEntries.length);
      return { path: e.path, content };
    }),
  );

  const files = {};
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.content) {
      files[r.value.path] = r.value.content;
    }
  }
  return files;
}
