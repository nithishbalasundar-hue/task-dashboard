export const FOCUS_DURATION_SECONDS = 25 * 60;

export const restoreFocusTimer = (saved, now = Date.now()) => {
  if (saved?.running && saved.endsAt !== null && saved.endsAt !== undefined && Number.isFinite(Number(saved.endsAt))) {
    const remainingSeconds = Math.max(0, Math.ceil((Number(saved.endsAt) - now) / 1000));
    return {
      running: remainingSeconds > 0,
      remainingSeconds,
      endsAt: remainingSeconds > 0 ? Number(saved.endsAt) : null,
    };
  }

  const savedSeconds = Number(saved?.remainingSeconds);
  return {
    running: false,
    remainingSeconds: Number.isFinite(savedSeconds)
      ? Math.min(FOCUS_DURATION_SECONDS, Math.max(0, Math.floor(savedSeconds)))
      : FOCUS_DURATION_SECONDS,
    endsAt: null,
  };
};
