const RINGTONE_PATH = "/sounds/call-ringtone.mp3";
const WAITING_TONE_PATH = "/sounds/call-waiting.mp3";

let ringtone: HTMLAudioElement | null = null;

// Browsers refuse playback until the page has had a user gesture; the call stays visible anyway.
function play(clip: HTMLAudioElement): void {
  void clip.play().catch(() => undefined);
}

export function startRingtone(): void {
  if (!ringtone) {
    ringtone = new Audio(RINGTONE_PATH);
    ringtone.loop = true;
  }
  ringtone.currentTime = 0;
  play(ringtone);
}

export function stopRingtone(): void {
  ringtone?.pause();
}

export function playWaitingTone(): void {
  play(new Audio(WAITING_TONE_PATH));
}
