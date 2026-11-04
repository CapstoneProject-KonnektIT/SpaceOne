export const LANGUAGE_THEMES = Object.freeze({
  python: {
    key: 'python',
    badge: 'PY',
    label: 'Python',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.35)',
    compiler: 'Python 3.14'
  },
  javascript: {
    key: 'javascript',
    badge: 'JS',
    label: 'JavaScript',
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.12)',
    border: 'rgba(250, 204, 21, 0.35)',
    compiler: 'Node.js 24'
  },
  cpp: {
    key: 'cpp',
    badge: 'C++',
    label: 'C++',
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.12)',
    border: 'rgba(129, 140, 248, 0.35)',
    compiler: 'GCC 15'
  },
  c: {
    key: 'c',
    badge: 'C',
    label: 'C',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.35)',
    compiler: 'GCC 15'
  },
  java: {
    key: 'java',
    badge: 'JAVA',
    label: 'Java',
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.12)',
    border: 'rgba(251, 146, 60, 0.35)',
    compiler: 'OpenJDK 25'
  },
  go: {
    key: 'go',
    badge: 'GO',
    label: 'Go',
    color: '#22d3ee',
    bg: 'rgba(34, 211, 238, 0.12)',
    border: 'rgba(34, 211, 238, 0.35)',
    compiler: 'Go 1.26'
  },
  rust: {
    key: 'rust',
    badge: 'RS',
    label: 'Rust',
    color: '#f97316',
    bg: 'rgba(249, 115, 22, 0.12)',
    border: 'rgba(249, 115, 22, 0.35)',
    compiler: 'Rust 1.93'
  }
});

export const getLanguageTheme = (langKey) => {
  if (langKey && LANGUAGE_THEMES[langKey]) {
    return LANGUAGE_THEMES[langKey];
  }
  return {
    key: langKey || 'custom',
    badge: (langKey || 'CODE').slice(0, 4).toUpperCase(),
    label: langKey || 'Code',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.3)',
    compiler: langKey || 'Generic'
  };
};
