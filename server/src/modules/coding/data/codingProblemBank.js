const { SUPPORTED_LANGUAGES } = require('../config/codingConfig');

const ALL_CANONICAL_LANGUAGES = Object.freeze([
  'python',
  'javascript',
  'cpp',
  'c',
  'java',
  'go',
  'rust'
]);

const ATTRIBUTION =
  'SpaceOne Original Coding Bank — Authored in-house for functional judge verification (CC0-1.0)';

const buildStarterCode = ({ python, javascript, cpp, java }) =>
  Object.freeze({
    python: python || SUPPORTED_LANGUAGES.python.defaultStarter,
    javascript: javascript || SUPPORTED_LANGUAGES.javascript.defaultStarter,
    cpp: cpp || SUPPORTED_LANGUAGES.cpp.defaultStarter,
    c: SUPPORTED_LANGUAGES.c.defaultStarter,
    java: java || SUPPORTED_LANGUAGES.java.defaultStarter,
    go: SUPPORTED_LANGUAGES.go.defaultStarter,
    rust: SUPPORTED_LANGUAGES.rust.defaultStarter
  });

const buildSubsetsExpected = (nums) => {
  const sorted = [...nums].sort((a, b) => a - b);
  const lines = [];
  const current = [];
  const dfs = (idx) => {
    lines.push(current.length === 0 ? 'EMPTY' : current.join(' '));
    for (let i = idx; i < sorted.length; i += 1) {
      current.push(sorted[i]);
      dfs(i + 1);
      current.pop();
    }
  };
  dfs(0);
  return `${lines.join('\n')}\n`;
};

const REPEATED_ALPHA_200 = `${'AbCdEfGhIjKlMnOpQrStUvWxYz'.repeat(200)}\n`;

const RAW_PROBLEM_BANK = [
  // ============================================================================
  // EASY — 10 PROBLEMS (1..10)
  // ============================================================================
  {
    order: 1,
    title: 'Sum of Two Numbers',
    slug: 'sum-of-two-numbers',
    difficulty: 'EASY',
    tags: ['arithmetic', 'math', 'io'],
    description:
      'Given two signed integers a and b, compute and print their exact sum a + b. Both numbers can be negative, zero, or large enough to exceed 32-bit signed integer limits.',
    inputFormat: 'A single line containing two space-separated integers a and b.',
    outputFormat: 'Print a single integer representing a + b.',
    constraints: '-10^12 <= a, b <= 10^12',
    sampleCases: [
      {
        input: '14 28\n',
        expectedOutput: '42',
        explanation: 'Adding 14 and 28 produces 42.'
      },
      {
        input: '-15 9\n',
        expectedOutput: '-6',
        explanation: 'Adding a negative integer -15 and 9 produces -6.'
      }
    ],
    testCases: [
      { input: '14 28\n', expectedOutput: '42\n', hidden: false, weight: 1 },
      { input: '-15 9\n', expectedOutput: '-6\n', hidden: false, weight: 1 },
      { input: '0 0\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '-250 250\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '-999999 -1\n', expectedOutput: '-1000000\n', hidden: true, weight: 1 },
      {
        input: '1000000000000 1000000000000\n',
        expectedOutput: '2000000000000\n',
        hidden: true,
        weight: 1
      },
      {
        input: '-1000000000000 -1000000000000\n',
        expectedOutput: '-2000000000000\n',
        hidden: true,
        weight: 1
      },
      {
        input: '1000000000000 -999999999999\n',
        expectedOutput: '1\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    a, b = map(int, sys.stdin.read().split())\n    # TODO: Compute and print a + b\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const [a, b] = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\n  // TODO: Compute and print a + b\n  console.log(0);\n}\n\nsolve();\n',
      cpp:
        '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    if (!(cin >> a >> b)) return 0;\n    // TODO: Print a + b\n    cout << 0 << "\\n";\n    return 0;\n}\n',
      java:
        'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long a = sc.nextLong();\n        long b = sc.nextLong();\n        // TODO: Print a + b\n        System.out.println(0);\n    }\n}\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    a, b = int(tokens[0]), int(tokens[1])\n    print(a + b)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst sum = BigInt(tokens[0]) + BigInt(tokens[1]);\nconsole.log(sum.toString());\n'
    }
  },

  {
    order: 2,
    title: 'Even or Odd',
    slug: 'even-or-odd',
    difficulty: 'EASY',
    tags: ['conditionals', 'math', 'io'],
    description:
      'Given an integer n (which may be negative, zero, or positive), determine its parity. An integer n is even if there exists an integer k such that n = 2k; otherwise it is odd.',
    inputFormat: 'A single line containing one integer n.',
    outputFormat: 'Print EVEN if n is divisible by 2, or ODD otherwise (in uppercase).',
    constraints: '-10^12 <= n <= 10^12',
    sampleCases: [
      {
        input: '24\n',
        expectedOutput: 'EVEN',
        explanation: '24 = 2 * 12, so 24 is even.'
      },
      {
        input: '-7\n',
        expectedOutput: 'ODD',
        explanation: '-7 leaves a non-zero remainder when divided by 2, so it is odd.'
      }
    ],
    testCases: [
      { input: '24\n', expectedOutput: 'EVEN\n', hidden: false, weight: 1 },
      { input: '-7\n', expectedOutput: 'ODD\n', hidden: false, weight: 1 },
      { input: '0\n', expectedOutput: 'EVEN\n', hidden: true, weight: 1 },
      { input: '1\n', expectedOutput: 'ODD\n', hidden: true, weight: 1 },
      { input: '-1\n', expectedOutput: 'ODD\n', hidden: true, weight: 1 },
      { input: '-2\n', expectedOutput: 'EVEN\n', hidden: true, weight: 1 },
      { input: '1000000000000\n', expectedOutput: 'EVEN\n', hidden: true, weight: 1 },
      { input: '-999999999999\n', expectedOutput: 'ODD\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    # TODO: Print EVEN or ODD\n    print("EVEN")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const n = BigInt(fs.readFileSync(0, "utf8").trim());\n  // TODO: Print EVEN or ODD\n  console.log("EVEN");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    print("EVEN" if n % 2 == 0 else "ODD")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst n = BigInt(fs.readFileSync(0, "utf8").trim());\nconsole.log(n % 2n === 0n ? "EVEN" : "ODD");\n'
    }
  },

  {
    order: 3,
    title: 'Largest of Three',
    slug: 'largest-of-three',
    difficulty: 'EASY',
    tags: ['conditionals', 'comparisons'],
    description:
      'Given three signed integers a, b, and c, output the greatest value among them. Two or all three values may be equal, and all values may be negative.',
    inputFormat: 'A single line containing three space-separated integers a, b, and c.',
    outputFormat: 'Print a single integer equal to max(a, b, c).',
    constraints: '-10^12 <= a, b, c <= 10^12',
    sampleCases: [
      {
        input: '12 45 29\n',
        expectedOutput: '45',
        explanation: '45 is greater than both 12 and 29.'
      },
      {
        input: '-18 -4 -18\n',
        expectedOutput: '-4',
        explanation: 'Among negative values, -4 is closest to zero and therefore largest.'
      }
    ],
    testCases: [
      { input: '12 45 29\n', expectedOutput: '45\n', hidden: false, weight: 1 },
      { input: '-18 -4 -18\n', expectedOutput: '-4\n', hidden: false, weight: 1 },
      { input: '99 10 20\n', expectedOutput: '99\n', hidden: true, weight: 1 },
      { input: '5 12 77\n', expectedOutput: '77\n', hidden: true, weight: 1 },
      { input: '8 8 8\n', expectedOutput: '8\n', hidden: true, weight: 1 },
      { input: '50 50 12\n', expectedOutput: '50\n', hidden: true, weight: 1 },
      {
        input: '-1000000000000 -999999999999 -1000000000000\n',
        expectedOutput: '-999999999999\n',
        hidden: true,
        weight: 1
      },
      {
        input: '0 -1000000000000 1000000000000\n',
        expectedOutput: '1000000000000\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    a, b, c = map(int, sys.stdin.read().split())\n    # TODO: Print the largest of a, b, and c\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const [a, b, c] = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\n  // TODO: Print the largest of a, b, and c\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    a, b, c = map(int, sys.stdin.read().split())\n    ans = a\n    if b > ans:\n        ans = b\n    if c > ans:\n        ans = c\n    print(ans)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst [a, b, c] = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(BigInt);\nlet ans = a;\nif (b > ans) ans = b;\nif (c > ans) ans = c;\nconsole.log(ans.toString());\n'
    }
  },

  {
    order: 4,
    title: 'Sum of First N Integers',
    slug: 'sum-of-first-n-integers',
    difficulty: 'EASY',
    tags: ['loops', 'arithmetic', 'math'],
    description:
      'Given a non-negative integer n, calculate the sum of the first n non-negative integers: 0 + 1 + 2 + ... + n. When n = 0, the sum is 0.',
    inputFormat: 'A single line containing one non-negative integer n.',
    outputFormat: 'Print a single integer equal to 1 + 2 + ... + n (or 0 if n = 0).',
    constraints: '0 <= n <= 10^6',
    sampleCases: [
      {
        input: '5\n',
        expectedOutput: '15',
        explanation: '1 + 2 + 3 + 4 + 5 = 15.'
      },
      {
        input: '0\n',
        expectedOutput: '0',
        explanation: 'When n = 0 there are no positive terms to add, so the sum is 0.'
      }
    ],
    testCases: [
      { input: '5\n', expectedOutput: '15\n', hidden: false, weight: 1 },
      { input: '0\n', expectedOutput: '0\n', hidden: false, weight: 1 },
      { input: '1\n', expectedOutput: '1\n', hidden: true, weight: 1 },
      { input: '2\n', expectedOutput: '3\n', hidden: true, weight: 1 },
      { input: '10\n', expectedOutput: '55\n', hidden: true, weight: 1 },
      { input: '100\n', expectedOutput: '5050\n', hidden: true, weight: 1 },
      { input: '65536\n', expectedOutput: '2147516416\n', hidden: true, weight: 1 },
      { input: '1000000\n', expectedOutput: '500000500000\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    # TODO: Compute 1 + 2 + ... + n\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const n = Number(fs.readFileSync(0, "utf8").trim());\n  // TODO: Compute 1 + 2 + ... + n\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    print(n * (n + 1) // 2)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst n = BigInt(fs.readFileSync(0, "utf8").trim());\nconsole.log(((n * (n + 1n)) / 2n).toString());\n'
    }
  },

  {
    order: 5,
    title: 'Reverse an Integer',
    slug: 'reverse-an-integer',
    difficulty: 'EASY',
    tags: ['math', 'digits', 'loops'],
    description:
      'Given a signed base-10 integer n, reverse the order of its digits while keeping its sign. Leading zeros produced by reversing trailing zeros must be omitted (for example, -1200 becomes -21, and 0 remains 0).',
    inputFormat: 'A single line containing one integer n.',
    outputFormat:
      'Print the signed integer formed by reversing the digits of n without leading zeros.',
    constraints: '-10^12 <= n <= 10^12',
    sampleCases: [
      {
        input: '4052\n',
        expectedOutput: '2504',
        explanation: 'Reversing the digits of 4052 yields 2504.'
      },
      {
        input: '-1200\n',
        expectedOutput: '-21',
        explanation: 'The negative sign is preserved and trailing zeros become dropped leading zeros.'
      }
    ],
    testCases: [
      { input: '4052\n', expectedOutput: '2504\n', hidden: false, weight: 1 },
      { input: '-1200\n', expectedOutput: '-21\n', hidden: false, weight: 1 },
      { input: '0\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '7\n', expectedOutput: '7\n', hidden: true, weight: 1 },
      { input: '-9\n', expectedOutput: '-9\n', hidden: true, weight: 1 },
      { input: '1000000000000\n', expectedOutput: '1\n', hidden: true, weight: 1 },
      { input: '-908070605\n', expectedOutput: '-506070809\n', hidden: true, weight: 1 },
      { input: '123456789012\n', expectedOutput: '210987654321\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    # TODO: Reverse digits of n while preserving sign\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const raw = fs.readFileSync(0, "utf8").trim();\n  // TODO: Reverse digits while preserving sign\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    n = int(sys.stdin.read().strip())\n    sign = -1 if n < 0 else 1\n    x = abs(n)\n    rev = 0\n    while x > 0:\n        rev = rev * 10 + (x % 10)\n        x //= 10\n    print(sign * rev)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nlet n = BigInt(fs.readFileSync(0, "utf8").trim());\nconst neg = n < 0n;\nif (neg) n = -n;\nlet rev = 0n;\nwhile (n > 0n) {\n  rev = rev * 10n + (n % 10n);\n  n /= 10n;\n}\nconsole.log((neg && rev > 0n ? -rev : rev).toString());\n'
    }
  },

  {
    order: 6,
    title: 'Palindrome String',
    slug: 'palindrome-string',
    difficulty: 'EASY',
    tags: ['strings', 'two-pointers'],
    description:
      'Given a single line of text s, check whether its alphanumeric characters (ASCII letters a-z, A-Z and digits 0-9) form a palindrome when compared case-insensitively. Spaces and punctuation are ignored. If no alphanumeric characters remain after filtering, treat the empty sequence as a palindrome.',
    inputFormat: 'A single line string s of printable ASCII characters.',
    outputFormat: 'Print YES if the filtered string is a palindrome, or NO otherwise.',
    constraints: '1 <= |s| <= 10^5',
    sampleCases: [
      {
        input: 'RaceCar2002racEcar\n',
        expectedOutput: 'YES',
        explanation: 'Lowercased alphanumeric text "racecar2002racecar" reads identically forward and backward.'
      },
      {
        input: 'hello world\n',
        expectedOutput: 'NO',
        explanation: '"helloworld" reversed is "dlrowolleh", which differs.'
      }
    ],
    testCases: [
      { input: 'RaceCar2002racEcar\n', expectedOutput: 'YES\n', hidden: false, weight: 1 },
      { input: 'hello world\n', expectedOutput: 'NO\n', hidden: false, weight: 1 },
      { input: 'a\n', expectedOutput: 'YES\n', hidden: true, weight: 1 },
      { input: 'No lemon, no melon!\n', expectedOutput: 'YES\n', hidden: true, weight: 1 },
      { input: ':::---:::\n', expectedOutput: 'YES\n', hidden: true, weight: 1 },
      { input: '12321\n', expectedOutput: 'YES\n', hidden: true, weight: 1 },
      { input: '1a2\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
      { input: 'AbcbaX\n', expectedOutput: 'NO\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    line = sys.stdin.read().splitlines()[0]\n    # TODO: Filter alphanumeric chars case-insensitively and check palindrome\n    print("NO")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const line = fs.readFileSync(0, "utf8").split(/\\r?\\n/)[0] || "";\n  // TODO: Filter alphanumeric chars case-insensitively and check palindrome\n  console.log("NO");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    raw = sys.stdin.read().splitlines()\n    s = raw[0] if raw else ""\n    cleaned = [ch.lower() for ch in s if ch.isalnum() and ch.isascii()]\n    print("YES" if cleaned == cleaned[::-1] else "NO")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst line = (fs.readFileSync(0, "utf8").split(/\\r?\\n/)[0] || "");\nconst cleaned = line.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();\nlet l = 0, r = cleaned.length - 1, ok = true;\nwhile (l < r) {\n  if (cleaned[l] !== cleaned[r]) { ok = false; break; }\n  l++; r--;\n}\nconsole.log(ok ? "YES" : "NO");\n'
    }
  },

  {
    order: 7,
    title: 'Count Vowels',
    slug: 'count-vowels',
    difficulty: 'EASY',
    tags: ['strings', 'loops'],
    description:
      'Given a single line of text s, count how many characters in s are standard English vowels: a, e, i, o, u (in either lowercase or uppercase). Note that y and Y are NOT counted as vowels.',
    inputFormat: 'A single line string s of printable ASCII characters (may contain spaces and punctuation).',
    outputFormat: 'Print a single non-negative integer: the number of vowels in s.',
    constraints: '1 <= |s| <= 10^5',
    sampleCases: [
      {
        input: 'SpaceOne Coding Arena\n',
        expectedOutput: '9',
        explanation: 'The vowels are a, e, O, e, o, i, A, e, a (9 total).'
      },
      {
        input: 'rhythm 123!\n',
        expectedOutput: '0',
        explanation: 'No a, e, i, o, or u characters appear.'
      }
    ],
    testCases: [
      { input: 'SpaceOne Coding Arena\n', expectedOutput: '9\n', hidden: false, weight: 1 },
      { input: 'rhythm 123!\n', expectedOutput: '0\n', hidden: false, weight: 1 },
      { input: 'a\n', expectedOutput: '1\n', hidden: true, weight: 1 },
      { input: 'Z\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: 'aeiouAEIOU\n', expectedOutput: '10\n', hidden: true, weight: 1 },
      { input: 'YyYyYy\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: 'Education Is Power 2026!\n', expectedOutput: '8\n', hidden: true, weight: 1 },
      { input: REPEATED_ALPHA_200, expectedOutput: '1000\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    line = sys.stdin.read().splitlines()[0]\n    # TODO: Count English vowels (a, e, i, o, u, case-insensitive)\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const line = fs.readFileSync(0, "utf8").split(/\\r?\\n/)[0] || "";\n  // TODO: Count English vowels (a, e, i, o, u, case-insensitive)\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    lines = sys.stdin.read().splitlines()\n    s = lines[0] if lines else ""\n    vowels = set("aeiouAEIOU")\n    print(sum(1 for ch in s if ch in vowels))\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").split(/\\r?\\n/)[0] || "";\nconst vowels = new Set(["a","e","i","o","u","A","E","I","O","U"]);\nlet count = 0;\nfor (let i = 0; i < s.length; i++) {\n  if (vowels.has(s[i])) count++;\n}\nconsole.log(count);\n'
    }
  },

  {
    order: 8,
    title: 'Maximum Element in an Array',
    slug: 'maximum-element-in-an-array',
    difficulty: 'EASY',
    tags: ['arrays', 'loops'],
    description:
      'Given an array of n signed integers, find and print the maximum value present in the array.',
    inputFormat:
      'First line: an integer n.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1].',
    outputFormat: 'Print a single integer: the largest element in the array.',
    constraints: '1 <= n <= 10^5\n-10^12 <= a[i] <= 10^12',
    sampleCases: [
      {
        input: '5\n3 17 -4 17 9\n',
        expectedOutput: '17',
        explanation: '17 is the maximum element (appearing twice).'
      },
      {
        input: '4\n-42 -19 -88 -25\n',
        expectedOutput: '-19',
        explanation: 'All values are negative; -19 is the greatest.'
      }
    ],
    testCases: [
      { input: '5\n3 17 -4 17 9\n', expectedOutput: '17\n', hidden: false, weight: 1 },
      { input: '4\n-42 -19 -88 -25\n', expectedOutput: '-19\n', hidden: false, weight: 1 },
      { input: '1\n-999999999999\n', expectedOutput: '-999999999999\n', hidden: true, weight: 1 },
      { input: '1\n0\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '6\n100 50 40 30 20 10\n', expectedOutput: '100\n', hidden: true, weight: 1 },
      { input: '6\n10 20 30 40 50 100\n', expectedOutput: '100\n', hidden: true, weight: 1 },
      { input: '5\n7 7 7 7 7\n', expectedOutput: '7\n', hidden: true, weight: 1 },
      {
        input: '5\n-1000000000000 0 999999999999 1000000000000 -5\n',
        expectedOutput: '1000000000000\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = list(map(int, tokens[1:1 + n]))\n    # TODO: Find and print the maximum value in nums\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Find and print the maximum value\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    ans = int(tokens[1])\n    for i in range(2, n + 1):\n        v = int(tokens[i])\n        if v > ans:\n            ans = v\n    print(ans)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nlet ans = BigInt(tokens[1]);\nfor (let i = 2; i <= n; i++) {\n  const v = BigInt(tokens[i]);\n  if (v > ans) ans = v;\n}\nconsole.log(ans.toString());\n'
    }
  },

  {
    order: 9,
    title: 'Second Largest Distinct Element',
    slug: 'second-largest-distinct-element',
    difficulty: 'EASY',
    tags: ['arrays', 'edge-cases'],
    description:
      'Given an array of n integers, determine the second largest strictly distinct value in the array. Duplicate occurrences of the maximum value do not count as a second distinct value. If the array contains fewer than two distinct values, print NONE.',
    inputFormat:
      'First line: an integer n.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1].',
    outputFormat:
      'Print the second largest distinct integer, or NONE if fewer than two distinct values exist.',
    constraints: '1 <= n <= 10^5\n-10^12 <= a[i] <= 10^12',
    sampleCases: [
      {
        input: '6\n10 25 25 8 19 25\n',
        expectedOutput: '19',
        explanation: 'The distinct values are {8, 10, 19, 25}. The largest is 25 and the second largest is 19.'
      },
      {
        input: '4\n7 7 7 7\n',
        expectedOutput: 'NONE',
        explanation: 'All elements equal 7, so no second distinct value exists.'
      },
      {
        input: '3\n-5 -1 0\n',
        expectedOutput: '-1',
        explanation: 'Distinct values are -5, -1, and 0; the second largest is -1.'
      }
    ],
    testCases: [
      { input: '6\n10 25 25 8 19 25\n', expectedOutput: '19\n', hidden: false, weight: 1 },
      { input: '4\n7 7 7 7\n', expectedOutput: 'NONE\n', hidden: false, weight: 1 },
      { input: '1\n42\n', expectedOutput: 'NONE\n', hidden: true, weight: 1 },
      { input: '2\n100 100\n', expectedOutput: 'NONE\n', hidden: true, weight: 1 },
      { input: '2\n-10 -20\n', expectedOutput: '-20\n', hidden: true, weight: 1 },
      { input: '3\n-5 -1 0\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      {
        input: '5\n-1000000000000 -999999999999 -1000000000000 -1000000000000 -999999999999\n',
        expectedOutput: '-1000000000000\n',
        hidden: true,
        weight: 1
      },
      { input: '7\n1 2 3 4 5 5 5\n', expectedOutput: '4\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = list(map(int, tokens[1:1 + n]))\n    # TODO: Print second largest distinct value or NONE\n    print("NONE")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Print second largest distinct value or NONE\n  console.log("NONE");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    first = None\n    second = None\n    for i in range(1, n + 1):\n        v = int(tokens[i])\n        if first is None or v > first:\n            second = first\n            first = v\n        elif v != first and (second is None or v > second):\n            second = v\n    print("NONE" if second is None else second)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nlet first = null;\nlet second = null;\nfor (let i = 1; i <= n; i++) {\n  const v = BigInt(tokens[i]);\n  if (first === null || v > first) {\n    second = first;\n    first = v;\n  } else if (v !== first && (second === null || v > second)) {\n    second = v;\n  }\n}\nconsole.log(second === null ? "NONE" : second.toString());\n'
    }
  },

  {
    order: 10,
    title: 'Remove Duplicate Values',
    slug: 'remove-duplicate-values',
    difficulty: 'EASY',
    tags: ['arrays', 'hash-set'],
    description:
      'Given an array of n integers, output each distinct value once while preserving the exact relative order of its first appearance in the input.',
    inputFormat:
      'First line: an integer n.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1].',
    outputFormat:
      'Print the deduplicated integers separated by single spaces on one line, ordered by first appearance.',
    constraints: '1 <= n <= 10^5\n-10^12 <= a[i] <= 10^12',
    sampleCases: [
      {
        input: '8\n4 2 4 9 2 1 9 4\n',
        expectedOutput: '4 2 9 1',
        explanation: 'First occurrences appear at indices 0 (4), 1 (2), 3 (9), and 5 (1).'
      },
      {
        input: '5\n-3 -3 -3 0 -3\n',
        expectedOutput: '-3 0',
        explanation: '-3 appears first, followed by 0; later -3 duplicates are skipped.'
      }
    ],
    testCases: [
      { input: '8\n4 2 4 9 2 1 9 4\n', expectedOutput: '4 2 9 1\n', hidden: false, weight: 1 },
      { input: '5\n-3 -3 -3 0 -3\n', expectedOutput: '-3 0\n', hidden: false, weight: 1 },
      { input: '1\n99\n', expectedOutput: '99\n', hidden: true, weight: 1 },
      { input: '6\n5 5 5 5 5 5\n', expectedOutput: '5\n', hidden: true, weight: 1 },
      { input: '5\n10 8 6 4 2\n', expectedOutput: '10 8 6 4 2\n', hidden: true, weight: 1 },
      { input: '6\n0 0 1 -1 1 0\n', expectedOutput: '0 1 -1\n', hidden: true, weight: 1 },
      {
        input: '6\n1000000000000 -1000000000000 1000000000000 0 -1000000000000 42\n',
        expectedOutput: '1000000000000 -1000000000000 0 42\n',
        hidden: true,
        weight: 1
      },
      { input: '7\n3 1 4 1 5 9 2\n', expectedOutput: '3 1 4 5 9 2\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = list(map(int, tokens[1:1 + n]))\n    # TODO: Deduplicate nums while preserving order of first appearance\n    print("")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Deduplicate while preserving order of first appearance\n  console.log("");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    seen = set()\n    out = []\n    for i in range(1, n + 1):\n        v = int(tokens[i])\n        if v not in seen:\n            seen.add(v)\n            out.append(str(v))\n    print(" ".join(out))\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst seen = new Set();\nconst out = [];\nfor (let i = 1; i <= n; i++) {\n  const key = BigInt(tokens[i]).toString();\n  if (!seen.has(key)) {\n    seen.add(key);\n    out.push(key);\n  }\n}\nconsole.log(out.join(" "));\n'
    }
  },

  // ============================================================================
  // MEDIUM — 7 PROBLEMS (11..17)
  // ============================================================================
  {
    order: 11,
    title: 'Two Sum',
    slug: 'two-sum',
    difficulty: 'MEDIUM',
    tags: ['hash-map', 'arrays'],
    description:
      'Given an array of n integers and a target sum, find two distinct 0-based indices i and j (0 <= i < j < n) such that a[i] + a[j] = target. If multiple valid pairs exist, output the pair with the smallest second index j, and if still tied, the smallest first index i. If no valid pair exists, print -1.',
    inputFormat:
      'First line: two space-separated integers n and target.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1].',
    outputFormat: 'Print two space-separated 0-based indices i and j (i < j), or -1 if no pair sums to target.',
    constraints: '2 <= n <= 10^5\n-10^12 <= a[i], target <= 10^12',
    sampleCases: [
      {
        input: '5 13\n8 3 5 11 2\n',
        expectedOutput: '0 2',
        explanation: 'a[0] + a[2] = 8 + 5 = 13.'
      },
      {
        input: '4 10\n5 1 2 3\n',
        expectedOutput: '-1',
        explanation: 'Index 0 cannot be paired with itself, and no two distinct elements sum to 10.'
      }
    ],
    testCases: [
      { input: '5 13\n8 3 5 11 2\n', expectedOutput: '0 2\n', hidden: false, weight: 1 },
      { input: '4 10\n5 1 2 3\n', expectedOutput: '-1\n', hidden: false, weight: 1 },
      { input: '2 6\n3 3\n', expectedOutput: '0 1\n', hidden: true, weight: 1 },
      { input: '5 -8\n4 -3 9 -5 1\n', expectedOutput: '1 3\n', hidden: true, weight: 1 },
      { input: '6 0\n12 -4 7 0 4 -12\n', expectedOutput: '1 4\n', hidden: true, weight: 1 },
      { input: '4 10\n2 2 8 9\n', expectedOutput: '0 2\n', hidden: true, weight: 1 },
      {
        input: '5 2000000000000\n1000000000000 -5 7 1000000000000 9\n',
        expectedOutput: '0 3\n',
        hidden: true,
        weight: 1
      },
      { input: '5 100\n10 20 30 40 50\n', expectedOutput: '-1\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, target = int(tokens[0]), int(tokens[1])\n    nums = list(map(int, tokens[2:2 + n]))\n    # TODO: Find 0-based indices i < j with a[i] + a[j] == target, or print -1\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Find 0-based indices i < j with a[i] + a[j] == target, or print -1\n  console.log(-1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    target = int(tokens[1])\n    first_idx = {}\n    for j in range(n):\n        val = int(tokens[2 + j])\n        need = target - val\n        if need in first_idx:\n            print(f"{first_idx[need]} {j}")\n            return\n        if val not in first_idx:\n            first_idx[val] = j\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst target = BigInt(tokens[1]);\nconst firstIdx = new Map();\nlet found = false;\nfor (let j = 0; j < n; j++) {\n  const val = BigInt(tokens[2 + j]);\n  const need = target - val;\n  if (firstIdx.has(need)) {\n    console.log(`${firstIdx.get(need)} ${j}`);\n    found = true;\n    break;\n  }\n  if (!firstIdx.has(val)) firstIdx.set(val, j);\n}\nif (!found) console.log(-1);\n'
    }
  },

  {
    order: 12,
    title: 'First Non-Repeating Character',
    slug: 'first-non-repeating-character',
    difficulty: 'MEDIUM',
    tags: ['frequency-counting', 'hash-map', 'strings'],
    description:
      'Given a non-empty string s of visible ASCII characters (with no spaces), find the 0-based index of the earliest character whose total frequency in s is exactly 1. Character comparison is case-sensitive (for example, A and a are distinct). If every character appears two or more times, print -1.',
    inputFormat: 'A single line containing a non-empty string s without whitespace.',
    outputFormat:
      'Print the 0-based index of the first non-repeating character, or -1 if none exists.',
    constraints: '1 <= |s| <= 10^5',
    sampleCases: [
      {
        input: 'swiss\n',
        expectedOutput: '1',
        explanation: 'Character s occurs 3 times; w at index 1 occurs once and appears before i at index 2.'
      },
      {
        input: 'aabbcc\n',
        expectedOutput: '-1',
        explanation: 'Every character occurs twice.'
      }
    ],
    testCases: [
      { input: 'swiss\n', expectedOutput: '1\n', hidden: false, weight: 1 },
      { input: 'aabbcc\n', expectedOutput: '-1\n', hidden: false, weight: 1 },
      { input: 'z\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: 'zz\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: 'aabbccddeeffg\n', expectedOutput: '12\n', hidden: true, weight: 1 },
      { input: 'AaBbA\n', expectedOutput: '1\n', hidden: true, weight: 1 },
      { input: 'abacabadabacabade\n', expectedOutput: '16\n', hidden: true, weight: 1 },
      { input: '99887765544\n', expectedOutput: '6\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    s = sys.stdin.read().strip()\n    # TODO: Print 0-based index of first non-repeating character, or -1\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const s = fs.readFileSync(0, "utf8").trim();\n  // TODO: Print 0-based index of first non-repeating character, or -1\n  console.log(-1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\nfrom collections import Counter\n\ndef solve():\n    s = sys.stdin.read().strip()\n    counts = Counter(s)\n    for idx, ch in enumerate(s):\n        if counts[ch] == 1:\n            print(idx)\n            return\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\nconst freq = new Map();\nfor (const ch of s) freq.set(ch, (freq.get(ch) || 0) + 1);\nlet ans = -1;\nfor (let i = 0; i < s.length; i++) {\n  if (freq.get(s[i]) === 1) { ans = i; break; }\n}\nconsole.log(ans);\n'
    }
  },

  {
    order: 13,
    title: 'Binary Search',
    slug: 'binary-search',
    difficulty: 'MEDIUM',
    tags: ['binary-search', 'arrays'],
    description:
      'Given an array of n integers sorted in non-decreasing order and a target integer x, find the smallest (first) 0-based index i such that a[i] = x. If x does not appear in the array, print -1.',
    inputFormat:
      'First line: two space-separated integers n and x.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1] in non-decreasing order.',
    outputFormat: 'Print the first 0-based index where a[i] = x, or -1 if x is absent.',
    constraints: '1 <= n <= 10^5\n-10^12 <= a[i], x <= 10^12\na[0] <= a[1] <= ... <= a[n - 1]',
    sampleCases: [
      {
        input: '7 14\n-5 2 9 14 14 14 27\n',
        expectedOutput: '3',
        explanation: '14 appears at indices 3, 4, and 5; the earliest index is 3.'
      },
      {
        input: '5 8\n1 3 5 7 9\n',
        expectedOutput: '-1',
        explanation: '8 is not present in the sorted array.'
      }
    ],
    testCases: [
      { input: '7 14\n-5 2 9 14 14 14 27\n', expectedOutput: '3\n', hidden: false, weight: 1 },
      { input: '5 8\n1 3 5 7 9\n', expectedOutput: '-1\n', hidden: false, weight: 1 },
      { input: '1 42\n42\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '1 42\n99\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: '6 5\n5 5 5 5 5 5\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '6 100\n10 20 30 40 50 100\n', expectedOutput: '5\n', hidden: true, weight: 1 },
      { input: '6 -50\n-40 -30 -20 0 10 20\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: '6 50\n-40 -30 -20 0 10 20\n', expectedOutput: '-1\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, x = int(tokens[0]), int(tokens[1])\n    arr = list(map(int, tokens[2:2 + n]))\n    # TODO: Binary search for the first occurrence of x\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Binary search for the first occurrence of x\n  console.log(-1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    x = int(tokens[1])\n    arr = [int(tokens[2 + i]) for i in range(n)]\n    lo, hi = 0, n - 1\n    ans = -1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] >= x:\n            if arr[mid] == x:\n                ans = mid\n            hi = mid - 1\n        else:\n            lo = mid + 1\n    print(ans)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst x = BigInt(tokens[1]);\nlet lo = 0, hi = n - 1, ans = -1;\nwhile (lo <= hi) {\n  const mid = (lo + hi) >> 1;\n  const val = BigInt(tokens[2 + mid]);\n  if (val >= x) {\n    if (val === x) ans = mid;\n    hi = mid - 1;\n  } else {\n    lo = mid + 1;\n  }\n}\nconsole.log(ans);\n'
    }
  },

  {
    order: 14,
    title: 'Merge Two Sorted Arrays',
    slug: 'merge-two-sorted-arrays',
    difficulty: 'MEDIUM',
    tags: ['two-pointers', 'sorting', 'arrays'],
    description:
      'Given two arrays A of length n and B of length m, both sorted in non-decreasing order, merge all n + m elements into a single non-decreasing sequence.',
    inputFormat:
      'Line 1: two space-separated integers n and m (0 <= n, m <= 10^5 and n + m >= 1).\nLine 2: n space-separated integers of A (or an empty line if n = 0).\nLine 3: m space-separated integers of B (or an empty line if m = 0).',
    outputFormat:
      'Print the n + m merged integers in non-decreasing order on one line separated by single spaces.',
    constraints: '0 <= n, m <= 10^5\n1 <= n + m <= 2 * 10^5\n-10^12 <= A[i], B[j] <= 10^12',
    sampleCases: [
      {
        input: '4 3\n1 4 7 10\n2 4 9\n',
        expectedOutput: '1 2 4 4 7 9 10',
        explanation: 'Merging [1, 4, 7, 10] and [2, 4, 9] in sorted order produces [1, 2, 4, 4, 7, 9, 10].'
      },
      {
        input: '0 3\n\n-8 0 15\n',
        expectedOutput: '-8 0 15',
        explanation: 'The first array is empty, so the merged sequence equals the second array.'
      }
    ],
    testCases: [
      {
        input: '4 3\n1 4 7 10\n2 4 9\n',
        expectedOutput: '1 2 4 4 7 9 10\n',
        hidden: false,
        weight: 1
      },
      { input: '0 3\n\n-8 0 15\n', expectedOutput: '-8 0 15\n', hidden: false, weight: 1 },
      { input: '3 0\n-12 -3 6\n\n', expectedOutput: '-12 -3 6\n', hidden: true, weight: 1 },
      { input: '1 1\n5\n-5\n', expectedOutput: '-5 5\n', hidden: true, weight: 1 },
      { input: '3 3\n1 2 3\n10 20 30\n', expectedOutput: '1 2 3 10 20 30\n', hidden: true, weight: 1 },
      { input: '3 3\n10 20 30\n1 2 3\n', expectedOutput: '1 2 3 10 20 30\n', hidden: true, weight: 1 },
      {
        input: '4 4\n5 5 5 5\n5 5 5 5\n',
        expectedOutput: '5 5 5 5 5 5 5 5\n',
        hidden: true,
        weight: 1
      },
      {
        input: '5 4\n-1000000000000 -10 0 10 1000000000000\n-999999999999 -10 5 999999999999\n',
        expectedOutput:
          '-1000000000000 -999999999999 -10 -10 0 5 10 999999999999 1000000000000\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, m = int(tokens[0]), int(tokens[1])\n    a = list(map(int, tokens[2:2 + n]))\n    b = list(map(int, tokens[2 + n:2 + n + m]))\n    # TODO: Merge sorted arrays a and b using two pointers\n    print("")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  const m = Number(tokens[1]);\n  // TODO: Merge sorted arrays using two pointers\n  console.log("");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, m = int(tokens[0]), int(tokens[1])\n    a = [int(tokens[2 + i]) for i in range(n)]\n    b = [int(tokens[2 + n + j]) for j in range(m)]\n    i = j = 0\n    out = []\n    while i < n and j < m:\n        if a[i] <= b[j]:\n            out.append(str(a[i]))\n            i += 1\n        else:\n            out.append(str(b[j]))\n            j += 1\n    while i < n:\n        out.append(str(a[i]))\n        i += 1\n    while j < m:\n        out.append(str(b[j]))\n        j += 1\n    print(" ".join(out))\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst m = Number(tokens[1]);\nlet i = 0, j = 0;\nconst out = [];\nwhile (i < n && j < m) {\n  const va = BigInt(tokens[2 + i]);\n  const vb = BigInt(tokens[2 + n + j]);\n  if (va <= vb) {\n    out.push(va.toString());\n    i++;\n  } else {\n    out.push(vb.toString());\n    j++;\n  }\n}\nwhile (i < n) out.push(BigInt(tokens[2 + i++]).toString());\nwhile (j < m) out.push(BigInt(tokens[2 + n + j++]).toString());\nconsole.log(out.join(" "));\n'
    }
  },

  {
    order: 15,
    title: 'Maximum Subarray Sum',
    slug: 'maximum-subarray-sum',
    difficulty: 'MEDIUM',
    tags: ['dynamic-programming', 'kadane', 'arrays'],
    description:
      'Given an array of n signed integers, find the maximum possible sum of a non-empty contiguous subarray a[l..r] (0 <= l <= r < n). Note that choosing an empty subarray is NOT allowed, so when every element is negative the answer is the largest (least negative) single element.',
    inputFormat:
      'First line: an integer n.\nSecond line: n space-separated integers a[0], a[1], ..., a[n - 1].',
    outputFormat: 'Print a single integer: the maximum non-empty contiguous subarray sum.',
    constraints: '1 <= n <= 10^5\n-10^9 <= a[i] <= 10^9',
    sampleCases: [
      {
        input: '8\n-2 4 -1 5 -8 3 2 -1\n',
        expectedOutput: '8',
        explanation: 'The subarray [4, -1, 5] has sum 8, which is optimal.'
      },
      {
        input: '5\n-8 -3 -6 -2 -5\n',
        expectedOutput: '-2',
        explanation: 'Because the subarray must be non-empty, [-2] gives the maximum sum -2.'
      }
    ],
    testCases: [
      { input: '8\n-2 4 -1 5 -8 3 2 -1\n', expectedOutput: '8\n', hidden: false, weight: 1 },
      { input: '5\n-8 -3 -6 -2 -5\n', expectedOutput: '-2\n', hidden: false, weight: 1 },
      { input: '1\n-1000000000\n', expectedOutput: '-1000000000\n', hidden: true, weight: 1 },
      { input: '1\n42\n', expectedOutput: '42\n', hidden: true, weight: 1 },
      { input: '5\n10 20 30 40 50\n', expectedOutput: '150\n', hidden: true, weight: 1 },
      { input: '7\n5 -4 6 -3 4 -100 11\n', expectedOutput: '11\n', hidden: true, weight: 1 },
      { input: '6\n10 -9 10 -9 10 -9\n', expectedOutput: '12\n', hidden: true, weight: 1 },
      {
        input: '5\n1000000000 1000000000 1000000000 1000000000 1000000000\n',
        expectedOutput: '5000000000\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = list(map(int, tokens[1:1 + n]))\n    # TODO: Compute maximum non-empty subarray sum (Kadane\'s algorithm)\n    print(0)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  // TODO: Compute maximum non-empty subarray sum\n  console.log(0);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    cur = best = int(tokens[1])\n    for i in range(2, n + 1):\n        x = int(tokens[i])\n        cur = x if cur + x < x else cur + x\n        if cur > best:\n            best = cur\n    print(best)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nlet cur = BigInt(tokens[1]);\nlet best = cur;\nfor (let i = 2; i <= n; i++) {\n  const x = BigInt(tokens[i]);\n  cur = cur + x > x ? cur + x : x;\n  if (cur > best) best = cur;\n}\nconsole.log(best.toString());\n'
    }
  },

  {
    order: 16,
    title: 'Balanced Brackets',
    slug: 'balanced-brackets',
    difficulty: 'MEDIUM',
    tags: ['stack', 'strings'],
    description:
      'Given a non-empty string s consisting solely of the six bracket characters (, ), [, ], {, and }, determine whether s is properly balanced. Every opening bracket must be closed by the matching type in strict last-opened, first-closed order, with no unmatched brackets remaining.',
    inputFormat: 'A single line containing a non-empty bracket string s.',
    outputFormat: 'Print YES if s is balanced, or NO otherwise.',
    constraints: '1 <= |s| <= 10^5\ns[i] is one of (, ), [, ], {, }',
    sampleCases: [
      {
        input: '{[()()]}\n',
        expectedOutput: 'YES',
        explanation: 'Each nested pair closes in reverse opening order.'
      },
      {
        input: '([)]\n',
        expectedOutput: 'NO',
        explanation: 'The parenthesis closes before the inner square bracket is closed.'
      }
    ],
    testCases: [
      { input: '{[()()]}\n', expectedOutput: 'YES\n', hidden: false, weight: 1 },
      { input: '([)]\n', expectedOutput: 'NO\n', hidden: false, weight: 1 },
      { input: '(\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
      { input: ']\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
      { input: ')([]\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
      { input: '((({{{[[[\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
      { input: '()[]{}{[()]}([])\n', expectedOutput: 'YES\n', hidden: true, weight: 1 },
      { input: '((([[{{(]}}]])))\n', expectedOutput: 'NO\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    s = sys.stdin.read().strip()\n    # TODO: Use a stack to verify bracket balance\n    print("NO")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const s = fs.readFileSync(0, "utf8").trim();\n  // TODO: Use a stack to verify bracket balance\n  console.log("NO");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    s = sys.stdin.read().strip()\n    pairs = {")": "(", "]": "[", "}": "{"}\n    stack = []\n    for ch in s:\n        if ch in "([{":\n            stack.append(ch)\n        else:\n            if not stack or stack[-1] != pairs.get(ch):\n                print("NO")\n                return\n            stack.pop()\n    print("YES" if not stack else "NO")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\nconst pairs = { ")": "(", "]": "[", "}": "{" };\nconst stack = [];\nlet ok = true;\nfor (let i = 0; i < s.length; i++) {\n  const ch = s[i];\n  if (ch === "(" || ch === "[" || ch === "{") {\n    stack.push(ch);\n  } else {\n    if (stack.length === 0 || stack[stack.length - 1] !== pairs[ch]) {\n      ok = false;\n      break;\n    }\n    stack.pop();\n  }\n}\nconsole.log(ok && stack.length === 0 ? "YES" : "NO");\n'
    }
  },

  {
    order: 17,
    title: 'Generate All Subsets',
    slug: 'generate-all-subsets',
    difficulty: 'MEDIUM',
    tags: ['recursion', 'backtracking', 'sorting'],
    description:
      'Given n pairwise distinct integers, generate all 2^n subsets. Write each non-empty subset with its elements in strictly increasing numerical order separated by single spaces, and represent the empty subset as EMPTY. Output the subsets in lexicographical order of their sorted integer sequences (comparing elements numerically, with EMPTY printed first).',
    inputFormat:
      'Line 1: an integer n.\nLine 2 (present when n > 0): n distinct space-separated integers.',
    outputFormat:
      'Print 2^n lines: EMPTY on the first line, followed by every non-empty subset in lexicographical numerical sequence order.',
    constraints: '0 <= n <= 10\n-10^6 <= a[i] <= 10^6\nAll input elements are pairwise distinct.',
    sampleCases: [
      {
        input: '3\n3 1 2\n',
        expectedOutput: 'EMPTY\n1\n1 2\n1 2 3\n1 3\n2\n2 3\n3',
        explanation: 'After sorting to [1, 2, 3], pre-order backtracking visits all 8 subsets in lexicographical sequence order.'
      },
      {
        input: '0\n',
        expectedOutput: 'EMPTY',
        explanation: 'An empty set has 2^0 = 1 subset, which is EMPTY.'
      }
    ],
    testCases: [
      {
        input: '3\n3 1 2\n',
        expectedOutput: buildSubsetsExpected([3, 1, 2]),
        hidden: false,
        weight: 1
      },
      {
        input: '0\n',
        expectedOutput: 'EMPTY\n',
        hidden: false,
        weight: 1
      },
      {
        input: '1\n42\n',
        expectedOutput: 'EMPTY\n42\n',
        hidden: true,
        weight: 1
      },
      {
        input: '2\n10 2\n',
        expectedOutput: 'EMPTY\n2\n2 10\n10\n',
        hidden: true,
        weight: 1
      },
      {
        input: '3\n-5 0 -12\n',
        expectedOutput: 'EMPTY\n-12\n-12 -5\n-12 -5 0\n-12 0\n-5\n-5 0\n0\n',
        hidden: true,
        weight: 1
      },
      {
        input: '4\n8 4 6 2\n',
        expectedOutput: buildSubsetsExpected([8, 4, 6, 2]),
        hidden: true,
        weight: 1
      },
      {
        input: '5\n-2 -1 0 1 2\n',
        expectedOutput: buildSubsetsExpected([-2, -1, 0, 1, 2]),
        hidden: true,
        weight: 1
      },
      {
        input: '8\n15 3 9 1 12 6 18 21\n',
        expectedOutput: buildSubsetsExpected([15, 3, 9, 1, 12, 6, 18, 21]),
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = sorted(map(int, tokens[1:1 + n]))\n    # TODO: Generate all 2^n subsets using recursion/backtracking\n    print("EMPTY")\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\n  const n = Number(tokens[0]);\n  const nums = tokens.slice(1, 1 + n).map(Number).sort((a, b) => a - b);\n  // TODO: Generate all 2^n subsets using recursion/backtracking\n  console.log("EMPTY");\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    nums = sorted(int(tokens[1 + i]) for i in range(n))\n    out = []\n    cur = []\n    def dfs(idx):\n        out.append("EMPTY" if not cur else " ".join(map(str, cur)))\n        for i in range(idx, n):\n            cur.append(nums[i])\n            dfs(i + 1)\n            cur.pop()\n    dfs(0)\n    print("\\n".join(out))\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst nums = tokens.slice(1, 1 + n).map(Number).sort((a, b) => a - b);\nconst out = [];\nconst cur = [];\nfunction dfs(idx) {\n  out.push(cur.length === 0 ? "EMPTY" : cur.join(" "));\n  for (let i = idx; i < n; i++) {\n    cur.push(nums[i]);\n    dfs(i + 1);\n    cur.pop();\n  }\n}\ndfs(0);\nconsole.log(out.join("\\n"));\n'
    }
  },

  // ============================================================================
  // HARD — 3 PROBLEMS (18..20)
  // ============================================================================
  {
    order: 18,
    title: 'Minimum Coins to Reach a Target',
    slug: 'minimum-coins-to-reach-target',
    difficulty: 'HARD',
    tags: ['dynamic-programming', 'knapsack'],
    description:
      'You are given n positive integer coin denominations c[0..n-1] and a non-negative integer target. Each denomination has an unlimited supply and may be chosen any non-negative integer number of times. Compute the minimum total number of coins whose values sum to target. If target = 0, 0 coins are required. If no combination of coins sums to target, print -1.',
    inputFormat:
      'First line: two space-separated integers n and target.\nSecond line: n space-separated positive integers c[0], c[1], ..., c[n - 1].',
    outputFormat:
      'Print the minimum number of coins needed to form target, or -1 if target is unreachable.',
    constraints: '1 <= n <= 100\n0 <= target <= 10^4\n1 <= c[i] <= 10^4',
    sampleCases: [
      {
        input: '3 6\n1 3 4\n',
        expectedOutput: '2',
        explanation: 'Using two coins of value 3 reaches 6 (whereas greedy 4 + 1 + 1 uses 3 coins).'
      },
      {
        input: '2 7\n4 6\n',
        expectedOutput: '-1',
        explanation: 'Any sum of even denominations 4 and 6 is even, so 7 cannot be formed.'
      }
    ],
    testCases: [
      { input: '3 6\n1 3 4\n', expectedOutput: '2\n', hidden: false, weight: 1 },
      { input: '2 7\n4 6\n', expectedOutput: '-1\n', hidden: false, weight: 1 },
      { input: '3 0\n2 5 10\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '1 15\n5\n', expectedOutput: '3\n', hidden: true, weight: 1 },
      { input: '1 14\n5\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: '4 12\n1 6 10 6\n', expectedOutput: '2\n', hidden: true, weight: 1 },
      { input: '3 20\n25 30 50\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: '4 9998\n1 6 10 25\n', expectedOutput: '403\n', hidden: true, weight: 1 }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, target = int(tokens[0]), int(tokens[1])\n    coins = list(map(int, tokens[2:2 + n]))\n    # TODO: Unbounded coin change DP\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\n  const [n, target] = tokens;\n  const coins = tokens.slice(2, 2 + n);\n  // TODO: Unbounded coin change DP\n  console.log(-1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, target = int(tokens[0]), int(tokens[1])\n    coins = sorted(set(int(tokens[2 + i]) for i in range(n)))\n    inf = target + 1\n    dp = [inf] * (target + 1)\n    dp[0] = 0\n    for c in coins:\n        for amt in range(c, target + 1):\n            if dp[amt - c] + 1 < dp[amt]:\n                dp[amt] = dp[amt - c] + 1\n    print(-1 if dp[target] > target else dp[target])\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\nconst n = tokens[0];\nconst target = tokens[1];\nconst coins = Array.from(new Set(tokens.slice(2, 2 + n)));\nconst inf = target + 1;\nconst dp = new Int32Array(target + 1).fill(inf);\ndp[0] = 0;\nfor (const c of coins) {\n  for (let amt = c; amt <= target; amt++) {\n    if (dp[amt - c] + 1 < dp[amt]) dp[amt] = dp[amt - c] + 1;\n  }\n}\nconsole.log(dp[target] > target ? -1 : dp[target]);\n'
    }
  },

  {
    order: 19,
    title: 'Minimum Number of Platforms',
    slug: 'minimum-number-of-platforms',
    difficulty: 'HARD',
    tags: ['greedy', 'intervals', 'sorting', 'sweep-line'],
    description:
      'A railway station receives n trains. Train i arrives at integer timestamp arr[i] and departs at integer timestamp dep[i] (arr[i] <= dep[i]). Each train occupies one platform throughout the closed interval [arr[i], dep[i]]: if one train arrives at the exact timestamp another train departs (arr[j] = dep[i]), they CANNOT share the same platform at that instant. Compute the minimum number of platforms required so no train is delayed.',
    inputFormat:
      'Line 1: an integer n.\nNext n lines: two space-separated integers arr[i] and dep[i].',
    outputFormat: 'Print a single integer: the minimum number of platforms required.',
    constraints: '1 <= n <= 10^5\n0 <= arr[i] <= dep[i] <= 10^9',
    sampleCases: [
      {
        input: '6\n900 910\n940 1200\n950 1120\n1100 1130\n1500 1900\n1800 2000\n',
        expectedOutput: '3',
        explanation: 'Between timestamps 1100 and 1120, three trains ([940,1200], [950,1120], [1100,1130]) are simultaneously in the station.'
      },
      {
        input: '2\n100 200\n200 300\n',
        expectedOutput: '2',
        explanation: 'Because intervals are closed, arrival at 200 overlaps with departure at 200, requiring 2 platforms.'
      }
    ],
    testCases: [
      {
        input: '6\n900 910\n940 1200\n950 1120\n1100 1130\n1500 1900\n1800 2000\n',
        expectedOutput: '3\n',
        hidden: false,
        weight: 1
      },
      {
        input: '2\n100 200\n200 300\n',
        expectedOutput: '2\n',
        hidden: false,
        weight: 1
      },
      { input: '1\n500 600\n', expectedOutput: '1\n', hidden: true, weight: 1 },
      {
        input: '4\n10 20\n21 30\n31 40\n41 50\n',
        expectedOutput: '1\n',
        hidden: true,
        weight: 1
      },
      {
        input: '4\n10 100\n20 90\n30 80\n40 70\n',
        expectedOutput: '4\n',
        hidden: true,
        weight: 1
      },
      {
        input: '3\n50 50\n50 50\n50 50\n',
        expectedOutput: '3\n',
        hidden: true,
        weight: 1
      },
      {
        input: '5\n0 1000000000\n1000000000 1000000000\n500000000 600000000\n600000000 700000000\n1 2\n',
        expectedOutput: '3\n',
        hidden: true,
        weight: 1
      },
      {
        input: '5\n1 10\n2 3\n4 5\n2 6\n3 7\n',
        expectedOutput: '4\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    # TODO: Compute minimum platforms for closed intervals [arr[i], dep[i]]\n    print(1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\n  const n = tokens[0];\n  // TODO: Compute minimum platforms for closed intervals [arr[i], dep[i]]\n  console.log(1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n = int(tokens[0])\n    arr = [0] * n\n    dep = [0] * n\n    p = 1\n    for i in range(n):\n        arr[i] = int(tokens[p])\n        dep[i] = int(tokens[p + 1])\n        p += 2\n    arr.sort()\n    dep.sort()\n    i = j = 0\n    cur = best = 0\n    while i < n:\n        if arr[i] <= dep[j]:\n            cur += 1\n            if cur > best:\n                best = cur\n            i += 1\n        else:\n            cur -= 1\n            j += 1\n    print(best)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\nconst n = tokens[0];\nconst arr = new Float64Array(n);\nconst dep = new Float64Array(n);\nfor (let i = 0; i < n; i++) {\n  arr[i] = tokens[1 + 2 * i];\n  dep[i] = tokens[2 + 2 * i];\n}\narr.sort();\ndep.sort();\nlet i = 0, j = 0, cur = 0, best = 0;\nwhile (i < n) {\n  if (arr[i] <= dep[j]) {\n    cur++;\n    if (cur > best) best = cur;\n    i++;\n  } else {\n    cur--;\n    j++;\n  }\n}\nconsole.log(best);\n'
    }
  },

  {
    order: 20,
    title: 'Shortest Path in an Unweighted Graph',
    slug: 'shortest-path-unweighted-graph',
    difficulty: 'HARD',
    tags: ['graphs', 'bfs', 'shortest-path'],
    description:
      'You are given an undirected, unweighted graph with n vertices numbered 1 through n and m edges (self-loops and parallel edges may appear). Given a source vertex s and a destination vertex t, find the minimum number of edges on any path from s to t. If s = t, output 0. If t cannot be reached from s, output -1.',
    inputFormat:
      'Line 1: four space-separated integers n, m, s, and t.\nNext m lines: two space-separated integers u and v (1 <= u, v <= n) describing an undirected edge between u and v.',
    outputFormat:
      'Print a single integer: the shortest path length in edges from s to t, or -1 if unreachable.',
    constraints: '1 <= n <= 10^5\n0 <= m <= 2 * 10^5\n1 <= s, t <= n',
    sampleCases: [
      {
        input: '6 6 1 6\n1 2\n1 3\n2 4\n3 4\n4 5\n3 6\n',
        expectedOutput: '2',
        explanation: 'Path 1 -> 3 -> 6 uses 2 edges.'
      },
      {
        input: '5 2 1 5\n1 2\n3 4\n',
        expectedOutput: '-1',
        explanation: 'Vertex 5 lies in a disconnected component with no path from vertex 1.'
      }
    ],
    testCases: [
      {
        input: '6 6 1 6\n1 2\n1 3\n2 4\n3 4\n4 5\n3 6\n',
        expectedOutput: '2\n',
        hidden: false,
        weight: 1
      },
      {
        input: '5 2 1 5\n1 2\n3 4\n',
        expectedOutput: '-1\n',
        hidden: false,
        weight: 1
      },
      { input: '1 0 1 1\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      { input: '4 0 1 4\n', expectedOutput: '-1\n', hidden: true, weight: 1 },
      { input: '4 4 3 3\n1 2\n2 3\n3 4\n4 1\n', expectedOutput: '0\n', hidden: true, weight: 1 },
      {
        input: '5 7 1 5\n1 1\n1 2\n1 2\n2 3\n3 4\n4 5\n2 5\n',
        expectedOutput: '2\n',
        hidden: true,
        weight: 1
      },
      {
        input: '8 8 1 8\n1 2\n2 3\n3 4\n4 5\n5 8\n1 6\n6 7\n7 8\n',
        expectedOutput: '3\n',
        hidden: true,
        weight: 1
      },
      {
        input: '7 6 1 7\n1 2\n2 3\n3 1\n2 4\n5 6\n6 7\n',
        expectedOutput: '-1\n',
        hidden: true,
        weight: 1
      }
    ],
    starterCode: buildStarterCode({
      python:
        'import sys\nfrom collections import deque\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, m, s, t = map(int, tokens[:4])\n    # TODO: Run BFS from s to t on 1-indexed vertices\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\n\nfunction solve() {\n  const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\n  const [n, m, s, t] = tokens;\n  // TODO: Run BFS from s to t on 1-indexed vertices\n  console.log(-1);\n}\n\nsolve();\n'
    }),
    referenceSolutions: {
      python:
        'import sys\nfrom collections import deque\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    n, m, s, t = int(tokens[0]), int(tokens[1]), int(tokens[2]), int(tokens[3])\n    if s == t:\n        print(0)\n        return\n    adj = [[] for _ in range(n + 1)]\n    idx = 4\n    for _ in range(m):\n        u = int(tokens[idx])\n        v = int(tokens[idx + 1])\n        idx += 2\n        adj[u].append(v)\n        adj[v].append(u)\n    dist = [-1] * (n + 1)\n    dist[s] = 0\n    q = deque([s])\n    while q:\n        u = q.popleft()\n        for v in adj[u]:\n            if dist[v] == -1:\n                dist[v] = dist[u] + 1\n                if v == t:\n                    print(dist[v])\n                    return\n                q.append(v)\n    print(-1)\n\nif __name__ == "__main__":\n    solve()\n',
      javascript:
        'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/).map(Number);\nconst n = tokens[0], m = tokens[1], s = tokens[2], t = tokens[3];\nif (s === t) {\n  console.log(0);\n  process.exit(0);\n}\nconst adj = Array.from({ length: n + 1 }, () => []);\nfor (let i = 0; i < m; i++) {\n  const u = tokens[4 + 2 * i];\n  const v = tokens[5 + 2 * i];\n  adj[u].push(v);\n  adj[v].push(u);\n}\nconst dist = new Int32Array(n + 1).fill(-1);\nconst queue = new Int32Array(n + 5);\nlet head = 0, tail = 0;\ndist[s] = 0;\nqueue[tail++] = s;\nlet ans = -1;\nwhile (head < tail) {\n  const u = queue[head++];\n  for (const v of adj[u]) {\n    if (dist[v] === -1) {\n      dist[v] = dist[u] + 1;\n      if (v === t) { ans = dist[v]; head = tail; break; }\n      queue[tail++] = v;\n    }\n  }\n}\nconsole.log(ans);\n'
    }
  }
];

const CODING_PROBLEM_BANK = Object.freeze(
  RAW_PROBLEM_BANK.map((item) =>
    Object.freeze({
      order: item.order,
      title: item.title,
      slug: item.slug,
      description: item.description,
      inputFormat: item.inputFormat,
      outputFormat: item.outputFormat,
      constraints: item.constraints,
      difficulty: item.difficulty,
      tags: Object.freeze([...item.tags]),
      scope: 'GLOBAL',
      status: 'PUBLISHED',
      checker: 'trim',
      timeLimitSeconds: 2,
      memoryLimitMb: 256,
      supportedLanguages: ALL_CANONICAL_LANGUAGES,
      starterCode: item.starterCode,
      sampleCases: Object.freeze(item.sampleCases.map((sc) => Object.freeze({ ...sc }))),
      testCases: Object.freeze(item.testCases.map((tc) => Object.freeze({ ...tc }))),
      referenceSolutions: Object.freeze({ ...item.referenceSolutions }),
      sourceAttribution: ATTRIBUTION
    })
  )
);

const CODING_BANK_SLUGS = Object.freeze(CODING_PROBLEM_BANK.map((p) => p.slug));

module.exports = {
  ALL_CANONICAL_LANGUAGES,
  CODING_PROBLEM_BANK,
  CODING_BANK_SLUGS
};
