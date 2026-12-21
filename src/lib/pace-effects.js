"use client";

const tones = {
  shift: [523.25, 659.25],
  paid: [587.33, 783.99],
  transaction: [493.88, 587.33],
  goal: [523.25, 659.25, 783.99],
};

export function playPaceSound(enabled, kind) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const play = () => {
      if (context.state !== "running") return;
      const now = context.currentTime;
      (tones[kind] ?? tones.transaction).forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + index * 0.085;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.022, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.22);
      });
      window.setTimeout(() => context.close().catch(() => {}), 700);
    };
    if (context.state === "suspended") context.resume().then(play).catch(() => context.close().catch(() => {}));
    else play();
  } catch {
    // Audio is an optional enhancement and must never interrupt a saved action.
  }
}
