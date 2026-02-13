/**
 * Format a USD cost value for display.
 * Shows enough decimal places to be meaningful for small amounts.
 * Examples: "$0.0042", "$1.23", "$0.00"
 */
export function formatCost(usd: number): string {
  if (usd === 0) {
    return '$0.00';
  }
  if (usd < 0.01) {
    return '$' + usd.toFixed(4);
  }
  if (usd < 1) {
    return '$' + usd.toFixed(4);
  }
  return '$' + usd.toFixed(2);
}

/**
 * Format a duration in milliseconds to a human-readable string.
 * Examples: "0.3s", "2.3s", "1m 23s", "5m 0s"
 */
export function formatDuration(ms: number): string {
  if (ms < 0) {
    return '0s';
  }
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) {
    return totalSeconds.toFixed(1) + 's';
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}m ${seconds}s`;
}

/**
 * Convert a timestamp to a relative "time ago" string.
 * Examples: "just now", "12s ago", "2m ago", "1h ago"
 */
export function timeAgo(timestamp: number): string {
  const now = Date.now();
  const diffMs = now - timestamp;

  if (diffMs < 0) {
    return 'just now';
  }

  const diffSeconds = Math.floor(diffMs / 1000);
  if (diffSeconds < 5) {
    return 'just now';
  }
  if (diffSeconds < 60) {
    return `${diffSeconds}s ago`;
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}
