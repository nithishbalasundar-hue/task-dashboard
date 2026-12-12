import {
  DEFAULT_DATA,
  getExamChapters,
  getIncludedChapters,
  getNextRevisionDate,
  getProgress,
  getTestAccuracy,
  makeStudySession,
} from './studyData';
import { FOCUS_DURATION_SECONDS, restoreFocusTimer } from './focusTimer';

describe('study data helpers', () => {
  it('keeps chapter completion separate for each exam', () => {
    const firstChapter = getExamChapters('main')[0];
    const data = {
      completed: {
        main: [firstChapter.id],
        advanced: [],
        boards: [],
      },
    };

    expect(getProgress(data, 'main', [firstChapter])).toBe(100);
    expect(getProgress(data, 'advanced', [firstChapter])).toBe(0);
    expect(getProgress(DEFAULT_DATA, 'main', [])).toBe(0);
  });

  it('limits the board tracker to Class 12 and excludes English from JEE', () => {
    expect(getExamChapters('boards').every((chapter) => chapter.grade === 12)).toBe(true);
    expect(getExamChapters('main').some((chapter) => chapter.subject === 'english')).toBe(false);
  });

  it('uses independent chapter portions for each exam, including an explicitly empty portion', () => {
    const mainChapter = getExamChapters('main')[0];
    const advancedChapter = getExamChapters('advanced').find((chapter) => chapter.id !== mainChapter.id);
    const data = { syllabusByExam: { main: [mainChapter.id], advanced: [] } };

    expect(getIncludedChapters(data, 'main')).toEqual([mainChapter]);
    expect(getIncludedChapters(data, 'advanced')).toEqual([]);
    expect(getIncludedChapters(DEFAULT_DATA, 'boards').length).toBeGreaterThan(0);
    expect(getIncludedChapters(data, 'main')).not.toContain(advancedChapter);
  });

  it('schedules the next revision from the highest completed stage and stops after six', () => {
    expect(getNextRevisionDate([
      { date: '2026-01-01' },
      { date: '' },
      { date: '2026-01-10' },
      { date: '' },
      { date: '' },
      { date: '' },
    ])).toBe(new Date('2026-01-17T12:00:00').toISOString());
    expect(getNextRevisionDate(Array.from({ length: 6 }, () => ({ date: '2026-01-01' })))).toBe('');
    expect(getNextRevisionDate(Array.from({ length: 6 }, () => ({ date: '' })))).toBe('');
  });

  it('calculates question accuracy from attempts and falls back to the recorded score', () => {
    expect(getTestAccuracy(6, 2, 1, 4)).toBe(75);
    expect(getTestAccuracy(0, 0, 15, 20)).toBe(75);
  });

  it('restores a running focus timer from its deadline after the page is reopened', () => {
    expect(restoreFocusTimer({ running: true, endsAt: 160000 }, 100000)).toEqual({
      running: true,
      remainingSeconds: 60,
      endsAt: 160000,
    });
    expect(restoreFocusTimer({ running: true, endsAt: 90000 }, 100000)).toEqual({
      running: false,
      remainingSeconds: 0,
      endsAt: null,
    });
    expect(restoreFocusTimer({ running: false, remainingSeconds: 42 }, 100000).remainingSeconds).toBe(42);
    expect(restoreFocusTimer(null).remainingSeconds).toBe(FOCUS_DURATION_SECONDS);
  });

  it('retains the selected exam and a positive duration on a logged session', () => {
    const date = new Date('2026-12-12T10:00:00.000Z');
    const session = makeStudySession({
      subject: 'physics',
      chapterId: 'physics-12-01',
      exam: 'advanced',
      minutes: 0,
      date,
    });

    expect(session.exam).toBe('advanced');
    expect(session.minutes).toBe(1);
    expect(session.date).toBe(date.toISOString());
  });
});
