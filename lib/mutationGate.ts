// Synchronous per-panel gate, including two events before React paints.
export function createMutationGate() {
  let running = false;
  return {
    get busy() { return running; },
    begin(): (() => void) | null {
      if (running) return null;
      running = true;
      let finished = false;
      return () => {
        if (finished) return;
        finished = true;
        running = false;
      };
    },
  };
}
