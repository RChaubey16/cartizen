import { connect } from 'node:net';
import { REDIS } from './env.ts';

/**
 * Runs a command in the tests' own Redis database.
 *
 * @param command - The command, as typed in redis-cli.
 * @returns Resolves once Redis has answered.
 */
function redis(command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(Number(REDIS.port || 6379), REDIS.hostname);
    let answer = '';
    socket.on('data', (data) => (answer += data.toString()));
    socket.on('error', reject);
    socket.on('close', () => (/^-/m.test(answer) ? reject(new Error(answer)) : resolve()));
    socket.end(`SELECT ${REDIS.pathname.slice(1)}\r\n${command}\r\nQUIT\r\n`);
  });
}

/**
 * Empties the cache, with its sessions and rate limits.
 *
 * @returns Resolves once it is empty.
 */
export function flushRedis(): Promise<void> {
  return redis('FLUSHDB');
}

/**
 * Forgets how often something was done. All tests share one address, so together they
 * would run into limits that a single visitor never reaches.
 *
 * @returns Resolves once the counters are gone.
 */
export function clearRateLimits(): Promise<void> {
  return redis(
    `EVAL "for _, key in ipairs(redis.call('keys', 'ratelimit:v1:*')) do redis.call('del', key) end" 0`,
  );
}
