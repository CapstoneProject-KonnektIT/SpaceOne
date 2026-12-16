// Pre-tokenized code lines and sample product preview data
// for every stage of the SpaceOne landing experience.

const t = (type, text) => ({ type, text });

// Clean RoadmapCard component rendered inside the Hero workbench preview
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

export const HERO_CHAPTERS = [
  {
    id: 'arena',
    num: '01',
    label: 'Coding Arena',
    title: 'Write and test across four languages',
    summary: 'Author solutions in JS, Python, Java, or C++ against sample and hidden evaluation suites.'
  },
  {
    id: 'learning',
    num: '02',
    label: 'Courses & exams',
    title: 'Modular coursework with timed checkpoints',
    summary: 'Progress through structured lessons, assignment queues, and guarded module assessments.'
  },
  {
    id: 'passport',
    num: '03',
    label: 'Career Passport',
    title: 'Verified activity without noise',
    summary: 'Track SpaceOne submissions, GitHub, and Codeforces separately on one portable record.'
  },
  {
    id: 'recruitment',
    num: '04',
    label: 'Consent hiring',
    title: 'Discoverable only when you choose',
    summary: 'Stay private by default while choosing which projects, metrics, or contact details employers see.'
  }
];

export const HERO_PASSPORT_WEEKS = [
  [0, 1, 2, 1],
  [1, 3, 2, 0],
  [2, 2, 4, 1],
  [0, 1, 3, 2],
  [1, 4, 3, 2],
  [2, 2, 1, 3],
  [3, 4, 2, 1],
  [1, 2, 4, 3],
  [2, 3, 2, 4],
  [0, 2, 3, 2],
  [2, 4, 4, 3],
  [3, 3, 4, 4]
];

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

export const RECRUITMENT_SAMPLE_CANDIDATE = {
  id: 'cand-1',
  name: 'Aanya Patel',
  initials: 'AP',
  subtitle: 'Sample Computer Science Profile',
  skills: ['JavaScript', 'SQL Indexing', 'Graph Algorithms'],
  projectsSummary: 'API Architecture & Caching · Weighted Service Routing',
  sharedLabel: 'Shared by student'
};
