// Win and lose are recordings. The small taps are made here so they play without delay.
// Phones keep sound blocked until the player lifts a finger off the screen, and only
// unblock the audio context that was woken at that moment. So everything plays through one.
let context;
const recordings = {};

function wake() {
  if (!sound.on) return;
  try {
    if (!context) {
      context = new AudioContext();
      for (const name of ["win", "lose"]) {
        recordings[name] = fetch(`sounds/${name}.wav`)
          .then((file) => file.arrayBuffer())
          .then((data) => context.decodeAudioData(data))
          .catch(() => null);
      }
    }
    if (context.state !== "running") context.resume().catch(() => {});
  } catch { /* no audio device */ }
}

for (const event of ["pointerup", "touchend", "click", "keydown"]) document.addEventListener(event, wake, true);

function knock(pitch, length, volume) {
  if (!sound.on || context?.state !== "running") return;
  const now = context.currentTime;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(pitch, now);
  tone.frequency.exponentialRampToValueAtTime(pitch * .6, now + length);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + length);
  tone.connect(gain).connect(context.destination);
  tone.start(now);
  tone.stop(now + length);
}

async function play(name) {
  const recording = await recordings[name];
  if (!sound.on || !recording || context.state !== "running") return;
  const source = context.createBufferSource();
  source.buffer = recording;
  source.connect(context.destination);
  source.start();
}

export const sound = {
  on: true,
  tap: () => knock(260, .05, .06),
  no: () => knock(130, .16, .16),
  flip: (mark) => knock({ correct: 620, present: 470, absent: 220 }[mark], .1, .1),
  win: () => play("win"),
  lose: () => play("lose"),
};
