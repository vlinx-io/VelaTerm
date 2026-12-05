//! Tracks left and right Option key presses on macOS so xterm's `macOptionIsMeta`
//! can be enabled independently per side without losing special-character input on the other.

export interface OptionMetaConfig {
  leftOptionAsMeta: boolean;
  rightOptionAsMeta: boolean;
}

export interface MacOptionTarget {
  options: { macOptionIsMeta?: boolean };
}

/**
 * Installs capture-phase window listeners that update `term.options.macOptionIsMeta`
 * according to whichever Option key(s) are currently held.
 */
export function installMacOptionKeyHandler(
  term: MacOptionTarget,
  getConfig: () => OptionMetaConfig,
  win: Window = window,
): { dispose: () => void } {
  const controller = new AbortController();
  let leftHeld = false;
  let rightHeld = false;

  const resetOptionKeys = () => {
    leftHeld = false;
    rightHeld = false;
    term.options.macOptionIsMeta = false;
  };

  const updateOptionKeys = (event: KeyboardEvent) => {
    if (!event.altKey) {
      resetOptionKeys();
      return;
    }
    if (event.code === "AltLeft") leftHeld = event.type === "keydown";
    if (event.code === "AltRight") rightHeld = event.type === "keydown";
    const { leftOptionAsMeta, rightOptionAsMeta } = getConfig();
    // Preserve character input if either of the held Option keys is set to Normal.
    term.options.macOptionIsMeta =
      (leftHeld || rightHeld) &&
      (!leftHeld || leftOptionAsMeta) &&
      (!rightHeld || rightOptionAsMeta);
  };

  const options = { capture: true, signal: controller.signal };
  win.addEventListener("keydown", updateOptionKeys, options);
  win.addEventListener("keyup", updateOptionKeys, options);
  win.addEventListener("blur", resetOptionKeys, { signal: controller.signal });

  return {
    dispose: () => controller.abort(),
  };
}
