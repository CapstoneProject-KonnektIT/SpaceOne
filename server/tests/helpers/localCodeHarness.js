const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

class SimulatedProcessExit extends Error {
  constructor(code = 0) {
    super(`Process exited with code ${code}`);
    this.name = 'SimulatedProcessExit';
    this.exitCode = code;
  }
}

/**
 * Executes a Node.js stdin->stdout program inside an isolated VM context for fast,
 * deterministic local reference verification and mocked OnlineCompiler transport tests.
 */
const runJavaScriptInVm = (code, stdinText = '', timeoutMs = 2000) => {
  const startHr = process.hrtime.bigint();
  let script;
  try {
    script = new vm.Script(code, { filename: 'submission.js' });
  } catch (syntaxErr) {
    return {
      kind: 'compile_error',
      output: '',
      error: `${syntaxErr.name}: ${syntaxErr.message}`,
      exitCode: 1,
      timeSec: 0.001
    };
  }

  let stdout = '';
  let stderr = '';
  const inputBuffer = Buffer.from(String(stdinText), 'utf8');

  const fakeFs = {
    readFileSync: (fd, encoding) => {
      if (fd !== 0 && fd !== '/dev/stdin') {
        throw new Error(`Sandbox fs.readFileSync only permits fd 0 (got ${fd})`);
      }
      if (encoding) {
        return inputBuffer.toString(typeof encoding === 'string' ? encoding : encoding.encoding || 'utf8');
      }
      return Buffer.from(inputBuffer);
    }
  };

  const formatConsoleArg = (val) => (typeof val === 'string' ? val : String(val));

  const sandbox = {
    Buffer,
    BigInt,
    Int32Array,
    Float64Array,
    Uint8Array,
    Map,
    Set,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    TypeError,
    RangeError,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    require: (modName) => {
      if (modName === 'fs' || modName === 'node:fs') return fakeFs;
      throw new Error(`Module "${modName}" is not available in test harness`);
    },
    console: {
      log: (...args) => {
        stdout += `${args.map(formatConsoleArg).join(' ')}\n`;
      },
      error: (...args) => {
        stderr += `${args.map(formatConsoleArg).join(' ')}\n`;
      }
    },
    process: {
      exit: (exitCode = 0) => {
        throw new SimulatedProcessExit(Number(exitCode) || 0);
      },
      stdout: {
        write: (chunk) => {
          stdout += String(chunk);
          return true;
        }
      },
      stderr: {
        write: (chunk) => {
          stderr += String(chunk);
          return true;
        }
      }
    }
  };

  try {
    const context = vm.createContext(sandbox);
    script.runInContext(context, { timeout: timeoutMs });
    const elapsedSec = Number(process.hrtime.bigint() - startHr) / 1e9;
    return {
      kind: 'ok',
      output: stdout,
      error: stderr,
      exitCode: 0,
      timeSec: Math.max(0.001, Number(elapsedSec.toFixed(4)))
    };
  } catch (err) {
    const elapsedSec = Number(process.hrtime.bigint() - startHr) / 1e9;
    if (err instanceof SimulatedProcessExit) {
      if (err.exitCode === 0) {
        return {
          kind: 'ok',
          output: stdout,
          error: stderr,
          exitCode: 0,
          timeSec: Math.max(0.001, Number(elapsedSec.toFixed(4)))
        };
      }
      return {
        kind: 'runtime_error',
        output: stdout,
        error: stderr || `Exited with status ${err.exitCode}`,
        exitCode: err.exitCode,
        timeSec: Math.max(0.001, Number(elapsedSec.toFixed(4)))
      };
    }
    if (err && String(err.message || '').includes('Script execution timed out')) {
      return {
        kind: 'time_limit_exceeded',
        output: stdout,
        error: 'Time limit exceeded',
        exitCode: null,
        timeSec: timeoutMs / 1000
      };
    }
    return {
      kind: 'runtime_error',
      output: stdout,
      error: `${err?.name || 'Error'}: ${err?.message || String(err)}`,
      exitCode: 1,
      timeSec: Math.max(0.001, Number(elapsedSec.toFixed(4)))
    };
  }
};

let cachedPythonCmd = undefined;

const detectLocalPython = () => {
  if (cachedPythonCmd !== undefined) return cachedPythonCmd;
  for (const candidate of ['python', 'python3']) {
    const probe = spawnSync(candidate, ['-c', 'import sys; print(sys.version_info[0])'], {
      encoding: 'utf8',
      timeout: 3000
    });
    if (probe.status === 0 && String(probe.stdout || '').trim() === '3') {
      cachedPythonCmd = candidate;
      return cachedPythonCmd;
    }
  }
  cachedPythonCmd = null;
  return null;
};

/**
 * Runs multiple test inputs against a Python 3 script inside a single Python process
 * so full 20-problem suites complete in < 1 second without 160 process startups.
 */
const runPythonBatch = (pythonCode, inputs, timeoutMs = 8000) => {
  const pyCmd = detectLocalPython();
  if (!pyCmd) return null;

  const runnerScript = [
    'import io, json, sys, traceback',
    'payload = json.loads(sys.stdin.read())',
    'src = payload["code"]',
    'results = []',
    'try:',
    '    compiled = compile(src, "submission.py", "exec")',
    'except SyntaxError as exc:',
    '    sys.__stdout__.write(json.dumps({"compileError": f"{exc.__class__.__name__}: {exc}"}))',
    '    sys.exit(0)',
    'for item in payload["inputs"]:',
    '    sys.stdin = io.StringIO(item)',
    '    out_buf = io.StringIO()',
    '    err_buf = io.StringIO()',
    '    sys.stdout = out_buf',
    '    sys.stderr = err_buf',
    '    ns = {"__name__": "__main__"}',
    '    try:',
    '        exec(compiled, ns)',
    '        results.append({"kind": "ok", "output": out_buf.getvalue(), "error": err_buf.getvalue(), "exitCode": 0})',
    '    except SystemExit as se:',
    '        code = 0 if se.code in (None, 0) else int(se.code) if isinstance(se.code, int) else 1',
    '        kind = "ok" if code == 0 else "runtime_error"',
    '        results.append({"kind": kind, "output": out_buf.getvalue(), "error": err_buf.getvalue(), "exitCode": code})',
    '    except Exception:',
    '        results.append({"kind": "runtime_error", "output": out_buf.getvalue(), "error": traceback.format_exc(), "exitCode": 1})',
    'sys.__stdout__.write(json.dumps({"results": results}))'
  ].join('\n');

  const res = spawnSync(pyCmd, ['-c', runnerScript], {
    input: JSON.stringify({ code: pythonCode, inputs }),
    encoding: 'utf8',
    timeout: timeoutMs
  });

  if (res.error) {
    throw res.error;
  }
  if (res.status !== 0) {
    throw new Error(`Python batch runner failed: ${res.stderr}`);
  }
  return JSON.parse(res.stdout);
};

const normalizeOutputForChecker = (text, checker = 'trim') => {
  const normalizedNewlines = String(text ?? '').replace(/\r\n/g, '\n');
  if (checker === 'exact') {
    return normalizedNewlines;
  }
  return normalizedNewlines
    .trim()
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n');
};

const outputsMatch = (actual, expected, checker = 'trim') =>
  normalizeOutputForChecker(actual, checker) === normalizeOutputForChecker(expected, checker);

/**
 * Builds a deterministic mock OnlineCompiler.io transport for setProviderTransport()
 * that executes JavaScript or Python code locally without external network calls.
 */
const createLocalJudgeTransport = () => {
  return async ({ endpointPath, payload }) => {
    const isJs = payload.compiler === 'javascript-node-24';
    const isPy = payload.compiler === 'python-3.14';

    if (!isJs && !isPy) {
      throw new Error(`Local test harness supports javascript-node-24 and python-3.14 (got ${payload.compiler})`);
    }

    if (endpointPath === '/api/run-code-sync/') {
      if (isJs) {
        const execRes = runJavaScriptInVm(payload.code, payload.input || '');
        if (execRes.kind === 'compile_error') {
          return {
            status: 200,
            body: {
              output: '',
              error: execRes.error,
              status: 'compile_error',
              exit_code: 1,
              signal: null,
              truncated: false,
              time: execRes.timeSec,
              memory: 12400
            }
          };
        }
        return {
          status: 200,
          body: {
            output: execRes.output,
            error: execRes.error,
            status: execRes.kind === 'ok' ? 'success' : execRes.kind,
            exit_code: execRes.exitCode,
            signal: null,
            truncated: false,
            time: execRes.timeSec,
            memory: 12800
          }
        };
      }

      const pyBatch = runPythonBatch(payload.code, [payload.input || '']);
      if (pyBatch.compileError) {
        return {
          status: 200,
          body: {
            output: '',
            error: pyBatch.compileError,
            status: 'compile_error',
            exit_code: 1,
            signal: null,
            truncated: false,
            time: 0.01,
            memory: 9600
          }
        };
      }
      const single = pyBatch.results[0];
      return {
        status: 200,
        body: {
          output: single.output,
          error: single.error,
          status: single.kind === 'ok' ? 'success' : single.kind,
          exit_code: single.exitCode,
          signal: null,
          truncated: false,
          time: 0.012,
          memory: 9800
        }
      };
    }

    if (endpointPath === '/api/run-tests/') {
      const checker = payload.checker || 'trim';
      const tests = payload.tests || [];

      if (isJs) {
        // Syntax check first
        try {
          // eslint-disable-next-line no-new
          new vm.Script(payload.code, { filename: 'submission.js' });
        } catch (syntaxErr) {
          const errMsg = `${syntaxErr.name}: ${syntaxErr.message}`;
          return {
            status: 200,
            body: {
              verdict: 'compile_error',
              score: 0,
              passed: 0,
              total: tests.length,
              compile_error: errMsg,
              tests: tests.map((t) => ({
                verdict: 'compile_error',
                hidden: Boolean(t.hidden),
                time: 0,
                memory: 0,
                exit_code: 1,
                output: '',
                error: errMsg,
                truncated: false
              }))
            }
          };
        }

        let passed = 0;
        const testOutcomes = tests.map((t) => {
          const execRes = runJavaScriptInVm(payload.code, t.input || '');
          let verdict = 'wrong_answer';
          if (execRes.kind === 'time_limit_exceeded') {
            verdict = 'time_limit_exceeded';
          } else if (execRes.kind !== 'ok') {
            verdict = 'runtime_error';
          } else if (outputsMatch(execRes.output, t.expected_output, checker)) {
            verdict = 'accepted';
            passed += 1;
          }
          return {
            verdict,
            hidden: Boolean(t.hidden),
            time: execRes.timeSec,
            memory: 14200,
            exit_code: execRes.exitCode,
            output: execRes.output,
            error: execRes.error,
            truncated: false
          };
        });

        const firstFailure = testOutcomes.find((tr) => tr.verdict !== 'accepted');
        const overall = passed === tests.length ? 'accepted' : firstFailure.verdict;
        return {
          status: 200,
          body: {
            verdict: overall,
            score: overall === 'accepted' ? 100 : 0,
            passed,
            total: tests.length,
            compile_error: null,
            tests: testOutcomes
          }
        };
      }

      // Python batch execution
      const pyBatch = runPythonBatch(
        payload.code,
        tests.map((t) => t.input || '')
      );
      if (pyBatch.compileError) {
        return {
          status: 200,
          body: {
            verdict: 'compile_error',
            score: 0,
            passed: 0,
            total: tests.length,
            compile_error: pyBatch.compileError,
            tests: tests.map((t) => ({
              verdict: 'compile_error',
              hidden: Boolean(t.hidden),
              time: 0,
              memory: 0,
              exit_code: 1,
              output: '',
              error: pyBatch.compileError,
              truncated: false
            }))
          }
        };
      }

      let passed = 0;
      const testOutcomes = tests.map((t, idx) => {
        const execRes = pyBatch.results[idx];
        let verdict = 'wrong_answer';
        if (execRes.kind !== 'ok') {
          verdict = 'runtime_error';
        } else if (outputsMatch(execRes.output, t.expected_output, checker)) {
          verdict = 'accepted';
          passed += 1;
        }
        return {
          verdict,
          hidden: Boolean(t.hidden),
          time: 0.015,
          memory: 10400,
          exit_code: execRes.exitCode,
          output: execRes.output,
          error: execRes.error,
          truncated: false
        };
      });

      const firstFailure = testOutcomes.find((tr) => tr.verdict !== 'accepted');
      const overall = passed === tests.length ? 'accepted' : firstFailure.verdict;
      return {
        status: 200,
        body: {
          verdict: overall,
          score: overall === 'accepted' ? 100 : 0,
          passed,
          total: tests.length,
          compile_error: null,
          tests: testOutcomes
        }
      };
    }

    throw new Error(`Unexpected endpointPath: ${endpointPath}`);
  };
};

module.exports = {
  runJavaScriptInVm,
  detectLocalPython,
  runPythonBatch,
  normalizeOutputForChecker,
  outputsMatch,
  createLocalJudgeTransport
};
