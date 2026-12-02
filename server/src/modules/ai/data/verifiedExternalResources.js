/**
 * Curated Verified External Learning Catalog
 *
 * Official documentation portals and verified educational platforms used to supplement
 * internal SpaceOne catalog courses without ever fabricating URLs, prices, durations,
 * ratings, or instructors.
 */

const VERIFIED_EXTERNAL_RESOURCES = Object.freeze([
  {
    id: 'ext_spring_guides',
    title: 'Spring Official Guides & Spring Boot Tutorials',
    platform: 'Spring Official Docs',
    url: 'https://spring.io/guides',
    topics: ['java', 'spring', 'spring boot', 'rest', 'backend', 'microservices', 'jpa'],
    difficulty: 'INTERMEDIATE'
  },
  {
    id: 'ext_react_learn',
    title: 'React Official Learning Path',
    platform: 'React Docs',
    url: 'https://react.dev/learn',
    topics: ['react', 'javascript', 'frontend', 'ui', 'hooks', 'components'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_mdn_web',
    title: 'MDN Web Development Learning Area',
    platform: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/docs/Learn',
    topics: ['javascript', 'html', 'css', 'web', 'frontend', 'dom'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_freecodecamp_js',
    title: 'JavaScript Algorithms and Data Structures',
    platform: 'freeCodeCamp',
    url: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/',
    topics: ['javascript', 'algorithms', 'data structures', 'dsa'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_freecodecamp_backend',
    title: 'Back End Development and APIs',
    platform: 'freeCodeCamp',
    url: 'https://www.freecodecamp.org/learn/back-end-development-and-apis/',
    topics: ['node.js', 'nodejs', 'express', 'mongodb', 'backend', 'apis'],
    difficulty: 'INTERMEDIATE'
  },
  {
    id: 'ext_python_docs',
    title: 'The Official Python Tutorial',
    platform: 'Python Docs',
    url: 'https://docs.python.org/3/tutorial/',
    topics: ['python', 'programming', 'scripting', 'fundamentals'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_postgresql_docs',
    title: 'PostgreSQL Official Tutorial',
    platform: 'PostgreSQL Docs',
    url: 'https://www.postgresql.org/docs/current/tutorial.html',
    topics: ['postgresql', 'sql', 'databases', 'backend'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_mongodb_university',
    title: 'MongoDB University Courses',
    platform: 'MongoDB University',
    url: 'https://learn.mongodb.com/',
    topics: ['mongodb', 'nosql', 'databases', 'aggregation', 'backend'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_cs50',
    title: 'CS50: Introduction to Computer Science',
    platform: 'Harvard CS50 / edX',
    url: 'https://cs50.harvard.edu/x/',
    topics: ['c', 'python', 'algorithms', 'data structures', 'dsa', 'sql', 'computer science'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_cp_algorithms',
    title: 'CP-Algorithms: Data Structures & Dynamic Programming',
    platform: 'CP-Algorithms',
    url: 'https://cp-algorithms.com/',
    topics: ['algorithms', 'dynamic programming', 'dp', 'graphs', 'trees', 'recursion', 'c++', 'dsa'],
    difficulty: 'ADVANCED'
  },
  {
    id: 'ext_kaggle_ml',
    title: 'Kaggle Learn: Machine Learning & Deep Learning',
    platform: 'Kaggle Learn',
    url: 'https://www.kaggle.com/learn',
    topics: ['machine learning', 'ml', 'data science', 'python', 'ai', 'deep learning', 'pandas'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_google_cloud',
    title: 'Google Cloud Skills Boost & Generative AI Paths',
    platform: 'Google Cloud Skills Boost',
    url: 'https://www.cloudskillsboost.google/',
    topics: ['cloud', 'gcp', 'generative ai', 'ai', 'llm', 'gemini', 'kubernetes'],
    difficulty: 'INTERMEDIATE'
  },
  {
    id: 'ext_aws_skillbuilder',
    title: 'AWS Skill Builder Cloud Training',
    platform: 'AWS Skill Builder',
    url: 'https://skillbuilder.aws/',
    topics: ['aws', 'cloud', 'cloud computing', 'devops', 'serverless', 'security'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_ms_learn',
    title: 'Microsoft Learn Developer & Cloud Training',
    platform: 'Microsoft Learn',
    url: 'https://learn.microsoft.com/en-us/training/',
    topics: ['azure', 'cloud', 'typescript', 'c#', '.net', 'ai', 'cybersecurity'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_android_dev',
    title: 'Android Basics & Kotlin Training',
    platform: 'Android Developers',
    url: 'https://developer.android.com/courses',
    topics: ['android', 'mobile', 'kotlin', 'java', 'jetpack compose'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_docker_docs',
    title: 'Docker Get Started Guide',
    platform: 'Docker Docs',
    url: 'https://docs.docker.com/get-started/',
    topics: ['docker', 'containers', 'devops', 'deployment'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_kubernetes_docs',
    title: 'Kubernetes Official Tutorials',
    platform: 'Kubernetes Docs',
    url: 'https://kubernetes.io/docs/tutorials/',
    topics: ['kubernetes', 'k8s', 'devops', 'cloud', 'containers'],
    difficulty: 'INTERMEDIATE'
  },
  {
    id: 'ext_owasp',
    title: 'OWASP Top Ten Web Application Security',
    platform: 'OWASP',
    url: 'https://owasp.org/www-project-top-ten/',
    topics: ['cybersecurity', 'security', 'authentication', 'web security', 'jwt'],
    difficulty: 'INTERMEDIATE'
  },
  {
    id: 'ext_system_design_primer',
    title: 'MIT & Distributed Systems Engineering References',
    platform: 'Git Book / System Design',
    url: 'https://git-scm.com/book/en/v2',
    topics: ['git', 'version control', 'software engineering'],
    difficulty: 'BEGINNER'
  },
  {
    id: 'ext_typescript_handbook',
    title: 'TypeScript Official Handbook',
    platform: 'TypeScript Docs',
    url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    topics: ['typescript', 'javascript', 'frontend', 'backend'],
    difficulty: 'INTERMEDIATE'
  }
]);

const normalize = (val) => String(val || '').trim().toLowerCase();

const matchVerifiedExternalResources = ({ query = '', skills = [], gaps = [], limit = 4 } = {}) => {
  const combinedTerms = [
    ...normalize(query).split(/[^a-z0-9+#.]+/).filter((w) => w.length >= 2),
    ...(Array.isArray(skills) ? skills.map(normalize) : []),
    ...(Array.isArray(gaps) ? gaps.map(normalize) : [])
  ].filter(Boolean);

  const queryLower = normalize(query);
  const queryMatches = [];

  for (const res of VERIFIED_EXTERNAL_RESOURCES) {
    let score = 0;
    const matchedTopics = [];

    for (const topic of res.topics) {
      if (queryLower && (queryLower.includes(topic) || topic.includes(queryLower))) {
        score += 20;
        matchedTopics.push(topic);
      } else if (combinedTerms.some((term) => topic.includes(term) || term.includes(topic))) {
        score += 8;
        matchedTopics.push(topic);
      }
    }

    if (score > 0 || combinedTerms.length === 0) {
      queryMatches.push({
        id: res.id,
        sourceType: 'EXTERNAL',
        title: res.title,
        platform: res.platform,
        url: res.url,
        level: res.difficulty || '',
        duration: '',
        topic: matchedTopics[0] || res.topics[0] || '',
        reason: `Verified external resource from ${res.platform} covering ${[...new Set(matchedTopics)].slice(0, 3).join(', ') || res.topics.slice(0, 2).join(', ')}.`,
        score
      });
    }
  }

  queryMatches.sort((a, b) => b.score - a.score);
  return queryMatches.slice(0, Math.min(8, Math.max(1, Number(limit) || 4)));
};

module.exports = {
  VERIFIED_EXTERNAL_RESOURCES,
  matchVerifiedExternalResources
};
