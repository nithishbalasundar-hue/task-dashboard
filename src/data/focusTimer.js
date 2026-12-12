export const DEFAULT_FOCUS_MINUTES = 25;
export const DEFAULT_BREAK_MINUTES = 5;
export const FOCUS_DURATION_SECONDS = DEFAULT_FOCUS_MINUTES * 60;

export const restoreFocusTimer = (saved, now = Date.now()) => {
  const durationSeconds = Number.isFinite(Number(saved?.durationSeconds))
    ? Math.min(3 * 60 * 60, Math.max(60, Math.floor(Number(saved.durationSeconds))))
    : (saved?.mode === 'break' ? DEFAULT_BREAK_MINUTES : DEFAULT_FOCUS_MINUTES) * 60;
  const mode = saved?.mode === 'break' ? 'break' : 'focus';
  if (saved?.running && saved.endsAt !== null && saved.endsAt !== undefined && Number.isFinite(Number(saved.endsAt))) {
    const remainingSeconds = Math.max(0, Math.ceil((Number(saved.endsAt) - now) / 1000));
    return {
      running: remainingSeconds > 0,
      remainingSeconds,
      endsAt: remainingSeconds > 0 ? Number(saved.endsAt) : null,
      durationSeconds,
      mode,
      eyeBreakAt: Number.isFinite(Number(saved.eyeBreakAt)) && Number(saved.eyeBreakAt) > 0
        ? Number(saved.eyeBreakAt)
        : null,
    };
  }

  const savedSeconds = Number(saved?.remainingSeconds);
  return {
    running: false,
    remainingSeconds: Number.isFinite(savedSeconds)
      ? Math.min(durationSeconds, Math.max(0, Math.floor(savedSeconds)))
      : durationSeconds,
    endsAt: null,
    durationSeconds,
    mode,
    eyeBreakAt: null,
  };
};

export const getDailyMotivation = (date = new Date()) => {
  const messages = [
    'Small steps, repeated daily, become remarkable progress.',
    'You do not need to finish everything today—just begin the next thing.',
    'A focused hour is built from one focused minute at a time.',
    'Progress grows when you return to the work, especially on ordinary days.',
    'Make today a little easier for the future you.',
    'Every solved question teaches you something about the next one.',
    'Consistency is a quiet kind of confidence.',
    'Take a breath, choose one chapter, and give it your attention.',
    'A break is part of the plan, not a detour from it.',
    'You are allowed to learn at your own pace and still make real progress.',
    'Start where you are. One clear idea is a good beginning.',
    'Your effort today is building options for tomorrow.',
  ];
  const day = new Date(date);
  const dayNumber = Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000);
  return messages[((dayNumber % messages.length) + messages.length) % messages.length];
};
