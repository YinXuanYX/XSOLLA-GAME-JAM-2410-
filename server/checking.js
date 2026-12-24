// The thread in which Checker.js has flights checked.
import { setPriority } from 'node:os';
import { parentPort } from 'node:worker_threads';
import { judge, levelOf } from './referee.js';

// The races go first when both want the processor. On Linux this is about the thread alone, elsewhere about the whole program.
if (process.platform === 'linux') try { setPriority(10); } catch { /* then they share */ }

parentPort.on('message', async ({ n, course, flight }) => {
  try { parentPort.postMessage({ n, why: judge(await levelOf(course, flight.seed), flight) }); } catch (error) { parentPort.postMessage({ n, error }); }
});
