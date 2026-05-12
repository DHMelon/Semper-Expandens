import { fetchRepoFiles } from "./scanner/fetcher.js";
import { scanObjectMode } from "./scanner/scanner.js";

/**
 * Fetches and scans a GitHub repo.
 * @param {string} repoUrl - GitHub repo URL.
 * @param {Object} [options]
 * @param {string} [options.token] token - Access token no UI input yet.
 * @param {(done: number, total: number) => void} [options.onProgress] - Progress callback ran after each file is fetched.
 * @returns {Promise<{ nodes: object[], edges: object[] }>} The scanned class reference graph.
 */
export async function fetchGraph(repoUrl, { token, onProgress } = {}) {
  const files = await fetchRepoFiles(repoUrl, token, onProgress);
  return scanObjectMode(files);
}
