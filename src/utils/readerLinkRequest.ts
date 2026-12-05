/**
 * Coalesces concurrent executions for the same logical key.
 * Starts the first operation synchronously so browser user-activation APIs
 * (notably window.open) still run inside the initiating click handler.
 * A rejected request is removed too, so a later user retry is never blocked.
 */
export function runSingleFlight<T>(
  pending: Map<string, Promise<T>>,
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing;

  let request: Promise<T>;
  try {
    // Do not defer operation with Promise.then: doing so loses transient
    // user activation and can make a legitimate external link look like a popup.
    request = Promise.resolve(operation());
  } catch (error) {
    request = Promise.reject(error);
  }

  pending.set(key, request);
  const release = () => {
    if (pending.get(key) === request) pending.delete(key);
  };
  void request.then(release, release);
  return request;
}
