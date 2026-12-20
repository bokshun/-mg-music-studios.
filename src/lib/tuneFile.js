// Small rules for the "Tune a vocal" tool, which tunes a recording made somewhere else (a file the person picks).
// The tuning itself is the same code the Vocal Practice Room uses (tuneTake.js); nothing there is changed.
export const TUNE_FILE_MAX_MINUTES = 6;

// Returns an error message when the recording is too long to tune in the browser, otherwise ''.
export function checkTuneLength(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'That file has no sound in it.';
  if (seconds > TUNE_FILE_MAX_MINUTES * 60) return `That recording is longer than ${TUNE_FILE_MAX_MINUTES} minutes. Cut it down to the vocal part and try again.`;
  return '';
}

// "My verse.mp3" -> "My verse - tuned"
export function tunedName(fileName) {
  const base = String(fileName || 'Vocal').replace(/\.[^.]+$/, '').trim() || 'Vocal';
  return `${base} - tuned`;
}

// "My verse - tuned" -> "My verse-tuned.wav" (letters, digits, spaces and . _ - only)
export function tunedFileName(name) {
  return `${String(name).replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/ - /g, '-') || 'vocal-tuned'}.wav`;
}
