import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

async function waitForClose(closed) {
  let timer;
  try {
    return await Promise.race([closed, new Promise(resolve => {
      timer = setTimeout(resolve, 2000, false);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function startChrome(executable, profile, startupTimeoutMs) {
  const useProcessGroup = process.platform !== 'win32';
  let chrome;
  let chromeError, chromeExit, chromeStderr = '';
  const diagnostic = () => chromeStderr.trim() || 'no browser diagnostic';

  let closed;
  const close = async () => {
    if (chrome) {
      chrome.kill();
      const stopped = await waitForClose(closed);
      if (useProcessGroup && chrome.pid) {
        // Chrome helpers can outlive the browser process and hold profile files open.
        try { process.kill(-chrome.pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
      } else if (!stopped) {
        chrome.kill('SIGKILL');
      }
      if (!stopped && !await waitForClose(closed)) {
        throw Error('Headless Chrome did not finish closing; temporary profile retained');
      }
    }
    // Browser helpers can release their last profile files just after close.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };

  let ready = false;
  let startupError, startupExit;
  try {
    chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run',
      '--no-default-browser-check', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
      `--user-data-dir=${profile}`, 'about:blank'], { detached: useProcessGroup, stdio: ['ignore', 'ignore', 'pipe'] });
    chrome.on('error', error => { chromeError = error.code || 'CHROME_START_FAILED'; });
    chrome.once('exit', (code, signal) => { chromeExit = code ?? signal; });
    chrome.stderr.on('data', chunk => { chromeStderr = (chromeStderr + chunk.toString()).slice(-8192); });
    closed = new Promise(resolve => chrome.once('close', () => resolve(true)));

    const deadline = performance.now() + startupTimeoutMs;
    while (!chromeError && chromeExit === undefined && performance.now() < deadline) {
      const portFile = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return '';
      });
      const [port, path] = portFile.trim().split('\n');
      if (!chromeError && chromeExit === undefined && /^\d+$/.test(port) && path?.startsWith('/')) {
        ready = true;
        return { wsUrl: `ws://127.0.0.1:${port}${path}`, close };
      }
      const remainingMs = deadline - performance.now();
      if (remainingMs > 0 && !chromeError && chromeExit === undefined) await delay(Math.min(25, remainingMs));
    }
  } finally {
    if (!ready) {
      startupError = chromeError;
      startupExit = chromeExit;
      await close();
    }
  }

  if (startupError) throw Error(`Chrome unavailable (${startupError}); set CHROME_PATH to a Chromium executable`);
  if (startupExit !== undefined) throw Error(`Headless Chrome exited before ready (${startupExit}): ${diagnostic()}`);
  return { timeoutDiagnostic: diagnostic() };
}

export async function launchChrome({
  executable = process.env.CHROME_PATH || 'google-chrome',
  startupTimeoutMs = 30_000,
  tempDirectory = tmpdir(),
} = {}) {
  const timeoutMessage = `Headless Chrome did not expose its loopback debugging endpoint within ${startupTimeoutMs / 1000} seconds`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const profile = await mkdtemp(join(tempDirectory, 'qa-mobile-ui-chrome-'));
    const result = await startChrome(executable, profile, startupTimeoutMs);
    if (result.wsUrl) return result;
    if (attempt === 2) throw Error(`${timeoutMessage}: ${result.timeoutDiagnostic}`);
    console.warn(`${timeoutMessage}; retrying Chrome with a fresh temporary profile`);
  }
}
