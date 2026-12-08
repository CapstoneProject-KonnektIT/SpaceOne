// Pre-tokenized code lines, keyboard geometry, and unified neutral placeholder data
// for every stage of the SpaceOne landing experience.

const t = (type, text) => ({ type, text });

// Clean 13-line RoadmapCard component filling >=70% of 680x425 display at legible 13.2px code size
export const ROADMAP_CODE_LINES = [
  [t('kw', 'import'), t('plain', ' { '), t('fn', 'useMemo'), t('plain', ' } '), t('kw', 'from'), t('plain', ' '), t('str', "'react'"), t('plain', ';')],
  [],
  [t('kw', 'export'), t('plain', ' '), t('kw', 'function'), t('plain', ' '), t('fn', 'RoadmapCard'), t('plain', '({ '), t('prop', 'skills'), t('plain', ', '), t('prop', 'targetRole'), t('plain', ' }) {')],
  [t('plain', '  '), t('kw', 'const'), t('plain', ' '), t('prop', 'gaps'), t('plain', ' '), t('op', '='), t('plain', ' '), t('fn', 'useMemo'), t('plain', '(')],
  [t('plain', '    () '), t('op', '=>'), t('plain', ' '), t('prop', 'targetRole'), t('plain', '.'), t('prop', 'required'), t('plain', '.'), t('fn', 'filter'), t('plain', '(('), t('prop', 's'), t('plain', ') '), t('op', '=>')],
  [t('plain', '      ('), t('prop', 'skills'), t('plain', '['), t('prop', 's'), t('plain', '] '), t('op', '??'), t('plain', ' '), t('num', '0'), t('plain', ') '), t('op', '<'), t('plain', ' '), t('num', '3')],
  [t('plain', '    ), ['), t('prop', 'skills'), t('plain', ', '), t('prop', 'targetRole'), t('plain', ']')],
  [t('plain', '  );')],
  [t('plain', '  '), t('kw', 'return'), t('plain', ' (')],
  [t('plain', '    <'), t('tag', 'ol'), t('plain', ' '), t('prop', 'className'), t('op', '='), t('str', '"next-steps"'), t('plain', '>')],
  [t('plain', '      {'), t('prop', 'gaps'), t('plain', '.'), t('fn', 'map'), t('plain', '(('), t('prop', 'g'), t('plain', ') '), t('op', '=>'), t('plain', ' <'), t('tag', 'Step'), t('plain', ' '), t('prop', 'key'), t('op', '='), t('plain', '{'), t('prop', 'g'), t('plain', '} />)}')],
  [t('plain', '    </'), t('tag', 'ol'), t('plain', '>')],
  [t('plain', '  );')],
  [t('plain', '}')]
];

export const UNIVERSE_WORLDS = [
  {
    id: 'learning',
    name: 'Learning',
    shape: 'banded',
    color: '#4C7DFF',
    orbitRx: 43,
    orbitRy: 26,
    x: 15,
    y: 44,
    size: 56,
    litAngle: 82
  },
  {
    id: 'arena',
    name: 'Coding Arena',
    shape: 'tilted-ring',
    color: '#35D4EC',
    orbitRx: 35,
    orbitRy: 21,
    x: 34,
    y: 23,
    size: 50,
    litAngle: 150
  },
  {
    id: 'intelligence',
    name: 'AI Intelligence',
    shape: 'network',
    color: '#8B5CF6',
    orbitRx: 27,
    orbitRy: 16.5,
    x: 72,
    y: 28,
    size: 54,
    litAngle: 224
  },
  {
    id: 'passport',
    name: 'Career Passport',
    shape: 'wide-ring',
    color: '#4F46E5',
    orbitRx: 31,
    orbitRy: 19,
    x: 80,
    y: 66,
    size: 50,
    litAngle: 300
  },
  {
    id: 'recruitment',
    name: 'Recruitment',
    shape: 'moons-gold-rim',
    color: '#3B6FD8',
    rimColor: '#E8B04A',
    orbitRx: 39,
    orbitRy: 23.5,
    x: 44,
    y: 79,
    size: 52,
    litAngle: 16
  }
];

// Programmatically rendered realistic 6-row laptop keyboard
export const KEYBOARD_ROWS = [
  {
    id: 'fn',
    height: 'sm',
    keys: [
      { id: 'esc', label: 'esc', w: 1.45, align: 'left' },
      ...Array.from({ length: 12 }, (_, idx) => ({ id: `f${idx + 1}`, label: '' })),
      { id: 'pwr', label: '', w: 1.15, roundDot: true }
    ]
  },
  {
    id: 'num',
    keys: [
      { id: 'tilde', w: 1 },
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((n) => ({ id: `k${n}`, label: n })),
      { id: 'minus' },
      { id: 'eq' },
      { id: 'del', w: 1.55, align: 'right' }
    ]
  },
  {
    id: 'qwert',
    keys: [
      { id: 'tab', w: 1.55 },
      ...['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'].map((ch) => ({ id: ch, label: ch })),
      { id: 'lb' },
      { id: 'rb' },
      { id: 'bslash', w: 1 }
    ]
  },
  {
    id: 'asdf',
    keys: [
      { id: 'caps', w: 1.8 },
      ...['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'].map((ch) => ({ id: ch, label: ch })),
      { id: 'semi' },
      { id: 'quote' },
      { id: 'ret', w: 1.8 }
    ]
  },
  {
    id: 'zxcv',
    keys: [
      { id: 'lshift', w: 2.3 },
      ...['Z', 'X', 'C', 'V', 'B', 'N', 'M'].map((ch) => ({ id: ch, label: ch })),
      { id: 'comma' },
      { id: 'dot' },
      { id: 'slash' },
      { id: 'rshift', w: 2.3 }
    ]
  },
  {
    id: 'bottom',
    keys: [
      { id: 'fn', w: 1 },
      { id: 'ctrl', w: 1 },
      { id: 'opt', w: 1 },
      { id: 'cmd', w: 1.25 },
      { id: 'space', w: 5.1 },
      { id: 'rcmd', w: 1.25 },
      { id: 'ropt', w: 1 },
      { id: 'arrows', w: 3.1, arrows: true }
    ]
  }
];

export const STORY_SCENES = [
  {
    id: 'learning',
    index: 1,
    eyebrow: '01 · Learning',
    title: 'Structured courses with tracked progression.',
    caption:
      'Follow modular lessons, complete assignments, and stay ready for timed assessments.',
    badge: 'Backend Systems Track',
    courseTitle: 'Distributed APIs & Data Persistence',
    lessonTitle: 'Module 2 · Indexing & Query Plans',
    steps: ['Async Foundations', 'Indexing & Query Plans', 'Service Reliability Assignment']
  },
  {
    id: 'coding',
    index: 2,
    eyebrow: '02 · Coding Arena',
    title: 'Practice algorithms across real runtimes.',
    caption:
      'Write JavaScript, Python, Java, or C++ in a focused IDE backed by sample and hidden checks.',
    badge: 'Shortest Path Practice',
    problemTitle: 'Weighted Service Routing',
    verdict: 'Sample Cases Verified'
  },
  {
    id: 'intelligence',
    index: 3,
    eyebrow: '03 · Intelligence',
    title: 'AI roadmaps grounded in real skill gaps.',
    caption:
      'Turn completed courses and code into custom roadmaps and curated course recommendations on demand.',
    badge: 'Personalized Roadmap',
    roadmapTopic: 'Backend Systems Engineer',
    steps: ['API Architecture & Caching', 'Indexing & Query Plans', 'Graph Traversal Practice']
  },
  {
    id: 'career',
    index: 4,
    eyebrow: '04 · Career Passport',
    title: 'Verified learning and code, unified in one profile.',
    caption:
      'Present completed coursework, roadmap projects, and linked coding profiles in one portable record.',
    badge: 'Career Passport',
    personaName: 'Aanya Patel',
    personaRole: 'Sample Learner Profile',
    carriedProjects: ['API Architecture & Caching', 'Weighted Service Routing', 'SQL Query Plan Analyzer']
  },
  {
    id: 'recruitment',
    index: 5,
    eyebrow: '05 · Recruitment',
    title: 'Connect with recruiters strictly on your terms.',
    caption:
      'Career Passports stay private by default. Recruiters only see fields you choose to share.',
    badge: 'Shared by student',
    personaName: 'Aanya Patel',
    sharedFields: ['Demonstrated Skills', 'Roadmap Milestones', 'Linked Profiles']
  }
];

// Concise one-line benefits per orbit node
export const ORBIT_NODES = [
  {
    id: 'learning',
    label: 'Learning',
    route: '/courses',
    x: 50,
    y: 16,
    previewTitle: 'Modular Courses & Exams',
    previewMeta: 'LMS Track',
    summary: 'Follow modular lessons, assignments, and timed assessments in one place.'
  },
  {
    id: 'coding',
    label: 'Coding Arena',
    route: '/coding',
    x: 84,
    y: 38,
    previewTitle: 'Weighted Service Routing',
    previewMeta: 'JS · Python · Java · C++',
    summary: 'Practice algorithms in four languages with automated sample and hidden judging.'
  },
  {
    id: 'intelligence',
    label: 'AI Intelligence',
    route: '/intelligence',
    x: 72,
    y: 80,
    previewTitle: 'On-Demand Skill Roadmap',
    previewMeta: 'AI Career Coach',
    summary: 'Turn real coursework gaps into custom study roadmaps whenever you ask.'
  },
  {
    id: 'passport',
    label: 'Career Passport',
    route: '/passport',
    x: 28,
    y: 80,
    previewTitle: 'Aanya Patel · Sample Record',
    previewMeta: 'Skills · Projects · Links',
    summary: 'Combine projects, demonstrated skills, and external profile URLs on one record.'
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    route: '/careers/opportunities',
    x: 16,
    y: 38,
    previewTitle: 'Consent-First Discovery',
    previewMeta: 'Private by default',
    summary: 'Control which fields recruiters see while exploring verified job opportunities.'
  }
];

export const ECOSYSTEM_NODES = ORBIT_NODES;

// Focused 3-tile LMS bento data (without AI overlap or invented percentages)
export const LEARNING_BENTO_DATA = {
  courseTitle: 'Distributed APIs & Data Persistence',
  modules: [
    {
      id: 'm1',
      title: '1. Async Foundations',
      lessons: '4 lessons',
      status: 'Completed',
      note: 'Event loop mechanics, structured promises, and predictable error handling.'
    },
    {
      id: 'm2',
      title: '2. Indexing & Query Plans',
      lessons: '5 lessons',
      status: 'In progress',
      note: 'Composite B-tree indexes, query selectivity, and schema normalization.'
    },
    {
      id: 'm3',
      title: '3. Service Reliability',
      lessons: '4 lessons',
      status: 'Up next',
      note: 'Rate limiting patterns, idempotent handlers, and module checkpoint.'
    }
  ],
  checkpoint: {
    assignment: 'SQL Query Plan Analysis',
    assignmentStatus: 'Submitted for review',
    exam: 'Module 2 Timed Assessment',
    examStatus: 'Scheduled · Integrity guarded'
  },
  milestones: [
    { label: 'Async Foundations', state: 'Completed' },
    { label: 'Indexing & Query Plans', state: 'In progress' },
    { label: 'Service Reliability', state: 'Up next' }
  ]
};

export const ARENA_LANGUAGES = [
  {
    id: 'javascript',
    label: 'JavaScript',
    file: 'solution.js',
    tests: ['Sample 1: Shortest weighted hop → 3', 'Sample 2: Unreachable node → -1', 'Sample 3: Direct edge → 2'],
    code: [
      'export function minLatencyPath(nodes, edges, start, target) {',
      '  const graph = new Map(nodes.map((n) => [n, []]));',
      '  for (const [u, v, cost] of edges) graph.get(u).push([v, cost]);',
      '  const dist = new Map([[start, 0]]);',
      '  const queue = [[0, start]];',
      '  while (queue.length > 0) {',
      '    queue.sort((a, b) => a[0] - b[0]);',
      '    const [spent, node] = queue.shift();',
      '    if (node === target) return spent;',
      '    for (const [next, w] of graph.get(node) ?? []) {',
      '      if (spent + w < (dist.get(next) ?? Infinity)) {',
      '        dist.set(next, spent + w);',
      '        queue.push([spent + w, next]);',
      '      }',
      '    }',
      '  }',
      '  return -1;',
      '}'
    ]
  },
  {
    id: 'python',
    label: 'Python',
    file: 'solution.py',
    tests: ['Sample 1: Shortest weighted hop → 3', 'Sample 2: Unreachable node → -1', 'Sample 3: Direct edge → 2'],
    code: [
      'import heapq',
      '',
      'def min_latency_path(edges, start, target):',
      '    graph = {}',
      '    for u, v, cost in edges:',
      '        graph.setdefault(u, []).append((v, cost))',
      '    dist, heap = {start: 0}, [(0, start)]',
      '    while heap:',
      '        spent, node = heapq.heappop(heap)',
      '        if node == target:',
      '            return spent',
      '        for nxt, w in graph.get(node, []):',
      '            cand = spent + w',
      '            if cand < dist.get(nxt, float("inf")):',
      '                dist[nxt] = cand',
      '                heapq.heappush(heap, (cand, nxt))',
      '    return -1'
    ]
  },
  {
    id: 'java',
    label: 'Java',
    file: 'Solution.java',
    tests: ['Sample 1: Shortest weighted hop → 3', 'Sample 2: Unreachable node → -1', 'Sample 3: Direct edge → 2'],
    code: [
      'public class Solution {',
      '  public int minLatencyPath(int n, int[][] edges, int src, int dst) {',
      '    List<List<int[]>> g = new ArrayList<>();',
      '    for (int i = 0; i < n; i++) g.add(new ArrayList<>());',
      '    for (int[] e : edges) g.get(e[0]).add(new int[]{e[1], e[2]});',
      '    int[] dist = new int[n];',
      '    Arrays.fill(dist, Integer.MAX_VALUE); dist[src] = 0;',
      '    PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[0]));',
      '    pq.offer(new int[]{0, src});',
      '    while (!pq.isEmpty()) {',
      '      int[] cur = pq.poll();',
      '      if (cur[1] == dst) return cur[0];',
      '      for (int[] edge : g.get(cur[1])) {',
      '        if (cur[0] + edge[1] < dist[edge[0]]) {',
      '          dist[edge[0]] = cur[0] + edge[1];',
      '          pq.offer(new int[]{dist[edge[0]], edge[0]});',
      '        }',
      '      }',
      '    }',
      '    return -1;',
      '  }',
      '}'
    ]
  },
  {
    id: 'cpp',
    label: 'C++',
    file: 'solution.cpp',
    tests: ['Sample 1: Shortest weighted hop → 3', 'Sample 2: Unreachable node → -1', 'Sample 3: Direct edge → 2'],
    code: [
      'int minLatencyPath(int n, vector<vector<int>>& edges, int src, int dst) {',
      '  vector<vector<pair<int, int>>> g(n);',
      '  for (auto& e : edges) g[e[0]].push_back({e[1], e[2]});',
      '  vector<int> dist(n, INT_MAX); dist[src] = 0;',
      '  priority_queue<pair<int, int>, vector<pair<int, int>>, greater<>> pq;',
      '  pq.push({0, src});',
      '  while (!pq.empty()) {',
      '    auto [spent, node] = pq.top(); pq.pop();',
      '    if (node == dst) return spent;',
      '    for (auto [nxt, w] : g[node]) {',
      '      if (spent + w < dist[nxt]) {',
      '        dist[nxt] = spent + w;',
      '        pq.push({dist[nxt], nxt});',
      '      }',
      '    }',
      '  }',
      '  return -1;',
      '}'
    ]
  }
];

export const AI_SEQUENCE_STAGES = [
  { id: 1, short: 'Scan', label: '01 · Profile scan', note: 'Reads completed courses, submissions & goals' },
  { id: 2, short: 'Skills', label: '02 · Skills detected', note: 'Maps demonstrated concepts across your activity' },
  { id: 3, short: 'Gaps', label: '03 · Skill gaps', note: 'Highlights unpracticed topics as clear targets' },
  { id: 4, short: 'Roadmap', label: '04 · Roadmap drawn', note: 'Orders stages from current proficiency to target' },
  { id: 5, short: 'Courses', label: '05 · Courses linked', note: 'Attaches SpaceOne & verified external resources' }
];

// Single focused illustrative candidate (without arbitrary % scores)
export const RECRUITMENT_SAMPLE_CANDIDATE = {
  id: 'cand-1',
  name: 'Aanya Patel',
  initials: 'AP',
  subtitle: 'Sample Computer Science Profile',
  skills: ['JavaScript', 'SQL Indexing', 'Graph Algorithms'],
  projectsSummary: 'API Architecture & Caching · Weighted Service Routing',
  sharedLabel: 'Shared by student'
};

// 4 Consolidated Audiences (Learners, Teachers, Institutions, Recruiters)
export const AUDIENCE_STAGES = [
  {
    id: 'learners',
    label: 'Learners',
    headline: 'Courses, Coding Arena, custom AI roadmaps, and Career Passport in one workspace.',
    summary:
      'Built for campus students, recent graduates, and self-paced learners building practical skills over time.',
    mode: 'learners'
  },
  {
    id: 'teachers',
    label: 'Teachers',
    headline: 'Author courses, assignments, and draft assessments faster.',
    summary:
      'Organize structured modules, evaluate student submissions, and use AI assistants that always keep draft review under instructor control.',
    mode: 'class'
  },
  {
    id: 'institutions',
    label: 'Institutions',
    headline: 'Operate cohorts inside strict multi-tenant isolation.',
    summary:
      'Manage campus memberships, verification documents, custom roles, and privacy-respecting cohort insights cleanly.',
    mode: 'institution'
  },
  {
    id: 'recruiters',
    label: 'Recruiters',
    headline: 'Discover opted-in talent by demonstrated skills.',
    summary:
      'Filter permissioned Career Passports, manage shortlists and hiring pipeline stages, and send candidate invitations.',
    mode: 'search'
  }
];

export const ROLE_BANDS = AUDIENCE_STAGES;
