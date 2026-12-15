// Compose navigation cancellation with a finite request lifetime. The stable
// controller is checked by callers so a timeout still displays a retry state.
export function groupReadSignal(controller: AbortController, timeout = 12000) {
  return AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]);
}
