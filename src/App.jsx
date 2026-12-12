import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AcademicCapIcon,
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  DocumentArrowUpIcon,
  DocumentTextIcon,
  FireIcon,
  FolderIcon,
  HomeIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SparklesIcon,
  SunIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  CHAPTERS,
  DEFAULT_DATA,
  EXAMS,
  getExamChapters,
  getIncludedChapters,
  getNextRevisionDate,
  getProgress,
  getTestAccuracy,
  makeStudySession,
  CURRICULUM_SOURCES,
  SOURCE_LINKS,
  SUBJECTS,
} from './data/studyData';
import {
  clearVault,
  deleteVaultFile,
  getVaultFileFormat,
  getVaultFile,
  listVaultFiles,
  saveVaultFile,
  updateVaultFile,
} from './common/utils/fileVault';
import {
  DEFAULT_BREAK_MINUTES,
  DEFAULT_FOCUS_MINUTES,
  FOCUS_DURATION_SECONDS,
  getDailyMotivation,
  restoreFocusTimer,
} from './data/focusTimer';

const STORAGE_KEY = 'jee-cbse-study-os-v1';
const TIMER_STORAGE_KEY = `${STORAGE_KEY}-focus-timer`;
const PAGE_LINKS = [
  { id: 'overview', label: 'Overview', icon: HomeIcon },
  { id: 'syllabus', label: 'Syllabus', icon: BookOpenIcon },
  { id: 'revision', label: 'Revision centre', icon: ArrowPathIcon },
  { id: 'recall', label: 'Recall cards', icon: SparklesIcon },
  { id: 'analytics', label: 'Study analytics', icon: ChartBarIcon },
  { id: 'resources', label: 'Study library', icon: FolderIcon },
];
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const parseTimestamp = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return 0;
  if (!/^\d{1,2}(?::\d{1,2}){0,2}$/.test(raw)) return null;
  const parts = raw.split(':').map(Number);
  if (parts.some((part, index) => !Number.isInteger(part) || part < 0 || (index > 0 && part > 59))) return null;
  return parts.reduce((seconds, part) => seconds * 60 + part, 0);
};
const getYouTubeEmbedUrl = (bookmark) => {
  try {
    const url = new URL(bookmark.url);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const playlist = url.searchParams.get('list');
    const videoId = host === 'youtu.be'
      ? url.pathname.slice(1).split('/')[0]
      : url.searchParams.get('v') || url.pathname.match(/\/(?:embed|shorts)\/([^/]+)/)?.[1];
    if (playlist && /^[\w-]{8,80}$/.test(playlist)) return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlist)}`;
    if (!videoId || !/^[\w-]{6,20}$/.test(videoId)) return '';
    const embed = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`);
    if (bookmark.seconds) embed.searchParams.set('start', String(bookmark.seconds));
    return embed.href;
  } catch {
    return '';
  }
};

const normalizeData = (value) => {
  const parsed = value?.data || value;
  if (!isRecord(parsed)) {
    throw new Error('This file does not contain a Study OS backup.');
  }
  const completed = Object.fromEntries(
    Object.entries(isRecord(parsed.completed) ? parsed.completed : {})
      .map(([exam, ids]) => [exam, Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []]),
  );
  const syllabusByExam = Object.fromEntries(
    Object.entries(isRecord(parsed.syllabusByExam) ? parsed.syllabusByExam : {})
      .filter(([exam, chapters]) => EXAMS.some((item) => item.id === exam) && Array.isArray(chapters))
      .map(([exam, chapters]) => [exam, chapters.filter((id) => typeof id === 'string')]),
  );
  const notes = {
    ...DEFAULT_DATA.notes,
    ...Object.fromEntries(
    Object.entries(isRecord(parsed.notes) ? parsed.notes : {})
      .filter(([, note]) => typeof note === 'string'),
    ),
  };
  const bookmarks = Object.fromEntries(
    Object.entries(isRecord(parsed.bookmarks) ? parsed.bookmarks : {})
      .map(([chapterId, items]) => [
        chapterId,
        (Array.isArray(items) ? items : []).filter((item) => {
          if (!isRecord(item) || typeof item.url !== 'string') return false;
          try {
            const url = new URL(item.url);
            return ['youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname.toLowerCase().replace(/^www\./, '')) &&
              ['https:', 'http:'].includes(url.protocol);
          } catch {
            return false;
          }
        }).map((item) => ({ id: String(item.id || Date.now()), title: String(item.title || 'YouTube bookmark'), url: item.url, seconds: Number.isFinite(Number(item.seconds)) ? Math.max(0, Math.floor(Number(item.seconds))) : 0 })),
      ]),
  );
  const revisions = Object.fromEntries(
    Object.entries(isRecord(parsed.revisions) ? parsed.revisions : {})
      .filter(([, revision]) => isRecord(revision))
      .map(([key, revision]) => {
        const oldRecords = Array.isArray(revision.records)
          ? revision.records
          : (Array.isArray(revision.history) ? revision.history.map((date) => ({ date, note: '' })) : []);
        const records = Array.from({ length: 6 }, (_, index) => {
          const record = oldRecords[index];
          if (!isRecord(record)) return { date: '', note: '' };
          const parsedDate = typeof record.date === 'string' ? record.date.slice(0, 10) : '';
          return {
            date: /^\d{4}-\d{2}-\d{2}$/.test(parsedDate) && !Number.isNaN(Date.parse(`${parsedDate}T12:00:00`)) ? parsedDate : '',
            note: typeof record.note === 'string' ? record.note.slice(0, 3000) : '',
          };
        });
        const normalizeCycle = (cycle) => {
          if (!isRecord(cycle) || !Array.isArray(cycle.records)) return null;
          const cycleRecords = Array.from({ length: 6 }, (_, index) => {
            const record = cycle.records[index];
            const date = typeof record?.date === 'string' ? record.date.slice(0, 10) : '';
            return {
              date: /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T12:00:00`)) ? date : '',
              note: typeof record?.note === 'string' ? record.note.slice(0, 3000) : '',
            };
          });
          return { records: cycleRecords, completedAt: typeof cycle.completedAt === 'string' ? cycle.completedAt : '' };
        };
        const cycles = (Array.isArray(revision.cycles) ? revision.cycles : []).map(normalizeCycle).filter(Boolean);
        const legacyCycles = !Array.isArray(revision.records)
          ? Array.from({ length: Math.ceil(Math.max(0, oldRecords.length - 6) / 6) }, (_, cycleIndex) => ({
            records: Array.from({ length: 6 }, (_, index) => {
              const record = oldRecords[cycleIndex * 6 + index + 6];
              const date = typeof record === 'string' ? record.slice(0, 10) : typeof record?.date === 'string' ? record.date.slice(0, 10) : '';
              return { date: /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T12:00:00`)) ? date : '', note: '' };
            }),
            completedAt: '',
          }))
          : [];
        return [
          key,
          {
            ...revision,
            chapterId: revision.chapterId || key.split(':').pop(),
            examId: EXAMS.some((exam) => exam.id === revision.examId) ? revision.examId : (key.split(':')[0] || 'boards'),
            records,
            cycles: [...cycles, ...legacyCycles],
            nextDate: getNextRevisionDate(records),
          },
        ];
      }),
  );
  const sessions = (Array.isArray(parsed.sessions) ? parsed.sessions : [])
    .filter((session) => isRecord(session) && Number.isFinite(Number(session.minutes)) && Number(session.minutes) > 0 && !Number.isNaN(Date.parse(session.date)))
    .map((session) => ({
      ...session,
      id: String(session.id || Date.now()),
      exam: EXAMS.some((exam) => exam.id === session.exam) ? session.exam : DEFAULT_DATA.exam,
      subject: SUBJECTS.some((subject) => subject.id === session.subject) ? session.subject : SUBJECTS[0].id,
      minutes: Math.min(1440, Number(session.minutes)),
      date: new Date(session.date).toISOString(),
    }));
  const tests = (Array.isArray(parsed.tests) ? parsed.tests : [])
    .filter((test) => isRecord(test) && Number.isFinite(Number(test.score)) && Number.isFinite(Number(test.outOf)) && Number(test.outOf) > 0 && Number(test.score) >= 0 && Number(test.score) <= Number(test.outOf) && !Number.isNaN(Date.parse(test.date)))
    .map((test) => ({
      ...test,
      id: String(test.id || Date.now()),
      title: String(test.title || 'Practice test'),
      exam: EXAMS.some((exam) => exam.id === test.exam) ? test.exam : DEFAULT_DATA.exam,
      subject: SUBJECTS.some((subject) => subject.id === test.subject) ? test.subject : SUBJECTS[0].id,
      score: Number(test.score),
      outOf: Number(test.outOf),
      chapterId: typeof test.chapterId === 'string' ? test.chapterId : '',
      correct: Number.isInteger(Number(test.correct)) ? Math.max(0, Number(test.correct)) : 0,
      incorrect: Number.isInteger(Number(test.incorrect)) ? Math.max(0, Number(test.incorrect)) : 0,
      unattempted: Number.isInteger(Number(test.unattempted)) ? Math.max(0, Number(test.unattempted)) : 0,
      accuracy: Number.isFinite(Number(test.accuracy)) ? Math.max(0, Math.min(100, Number(test.accuracy))) : Number(test.score) / Number(test.outOf) * 100,
      timeMinutes: Number.isInteger(Number(test.timeMinutes)) && Number(test.timeMinutes) >= 0 ? Number(test.timeMinutes) : null,
      date: new Date(test.date).toISOString(),
    }));
  const mistakes = (Array.isArray(parsed.mistakes) ? parsed.mistakes : [])
    .filter((mistake) => isRecord(mistake) && typeof mistake.reason === 'string' && !Number.isNaN(Date.parse(mistake.date)))
    .map((mistake) => ({
      ...mistake,
      id: String(mistake.id || Date.now()),
      reason: mistake.reason.slice(0, 300),
      fix: typeof mistake.fix === 'string' ? mistake.fix.slice(0, 3000) : '',
      exam: EXAMS.some((exam) => exam.id === mistake.exam) ? mistake.exam : DEFAULT_DATA.exam,
      date: new Date(mistake.date).toISOString(),
      resolved: Boolean(mistake.resolved),
    }));
  const flashcards = (Array.isArray(parsed.flashcards) ? parsed.flashcards : DEFAULT_DATA.flashcards)
    .filter((card) => isRecord(card) && typeof card.front === 'string' && typeof card.back === 'string')
    .map((card) => ({
      ...card,
      id: String(card.id || Date.now()),
      front: card.front.slice(0, 1000),
      back: card.back.slice(0, 10000),
      exam: EXAMS.some((exam) => exam.id === card.exam) ? card.exam : DEFAULT_DATA.exam,
    }));
  const materialsChecklist = Object.fromEntries(
    Object.entries(isRecord(parsed.materialsChecklist) ? parsed.materialsChecklist : {})
      .filter(([, value]) => isRecord(value))
      .map(([key, value]) => [key, { pyq: Boolean(value.pyq), book: Boolean(value.book) }]),
  );
  const reminders = (Array.isArray(parsed.reminders) ? parsed.reminders : [])
    .filter((reminder) => isRecord(reminder) && typeof reminder.title === 'string' && !Number.isNaN(Date.parse(reminder.dueAt)))
    .map((reminder) => ({
      id: String(reminder.id || Date.now()),
      title: reminder.title.slice(0, 120),
      dueAt: new Date(reminder.dueAt).toISOString(),
      done: Boolean(reminder.done),
      notified: Boolean(reminder.notified),
    }));
  const waterLogs = (Array.isArray(parsed.waterLogs) ? parsed.waterLogs : [])
    .filter((log) => isRecord(log) && typeof log.date === 'string' && !Number.isNaN(Date.parse(log.date)))
    .map((log) => ({ id: String(log.id || Date.now()), date: new Date(log.date).toISOString() }));
  const preferences = isRecord(parsed.preferences) ? parsed.preferences : {};
  return {
    ...DEFAULT_DATA,
    ...parsed,
    exam: EXAMS.some((exam) => exam.id === parsed.exam) ? parsed.exam : DEFAULT_DATA.exam,
    schemaVersion: 1,
    completed,
    syllabusByExam,
    notes,
    bookmarks,
    revisions,
    sessions,
    questionCounts: Object.fromEntries(
      Object.entries(isRecord(parsed.questionCounts) ? parsed.questionCounts : {})
        .map(([key, count]) => [key, Math.max(0, Math.min(1000000, Number(count) || 0))]),
    ),
    mistakes,
    tests,
    flashcards,
    goalMinutes: Number.isFinite(Number(parsed.goalMinutes))
      ? Math.min(1440, Math.max(0, Number(parsed.goalMinutes)))
      : DEFAULT_DATA.goalMinutes,
    theme: parsed.theme === 'light' ? 'light' : 'dark',
    lastBackupAt: typeof parsed.lastBackupAt === 'string' && !Number.isNaN(Date.parse(parsed.lastBackupAt)) ? parsed.lastBackupAt : '',
    pdfPages: Object.fromEntries(
      Object.entries(isRecord(parsed.pdfPages) ? parsed.pdfPages : {})
        .map(([id, page]) => [id, Math.max(1, Math.min(100000, Math.floor(Number(page) || 1)))]),
    ),
    materialsChecklist,
    reminders,
    waterLogs,
    preferences: {
      focusMinutes: Math.min(180, Math.max(1, Math.floor(Number(preferences.focusMinutes) || DEFAULT_FOCUS_MINUTES))),
      breakMinutes: Math.min(60, Math.max(1, Math.floor(Number(preferences.breakMinutes) || DEFAULT_BREAK_MINUTES))),
      eyeRuleEnabled: preferences.eyeRuleEnabled !== false,
    },
  };
};

const readInitialData = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return { data: raw ? normalizeData(JSON.parse(raw)) : DEFAULT_DATA, notice: '' };
  } catch (error) {
    return {
      data: DEFAULT_DATA,
      notice: `Saved data could not be read: ${error.message}. Import a backup or start fresh.`,
    };
  }
};

const readInitialTimer = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(TIMER_STORAGE_KEY) || '{}');
    return restoreFocusTimer(saved);
  } catch {
    return restoreFocusTimer(null);
  }
};
const localDateTime = (date = new Date()) => {
  const value = new Date(date);
  return `${dateKey(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
};

const dateKey = (date = new Date()) => {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
const todayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });
const getSubject = (id) => SUBJECTS.find((subject) => subject.id === id) || SUBJECTS[0];
const getChapter = (id) => CHAPTERS.find((chapter) => chapter.id === id);
const formatMinutes = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};
const formatDate = (value, options = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en', options).format(new Date(value));
const getRevisionTotal = (revision) =>
  (revision?.records?.filter((record) => record.date).length || 0) +
  (revision?.cycles || []).reduce((total, cycle) => total + (cycle.records?.filter((record) => record.date).length || 0), 0);

function App() {
  const [initial] = useState(readInitialData);
  const [initialTimer] = useState(readInitialTimer);
  const [data, setData] = useState(initial.data);
  const [allowPersist, setAllowPersist] = useState(!initial.notice);
  const [notice, setNotice] = useState(initial.notice);
  const [page, setPage] = useState('overview');
  const [grade, setGrade] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [showExcluded, setShowExcluded] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedChapter, setExpandedChapter] = useState('');
  const [sessionModal, setSessionModal] = useState(false);
  const [testModal, setTestModal] = useState(false);
  const [mistakeModal, setMistakeModal] = useState('');
  const [timerRunning, setTimerRunning] = useState(initialTimer.running);
  const [timerSeconds, setTimerSeconds] = useState(initialTimer.remainingSeconds);
  const [timerEndsAt, setTimerEndsAt] = useState(initialTimer.endsAt);
  const [timerMode, setTimerMode] = useState(initialTimer.mode);
  const [timerDurationSeconds, setTimerDurationSeconds] = useState(initialTimer.durationSeconds);
  const [eyeBreakAt, setEyeBreakAt] = useState(initialTimer.eyeBreakAt);
  const [eyeReminderVisible, setEyeReminderVisible] = useState(false);
  const [bootVisible, setBootVisible] = useState(false);
  const [bootSequence, setBootSequence] = useState(0);
  const focusSubject = 'physics';
  const [vaultFiles, setVaultFiles] = useState([]);
  const [vaultError, setVaultError] = useState('');
  const [documentViewer, setDocumentViewer] = useState(null);
  const [pdfZoom, setPdfZoom] = useState(100);
  const [vaultEditId, setVaultEditId] = useState('');
  const [vaultUploadTarget, setVaultUploadTarget] = useState({ chapterId: '', materialType: 'other' });
  const [activeLecture, setActiveLecture] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [reminderDraft, setReminderDraft] = useState({ title: '', dueAt: localDateTime(new Date(Date.now() + 60 * 60 * 1000)) });
  const documentReaderRef = useRef(null);
  const bootTimerRef = useRef(null);
  const [activeCard, setActiveCard] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const searchInputRef = useRef(null);
  const [sessionDraft, setSessionDraft] = useState({
    subject: 'physics',
    chapterId: '',
    minutes: 45,
  });
  const [testDraft, setTestDraft] = useState({ subject: 'physics', chapterId: '' });
  const importInput = useRef(null);
  const materialInput = useRef(null);

  const triggerBootAnimation = () => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    window.clearTimeout(bootTimerRef.current);
    setBootSequence((sequence) => sequence + 1);
    setBootVisible(true);
    bootTimerRef.current = window.setTimeout(() => setBootVisible(false), 1700);
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') triggerBootAnimation();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearTimeout(bootTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!allowPersist) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      setNotice(`Could not save your latest changes locally: ${error.message}`);
    }
  }, [allowPersist, data]);

  useEffect(() => {
    document.documentElement.dataset.theme = data.theme;
  }, [data.theme]);

  useEffect(() => {
    if (timerRunning && timerSeconds % 15 !== 0) return;
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify({
        running: timerRunning,
        endsAt: timerEndsAt,
        remainingSeconds: timerSeconds,
        durationSeconds: timerDurationSeconds,
        mode: timerMode,
        eyeBreakAt,
      }));
    } catch (error) {
      setNotice(`Could not save your focus timer: ${error.message}`);
    }
  }, [timerRunning, timerEndsAt, timerSeconds, timerDurationSeconds, timerMode, eyeBreakAt]);

  useEffect(() => () => {
    if (documentViewer?.url) URL.revokeObjectURL(documentViewer.url);
  }, [documentViewer?.url]);

  useEffect(() => {
    if (!documentViewer) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeDocumentReader();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [documentViewer?.id]);

  useEffect(() => {
    const clock = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  useEffect(() => {
    let active = true;
    listVaultFiles()
      .then((files) => {
        if (active) setVaultFiles(files);
      })
      .catch((error) => {
        if (active) setVaultError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!timerRunning || !timerEndsAt) return undefined;
    const timer = window.setInterval(() => {
      const remainingSeconds = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      setTimerSeconds(remainingSeconds);
      if (eyeBreakAt && Date.now() >= eyeBreakAt) {
        setEyeBreakAt(null);
        setEyeReminderVisible(true);
      }
      if (remainingSeconds === 0) {
        window.clearInterval(timer);
        setTimerRunning(false);
        setTimerEndsAt(null);
        setEyeBreakAt(null);
        setNotice(timerMode === 'focus'
          ? 'Focus block complete. Take a short break, then log your study session.'
          : 'Break complete. You can start another focus session when you are ready.');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning, timerEndsAt, eyeBreakAt, timerMode]);

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const due = data.reminders.filter((reminder) => !reminder.done && !reminder.notified && Date.parse(reminder.dueAt) <= currentTime.getTime());
    if (!due.length) return;
    due.forEach((reminder) => new Notification('StudyOS reminder', { body: reminder.title }));
    updateData((current) => ({
      ...current,
      reminders: current.reminders.map((reminder) => due.some((item) => item.id === reminder.id) ? { ...reminder, notified: true } : reminder),
    }));
  }, [currentTime, data.reminders]);

  useEffect(() => {
    const onShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPage('syllabus');
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  const currentExam = EXAMS.find((exam) => exam.id === data.exam) || EXAMS[0];
  const allExamChapters = useMemo(() => getIncludedChapters(data, data.exam), [data]);
  const allIncludedIds = new Set(allExamChapters.map((chapter) => chapter.id));
  const examChapters = useMemo(
    () => getExamChapters(data.exam, grade, subjectFilter)
      .filter((chapter) => showExcluded || allIncludedIds.has(chapter.id)),
    [data.exam, grade, subjectFilter, showExcluded, data.syllabusByExam],
  );
  const filteredChapters = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return examChapters;
    return examChapters.filter((chapter) => {
      const subject = getSubject(chapter.subject).label.toLowerCase();
      return chapter.title.toLowerCase().includes(query) || subject.includes(query);
    });
  }, [examChapters, search]);
  const progress = getProgress(data, data.exam, allExamChapters);
  const isCurrentExamRecord = (record) => (record.exam || 'boards') === data.exam;
  const examTests = data.tests.filter(isCurrentExamRecord);
  const examMistakes = data.mistakes.filter(isCurrentExamRecord);
  const todaySessions = data.sessions.filter((session) => isCurrentExamRecord(session) && dateKey(session.date) === dateKey());
  const todayMinutes = todaySessions.reduce((total, session) => total + Number(session.minutes || 0), 0);
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekSessions = data.sessions.filter((session) => isCurrentExamRecord(session) && new Date(session.date) >= weekStart);
  const weekMinutes = weekSessions.reduce((total, session) => total + Number(session.minutes || 0), 0);
  const examRevisions = Object.entries(data.revisions)
    .map(([key, value]) => {
      const revision = value && typeof value === 'object' ? value : {};
      return {
        ...revision,
        chapterId: revision.chapterId || key.split(':').pop(),
        examId: revision.examId || 'boards',
      };
    })
    .filter((revision) => revision.examId === data.exam);
  const activeRevisions = examRevisions.filter((revision) => revision.nextDate);
  const dueRevisions = activeRevisions.filter((revision) => dateKey(revision.nextDate) <= dateKey());
  const upcomingRevisions = activeRevisions
    .filter((revision) => dateKey(revision.nextDate) > dateKey())
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const recalledCards = (data.flashcards || []).filter((card) => !card.exam || card.exam === data.exam);
  const currentCard = recalledCards[activeCard];
  const mainSubjects = SUBJECTS.filter((subject) => !(data.exam !== 'boards' && subject.boardsOnly));
  const sessionSubjects = mainSubjects.filter((subject) => subject.id !== 'english' || data.exam === 'boards');
  const displayName = 'K.B.Nithish';

  const updateData = (updater) => {
    setAllowPersist(true);
    setData((current) => updater(current));
  };

  const toggleFocusTimer = () => {
    if (timerRunning) {
      const remainingSeconds = timerEndsAt
        ? Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000))
        : timerSeconds;
      setTimerSeconds(remainingSeconds);
      setTimerRunning(false);
      setTimerEndsAt(null);
      setEyeBreakAt(null);
      return;
    }

    const remainingSeconds = timerSeconds || timerDurationSeconds;
    setTimerSeconds(remainingSeconds);
    setTimerEndsAt(Date.now() + remainingSeconds * 1000);
    setEyeBreakAt(timerMode === 'focus' && data.preferences.eyeRuleEnabled ? Date.now() + 20 * 60 * 1000 : null);
    setTimerRunning(true);
  };

  const startTimerMode = (mode) => {
    const durationSeconds = (mode === 'break' ? data.preferences.breakMinutes : data.preferences.focusMinutes) * 60;
    setTimerMode(mode);
    setTimerDurationSeconds(durationSeconds);
    setTimerSeconds(durationSeconds);
    setTimerEndsAt(Date.now() + durationSeconds * 1000);
    setEyeBreakAt(mode === 'focus' && data.preferences.eyeRuleEnabled ? Date.now() + 20 * 60 * 1000 : null);
    setTimerRunning(true);
  };

  const resetFocusTimer = () => {
    setTimerRunning(false);
    setTimerEndsAt(null);
    setEyeBreakAt(null);
    const durationSeconds = (timerMode === 'break' ? data.preferences.breakMinutes : data.preferences.focusMinutes) * 60;
    setTimerDurationSeconds(durationSeconds);
    setTimerSeconds(durationSeconds);
  };

  const setTimerPreference = (mode, minutesValue) => {
    const maximum = mode === 'focus' ? 180 : 60;
    const minutes = Math.min(maximum, Math.max(1, Math.floor(Number(minutesValue) || 1)));
    const preference = mode === 'focus' ? 'focusMinutes' : 'breakMinutes';
    updateData((current) => ({ ...current, preferences: { ...current.preferences, [preference]: minutes } }));
    if (!timerRunning && timerMode === mode) {
      setTimerDurationSeconds(minutes * 60);
      setTimerSeconds(minutes * 60);
    }
  };

  const acknowledgeEyeBreak = () => {
    setEyeReminderVisible(false);
    setEyeBreakAt(timerRunning && timerMode === 'focus' && data.preferences.eyeRuleEnabled
      ? Date.now() + 20 * 60 * 1000
      : null);
    showNotice('Look at something 20 feet away for 20 seconds. Your eyes deserve a reset.');
  };

  const logWater = () => {
    updateData((current) => ({ ...current, waterLogs: [{ id: `${Date.now()}`, date: new Date().toISOString() }, ...current.waterLogs] }));
    showNotice('Water logged. Nice job taking care of yourself.');
  };

  const addReminder = (event) => {
    event.preventDefault();
    const title = reminderDraft.title.trim();
    const dueAt = new Date(reminderDraft.dueAt);
    if (!title || Number.isNaN(dueAt.getTime())) return;
    updateData((current) => ({
      ...current,
      reminders: [{ id: `${Date.now()}`, title, dueAt: dueAt.toISOString(), done: false, notified: false }, ...current.reminders],
    }));
    setReminderDraft({ title: '', dueAt: localDateTime(new Date(Date.now() + 60 * 60 * 1000)) });
    showNotice('Reminder saved on this device.');
  };

  const enableNotifications = async () => {
    if (!('Notification' in window)) {
      showNotice('This browser does not support desktop notifications. Your reminders remain visible in StudyOS.');
      return;
    }
    const permission = await Notification.requestPermission();
    showNotice(permission === 'granted'
      ? 'Notifications enabled while StudyOS is open.'
      : 'Notifications were not enabled. Your reminders remain visible in StudyOS.');
  };

  const toggleMaterialChecklist = (chapterId, materialType) => {
    const key = `${data.exam}:${chapterId}`;
    updateData((current) => ({
      ...current,
      materialsChecklist: {
        ...current.materialsChecklist,
        [key]: {
          ...(current.materialsChecklist[key] || {}),
          [materialType]: !current.materialsChecklist[key]?.[materialType],
        },
      },
    }));
  };
  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 5000);
  };

  const setExam = (exam) => {
    setActiveCard(0);
    setCardFlipped(false);
    updateData((current) => ({ ...current, exam }));
    setSearch('');
    setGrade('all');
    setSubjectFilter('all');
    setExpandedChapter('');
    setShowExcluded(false);
  };

  const toggleSyllabusInclusion = (chapterId) => {
    updateData((current) => {
      const currentIncluded = getIncludedChapters(current, current.exam).map((chapter) => chapter.id);
      const next = currentIncluded.includes(chapterId)
        ? currentIncluded.filter((id) => id !== chapterId)
        : [...currentIncluded, chapterId];
      return { ...current, syllabusByExam: { ...current.syllabusByExam, [current.exam]: next } };
    });
  };

  const toggleChapter = (chapterId) => {
    updateData((current) => {
      const completed = current.completed?.[current.exam] || [];
      const updated = completed.includes(chapterId)
        ? completed.filter((id) => id !== chapterId)
        : [...completed, chapterId];
      return { ...current, completed: { ...current.completed, [current.exam]: updated } };
    });
  };

  const toggleSubjectCompletion = (chapterIds, isComplete) => {
    updateData((current) => {
      const completed = current.completed?.[current.exam] || [];
      const subjectIds = new Set(chapterIds.map((chapter) => chapter.id));
      const updated = completed.filter((id) => !subjectIds.has(id));
      if (!isComplete) updated.push(...subjectIds);
      return { ...current, completed: { ...current.completed, [current.exam]: updated } };
    });
  };

  const updateQuestionCount = (chapterId, amount) => {
    updateData((current) => {
      const key = `${current.exam}:${chapterId}`;
      const next = Math.max(0, Number(current.questionCounts[key] || 0) + amount);
      return { ...current, questionCounts: { ...current.questionCounts, [key]: next } };
    });
  };

  const addRevision = (chapterId) => {
    const today = dateKey();
    const previousCount = data.revisions[`${data.exam}:${chapterId}`]?.records?.filter((record) => record.date).length || 0;
    updateData((current) => {
      const key = `${current.exam}:${chapterId}`;
      const prior = current.revisions[key] || { records: [] };
      const existing = Array.isArray(prior.records) ? prior.records : [];
      const completedCycle = existing.filter((record) => record.date).length >= 6;
      const records = completedCycle
        ? Array.from({ length: 6 }, () => ({ date: '', note: '' }))
        : Array.from({ length: 6 }, (_, index) => existing[index] || ({ date: '', note: '' }));
      const nextSlot = records.findIndex((record) => !record.date);
      if (nextSlot >= 0) records[nextSlot] = { ...records[nextSlot], date: today };
      return {
        ...current,
        revisions: {
          ...current.revisions,
          [key]: {
            chapterId,
            examId: current.exam,
            records,
            cycles: completedCycle
              ? [...(prior.cycles || []), { records: existing, completedAt: today }]
              : (prior.cycles || []),
            nextDate: getNextRevisionDate(records),
          },
        },
      };
    });
    showNotice(previousCount >= 6
      ? 'A new six-review cycle has started.'
      : previousCount === 5
        ? 'Sixth review logged. This cycle is complete; start another when you are ready.'
        : 'Revision saved. Your next review date is scheduled.');
  };

  const updateRevisionRecord = (chapterId, index, field, value) => {
    updateData((current) => {
      const key = `${current.exam}:${chapterId}`;
      const prior = current.revisions[key] || { records: [] };
      const records = Array.from({ length: 6 }, (_, slot) => prior.records?.[slot] || { date: '', note: '' });
      records[index] = { ...records[index], [field]: value };
      return {
        ...current,
        revisions: {
          ...current.revisions,
          [key]: {
            chapterId,
            examId: current.exam,
            records,
            cycles: prior.cycles || [],
            nextDate: getNextRevisionDate(records),
          },
        },
      };
    });
  };

  const logSession = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const minutes = Number(form.get('minutes'));
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
      showNotice('Enter a session length between 1 and 1,440 minutes.');
      return;
    }
    const session = makeStudySession({
      subject: form.get('subject'),
      chapterId: form.get('chapterId'),
      exam: data.exam,
      minutes,
    });
    updateData((current) => ({ ...current, sessions: [session, ...current.sessions] }));
    setSessionModal(false);
    showNotice(`${formatMinutes(minutes)} study session added.`);
  };

  const logTest = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const score = Number(form.get('score'));
    const outOf = Number(form.get('outOf'));
    if (!Number.isFinite(score) || !Number.isFinite(outOf) || score < 0 || outOf <= 0 || score > outOf) {
      showNotice('Check the test score and maximum marks.');
      return;
    }
    const rawCounts = ['correct', 'incorrect', 'unattempted'].map((name) => String(form.get(name) || '').trim());
    const counts = rawCounts.map((value) => value === '' ? 0 : Number(value));
    const timeMinutes = String(form.get('timeMinutes') || '').trim() ? Number(form.get('timeMinutes')) : null;
    if (counts.some((count) => !Number.isInteger(count) || count < 0) || (timeMinutes !== null && (!Number.isInteger(timeMinutes) || timeMinutes < 0))) {
      showNotice('Question counts and time must be non-negative whole numbers.');
      return;
    }
    const [correct, incorrect, unattempted] = counts;
    const result = {
      id: `${Date.now()}`,
      title: String(form.get('title') || '').trim() || 'Practice test',
      subject: String(form.get('subject')),
      chapterId: String(form.get('chapterId') || ''),
      exam: data.exam,
      score,
      outOf,
      correct,
      incorrect,
      unattempted,
      accuracy: getTestAccuracy(correct, incorrect, score, outOf),
      timeMinutes,
      date: new Date().toISOString(),
    };
    updateData((current) => ({ ...current, tests: [result, ...current.tests] }));
    setTestModal(false);
    showNotice('Test result saved.');
  };

  const addMistake = (chapterId) => {
    setMistakeModal(chapterId);
  };

  const saveMistake = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const chapterId = mistakeModal;
    const reason = String(form.get('reason') || '').trim();
    const fix = String(form.get('fix') || '').trim();
    if (!reason) return;
    updateData((current) => ({
      ...current,
      mistakes: [
        {
          id: `${Date.now()}`,
          chapterId,
          exam: current.exam,
          reason,
          fix,
          date: new Date().toISOString(),
          resolved: false,
        },
        ...current.mistakes,
      ],
    }));
    setMistakeModal('');
    showNotice('Mistake added to your analysis log.');
  };

  const addRecallCard = (chapter) => {
    const back = data.notes[chapter.id]?.trim();
    if (!back) {
      showNotice('Add a short answer in chapter notes before creating a recall card.');
      return;
    }
    updateData((current) => ({
      ...current,
      flashcards: [
        { id: `${Date.now()}`, front: chapter.title, back, chapterId: chapter.id, exam: current.exam, createdAt: new Date().toISOString() },
        ...current.flashcards,
      ],
    }));
    showNotice('Recall card created from your chapter notes.');
  };

  const addYouTubeBookmark = (chapterId, event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') || '').trim();
    const rawUrl = String(form.get('url') || '').trim();
    try {
      const url = new URL(rawUrl);
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      if (!['youtube.com', 'm.youtube.com', 'youtu.be'].includes(host) || !['https:', 'http:'].includes(url.protocol)) {
        throw new Error('Use a YouTube video or playlist link.');
      }
      const timestamp = String(form.get('timestamp') || '').trim();
      const seconds = parseTimestamp(timestamp);
      if (timestamp && seconds === null) throw new Error('Use a timestamp like 24:15 or 1:02:30.');
      const bookmark = { id: `${Date.now()}`, title: title || url.hostname, url: url.href, seconds: seconds || 0 };
      if (!getYouTubeEmbedUrl(bookmark)) throw new Error('That YouTube link could not be used as an embeddable video or playlist.');
      updateData((current) => ({
        ...current,
        bookmarks: {
          ...current.bookmarks,
          [chapterId]: [...(current.bookmarks[chapterId] || []), bookmark],
        },
      }));
      event.currentTarget.reset();
      showNotice('YouTube bookmark saved.');
    } catch (error) {
      showNotice(error.message || 'Enter a valid YouTube URL.');
    }
  };

  const gradeRecallCard = () => {
    if (!currentCard) return;
    updateData((current) => ({
      ...current,
      flashcards: current.flashcards.map((card) =>
        card.id === currentCard.id
          ? { ...card, lastReviewedAt: new Date().toISOString(), nextReviewAt: new Date(Date.now() + 86400000).toISOString() }
          : card,
      ),
    }));
    setCardFlipped(false);
    setActiveCard((index) => (index + 1) % Math.max(recalledCards.length, 1));
  };

  const exportBackup = () => {
    const exportedAt = new Date().toISOString();
    const payload = {
      format: 'study-os-backup',
      exportedAt,
      data: { ...data, lastBackupAt: exportedAt },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-os-backup-${dateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    updateData((current) => ({ ...current, lastBackupAt: exportedAt }));
    showNotice('Backup downloaded. Keep it somewhere safe; it contains your local study data.');
  };

  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const restored = normalizeData(parsed);
      if (!window.confirm('Replace this browser’s current study data with the selected backup?')) return;
      setAllowPersist(true);
      setData(restored);
      setNotice('Backup restored in this browser.');
    } catch (error) {
      showNotice(`Backup not restored: ${error.message}`);
    }
  };

  const clearAllStudyData = async () => {
    if (!window.confirm('Delete all StudyOS records and locally saved study files from this browser? This cannot be undone.')) return;
    try {
      await clearVault();
      if (documentViewer) closeDocumentReader();
      setVaultFiles([]);
      setVaultError('');
      setTimerRunning(false);
      setTimerEndsAt(null);
      setEyeBreakAt(null);
      setTimerMode('focus');
      setTimerDurationSeconds(FOCUS_DURATION_SECONDS);
      setTimerSeconds(FOCUS_DURATION_SECONDS);
      setEyeReminderVisible(false);
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
      updateData(() => DEFAULT_DATA);
      setNotice('All StudyOS records and local study files were cleared.');
    } catch (error) {
      setVaultError(`Could not clear the study library; no study records were changed. ${error.message}`);
    }
  };

  const uploadMaterialFiles = async (event) => {
    event.preventDefault?.();
    const files = Array.from(event.dataTransfer?.files || event.target.files || []);
    if (event.target instanceof HTMLInputElement) event.target.value = '';
    const target = vaultUploadTarget;
    for (const file of files) {
      if (!getVaultFileFormat(file)) {
        setVaultError(`${file.name} is not a supported file. Add a PDF, .txt, .md, or .markdown file.`);
        continue;
      }
      try {
        const chapter = getChapter(target.chapterId);
        await saveVaultFile(file, {
          title: file.name,
          chapterId: target.chapterId,
          subject: chapter?.subject || '',
          materialType: target.materialType,
        });
      } catch (error) {
        const detail = error?.name === 'QuotaExceededError'
          ? 'Browser storage is full. There is no StudyOS file-size cap, but available browser/device storage still applies.'
          : error.message;
        setVaultError(`${file.name} could not be saved: ${detail}`);
      }
    }
    setVaultUploadTarget({ chapterId: '', materialType: 'other' });
    try {
      setVaultFiles(await listVaultFiles());
    } catch (error) {
      setVaultError(error.message);
    }
  };

  const openSavedDocument = async (id) => {
    try {
      const entry = await getVaultFile(id);
      if (!entry?.blob) throw new Error('This document is no longer available in the local vault.');
      if (documentViewer?.url) URL.revokeObjectURL(documentViewer.url);
      const format = getVaultFileFormat(entry);
      if (format === 'pdf') {
        const url = URL.createObjectURL(entry.blob);
        setPdfZoom(100);
        setDocumentViewer({ id, url, format, page: data.pdfPages[id] || 1, title: entry.title || entry.name });
      } else {
        setDocumentViewer({ id, format, text: await entry.blob.text(), title: entry.title || entry.name });
      }
    } catch (error) {
      setVaultError(error.message);
    }
  };

  const closeDocumentReader = () => {
    if (documentViewer?.url) URL.revokeObjectURL(documentViewer.url);
    setDocumentViewer(null);
  };

  const toggleDocumentFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (documentReaderRef.current?.requestFullscreen) await documentReaderRef.current.requestFullscreen();
    } catch (error) {
      setVaultError(`Could not enter full screen: ${error.message}`);
    }
  };

  const updatePdfPage = (pageValue) => {
    const page = Math.max(1, Math.min(100000, Math.floor(Number(pageValue) || 1)));
    if (documentViewer?.format !== 'pdf') return;
    setDocumentViewer((current) => current ? { ...current, page } : current);
    updateData((current) => ({ ...current, pdfPages: { ...current.pdfPages, [documentViewer.id]: page } }));
  };

  const saveVaultMetadata = async (event) => {
    event.preventDefault();
    const file = vaultFiles.find((item) => item.id === vaultEditId);
    if (!file) return;
    const form = new FormData(event.currentTarget);
    const chapterId = String(form.get('chapterId') || '');
    try {
      await updateVaultFile(file.id, {
        title: String(form.get('title') || '').trim() || file.name,
        chapterId,
        subject: getChapter(chapterId)?.subject || '',
        materialType: String(form.get('materialType') || 'other'),
      });
      setVaultFiles(await listVaultFiles());
      setVaultEditId('');
      setVaultError('');
    } catch (error) {
      setVaultError(error.message);
    }
  };

  const removeVaultFile = async (id) => {
    try {
      if (documentViewer?.id === id) closeDocumentReader();
      await deleteVaultFile(id);
      setVaultFiles(await listVaultFiles());
    } catch (error) {
      setVaultError(error.message);
    }
  };

  const uploadChapterMaterial = (chapter, materialType) => {
    setVaultUploadTarget({ chapterId: chapter.id, materialType });
    materialInput.current?.click();
  };

  const navTo = (destination) => {
    if (destination === 'overview' && page !== 'overview') triggerBootAnimation();
    setPage(destination);
    if (destination !== 'syllabus') setSearch('');
  };

  const startSessionModal = (chapter = null) => {
    const subject = chapter?.subject || focusSubject;
    setSessionDraft({
      subject,
      chapterId: chapter?.id || '',
      minutes: timerSeconds < 25 * 60 ? Math.max(1, Math.round((25 * 60 - timerSeconds) / 60)) : 45,
    });
    setSessionModal(true);
  };

  const renderExamSelector = () => (
    <div className="exam-switcher" role="tablist" aria-label="Exam workspace">
      {EXAMS.map((exam) => (
        <button
          key={exam.id}
          type="button"
          role="tab"
          aria-selected={data.exam === exam.id}
          className={`exam-tab ${data.exam === exam.id ? 'active' : ''}`}
          onClick={() => setExam(exam.id)}
        >
          <span className={`exam-dot ${exam.tone}`} />
          {exam.shortLabel}
        </button>
      ))}
    </div>
  );

  const renderHeader = () => (
    <header className="topbar">
      <div className="breadcrumb">
        <span>Workspace</span><span className="crumb-slash">/</span><strong>{PAGE_LINKS.find((item) => item.id === page)?.label || 'Settings'}</strong>
      </div>
      <div className="topbar-actions">
        <label className="exam-select-wrap" aria-label="Select exam">
          <AcademicCapIcon className="icon small" />
          <select value={data.exam} onChange={(event) => setExam(event.target.value)}>
            {EXAMS.map((exam) => <option value={exam.id} key={exam.id}>{exam.label}</option>)}
          </select>
          <ChevronDownIcon className="icon tiny" />
        </label>
        <button type="button" className="icon-button search-toggle" aria-label="Search chapters" onClick={() => navTo('syllabus')}>
          <MagnifyingGlassIcon className="icon" />
        </button>
        <button
          type="button"
          className="icon-button theme-toggle"
          aria-label={data.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={data.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => updateData((current) => ({ ...current, theme: current.theme === 'dark' ? 'light' : 'dark' }))}
        >
          {data.theme === 'dark' ? <SunIcon className="icon" /> : <MoonIcon className="icon" />}
        </button>
        <button type="button" className="avatar" aria-label={`Open ${displayName}'s settings`} onClick={() => navTo('settings')}>K</button>
      </div>
    </header>
  );

  const renderSidebar = () => (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><span>∑</span></div>
        <div><strong>StudyOS</strong><small>PERSONAL STUDY SPACE</small></div>
      </div>
      <div className="sidebar-scroll">
        <div className="sidebar-label">YOUR WORKSPACE</div>
        {PAGE_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <button type="button" key={item.id} className={`nav-link ${page === item.id ? 'selected' : ''}`} onClick={() => navTo(item.id)}>
              <Icon className="icon" />
              <span>{item.label}</span>
              {item.id === 'revision' && dueRevisions.length > 0 && <span className="nav-count">{dueRevisions.length}</span>}
            </button>
          );
        })}
        <div className="sidebar-label spaced">EXAM TRACKERS</div>
        {EXAMS.map((exam) => {
          const percent = getProgress(data, exam.id);
          return (
            <button type="button" key={exam.id} className={`tracker-link ${data.exam === exam.id ? 'selected' : ''}`} onClick={() => setExam(exam.id)}>
              <span className={`exam-dot ${exam.tone}`} />
              <span>{exam.label}</span>
              <small>{percent}%</small>
            </button>
          );
        })}
        <div className="sidebar-note">
          <div className="sidebar-note-icon"><SparklesIcon className="icon small" /></div>
          <strong>A little every day.</strong>
          <p>Keep your focus on the next small step.</p>
        </div>
      </div>
      <button type="button" className="nav-link settings-link" onClick={() => navTo('settings')}>
        <span className="settings-symbol">⚙</span><span>Settings & backup</span>
      </button>
      <div className="sidebar-user">
        <div className="avatar large">K</div>
        <div><strong>{displayName}</strong><small>Local account</small></div>
        <button type="button" className="user-menu" aria-label="Open settings" onClick={() => navTo('settings')}>···</button>
      </div>
    </aside>
  );

  const renderPageHeading = (eyebrow, title, description, action) => (
    <div className="page-heading">
      <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
      {action}
    </div>
  );

  const renderOverview = () => {
    const completedChapters = (data.completed[data.exam] || []).filter((id) =>
      allExamChapters.some((chapter) => chapter.id === id),
    ).length;
    const subjectProgress = mainSubjects.map((subject) => {
      const selected = allExamChapters.filter((chapter) => chapter.subject === subject.id);
      return { subject, value: getProgress(data, data.exam, selected), total: selected.length };
    });
    const recentSessions = data.sessions.filter(isCurrentExamRecord).slice(0, 4);
    const latestTest = examTests[0];
    const weakest = [...subjectProgress].sort((a, b) => a.value - b.value).find((item) => item.total);

    return (
      <>
        <div className="welcome-row">
          <div>
            <div className="welcome-date"><CalendarDaysIcon className="icon tiny" /> {todayLabel.format(new Date())}</div>
            <h1>Good to see you, {displayName}<span className="welcome-dot">.</span></h1>
            <p>Your next step is all that matters. Here’s where you’re at.</p>
          </div>
          <button type="button" className="button primary" onClick={() => startSessionModal()}>
            <PlusIcon className="icon small" /> Log study session
          </button>
        </div>

        <section className="home-clock-banner">
          <div className="home-clock-copy">
            <span className="clock-eyebrow"><span className="live-dot" /> YOUR LOCAL TIME</span>
            <time className="home-clock-time" dateTime={currentTime.toISOString()}>{new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(currentTime)}</time>
            <div className="home-clock-date">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(currentTime)}</div>
          </div>
          <div className="daily-motivation"><span>DAILY REMINDER</span><strong>“{getDailyMotivation(currentTime)}”</strong><small>A fresh thought each day</small></div>
        </section>

        <section className="focus-banner">
          <div className="focus-content">
            <div className="banner-kicker"><span className="live-dot" /> POMODORO FOCUS</div>
            <h2>{timerMode === 'focus' ? <>Focus with intent.<br /><span>Rest without guilt.</span></> : <>Take a real break.<br /><span>Come back refreshed.</span></>}</h2>
            <p>{todayMinutes ? `You’ve focused for ${formatMinutes(todayMinutes)} today. Keep your momentum going.` : 'Choose your focus length, then give one task your attention.'}</p>
            <div className="timer-mode-buttons">
              <button type="button" className={`timer-mode-button ${timerMode === 'focus' ? 'selected' : ''}`} onClick={() => startTimerMode('focus')}>Start focus</button>
              <button type="button" className={`timer-mode-button ${timerMode === 'break' ? 'selected' : ''}`} onClick={() => startTimerMode('break')}>Start break</button>
            </div>
            <div className="timer-duration-controls">
              <label>Focus <span><input aria-label="Focus duration in minutes" type="number" min="1" max="180" value={data.preferences.focusMinutes} onChange={(event) => setTimerPreference('focus', event.target.value)} /> min</span></label>
              <label>Break <span><input aria-label="Break duration in minutes" type="number" min="1" max="60" value={data.preferences.breakMinutes} onChange={(event) => setTimerPreference('break', event.target.value)} /> min</span></label>
            </div>
            <button type="button" className="button light" onClick={toggleFocusTimer}>
              {timerRunning ? <PauseIcon className="icon small" /> : <PlayIcon className="icon small" />}
              {timerRunning ? 'Pause timer' : timerSeconds < timerDurationSeconds && timerSeconds > 0 ? `Resume ${timerMode}` : `Start ${data.preferences[timerMode === 'focus' ? 'focusMinutes' : 'breakMinutes']}-min ${timerMode}`}
            </button>
            {timerSeconds < timerDurationSeconds && (
              <button type="button" className="timer-reset" onClick={resetFocusTimer}>Reset timer</button>
            )}
          </div>
          <div className="focus-timer" aria-label={`${timerMode} timer ${Math.floor(timerSeconds / 60)} minutes ${timerSeconds % 60} seconds remaining`}>
            <div className="timer-ring"><div><strong>{String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:{String(timerSeconds % 60).padStart(2, '0')}</strong><span>{timerMode.toUpperCase()} · LEFT</span></div></div>
            <span className="timer-caption">{timerSeconds === 0 ? 'Focus block complete' : `${Math.ceil(timerSeconds / 60)} min left`}</span>
            <label className="eye-rule-toggle"><input type="checkbox" checked={data.preferences.eyeRuleEnabled} onChange={(event) => updateData((current) => ({ ...current, preferences: { ...current.preferences, eyeRuleEnabled: event.target.checked } }))} /> 20-20-20 eye break</label>
          </div>
          <div className="banner-orb orb-one" /><div className="banner-orb orb-two" />
        </section>

        <div className="stat-grid">
          <StatCard label="Today’s study time" value={formatMinutes(todayMinutes)} detail={data.goalMinutes ? `of ${formatMinutes(data.goalMinutes)} daily goal` : 'goal not set'} icon={ClockIcon} tone="violet" progress={data.goalMinutes ? Math.min(100, Math.round((todayMinutes / data.goalMinutes) * 100)) : 0} />
          <StatCard label="This week" value={formatMinutes(weekMinutes)} detail={`${weekSessions.length} ${weekSessions.length === 1 ? 'session' : 'sessions'} logged`} icon={ChartBarIcon} tone="blue" />
          <StatCard label={`${currentExam.shortLabel} progress`} value={`${progress}%`} detail={`${(data.completed[data.exam] || []).filter((id) => allExamChapters.some((chapter) => chapter.id === id)).length} chapters completed`} icon={CheckCircleIcon} tone="green" progress={progress} />
          <StatCard label="Due for revision" value={String(dueRevisions.length).padStart(2, '0')} detail={activeRevisions.length ? `${activeRevisions.length} chapters on your schedule` : 'Build your first revision loop'} icon={ArrowPathIcon} tone="orange" />
        </div>

        <div className="content-grid overview-grid">
          <section className="panel progress-panel">
            <div className="panel-heading">
              <div><h2>Subject progress</h2><p>Chapter completion in {currentExam.label}</p></div>
              <button type="button" className="text-button" onClick={() => navTo('syllabus')}>View syllabus <ArrowRightIcon className="icon tiny" /></button>
            </div>
            <div className="subject-progress-list">
              {subjectProgress.map(({ subject, value, total }) => (
                <div className="subject-progress" key={subject.id}>
                  <div className={`subject-symbol ${subject.tone}`}>{subject.icon}</div>
                  <div className="subject-progress-main">
                    <div className="subject-progress-top"><strong>{subject.label}</strong><span>{value}% <small>· {total} chapters</small></span></div>
                    <ProgressTrack value={value} tone={subject.tone} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel today-panel">
            <div className="panel-heading">
              <div><h2>Today’s plan</h2><p>A gentle nudge to stay on track</p></div>
              <span className="today-date">{dateKey().slice(5).replace('-', '/')}</span>
            </div>
            <div className="goal-progress-wrap">
              <div className="goal-number"><strong>{todayMinutes}</strong><span>{data.goalMinutes ? ` / ${data.goalMinutes} min` : ' · daily goal off'}</span></div>
              <div className="goal-track"><span style={{ width: `${data.goalMinutes ? Math.min(100, todayMinutes / data.goalMinutes * 100) : 0}%` }} /></div>
              <div className="goal-remaining">{!data.goalMinutes ? 'Set a goal in settings whenever it feels helpful.' : todayMinutes >= data.goalMinutes ? 'Daily focus goal reached — nice work.' : `${formatMinutes(Math.max(0, data.goalMinutes - todayMinutes))} left to reach your goal`}</div>
            </div>
            <div className="today-checklist">
              <div className={`checklist-row ${completedChapters.length ? 'done' : ''}`}><span className="check-circle">{completedChapters.length > 0 && <CheckIcon className="icon tiny" />}</span><div><strong>Chapter progress</strong><small>{completedChapters.length ? `${completedChapters.length} complete in ${currentExam.label}` : 'Mark a chapter complete in your syllabus'}</small></div></div>
              <div className={`checklist-row ${todaySessions.length ? 'done' : ''}`}><span className="check-circle">{todaySessions.length > 0 && <CheckIcon className="icon tiny" />}</span><div><strong>Log a study session</strong><small>{todaySessions.length ? `${todaySessions.length} session logged` : 'Track time you spend studying'}</small></div></div>
            </div>
            <button type="button" className="button subtle full-width" onClick={() => startSessionModal()}>Add to today’s log <PlusIcon className="icon tiny" /></button>
          </section>
        </div>

        <div className="content-grid lower-grid dashboard-tools-grid">
          <section className="panel reminder-panel">
            <div className="panel-heading"><div><h2>Study reminders</h2><p>Saved on this device. Due reminders stay here when you return.</p></div><CalendarDaysIcon className="icon green-icon" /></div>
            <form className="reminder-form" onSubmit={addReminder}>
              <input aria-label="Reminder title" value={reminderDraft.title} onChange={(event) => setReminderDraft((draft) => ({ ...draft, title: event.target.value }))} placeholder="What should you remember?" maxLength="120" required />
              <input aria-label="Reminder date and time" type="datetime-local" value={reminderDraft.dueAt} onChange={(event) => setReminderDraft((draft) => ({ ...draft, dueAt: event.target.value }))} required />
              <button type="submit" className="button primary"><PlusIcon className="icon tiny" /> Add reminder</button>
            </form>
            <div className="reminder-actions"><button type="button" className="text-button" onClick={enableNotifications}>Enable browser alerts</button><small>Browser notifications only fire while this site is open.</small></div>
            {data.reminders.length ? <div className="reminder-list">{data.reminders.slice().sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((reminder) => {
              const isDue = !reminder.done && Date.parse(reminder.dueAt) <= currentTime.getTime();
              return <div className={`reminder-item ${reminder.done ? 'is-done' : ''} ${isDue ? 'is-due' : ''}`} key={reminder.id}>
                <button type="button" className="reminder-check" aria-label={`${reminder.done ? 'Reopen' : 'Complete'} reminder: ${reminder.title}`} onClick={() => updateData((current) => ({ ...current, reminders: current.reminders.map((item) => item.id === reminder.id ? { ...item, done: !item.done } : item) }))}>{reminder.done && <CheckIcon className="icon tiny" />}</button>
                <div><strong>{reminder.title}</strong><small>{isDue ? 'Due now · ' : ''}{formatDate(reminder.dueAt, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></div>
                <button type="button" className="icon-button" aria-label={`Delete reminder: ${reminder.title}`} onClick={() => updateData((current) => ({ ...current, reminders: current.reminders.filter((item) => item.id !== reminder.id) }))}><TrashIcon className="icon tiny" /></button>
              </div>;
            })}</div> : <p className="quiet-empty">Add a reminder for a study session, PYQs, or a revision.</p>}
          </section>
          <section className="panel hydration-panel">
            <div className="panel-heading"><div><h2>Water check-in</h2><p>A gentle nudge to hydrate between study blocks.</p></div><span className="water-icon" aria-hidden="true">💧</span></div>
            <div className="water-progress"><strong>{data.waterLogs.filter((log) => dateKey(log.date) === dateKey(currentTime)).length}</strong><span> glasses logged today</span></div>
            <div className="water-cups" aria-label={`${Math.min(8, data.waterLogs.filter((log) => dateKey(log.date) === dateKey(currentTime)).length)} of 8 glasses logged`}>
              {Array.from({ length: 8 }, (_, index) => <span className={index < data.waterLogs.filter((log) => dateKey(log.date) === dateKey(currentTime)).length ? 'filled' : ''} key={index}>●</span>)}
            </div>
            <button type="button" className="button subtle full-width" onClick={logWater}><PlusIcon className="icon tiny" /> I drank a glass</button>
            <small className="hydration-caption">A flexible reminder, not medical advice. Drink to suit your needs.</small>
          </section>
        </div>

        <div className="content-grid lower-grid">
          <section className="panel">
            <div className="panel-heading">
              <div><h2>Recent study sessions</h2><p>Your latest focus blocks</p></div>
              <button type="button" className="text-button" onClick={() => navTo('analytics')}>See all <ArrowRightIcon className="icon tiny" /></button>
            </div>
            {recentSessions.length ? (
              <div className="session-list">
                {recentSessions.map((session) => {
                  const chapter = getChapter(session.chapterId);
                  return <div className="session-row" key={session.id}><div className={`subject-symbol ${getSubject(session.subject).tone}`}>{getSubject(session.subject).icon}</div><div className="session-info"><strong>{chapter?.title || getSubject(session.subject).label}</strong><small>{getSubject(session.subject).label} · {formatDate(session.date, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></div><b>{formatMinutes(session.minutes)}</b></div>;
                })}
              </div>
            ) : <EmptyState icon={ClockIcon} title="Your study log starts here" detail="Log a session to see your focus history and weekly rhythm." action="Log a session" onAction={() => startSessionModal()} />}
          </section>
          <section className="panel insight-panel">
            <div className="panel-heading"><div><h2>Study insights</h2><p>Patterns from your own data</p></div><SparklesIcon className="icon violet-icon" /></div>
            {weekSessions.length ? (
              <div className="insight-card"><div className="insight-eyebrow"><FireIcon className="icon tiny" /> THIS WEEK</div><strong>{formatMinutes(weekMinutes)} of focused study</strong><p>You’ve logged {weekSessions.length} sessions in the last seven days. {weakest?.value === 0 ? `Your ${weakest.subject.label} tracker is ready when you are.` : 'A consistent rhythm beats a perfect plan.'}</p></div>
            ) : <EmptyState icon={SparklesIcon} title="Insights grow with you" detail="Log your first study session and see your weekly patterns here." />}
            {latestTest && <div className="latest-test"><span>Last test</span><strong>{latestTest.title}</strong><b>{Math.round(latestTest.score / latestTest.outOf * 100)}%</b></div>}
          </section>
        </div>
        <p className="source-disclaimer"><span className="source-status-dot" /> Curriculum library is a planning checklist. Confirm chapter inclusion with the linked official notice for your exam year; no chapter weightages are assumed.</p>
      </>
    );
  };

  const renderSyllabus = () => {
    const completed = data.completed[data.exam] || [];
    const selectedGrade = data.exam === 'boards' ? '12' : grade;
    const portionChapters = allExamChapters.filter((chapter) =>
      (subjectFilter === 'all' || chapter.subject === subjectFilter) &&
      (grade === 'all' || String(chapter.grade) === grade),
    );
    const displayedCount = portionChapters.length;
    return (
      <>
        {renderPageHeading('YOUR LEARNING MAP', 'Syllabus tracker', `Track chapter work independently for ${currentExam.label}. Your progress stays separate for each exam.`, <button type="button" className="button primary" onClick={() => startSessionModal()}><PlusIcon className="icon small" /> Log study</button>)}
        <div className="syllabus-overview">
          <div className={`syllabus-progress-icon ${currentExam.tone}`}><BookOpenIcon className="icon" /></div>
          <div className="syllabus-overview-copy"><span>{currentExam.label} · {selectedGrade === 'all' ? 'Class 11 & 12' : `Class ${selectedGrade}`}</span><strong>{progress}% <small>complete</small></strong></div>
          <ProgressTrack value={progress} tone={currentExam.tone} />
          <small>{completed.filter((id) => allIncludedIds.has(id)).length} of {allExamChapters.length} chapters marked done</small>
        </div>
        <div className="filter-toolbar">
          <label className="chapter-search"><MagnifyingGlassIcon className="icon small" /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search chapters or subjects..." aria-label="Search syllabus chapters" /><kbd>⌘ K</kbd></label>
          <div className="filter-group">
            {data.exam !== 'boards' && <label className="select-control"><select value={grade} onChange={(event) => setGrade(event.target.value)}><option value="all">All classes</option><option value="11">Class 11</option><option value="12">Class 12</option></select><ChevronDownIcon className="icon tiny" /></label>}
            <label className="select-control"><select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">All subjects</option>{mainSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.label}</option>)}</select><ChevronDownIcon className="icon tiny" /></label>
            <button type="button" className={`portion-toggle ${showExcluded ? 'active' : ''}`} onClick={() => setShowExcluded((visible) => !visible)}>{showExcluded ? 'Done editing portion' : 'Edit exam portion'} <span>{showExcluded ? '−' : '+'}</span></button>
          </div>
        </div>
        <div className="portion-summary">{displayedCount} included in {currentExam.label}{showExcluded ? ' · excluded topics are also shown' : ''}</div>
        <div className="syllabus-subjects">
          {mainSubjects.filter((subject) => subjectFilter === 'all' || subjectFilter === subject.id).map((subject) => {
            const subjectChapters = filteredChapters.filter((chapter) => chapter.subject === subject.id);
            if (!subjectChapters.length) return null;
            const subjectIncluded = allExamChapters.filter((chapter) => chapter.subject === subject.id && (grade === 'all' || String(chapter.grade) === grade));
            const subjectDone = subjectIncluded.filter((chapter) => completed.includes(chapter.id)).length;
            const subjectPercent = subjectIncluded.length ? Math.round(subjectDone / subjectIncluded.length * 100) : 0;
            return (
              <section className="panel syllabus-subject" key={subject.id}>
                {(() => {
                  const materialTopics = subjectIncluded.filter((chapter) => {
                    const checklist = data.materialsChecklist[`${data.exam}:${chapter.id}`] || {};
                    return checklist.pyq && checklist.book;
                  }).length;
                  return (
                <div className="syllabus-subject-heading">
                  <div className={`subject-symbol large-symbol ${subject.tone}`}>{subject.icon}</div>
                  <div><h2>{subject.label}</h2><p>{subjectDone} of {subjectIncluded.length} included chapters complete · {materialTopics} topics have PYQs + book marked done</p><label className="subject-completion-toggle"><input type="checkbox" checked={subjectIncluded.length > 0 && subjectDone === subjectIncluded.length} onChange={() => toggleSubjectCompletion(subjectIncluded, subjectDone === subjectIncluded.length)} /> Mark this subject complete</label></div>
                  <div className="subject-heading-progress"><strong>{subjectPercent}%</strong><ProgressTrack value={subjectPercent} tone={subject.tone} /></div>
                </div>
                  );
                })()}
                {subjectChapters.map((chapter, index) => {
                  const included = allIncludedIds.has(chapter.id);
                  const done = included && completed.includes(chapter.id);
                  const revision = data.revisions[`${data.exam}:${chapter.id}`];
                  const materialKey = `${data.exam}:${chapter.id}`;
                  const materialChecklist = data.materialsChecklist[materialKey] || {};
                  const topicMaterials = vaultFiles.filter((file) => file.chapterId === chapter.id);
                  const revisionCount = revision?.records?.filter((item) => item.date).length || 0;
                  const sourceId = data.exam === 'boards'
                    ? chapter.sourceId
                    : data.exam === 'main' ? 'jee-main-2026' : 'jee-advanced-2026';
                  const source = CURRICULUM_SOURCES.find((item) => item.id === sourceId);
                  const isExpanded = expandedChapter === chapter.id;
                  return (
                    <article className={`chapter-row ${done ? 'chapter-done' : ''} ${!included ? 'chapter-excluded' : ''} ${isExpanded ? 'expanded' : ''}`} key={chapter.id}>
                      {included
                        ? <button type="button" className={`chapter-check ${done ? 'checked' : ''}`} aria-label={`${done ? 'Unmark' : 'Mark'} ${chapter.title} ${done ? 'incomplete' : 'complete'}`} onClick={() => toggleChapter(chapter.id)}>{done && <CheckIcon className="icon small" />}</button>
                        : <button type="button" className="portion-add-button" aria-label={`Add ${chapter.title} to ${currentExam.label} portion`} onClick={() => toggleSyllabusInclusion(chapter.id)}>+</button>}
                      <button type="button" className="chapter-main" onClick={() => setExpandedChapter(isExpanded ? '' : chapter.id)} aria-expanded={isExpanded}>
                        <span className="chapter-meta">TOPIC {String(index + 1).padStart(2, '0')} · CLASS {chapter.grade}</span>
                        <strong>{chapter.title}</strong>
                        <span className="chapter-row-sub">{included ? `${data.questionCounts[`${data.exam}:${chapter.id}`] || 0} questions logged${getRevisionTotal(revision) ? ` · ${getRevisionTotal(revision)} reviews` : ''}` : 'Outside your current exam portion'}</span>
                      </button>
                      {done && <span className="completed-pill">Completed</span>}
                      {!included && <button type="button" className="excluded-pill" onClick={() => toggleSyllabusInclusion(chapter.id)}>Add to portion</button>}
                      <button type="button" className="chapter-expand" aria-label={`${isExpanded ? 'Close' : 'Open'} ${chapter.title} study hub`} onClick={() => setExpandedChapter(isExpanded ? '' : chapter.id)}><ChevronDownIcon className={`icon small ${isExpanded ? 'rotated' : ''}`} /></button>
                      {isExpanded && (
                        <div className="chapter-hub">
                          <div className="hub-heading"><div><span className="eyebrow">CHAPTER STUDY HUB</span><h3>{chapter.title}</h3></div><button type="button" className="icon-button" aria-label="Close chapter details" onClick={() => setExpandedChapter('')}><XMarkIcon className="icon small" /></button></div>
                          <div className="chapter-source-note"><strong>{source?.label || 'Planning outline'}</strong><span>{chapter.sourceStatus === 'planning-outline' ? 'Topic outline only — confirm this topic and its subtopics in the official document.' : source?.scope}</span><a href={source?.url} target="_blank" rel="noreferrer">Open source <ArrowTopRightOnSquareIcon className="icon tiny" /></a></div>
                          {included ? <button type="button" className="remove-from-portion" onClick={() => toggleSyllabusInclusion(chapter.id)}>Remove from this exam portion</button> : <button type="button" className="add-to-portion-button" onClick={() => toggleSyllabusInclusion(chapter.id)}>Add topic to this exam portion</button>}
                          <section className="topic-materials">
                            <div className="topic-materials-heading"><strong>Topic materials & completion</strong><span>Files stay on this device</span></div>
                            <div className="topic-material-grid">
                              {[
                                { type: 'pyq', label: 'PYQs', description: 'Upload and solve your past questions', icon: ChartBarIcon },
                                { type: 'book', label: 'Book / notes', description: 'Upload and read your reference material', icon: BookOpenIcon },
                              ].map((material) => {
                                const files = topicMaterials.filter((file) => (file.materialType || 'other') === material.type);
                                const MaterialIcon = material.icon;
                                return <div className="topic-material-card" key={material.type}>
                                  <div className="topic-material-title"><MaterialIcon className="icon small" /><div><strong>{material.label}</strong><small>{material.description}</small></div></div>
                                  <label className="material-check-row"><input type="checkbox" checked={Boolean(materialChecklist[material.type])} onChange={() => toggleMaterialChecklist(chapter.id, material.type)} /><span>{material.type === 'pyq' ? 'I completed these PYQs' : 'I finished reading this material'}</span></label>
                                  {files.map((file) => <div className="topic-file-row" key={file.id}><button type="button" onClick={() => openSavedDocument(file.id)}><DocumentTextIcon className="icon tiny" /><span>{file.title || file.name}</span><BookOpenIcon className="icon tiny" /></button><button type="button" aria-label={`Edit ${file.title || file.name}`} onClick={() => setVaultEditId(file.id)}>Edit</button></div>)}
                                  <button type="button" className="button subtle small-button" onClick={() => uploadChapterMaterial(chapter, material.type)}><DocumentArrowUpIcon className="icon tiny" /> Add {material.type === 'pyq' ? 'PYQs' : 'book / notes'}</button>
                                </div>;
                              })}
                            </div>
                            {topicMaterials.filter((file) => !['pyq', 'book'].includes(file.materialType)).length > 0 && <div className="chapter-pdf-list"><strong>Other files</strong>{topicMaterials.filter((file) => !['pyq', 'book'].includes(file.materialType)).map((file) => <button type="button" key={file.id} onClick={() => openSavedDocument(file.id)}><DocumentTextIcon className="icon tiny" /> {file.title || file.name} <BookOpenIcon className="icon tiny" /></button>)}</div>}
                          </section>
                          <label className="field-label">Notes <span>Markdown and LaTeX source is saved as text</span><textarea rows="4" value={data.notes[chapter.id] || ''} placeholder={`Write key ideas, a formula (e.g. $F = ma$), or your own Markdown notes for ${chapter.title}…`} onChange={(event) => updateData((current) => ({ ...current, notes: { ...current.notes, [chapter.id]: event.target.value } }))} /></label>
                          <div className="bookmark-block">
                            <span className="field-label">YouTube lectures <span>Embedded playback follows YouTube’s availability and restrictions</span></span>
                            {(data.bookmarks[chapter.id] || []).map((bookmark) => <div className="bookmark-link" key={bookmark.id}>
                              <button type="button" onClick={() => setActiveLecture({ chapterId: chapter.id, bookmarkId: bookmark.id })}>{bookmark.title}{bookmark.seconds ? ` · ${Math.floor(bookmark.seconds / 60)}:${String(bookmark.seconds % 60).padStart(2, '0')}` : ''}</button>
                              <a href={bookmark.url} target="_blank" rel="noreferrer" aria-label={`Open ${bookmark.title} on YouTube`}><ArrowTopRightOnSquareIcon className="icon tiny" /></a>
                            </div>)}
                            {(data.bookmarks[chapter.id] || []).find((bookmark) => activeLecture?.chapterId === chapter.id && activeLecture?.bookmarkId === bookmark.id) && (() => {
                              const bookmark = data.bookmarks[chapter.id].find((item) => item.id === activeLecture.bookmarkId);
                              return <div className="lecture-player"><iframe src={getYouTubeEmbedUrl(bookmark)} title={`YouTube lecture: ${bookmark.title}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div>;
                            })()}
                            <form className="bookmark-form" onSubmit={(event) => addYouTubeBookmark(chapter.id, event)}>
                              <input aria-label="YouTube bookmark title" name="title" placeholder="Lecture title (optional)" />
                              <input aria-label="YouTube timestamp" name="timestamp" placeholder="Timestamp (e.g. 24:15)" />
                              <input aria-label="YouTube URL" name="url" type="url" placeholder="YouTube video or playlist URL" required />
                              <button type="submit" className="button subtle small-button"><PlusIcon className="icon tiny" /> Save link</button>
                            </form>
                          </div>
                          <details className="revision-record-editor">
                            <summary>Six review records <span>{revisionCount}/6 filled</span></summary>
                            <div className="revision-record-grid">
                              {Array.from({ length: 6 }, (_, index) => {
                                const record = revision?.records?.[index] || { date: '', note: '' };
                                return <div className="revision-record" key={`${chapter.id}-review-${index + 1}`}>
                                  <strong>Review {index + 1}</strong>
                                  <label>Date<input type="date" value={record.date} onChange={(event) => updateRevisionRecord(chapter.id, index, 'date', event.target.value)} /></label>
                                  <label>What to revisit<input value={record.note} placeholder="Optional reminder" onChange={(event) => updateRevisionRecord(chapter.id, index, 'note', event.target.value)} /></label>
                                </div>;
                              })}
                            </div>
                          </details>
                          {revision?.cycles?.length > 0 && <details className="revision-history">
                            <summary>Completed cycles <span>{revision.cycles.length}</span></summary>
                            {revision.cycles.map((cycle, cycleIndex) => <div className="revision-history-cycle" key={`${chapter.id}-cycle-${cycleIndex}`}>
                              <strong>Cycle {cycleIndex + 1}{cycle.completedAt ? ` · completed ${formatDate(cycle.completedAt)}` : ''}</strong>
                              <div>{cycle.records.map((record, recordIndex) => record.date && <span key={recordIndex}>R{recordIndex + 1} · {formatDate(record.date)}{record.note ? ` — ${record.note}` : ''}</span>)}</div>
                            </div>)}
                          </details>}
                          <div className="hub-actions">
                            <div className="question-counter"><span>Questions practised</span><button type="button" aria-label="Remove one question" onClick={() => updateQuestionCount(chapter.id, -1)}>−</button><strong>{data.questionCounts[`${data.exam}:${chapter.id}`] || 0}</strong><button type="button" aria-label="Add one question" onClick={() => updateQuestionCount(chapter.id, 1)}>+</button></div>
                            <button type="button" className="button subtle small-button" onClick={() => addRevision(chapter.id)}><ArrowPathIcon className="icon tiny" /> {revisionCount >= 6 ? 'Start new cycle' : revisionCount ? 'Log revision' : 'Schedule revision'}</button>
                            <button type="button" className="button subtle small-button" onClick={() => addRecallCard(chapter)}><SparklesIcon className="icon tiny" /> Make recall card</button>
                            <button type="button" className="button subtle small-button" onClick={() => addMistake(chapter.id)}>Log a mistake</button>
                            <button type="button" className="button primary small-button" onClick={() => startSessionModal(chapter)}><ClockIcon className="icon tiny" /> Log study time</button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })}
          {!filteredChapters.length && <EmptyState icon={MagnifyingGlassIcon} title="No chapters found" detail="Try another search or choose a different subject filter." />}
        </div>
        <p className="source-disclaimer">This starter checklist is for personal planning, not an official or exhaustive syllabus. Check the <button type="button" className="inline-link" onClick={() => navTo('settings')}>official curriculum links</button> for included and deleted topics. Weightages are intentionally not shown.</p>
      </>
    );
  };

  const renderRevision = () => (
    <>
      {renderPageHeading('SPACED PRACTICE', 'Revision centre', 'Build a repeatable review habit. Every review you log schedules the next one.', <button type="button" className="button subtle" onClick={() => navTo('syllabus')}>Browse chapters <ArrowRightIcon className="icon tiny" /></button>)}
      <div className="revision-summary">
        <div><span className="summary-icon orange"><CalendarDaysIcon className="icon" /></span><div><small>DUE TODAY</small><strong>{dueRevisions.length}</strong></div></div>
        <div><span className="summary-icon blue"><ArrowPathIcon className="icon" /></span><div><small>ON YOUR SCHEDULE</small><strong>{activeRevisions.length}</strong></div></div>
        <div><span className="summary-icon green"><CheckCircleIcon className="icon" /></span><div><small>REVIEWS LOGGED</small><strong>{examRevisions.reduce((sum, item) => sum + getRevisionTotal(item), 0)}</strong></div></div>
      </div>
      <section className="panel revision-list-panel">
        <div className="panel-heading"><div><h2>Due for review</h2><p>Review dates are spaced 1, 3, 7, 14, 30, then 60 days apart.</p></div></div>
        {dueRevisions.length ? <div className="revision-list">{dueRevisions.map((revision) => <RevisionRow key={revision.chapterId} revision={revision} onReview={addRevision} />)}</div> : <EmptyState icon={CheckCircleIcon} title="You’re all caught up" detail="Schedule a revision from any chapter’s study hub and it’ll appear here when due." action="Open syllabus" onAction={() => navTo('syllabus')} />}
      </section>
      <section className="panel revision-list-panel">
        <div className="panel-heading"><div><h2>Coming up</h2><p>Your next planned reviews</p></div></div>
        {upcomingRevisions.length ? <div className="revision-list">{upcomingRevisions.map((revision) => <RevisionRow key={revision.chapterId} revision={revision} onReview={addRevision} upcoming />)}</div> : <p className="quiet-empty">No upcoming reviews. Add a chapter to your revision cycle from the syllabus tracker.</p>}
      </section>
    </>
  );

  const renderRecall = () => (
    <>
      {renderPageHeading('ACTIVE RECALL', 'Recall cards', 'Turn your own chapter notes into quick prompts. Nothing is prefilled with answer keys.', <button type="button" className="button subtle" onClick={() => navTo('syllabus')}><PlusIcon className="icon small" /> Create from notes</button>)}
      {currentCard ? (
        <section className="recall-workspace">
          <div className="recall-count">CARD {activeCard + 1} <span>OF {recalledCards.length}</span></div>
          <button type="button" className={`recall-card ${cardFlipped ? 'flipped' : ''}`} onClick={() => setCardFlipped((flipped) => !flipped)} aria-label={cardFlipped ? 'Show question' : 'Reveal answer'}>
            <span>{currentCard.sample ? 'STARTER SAMPLE' : cardFlipped ? 'YOUR NOTES' : 'RECALL THE IDEA'}</span><strong>{cardFlipped ? currentCard.back : currentCard.front}</strong><small>{cardFlipped ? 'Tap to see the question' : 'Tap to reveal the answer'}</small>
          </button>
          <div className="recall-controls"><button type="button" className="button subtle" onClick={() => { setActiveCard((index) => (index + recalledCards.length - 1) % recalledCards.length); setCardFlipped(false); }}>Previous</button><button type="button" className="button primary" disabled={!cardFlipped} onClick={gradeRecallCard}><CheckIcon className="icon small" /> Reviewed · next card</button><button type="button" className="button subtle" onClick={() => { setActiveCard((index) => (index + 1) % recalledCards.length); setCardFlipped(false); }}>Next</button></div>
        </section>
      ) : <section className="panel"><EmptyState icon={SparklesIcon} title="Your recall deck is ready to build" detail="Write your own explanation in a chapter’s notes, then choose “Make recall card” to turn it into a question-and-answer prompt." action="Go to syllabus" onAction={() => navTo('syllabus')} /></section>}
      {recalledCards.length > 1 && <div className="recall-deck-list">{recalledCards.map((card, index) => <button type="button" key={card.id} className={`recall-deck-item ${index === activeCard ? 'selected' : ''}`} onClick={() => { setActiveCard(index); setCardFlipped(false); }}><span>{String(index + 1).padStart(2, '0')}</span><strong>{card.front}</strong><small>{card.nextReviewAt && new Date(card.nextReviewAt) <= new Date() ? 'Due' : 'Saved'}</small></button>)}</div>}
    </>
  );

  const renderAnalytics = () => {
    const sevenDays = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const key = dateKey(date);
      const minutes = data.sessions.filter((session) => isCurrentExamRecord(session) && dateKey(session.date) === key).reduce((sum, session) => sum + Number(session.minutes || 0), 0);
      return { date, minutes };
    });
    const maxMinutes = Math.max(60, ...sevenDays.map((day) => day.minutes));
    const testAverage = examTests.length ? Math.round(examTests.reduce((sum, test) => sum + Number(test.accuracy ?? test.score / test.outOf * 100), 0) / examTests.length) : 0;
    const sortedMistakes = [...examMistakes].sort((a, b) => b.date.localeCompare(a.date));
    const chapterTestAverages = Object.values(examTests.reduce((grouped, test) => {
      if (!test.chapterId) return grouped;
      const current = grouped[test.chapterId] || { chapterId: test.chapterId, total: 0, count: 0 };
      current.total += Number(test.accuracy ?? test.score / test.outOf * 100);
      current.count += 1;
      grouped[test.chapterId] = current;
      return grouped;
    }, {})).map((item) => ({ ...item, accuracy: Math.round(item.total / item.count) }))
      .sort((a, b) => a.accuracy - b.accuracy);
    return (
      <>
        {renderPageHeading('YOUR STUDY DATA', 'Study analytics', 'A clear picture of the effort you have logged — no estimated grades or generated predictions.', <button type="button" className="button primary" onClick={() => setTestModal(true)}><PlusIcon className="icon small" /> Add test result</button>)}
        <div className="analytics-stats">
          <StatCard label="Study time · 7 days" value={formatMinutes(weekMinutes)} detail={`${weekSessions.length} sessions logged`} icon={ClockIcon} tone="violet" />
          <StatCard label="Average question accuracy" value={examTests.length ? `${testAverage}%` : '—'} detail={examTests.length ? `${examTests.length} test${examTests.length === 1 ? '' : 's'} recorded` : 'Log a test to track results'} icon={ChartBarIcon} tone="blue" />
          <StatCard label="Mistakes to revisit" value={String(examMistakes.filter((mistake) => !mistake.resolved).length)} detail={`${examMistakes.length} total logged`} icon={ArrowPathIcon} tone="orange" />
        </div>
        <section className="panel chart-panel">
          <div className="panel-heading"><div><h2>Daily focus time</h2><p>Minutes from sessions you logged in the last seven days</p></div><span className="chart-legend"><i /> Focus time</span></div>
          <div className="bar-chart" role="img" aria-label="Study minutes logged each of the last seven days">
            {sevenDays.map(({ date, minutes }) => (
              <div className="bar-column" key={dateKey(date)}>
                <span className="bar-value">{minutes || ''}</span><div className="bar-track"><span className={minutes ? 'has-value' : ''} style={{ height: `${minutes ? Math.max(8, minutes / maxMinutes * 100) : 2}%` }} /></div><small>{new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date)}</small>
              </div>
            ))}
          </div>
        </section>
        <div className="content-grid lower-grid analytics-lower">
          <section className="panel">
            <div className="panel-heading"><div><h2>Test results</h2><p>Scores and accuracy from the records you entered</p></div></div>
            {examTests.length ? <div className="session-list">{examTests.map((test) => <div className="session-row" key={test.id}><div className={`subject-symbol ${getSubject(test.subject).tone}`}>{getSubject(test.subject).icon}</div><div className="session-info"><strong>{test.title}</strong><small>{getChapter(test.chapterId)?.title || getSubject(test.subject).label} · {formatDate(test.date)} · {test.correct + test.incorrect ? `${test.correct}/${test.correct + test.incorrect} attempted correct` : 'question counts not entered'}</small></div><b>{test.score}/{test.outOf} <small className="score-percent">({Math.round(test.score / test.outOf * 100)}% score · {Math.round(test.accuracy ?? test.score / test.outOf * 100)}% accuracy)</small></b></div>)}</div> : <EmptyState icon={ChartBarIcon} title="No test results yet" detail="Add a result to build your personal score history." action="Add test result" onAction={() => setTestModal(true)} />}
          </section>
          <section className="panel">
            <div className="panel-heading"><div><h2>Chapter test accuracy</h2><p>Ranked from your recorded question attempts</p></div></div>
            {chapterTestAverages.length ? <div className="session-list">{chapterTestAverages.slice(0, 5).map((item) => <div className="session-row" key={item.chapterId}><div className={`subject-symbol ${getSubject(getChapter(item.chapterId)?.subject).tone}`}>{getSubject(getChapter(item.chapterId)?.subject).icon}</div><div className="session-info"><strong>{getChapter(item.chapterId)?.title || 'Removed chapter'}</strong><small>{item.count} linked test{item.count === 1 ? '' : 's'} · accuracy from your results</small></div><b>{item.accuracy}%</b><button type="button" className="text-button" onClick={() => { const chapter = getChapter(item.chapterId); if (chapter) { setGrade(String(chapter.grade)); setSubjectFilter(chapter.subject); setSearch(''); setExpandedChapter(chapter.id); navTo('syllabus'); } }}>Review</button></div>)}</div> : <EmptyState icon={ChartBarIcon} title="Link tests to chapters" detail="Choose a chapter when logging a test to see your own chapter-wise accuracy here." />}
          </section>
          <section className="panel">
            <div className="panel-heading"><div><h2>Mistake analysis</h2><p>Review patterns and write down a corrective action</p></div></div>
            {sortedMistakes.length ? <div className="mistake-list">{sortedMistakes.map((mistake) => <div className={`mistake-item ${mistake.resolved ? 'resolved' : ''}`} key={mistake.id}><div><strong>{getChapter(mistake.chapterId)?.title || 'Study mistake'}</strong><small>{mistake.reason} · {formatDate(mistake.date)}</small>{mistake.fix && <p>Next time: {mistake.fix}</p>}</div><button type="button" className="resolve-button" onClick={() => updateData((current) => ({ ...current, mistakes: current.mistakes.map((item) => item.id === mistake.id ? { ...item, resolved: !item.resolved } : item) }))}>{mistake.resolved ? 'Reopen' : 'Resolved'}</button></div>)}</div> : <EmptyState icon={CheckCircleIcon} title="No mistakes logged" detail="Use a chapter study hub to capture an error and what you’ll change next time." />}
          </section>
        </div>
      </>
    );
  };

  const renderResources = () => (
    <>
      {renderPageHeading('YOUR MATERIALS', 'PYQs, books & notes', 'Add files already saved on your device. Read PDFs and text/Markdown notes here, or attach them to a subject and topic.', <button type="button" className="button primary" onClick={() => { setVaultUploadTarget({ chapterId: '', materialType: 'other' }); materialInput.current?.click(); }}><DocumentArrowUpIcon className="icon small" /> Add materials</button>)}
      <input ref={materialInput} className="visually-hidden" type="file" accept="application/pdf,.pdf,text/plain,text/markdown,.txt,.md,.markdown" multiple onChange={uploadMaterialFiles} />
      {vaultError && <div className="inline-alert" role="alert">{vaultError}<button type="button" onClick={() => setVaultError('')} aria-label="Dismiss error"><XMarkIcon className="icon tiny" /></button></div>}
      <div className="vault-info"><div className="vault-info-icon"><FolderIcon className="icon" /></div><div><strong>Stored on this device</strong><p>Import existing PDF books/questions or .txt/.md notes from your device. StudyOS has no per-file size cap; actual storage is still limited by free browser/device space. Choose files or drop them into Saved documents.</p></div></div>
      <section className="panel book-catalog-panel">
        <div className="panel-heading"><div><h2>Book discovery</h2><p>Open each original source directly. No external books are copied or re-hosted here.</p></div><BookOpenIcon className="icon violet-icon" /></div>
        <div className="catalog-links">
          <a href="https://readyourflow.com/category/classes/class-12/" target="_blank" rel="noreferrer"><span><strong>ReadYourFlow · Class 12</strong><small>Original external catalogue page</small></span><ArrowTopRightOnSquareIcon className="icon small" /></a>
          {['XI', 'XII'].map((classLevel) => <a key={classLevel} href={`https://ncert.nic.in/textbook.php?class=${classLevel}&ln=en`} target="_blank" rel="noreferrer"><span><strong>Class {classLevel}</strong><small>NCERT textbook selector</small></span><ArrowTopRightOnSquareIcon className="icon small" /></a>)}
          <a href="https://ncert.nic.in/textbook.php?class=XII&ln=en" target="_blank" rel="noreferrer"><span><strong>CBSE Class XII reading list</strong><small>Check the current rationalised edition</small></span><ArrowTopRightOnSquareIcon className="icon small" /></a>
        </div>
      </section>
      <section className="panel vault-panel" onDragOver={(event) => event.preventDefault()} onDrop={uploadMaterialFiles}>
        <div className="panel-heading"><div><h2>Saved documents</h2><p>{vaultFiles.length} {vaultFiles.length === 1 ? 'file' : 'files'} · drag supported files here to add</p></div></div>
        {vaultFiles.length ? <div className="vault-list">{vaultFiles.map((file) => {
          const chapter = getChapter(file.chapterId);
          const label = file.materialType === 'pyq' ? 'PYQs' : file.materialType === 'book' ? 'Book / notes' : 'Other file';
          const format = getVaultFileFormat(file) === 'pdf' ? 'PDF' : 'Text note';
          return <div className="vault-row" key={file.id}><div className="pdf-icon"><DocumentTextIcon className="icon" /></div><div className="session-info"><strong>{file.title || file.name}</strong><small>{label} · {format} · {(file.size / (1024 * 1024)).toFixed(1)} MB · {chapter ? `${getSubject(chapter.subject).label} · Class ${chapter.grade} · ${chapter.title}` : 'No chapter attached'} · Added {formatDate(file.addedAt)}</small></div><button type="button" className="button subtle small-button" onClick={() => openSavedDocument(file.id)}>Read / solve <BookOpenIcon className="icon tiny" /></button><button type="button" className="button subtle small-button" onClick={() => setVaultEditId(file.id)}>Edit details</button><button type="button" className="icon-button delete-button" aria-label={`Delete ${file.title || file.name}`} onClick={() => removeVaultFile(file.id)}><TrashIcon className="icon small" /></button></div>;
        })}</div> : <EmptyState icon={DocumentTextIcon} title="Your study library is empty" detail="Import your own PDF books, PYQs, or text/Markdown notes. Documents stay on this device." action="Choose files" onAction={() => materialInput.current?.click()} />}
      </section>
      <div className="privacy-note"><CheckCircleIcon className="icon small" /><span>Local-first by design. Imported files are not included in JSON backups; keep a separate copy of your books and notes.</span></div>
    </>
  );

  const renderSettings = () => (
    <>
      {renderPageHeading('PREFERENCES', 'Settings & backup', 'Your study data belongs to you. Manage goals, backup files, and syllabus references here.', null)}
      <section className="panel settings-panel">
        <div className="settings-section-head"><div className="settings-section-icon violet">{data.theme === 'dark' ? <MoonIcon className="icon" /> : <SunIcon className="icon" />}</div><div><h2>Appearance</h2><p>Dark mode is the default. Your preference is saved on this device.</p></div></div>
        <button type="button" className="button subtle" onClick={() => updateData((current) => ({ ...current, theme: current.theme === 'dark' ? 'light' : 'dark' }))}>
          {data.theme === 'dark' ? <SunIcon className="icon small" /> : <MoonIcon className="icon small" />}
          Switch to {data.theme === 'dark' ? 'light' : 'dark'} theme
        </button>
      </section>
      <section className="panel settings-panel">
        <div className="settings-section-head"><div className="settings-section-icon violet"><CalendarDaysIcon className="icon" /></div><div><h2>Daily study goal</h2><p>Set a time target that feels useful, not punishing.</p></div></div>
        <label className="goal-setting"><span>Daily minutes</span><input type="number" min="0" max="1440" value={data.goalMinutes} onChange={(event) => updateData((current) => ({ ...current, goalMinutes: Math.min(1440, Math.max(0, Number(event.target.value) || 0)) }))} /><small>{formatMinutes(data.goalMinutes)} per day · Set 0 to turn the goal off</small></label>
      </section>
      <section className="panel settings-panel">
        <div className="settings-section-head"><div className="settings-section-icon blue"><ArrowDownTrayIcon className="icon" /></div><div><h2>Backup & restore</h2><p>Export your study records to a JSON file or restore a previous backup.</p></div></div>
        <div className="backup-actions"><button type="button" className="button primary" onClick={exportBackup}><ArrowDownTrayIcon className="icon small" /> Download backup</button><button type="button" className="button subtle" onClick={() => importInput.current?.click()}><DocumentArrowUpIcon className="icon small" /> Restore backup</button><input ref={importInput} className="visually-hidden" type="file" accept="application/json,.json" onChange={importBackup} /></div>
        <p className="settings-helper">{data.lastBackupAt ? `Last backup: ${formatDate(data.lastBackupAt, { year: 'numeric', month: 'short', day: 'numeric' })}. Consider exporting again after a month of new study records.` : 'No backup recorded yet. Export a JSON copy to protect your study records.'}</p>
        <p className="settings-helper">Backups include notes, progress, sessions, test results, mistakes and recall cards. Imported files are stored separately in this browser and are not part of the backup.</p>
      </section>
      <section className="panel settings-panel">
        <div className="settings-section-head"><div className="settings-section-icon orange"><AcademicCapIcon className="icon" /></div><div><h2>Official curriculum references</h2><p>Use the relevant year’s official notice to check syllabus inclusion and updates.</p></div></div>
        <div className="source-link-list">{SOURCE_LINKS.map((source) => <a href={source.url} target="_blank" rel="noreferrer" key={source.id}><div><strong>{source.label}</strong><small>{source.detail} · {source.version}</small><small>{source.scope}</small></div><ArrowTopRightOnSquareIcon className="icon small" /></a>)}</div>
        <div className="notice-box"><strong>Version note</strong><p>The chapter tracker is a personal planning checklist, not a fully verified official 2026–27 exam syllabus. The linked JEE references are for 2026; use the 2027 NTA/JEE Advanced notices when published. No exam weightages are supplied.</p></div>
      </section>
      <section className="panel settings-panel about-panel">
        <div className="settings-section-head"><div className="settings-section-icon green"><CheckCircleIcon className="icon" /></div><div><h2>Local-first privacy</h2><p>No account, analytics, or server sync is used by this app.</p></div></div>
        <p className="settings-helper">Progress and study records are kept in this browser’s local storage. Imported files are kept in IndexedDB. Clearing browser data removes them, so use JSON backups for records and keep a separate copy of your documents. Offline app-shell caching is enabled for installed/previously visited builds.</p>
      </section>
      <section className="panel settings-panel danger-panel">
        <div className="settings-section-head"><div className="settings-section-icon orange"><TrashIcon className="icon" /></div><div><h2>Clear all local data</h2><p>Permanently remove StudyOS records and files saved by this browser.</p></div></div>
        <button type="button" className="button danger-button" onClick={clearAllStudyData}>Clear all data</button>
      </section>
    </>
  );

  const renderPage = () => {
    if (page === 'overview') return renderOverview();
    if (page === 'syllabus') return renderSyllabus();
    if (page === 'revision') return renderRevision();
    if (page === 'recall') return renderRecall();
    if (page === 'analytics') return renderAnalytics();
    if (page === 'resources') return renderResources();
    return renderSettings();
  };

  return (
    <div className="app-shell">
      {renderSidebar()}
      <div className="app-main">
        {renderHeader()}
        <main className="page-content">
          {notice && <div className="toast-notice" role="status"><CheckCircleIcon className="icon small" />{notice}<button type="button" aria-label="Dismiss notice" onClick={() => setNotice('')}><XMarkIcon className="icon tiny" /></button></div>}
          {page !== 'overview' && page !== 'settings' && renderExamSelector()}
          {renderPage()}
        </main>
        <footer className="app-footer"><span>StudyOS <span>·</span> Keep showing up.</span><button type="button" onClick={() => navTo('settings')}>Local data & privacy</button></footer>
      </div>
      {bootVisible && <div className="boot-overlay" key={bootSequence} role="status" aria-live="polite">
        <div className="boot-card">
          <div className="boot-mark">∑</div>
          <span className="boot-kicker">STUDYOS · SYSTEM READY</span>
          <h2>Welcome back, {displayName}</h2>
          <div className="boot-progress"><span /></div>
          <small>Waking up your study space…</small>
        </div>
      </div>}
      {sessionModal && <Modal title="Log a study session" description="Capture focused time in your study history." onClose={() => setSessionModal(false)}><form className="modal-form" onSubmit={logSession}>
        <label className="field-label">Subject<select name="subject" value={sessionDraft.subject} onChange={(event) => setSessionDraft((draft) => ({ ...draft, subject: event.target.value, chapterId: '' }))}>{sessionSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.label}</option>)}</select></label>
        <label className="field-label">Chapter <select name="chapterId" value={sessionDraft.chapterId} onChange={(event) => setSessionDraft((draft) => ({ ...draft, chapterId: event.target.value }))}><option value="">General study session</option>{getExamChapters(data.exam).filter((chapter) => chapter.subject === sessionDraft.subject).map((chapter) => <option value={chapter.id} key={chapter.id}>Class {chapter.grade} · {chapter.title}</option>)}</select></label>
        <label className="field-label">Duration in minutes<input name="minutes" type="number" min="1" max="1440" required value={sessionDraft.minutes} onChange={(event) => setSessionDraft((draft) => ({ ...draft, minutes: event.target.value }))} /></label>
        <div className="modal-actions"><button type="button" className="button subtle" onClick={() => setSessionModal(false)}>Cancel</button><button type="submit" className="button primary"><CheckIcon className="icon small" /> Save session</button></div>
      </form></Modal>}
      {testModal && <Modal title="Add test result" description="Record the score and optional question counts. Accuracy uses correct ÷ attempted when counts are provided." onClose={() => setTestModal(false)}><form className="modal-form" onSubmit={logTest}>
        <label className="field-label">Test name<input name="title" placeholder="e.g. Weekly mock test" /></label>
        <label className="field-label">Subject<select name="subject" value={testDraft.subject} onChange={(event) => setTestDraft((draft) => ({ ...draft, subject: event.target.value, chapterId: '' }))}>{sessionSubjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.label}</option>)}</select></label>
        <label className="field-label">Chapter<select name="chapterId" value={testDraft.chapterId} onChange={(event) => setTestDraft((draft) => ({ ...draft, chapterId: event.target.value }))}><option value="">General subject test</option>{allExamChapters.filter((chapter) => chapter.subject === testDraft.subject).map((chapter) => <option key={chapter.id} value={chapter.id}>Class {chapter.grade} · {chapter.title}</option>)}</select></label>
        <div className="field-inline"><label className="field-label">Score<input name="score" type="number" min="0" required /></label><label className="field-label">Out of<input name="outOf" type="number" min="1" required /></label></div>
        <div className="field-inline"><label className="field-label">Correct<input name="correct" type="number" min="0" placeholder="Optional" /></label><label className="field-label">Incorrect<input name="incorrect" type="number" min="0" placeholder="Optional" /></label><label className="field-label">Unattempted<input name="unattempted" type="number" min="0" placeholder="Optional" /></label></div>
        <label className="field-label">Time taken in minutes<input name="timeMinutes" type="number" min="0" placeholder="Optional" /></label>
        <div className="modal-actions"><button type="button" className="button subtle" onClick={() => setTestModal(false)}>Cancel</button><button type="submit" className="button primary"><CheckIcon className="icon small" /> Save result</button></div>
      </form></Modal>}
      {mistakeModal && <Modal title="Log a mistake" description={`Capture what went wrong in ${getChapter(mistakeModal)?.title || 'this chapter'} and how you’ll approach it next time.`} onClose={() => setMistakeModal('')}><form className="modal-form" onSubmit={saveMistake}>
        <label className="field-label">What caused the mistake?<select name="reason" defaultValue="Concept gap"><option>Concept gap</option><option>Calculation error</option><option>Recall error</option><option>Time management</option><option>Question misread</option><option>Other</option></select></label>
        <label className="field-label">What will you do differently?<textarea name="fix" rows="3" placeholder="Add a specific correction or reminder…" /></label>
        <div className="modal-actions"><button type="button" className="button subtle" onClick={() => setMistakeModal('')}>Cancel</button><button type="submit" className="button primary"><CheckIcon className="icon small" /> Save mistake</button></div>
      </form></Modal>}
      {vaultEditId && (() => {
        const file = vaultFiles.find((item) => item.id === vaultEditId);
        if (!file) return null;
        return <Modal title="Edit document details" description="Rename the local copy or attach it to a study chapter." onClose={() => setVaultEditId('')}><form className="modal-form" onSubmit={saveVaultMetadata}>
          <label className="field-label">Display name<input name="title" defaultValue={file.title || file.name} maxLength="160" /></label>
          <label className="field-label">Material type<select name="materialType" defaultValue={file.materialType || 'other'}><option value="pyq">Previous-year questions (PYQs)</option><option value="book">Book / notes</option><option value="other">Other file</option></select></label>
          <label className="field-label">Chapter attachment<select name="chapterId" defaultValue={file.chapterId || ''}><option value="">No chapter</option>{CHAPTERS.map((chapter) => <option value={chapter.id} key={chapter.id}>Class {chapter.grade} · {getSubject(chapter.subject).label} · {chapter.title}</option>)}</select></label>
          <div className="modal-actions"><button type="button" className="button subtle" onClick={() => setVaultEditId('')}>Cancel</button><button type="submit" className="button primary"><CheckIcon className="icon small" /> Save details</button></div>
        </form></Modal>;
      })()}
      {documentViewer && <div className="pdf-reader-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeDocumentReader()}><section ref={documentReaderRef} className="pdf-reader" role="dialog" aria-modal="true" aria-label={`${documentViewer.format === 'pdf' ? 'PDF' : 'Text note'} reader: ${documentViewer.title}`}>
        <header className="pdf-reader-toolbar"><div className="pdf-reader-title"><DocumentTextIcon className="icon" /><strong>{documentViewer.title}</strong></div><div className="pdf-reader-controls">
          {documentViewer.format === 'pdf' ? <>
            <label>Page <input type="number" min="1" value={documentViewer.page} onChange={(event) => updatePdfPage(event.target.value)} aria-label="PDF page number" /></label>
            <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => setPdfZoom((zoom) => Math.max(50, zoom - 10))}>−</button><span>{pdfZoom}%</span><button type="button" className="icon-button" aria-label="Zoom in" onClick={() => setPdfZoom((zoom) => Math.min(200, zoom + 10))}>+</button>
            <button type="button" className="icon-button" aria-label="Previous PDF page" onClick={() => updatePdfPage(documentViewer.page - 1)}><ArrowLeftIcon className="icon small" /></button>
            <button type="button" className="icon-button" aria-label="Next PDF page" onClick={() => updatePdfPage(documentViewer.page + 1)}><ArrowRightIcon className="icon small" /></button>
          </> : <span>Text / Markdown note</span>}
          <button type="button" className="button subtle small-button" onClick={toggleDocumentFullscreen}>Full screen</button>
          <button type="button" className="icon-button" aria-label={`Close ${documentViewer.format === 'pdf' ? 'PDF' : 'text note'} reader`} onClick={closeDocumentReader}><XMarkIcon className="icon" /></button>
        </div></header>
        {documentViewer.format === 'pdf'
          ? <div className="pdf-reader-frame"><iframe key={`${documentViewer.id}-${documentViewer.page}-${pdfZoom}`} src={`${documentViewer.url}#page=${documentViewer.page}&zoom=${pdfZoom}&toolbar=1&navpanes=0`} title={`PDF reader: ${documentViewer.title}`} /></div>
          : <div className="pdf-reader-frame text-reader-frame"><pre>{documentViewer.text}</pre></div>}
        <p className="pdf-reader-note">{documentViewer.format === 'pdf' ? `Reading position saved locally as page ${documentViewer.page}. Browser PDF controls determine available navigation and reading modes.` : 'Text and Markdown contents are shown as plain text.'}</p>
      </section></div>}
    </div>
  );
}

function ProgressTrack({ value, tone = 'violet' }) {
  return <div className={`progress-track ${tone}`} role="progressbar" aria-valuenow={value} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${value}%` }} /></div>;
}

function StatCard({ label, value, detail, icon: Icon, tone, progress }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon className="icon" /></div><div className="stat-copy"><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>{typeof progress === 'number' && <div className="stat-side-progress"><ProgressTrack value={progress} tone={tone} /></div>}</div>;
}

function EmptyState({ icon: Icon, title, detail, action, onAction }) {
  return <div className="empty-state"><div className="empty-icon"><Icon className="icon" /></div><strong>{title}</strong><p>{detail}</p>{action && <button type="button" className="text-button" onClick={onAction}>{action} <ArrowRightIcon className="icon tiny" /></button>}</div>;
}

function RevisionRow({ revision, onReview, upcoming = false }) {
  const chapter = getChapter(revision.chapterId);
  if (!chapter) return null;
  const subject = getSubject(chapter.subject);
  const overdue = dateKey(revision.nextDate) < dateKey();
  return <div className="revision-row"><div className={`subject-symbol ${subject.tone}`}>{subject.icon}</div><div className="revision-info"><strong>{chapter.title}</strong><small>{subject.label} · Class {chapter.grade} · {revision.records?.filter((record) => record.date).length || 0} of 6 reviews</small></div><span className={`revision-due ${upcoming ? '' : 'due-now'}`}>{upcoming ? `Due ${formatDate(revision.nextDate)}` : overdue ? `Overdue · ${formatDate(revision.nextDate)}` : 'Due today'}</span>{!upcoming && <button type="button" className="button subtle small-button" onClick={() => onReview(chapter.id)}><CheckIcon className="icon tiny" /> Mark reviewed</button>}</div>;
}

function Modal({ title, description, onClose, children }) {
  useEffect(() => {
    const onKeyDown = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button type="button" className="modal-close icon-button" aria-label="Close dialog" onClick={onClose}><XMarkIcon className="icon" /></button><div className="modal-icon"><ClockIcon className="icon" /></div><h2 id="modal-title">{title}</h2><p>{description}</p>{children}</section></div>;
}

export default App;
