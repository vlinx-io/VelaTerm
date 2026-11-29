// Main-frame-only one-way haptic capability injected into the verified remote workspace origin.
if (window === window.top) {
  const apple = window.webkit?.messageHandlers?.VelaHaptics;
  const android = window.VelaHaptics;
  if (apple || android) {
    const allowed = new Set(['light', 'medium', 'selection', 'success', 'error']);
    window.__VELATERM_HAPTICS__ = {
      trigger(kind) {
        if (!allowed.has(kind)) return;
        try {
          if (apple) apple.postMessage({kind});
          else android.postMessage(JSON.stringify({kind}));
        } catch {
          /* Device haptics are best-effort and never surface errors. */
        }
      },
    };
  }
}
