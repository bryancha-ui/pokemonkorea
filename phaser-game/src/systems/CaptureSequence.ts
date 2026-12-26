import type Phaser from 'phaser';
import type { CaptureStage, CaptureState } from '../engine3d/CaptureBall';
import { withContext } from './UiSfx';

// ── The rhythm of a catch ────────────────────────────────────────────────────
// Throw, strike, light, silence, and then the wait. One clock for battles and the
// open field; whoever shows it is handed the current moment and draws it.

export interface CaptureScript {
  ballKey: string;
  caught: boolean;
  /** How often it rocks before the answer. */
  shakes: number;
  /** Skip the flight: the Ball has already reached its target. */
  landed?: boolean;
  draw(state: CaptureState): void;
  /** The creature has gone completely into the Ball. */
  taken(): void;
  /** Locked, or thrown open. Runs as that moment begins. */
  verdict?(caught: boolean): void;
  done(): void;
}

type Note = [type: OscillatorType, from: number, to: number, at: number, len: number, gain: number];
function play(scene: Phaser.Scene, notes: Note[], hiss?: [at: number, len: number, from: number, to: number, gain: number]): void {
  withContext(scene, (ac, t0) => {
    for (const [type, from, to, at, len, gain] of notes) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + at;
      o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.012, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
    }
    if (hiss) {
      const [at, len, from, to, gain] = hiss, n = Math.floor(ac.sampleRate * len), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(from, t0 + at); f.frequency.exponentialRampToValueAtTime(to, t0 + at + len); g.gain.value = gain;
      s.connect(f).connect(g).connect(ac.destination); s.start(t0 + at);
    }
  });
}
const SOUND = {
  throw: (s: Phaser.Scene) => play(s, [], [0, 0.42, 500, 2400, 0.22]),
  strike: (s: Phaser.Scene) => play(s, [['triangle', 320, 120, 0, 0.12, 0.3], ['square', 1500, 700, 0, 0.04, 0.05]], [0, 0.10, 2600, 900, 0.22]),
  absorb: (s: Phaser.Scene) => play(s, [['sine', 240, 1250, 0.05, 0.72, 0.09], ['sine', 362, 1880, 0.10, 0.66, 0.06], ['triangle', 480, 2500, 0.18, 0.56, 0.03]], [0, 0.78, 700, 5200, 0.10]),
  shut: (s: Phaser.Scene) => play(s, [['triangle', 210, 90, 0, 0.10, 0.34], ['square', 2100, 1200, 0, 0.03, 0.06]]),
  land: (s: Phaser.Scene) => play(s, [['sine', 150, 58, 0, 0.16, 0.34], ['triangle', 420, 240, 0, 0.05, 0.12], ['sine', 130, 60, 0.22, 0.10, 0.14]]),
  rock: (s: Phaser.Scene, i: number) => play(s, [['triangle', 300 + i * 26, 180, 0, 0.07, 0.24], ['triangle', 250 + i * 26, 150, 0.17, 0.07, 0.16], ['sine', 92, 60, 0, 0.12, 0.2]]),
  open: (s: Phaser.Scene) => play(s, [['triangle', 240, 110, 0, 0.08, 0.2], ['sine', 1400, 420, 0.03, 0.5, 0.08], ['sine', 2100, 640, 0.05, 0.42, 0.05]], [0.02, 0.4, 4200, 900, 0.12]),
  caught: (s: Phaser.Scene) => play(s, [['square', 2600, 1700, 0, 0.035, 0.09], ['triangle', 190, 90, 0, 0.10, 0.3], ['sine', 784, 782, 0.10, 0.5, 0.13], ['sine', 988, 986, 0.19, 0.5, 0.12], ['sine', 1175, 1173, 0.28, 0.6, 0.12], ['sine', 1568, 1565, 0.38, 1.0, 0.13], ['triangle', 392, 391, 0.38, 0.9, 0.07]]),
  broke: (s: Phaser.Scene) => play(s, [['sawtooth', 480, 90, 0, 0.22, 0.10], ['triangle', 160, 50, 0, 0.30, 0.34]], [0, 0.36, 1800, 380, 0.34]),
};

export const captureSound = (scene: Phaser.Scene, which: 'throw' | 'strike' | 'open'): void => SOUND[which](scene);

export function runCapture(scene: Phaser.Scene, c: CaptureScript): void {
  let alive = true;
  scene.events.once('shutdown', () => { alive = false; });
  const beat = (stage: CaptureStage, ms: number, next: () => void, side?: number) => {
    if (!alive) return;
    c.draw({ stage, k: 0, ballKey: c.ballKey, side });
    scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: tw => { if (alive) c.draw({ stage, k: tw.getValue() ?? 0, ballKey: c.ballKey, side }); }, onComplete: () => { if (alive) next(); } });
  };
  let gone = false;
  const wait = (i: number): void => {
    // The pause before each rock grows, because that is where the hope is
    beat('rest', 330 + i * 90, () => {
      if (i >= c.shakes) { answer(); return; }
      SOUND.rock(scene, i);
      beat('shake', 560, () => wait(i + 1), i % 2 ? -1 : 1);
    });
  };
  const answer = () => {
    c.verdict?.(c.caught);
    if (c.caught) { SOUND.caught(scene); beat('caught', 1150, c.done); }
    else { SOUND.broke(scene); beat('break', 620, c.done); }
  };
  const strike = () => { SOUND.strike(scene); beat('strike', 260, () => {
    SOUND.absorb(scene);
    beat('absorb', 900, () => {
      if (!gone) { gone = true; c.taken(); }
      SOUND.shut(scene);
      scene.time.delayedCall(230, () => { if (alive) SOUND.land(scene); });
      beat('drop', 520, () => wait(0));
    });
  }); };
  if (c.landed) strike();
  else { SOUND.throw(scene); beat('flight', 560, strike); }
}
