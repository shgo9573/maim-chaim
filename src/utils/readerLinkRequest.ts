/**
 * Coalesces concurrent executions for the same logical key.
 * A rejected request is removed too, so a later user retry is never blocked.
 */
export function runSingleFlight<T>(
  pending: Map<string, Promise<T>>,
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing;

  const request = Promise.resolve().then(operation);
  pending.set(key, request);
  const release = () => {
    if (pending.get(key) === request) pending.delete(key);
  };
  void request.then(release, release);
  return request;
}
