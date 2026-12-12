export const EXAMS = [
  { id: 'boards', label: 'CBSE Boards', shortLabel: 'Boards', tone: 'violet' },
  { id: 'main', label: 'JEE Main', shortLabel: 'JEE Main', tone: 'blue' },
  { id: 'advanced', label: 'JEE Advanced', shortLabel: 'Advanced', tone: 'orange' },
];

export const SUBJECTS = [
  { id: 'physics', label: 'Physics', icon: '◉', tone: 'blue' },
  { id: 'chemistry', label: 'Chemistry', icon: '⌬', tone: 'green' },
  { id: 'mathematics', label: 'Mathematics', icon: '∑', tone: 'purple' },
  { id: 'english', label: 'English Core', icon: 'Aa', tone: 'orange', boardsOnly: true },
  { id: 'informatics-practices', label: 'Informatics Practices', code: '065', icon: '⌘', tone: 'blue', boardsOnly: true },
];

const subjectSourceIds = {
  physics: 'cbse-physics-2026-27',
  chemistry: 'cbse-chemistry-2026-27',
  mathematics: 'cbse-mathematics-2026-27',
  english: 'cbse-english-2026-27',
  'informatics-practices': 'cbse-ip-2026-27',
};

const chapters = (subject, grade, names) =>
  names.map((title, index) => ({
    id: `${subject}-${grade}-${String(index + 1).padStart(2, '0')}`,
    subject,
    grade,
    title,
    sourceId: subjectSourceIds[subject] || 'cbse-2026-27',
    sourceStatus: 'planning-outline',
  }));

export const CHAPTERS = [
  ...chapters('physics', 11, [
    'Physical World & Measurement', 'Kinematics', 'Laws of Motion', 'Work, Energy & Power',
    'Motion of System of Particles & Rigid Body', 'Gravitation', 'Properties of Bulk Matter',
    'Thermodynamics', 'Behaviour of Perfect Gas & Kinetic Theory', 'Oscillations', 'Waves',
  ]),
  ...chapters('physics', 12, [
    'Electric Charges & Fields', 'Electrostatic Potential & Capacitance', 'Current Electricity',
    'Moving Charges & Magnetism', 'Magnetism & Matter', 'Electromagnetic Induction',
    'Alternating Current', 'Electromagnetic Waves', 'Ray Optics & Optical Instruments',
    'Wave Optics', 'Dual Nature of Radiation & Matter', 'Atoms', 'Nuclei',
    'Semiconductor Electronics',
  ]),
  ...chapters('chemistry', 11, [
    'Some Basic Concepts of Chemistry', 'Structure of Atom', 'Classification of Elements & Periodicity',
    'Chemical Bonding & Molecular Structure', 'Chemical Thermodynamics', 'Equilibrium',
    'Redox Reactions', 'Organic Chemistry: Basic Principles & Techniques',
    'Hydrocarbons', 'The s-Block Elements', 'The p-Block Elements',
  ]),
  ...chapters('chemistry', 12, [
    'Solutions', 'Electrochemistry', 'Chemical Kinetics', 'The d- and f-Block Elements',
    'Coordination Compounds', 'Haloalkanes & Haloarenes', 'Alcohols, Phenols & Ethers',
    'Aldehydes, Ketones & Carboxylic Acids', 'Amines', 'Biomolecules',
  ]),
  ...chapters('mathematics', 11, [
    'Sets', 'Relations & Functions', 'Trigonometric Functions', 'Complex Numbers & Quadratic Equations',
    'Linear Inequalities', 'Permutations & Combinations', 'Binomial Theorem', 'Sequences & Series',
    'Straight Lines', 'Conic Sections', 'Introduction to 3D Geometry', 'Limits & Derivatives',
    'Statistics', 'Probability',
  ]),
  ...chapters('mathematics', 12, [
    'Relations & Functions', 'Inverse Trigonometric Functions', 'Matrices', 'Determinants',
    'Continuity & Differentiability', 'Applications of Derivatives', 'Integrals',
    'Applications of Integrals', 'Differential Equations', 'Vector Algebra',
    'Three-Dimensional Geometry', 'Linear Programming', 'Probability',
  ]),
  ...chapters('english', 12, [
    'The Last Lesson', 'Lost Spring', 'Deep Water', 'The Rattrap', 'Indigo',
    'Poets and Pancakes', 'The Interview', 'Going Places', 'My Mother at Sixty-Six',
    'Keeping Quiet', 'A Thing of Beauty', 'A Roadside Stand', 'Aunt Jennifer’s Tigers',
    'The Third Level', 'The Tiger King', 'Journey to the End of the Earth',
    'The Enemy', 'On the Face of It', 'Memories of Childhood',
  ]),
  ...chapters('informatics-practices', 11, [
    'Introduction to Computer System',
    'Introduction to Python',
    'Database Concepts and SQL',
    'Introduction to Emerging Trends',
  ]),
  ...chapters('informatics-practices', 12, [
    'Data Handling using Pandas and Data Visualization',
    'Database Query using SQL',
    'Introduction to Computer Networks',
    'Societal Impacts',
  ]),
];

export const CURRICULUM_SOURCES = [
  {
    id: 'cbse-2026-27',
    label: 'CBSE Curriculum 2026–27',
    detail: 'Official Class XI–XII curriculum PDF',
    version: '2026–27',
    scope: 'Official academic structure reference; the StudyOS topic list is not an exhaustive transcription.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Curriculum_SecP2_2026-27.pdf',
  },
  {
    id: 'cbse-physics-2026-27',
    label: 'CBSE Physics 2026–27',
    detail: 'Official subject curriculum PDF',
    version: '2026–27',
    scope: 'Physics subject curriculum; verify included/deleted topic details against the PDF.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Physics_SecP2_2026-27.pdf',
  },
  {
    id: 'cbse-chemistry-2026-27',
    label: 'CBSE Chemistry 2026–27',
    detail: 'Official subject curriculum PDF',
    version: '2026–27',
    scope: 'Chemistry subject curriculum; verify included/deleted topic details against the PDF.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Chemistry_SecP2_2026-27.pdf',
  },
  {
    id: 'cbse-mathematics-2026-27',
    label: 'CBSE Mathematics 2026–27',
    detail: 'Official subject curriculum PDF, code 041',
    version: '2026–27',
    scope: 'Mathematics (not Applied Mathematics); verify topic-level coverage in the PDF.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Maths_SecP2_2026-27.pdf',
  },
  {
    id: 'cbse-english-2026-27',
    label: 'CBSE English Core 2026–27',
    detail: 'Official subject curriculum PDF',
    version: '2026–27',
    scope: 'English Core subject curriculum; chapter checklist requires verification against prescribed texts.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/English_core_SecP2_2026-27.pdf',
  },
  {
    id: 'cbse-ip-2026-27',
    label: 'CBSE Informatics Practices 2026–27',
    detail: 'Official subject code 065 curriculum PDF',
    version: '2026–27',
    scope: 'Official unit headings used as an IP planning outline; not a full topic transcription.',
    url: 'https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Informatics_Practices_SecP2_2026-27.pdf',
  },
  {
    id: 'ncert-xii',
    label: 'NCERT Class XII textbooks',
    detail: 'Official textbook selector with rationalised content',
    version: 'Current selector',
    scope: 'Official textbook catalogue; check your edition and rationalised content.',
    url: 'https://ncert.nic.in/textbook.php?class=XII&ln=en',
  },
  {
    id: 'jee-main-2026',
    label: 'JEE Main 2026',
    detail: 'NTA official syllabus archive',
    version: '2026',
    scope: 'Latest linked Main reference in this workspace; not JEE Main 2027 confirmation.',
    url: 'https://jeemain.nta.nic.in/document/syllabus-2026/',
  },
  {
    id: 'jee-advanced-2026',
    label: 'JEE Advanced 2026',
    detail: 'Official syllabus PDF',
    version: '2026',
    scope: 'Latest linked Advanced reference in this workspace; not JEE Advanced 2027 confirmation.',
    url: 'https://jeeadv.ac.in/documents/jee-advanced-2026-syllabus.pdf',
  },
];

export const SOURCE_LINKS = CURRICULUM_SOURCES;
const REVISION_INTERVALS = [1, 3, 7, 14, 30, 60];

export const DEFAULT_DATA = {
  schemaVersion: 1,
  exam: 'boards',
  completed: {},
  syllabusByExam: {},
  notes: {
    'physics-12-01': `> **Sample starter notes — verify against your exam-year syllabus.**\n\n## Core concepts\n\n- Electric field is force per unit positive test charge: $\\vec E = \\vec F/q_0$.\n- For a point charge $q$, $\\vec E = \\frac{1}{4\\pi\\epsilon_0}\\frac{q}{r^2}\\hat r$ in vacuum.\n\n## Important relation\n\nCoulomb's law: $\\vec F = \\frac{1}{4\\pi\\epsilon_0}\\frac{q_1q_2}{r^2}\\hat r$. State the medium and direction when applying it.\n\n## Common check\n\nUse superposition for multiple charges; electric fields add as vectors.`,
    'chemistry-11-04': `> **Sample starter notes — verify against your exam-year syllabus.**\n\n## Core concepts\n\n- Lewis structures show valence electrons and bonding.\n- Formal charge helps compare resonance contributors; it is not the measured charge on an atom.\n\n## Formula\n\n$\\text{Formal charge} = V - N - \\frac{B}{2}$, where $V$ is valence electrons in the free atom, $N$ is non-bonding electrons, and $B$ is bonding electrons.\n\n## Common check\n\nCheck total valence-electron count and overall charge before comparing structures.`,
    'mathematics-12-03': `> **Sample starter notes — verify against your exam-year syllabus.**\n\n## Core concepts\n\nFor $A = \\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}$, $\\det(A)=ad-bc$. The matrix is invertible exactly when its determinant is non-zero.\n\n## Inverse of a 2×2 matrix\n\nIf $ad-bc\\ne0$, then $A^{-1}=\\frac{1}{ad-bc}\\begin{bmatrix}d&-b\\\\-c&a\\end{bmatrix}$.\n\n## Common check\n\nMatrix multiplication is generally not commutative: $AB$ need not equal $BA$.`,
    'informatics-practices-12-01': `> **Sample starter notes — verify against the current CBSE IP curriculum.**\n\n## Core concepts\n\n- A Series is a one-dimensional labelled array; a DataFrame is a two-dimensional labelled table.\n- Use \`read_csv\` to load a CSV file and \`to_csv\` to save a DataFrame.\n\n## Python example\n\n\`\`\`python\nimport pandas as pd\n\nmarks = pd.read_csv(\"marks.csv\")\nprint(marks.head())\nprint(marks[\"score\"].mean())\n\`\`\`\n\n## Common check\n\nConfirm column names and missing values before calculating summaries.`,
  },
  bookmarks: {},
  revisions: {},
  sessions: [],
  questionCounts: {},
  mistakes: [],
  tests: [],
  goalMinutes: 240,
  flashcards: [
    { id: 'starter-electrostatics', front: 'Sample · What is electric field?', back: 'Force per unit positive test charge: E = F/q₀. For a point charge in vacuum, E = kq/r² in the radial direction.', chapterId: 'physics-12-01', exam: 'main', sample: true },
    { id: 'starter-bonding', front: 'Sample · How is formal charge calculated?', back: 'Formal charge = valence electrons − non-bonding electrons − half the bonding electrons.', chapterId: 'chemistry-11-04', exam: 'advanced', sample: true },
    { id: 'starter-matrices', front: 'Sample · When is a square matrix invertible?', back: 'A square matrix is invertible when its determinant is non-zero.', chapterId: 'mathematics-12-03', exam: 'boards', sample: true },
    { id: 'starter-pandas', front: 'Sample · What is the difference between a Series and a DataFrame?', back: 'A Series is a one-dimensional labelled array; a DataFrame is a two-dimensional labelled table.', chapterId: 'informatics-practices-12-01', exam: 'boards', sample: true },
  ],
  theme: 'dark',
  pdfPages: {},
  lastBackupAt: '',
  materialsChecklist: {},
  reminders: [],
  waterLogs: [],
  preferences: {
    focusMinutes: 25,
    breakMinutes: 5,
    eyeRuleEnabled: true,
  },
};

export const getExamChapters = (exam, grade = 'all', subject = 'all') =>
  CHAPTERS.filter((chapter) => {
    if (exam === 'boards' && chapter.grade !== 12) return false;
    if (exam !== 'boards' && SUBJECTS.find((subject) => subject.id === chapter.subject)?.boardsOnly) return false;
    if (grade !== 'all' && String(chapter.grade) !== String(grade)) return false;
    if (subject !== 'all' && chapter.subject !== subject) return false;
    return true;
  });

export const getIncludedChapters = (data, exam) => {
  const catalog = getExamChapters(exam);
  const included = data.syllabusByExam?.[exam];
  if (!Array.isArray(included)) return catalog;
  const includedIds = new Set(included);
  return catalog.filter((chapter) => includedIds.has(chapter.id));
};

export const getNextRevisionDate = (records) => {
  const lastIndex = records.reduce((latest, record, index) => record.date ? index : latest, -1);
  if (lastIndex < 0 || lastIndex >= 5) return '';
  const due = new Date(`${records[lastIndex].date}T12:00:00`);
  if (Number.isNaN(due.getTime())) return '';
  due.setDate(due.getDate() + REVISION_INTERVALS[lastIndex]);
  return due.toISOString();
};

export const getTestAccuracy = (correct, incorrect, score, outOf) => {
  const attempted = Number(correct) + Number(incorrect);
  return attempted > 0 ? Number(correct) / attempted * 100 : Number(score) / Number(outOf) * 100;
};

export const getProgress = (data, exam, selectedChapters = getIncludedChapters(data, exam)) => {
  if (!selectedChapters.length) return 0;
  const saved = data.completed?.[exam];
  const completed = Array.isArray(saved) ? saved : [];
  return Math.round(
    (selectedChapters.filter((chapter) => completed.includes(chapter.id)).length /
      selectedChapters.length) *
      100,
  );
};

export const makeStudySession = ({ subject, chapterId, exam = 'boards', minutes, date = new Date() }) => ({
  id: `${date.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
  exam,
  subject,
  chapterId: chapterId || '',
  minutes: Math.max(1, Number(minutes) || 1),
  date: date.toISOString(),
});
