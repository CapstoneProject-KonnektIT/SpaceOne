/**
 * Canonical Expandable Skill Taxonomy for SpaceOne Skill Intelligence
 */

const SKILL_TAXONOMY = Object.freeze({
  DSA: [
    { key: 'Arrays', aliases: ['array', 'arrays', 'two pointers', 'sliding window', 'prefix sum'] },
    { key: 'Strings', aliases: ['string', 'strings', 'kmp', 'z-algorithm', 'trie'] },
    { key: 'Linked Lists', aliases: ['linked list', 'linked-list', 'linked lists'] },
    { key: 'Stacks and Queues', aliases: ['stack', 'stacks', 'queue', 'queues', 'monotonic stack', 'deque'] },
    { key: 'Hashing', aliases: ['hashing', 'hash table', 'hash map', 'hashmap', 'hash set'] },
    { key: 'Trees', aliases: ['tree', 'trees', 'binary tree', 'lca', 'segment tree', 'fenwick'] },
    { key: 'Binary Search Trees', aliases: ['bst', 'binary search tree'] },
    { key: 'Graphs', aliases: ['graph', 'graphs', 'dfs and similar', 'bfs', 'dfs', 'shortest paths', 'dijkstra', 'topological sort', 'dsu'] },
    { key: 'Dynamic Programming', aliases: ['dp', 'dynamic programming', 'memoization', 'knapsack'] },
    { key: 'Greedy Algorithms', aliases: ['greedy', 'greedy algorithms'] },
    { key: 'Backtracking', aliases: ['backtracking'] },
    { key: 'Recursion', aliases: ['recursion', 'divide and conquer'] },
    { key: 'Sorting and Searching', aliases: ['sorting', 'sortings', 'binary search', 'searching'] }
  ],
  PROGRAMMING: [
    { key: 'Java', aliases: ['java'] },
    { key: 'JavaScript', aliases: ['javascript', 'js', 'ecmascript', 'typescript'] },
    { key: 'Python', aliases: ['python', 'py'] },
    { key: 'C++', aliases: ['c++', 'cpp', 'gnu c++', 'gnu c++17', 'gnu c++20'] },
    { key: 'C', aliases: ['c', 'gcc', 'gnu c'] }
  ],
  DEVELOPMENT: [
    { key: 'Frontend Development', aliases: ['react', 'frontend', 'html', 'css', 'vite', 'vue', 'angular', 'next.js', 'tailwind'] },
    { key: 'Backend Development', aliases: ['node.js', 'nodejs', 'express', 'spring', 'spring boot', 'django', 'flask', 'fastapi', 'backend'] },
    { key: 'REST APIs', aliases: ['rest', 'rest api', 'restful', 'api', 'apis', 'graphql'] },
    { key: 'Database Design', aliases: ['mongodb', 'postgresql', 'mysql', 'sql', 'nosql', 'database', 'mongoose', 'prisma'] },
    { key: 'Authentication', aliases: ['jwt', 'oauth', 'oidc', 'auth', 'authentication', 'rbac', 'security'] },
    { key: 'Testing', aliases: ['testing', 'unit test', 'jest', 'vitest', 'playwright', 'supertest', 'cypress'] },
    { key: 'Git and Version Control', aliases: ['git', 'github', 'version control', 'ci/cd'] },
    { key: 'System Design', aliases: ['system design', 'distributed systems', 'microservices', 'caching', 'redis', 'docker', 'kubernetes'] }
  ],
  PROFESSIONAL: [
    { key: 'Project Development', aliases: ['project', 'projects', 'capstone', 'portfolio'] },
    { key: 'Collaboration', aliases: ['open source', 'team', 'collaboration', 'pull request'] },
    { key: 'Technical Documentation', aliases: ['documentation', 'readme', 'docs', 'markdown'] },
    { key: 'Problem Solving', aliases: ['problem solving', 'competitive programming', 'algorithms', 'data structures', 'dsa'] }
  ]
});

const EXTRA_LANGUAGE_ALIASES = Object.freeze({
  go: 'Go',
  golang: 'Go',
  rust: 'Rust',
  kotlin: 'Kotlin',
  swift: 'Swift',
  php: 'PHP',
  ruby: 'Ruby',
  'c#': 'C#',
  csharp: 'C#'
});

const matchTaxonomySkill = (rawToken) => {
  const token = String(rawToken || '').trim().toLowerCase();
  if (!token) return null;

  // Pass 1: Exact key or alias match across all categories prevents substring collisions (e.g. "JavaScript" -> "Java")
  for (const [category, entries] of Object.entries(SKILL_TAXONOMY)) {
    for (const entry of entries) {
      if (entry.key.toLowerCase() === token || entry.aliases.includes(token)) {
        return { skill: entry.key, category };
      }
    }
  }

  if (EXTRA_LANGUAGE_ALIASES[token]) {
    return { skill: EXTRA_LANGUAGE_ALIASES[token], category: 'PROGRAMMING' };
  }

  // Pass 2: Longest multi-character substring match for compound tags like "node.js-backend" or "system-design-prep"
  let bestMatch = null;
  let bestLen = 0;
  for (const [category, entries] of Object.entries(SKILL_TAXONOMY)) {
    for (const entry of entries) {
      for (const alias of entry.aliases) {
        if (alias.length >= 3 && token.includes(alias) && alias.length > bestLen) {
          bestLen = alias.length;
          bestMatch = { skill: entry.key, category };
        }
      }
    }
  }

  return bestMatch;
};

module.exports = {
  SKILL_TAXONOMY,
  matchTaxonomySkill
};
