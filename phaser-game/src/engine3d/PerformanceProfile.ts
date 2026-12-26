export interface PerformanceProfile {
  /** Phones, tablets, or the explicit touch QA shell. */
  mobile: boolean;
  /** Devices where two simultaneous WebGL renderers need a conservative budget. */
  constrained: boolean;
  target3DFps: number;
  paused3DFps: number;
  shadowFps: number;
  maxPixelRatio: number;
  minPixelRatio: number;
  textureAnisotropy: number;
}

let cached: PerformanceProfile | null = null;

/**
 * A single capability profile shared by the Phaser/Three integration. It never
 * removes scene content: lower-budget devices keep the same scene composition,
 * lighting, sky and effects, but render the 3D underlay at a steadier cadence
 * and let its internal resolution adapt when the browser misses its frame budget.
 */
export function performanceProfile(): PerformanceProfile {
  if (cached) return cached;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const forcedTouch = new URLSearchParams(location.search).has('touch');
  const ipadDesktopMode = /Macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1;
  const mobileUa = /iPhone|iPad|iPod|Android|Mobile/i.test(nav.userAgent);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const mobile = forcedTouch || ipadDesktopMode || mobileUa || (coarsePointer && nav.maxTouchPoints > 0);
  const lowMemory = nav.deviceMemory !== undefined && nav.deviceMemory <= 4;
  const fewCores = nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4;
  const constrained = mobile || lowMemory || fewCores;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  // Pairing <=1.5x internal pixel ratio with MSAA + CAS micro-sharpening
  // preserves Retina edge clarity while cutting HiDPI fragment fill load across
  // dual WebGL canvases.
  const maxPixelRatio = Math.min(dpr, mobile ? 1.25 : constrained ? 1.32 : 1.5);

  cached = {
    mobile,
    constrained,
    // Phaser gameplay and UI remain at 60 Hz. Only the expensive 3D underlay
    // is cadence-limited on mobile, which removes GPU stalls without slowing
    // movement, battle logic, dialogue, input, or audio.
    target3DFps: mobile ? 30 : constrained ? 45 : 60,
    paused3DFps: mobile ? 10 : 15,
    // Limbs now move every frame; a slow shadow visibly trails the feet.
    shadowFps: mobile ? 12 : constrained ? 15 : 24,
    maxPixelRatio,
    minPixelRatio: Math.min(maxPixelRatio, 0.85),
    // Preserve oblique ground/model clarity while saving mobile texture bandwidth.
    textureAnisotropy: mobile ? 4 : 8,
  };
  return cached;
}
