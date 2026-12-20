import { describe, expect, it, jest } from '@jest/globals';
import type { PinoLogger } from 'nestjs-pino';
import { SweepJob } from './sweep-job.js';

class TestJob extends SweepJob {
  constructor(
    private readonly work: () => Promise<number>,
    logger: unknown,
  ) {
    super('test', 0, logger as PinoLogger);
  }
  protected run() {
    return this.work();
  }
}

describe('SweepJob', () => {
  it('does not overlap itself', async () => {
    let finish = (_handled: number) => {};
    const work = jest.fn(() => new Promise<number>((resolve) => (finish = resolve)));
    const job = new TestJob(work, { info: jest.fn() });
    const first = job.sweep();
    await job.sweep();
    expect(work).toHaveBeenCalledTimes(1);
    finish(1);
    await first;
  });

  it('logs errors and keeps working', async () => {
    const error = jest.fn();
    const work = jest.fn<() => Promise<number>>().mockRejectedValueOnce(new Error('db down'));
    work.mockResolvedValue(0);
    const job = new TestJob(work, { error });
    await job.sweep();
    await job.sweep();
    expect(error).toHaveBeenCalledTimes(1);
    expect(work).toHaveBeenCalledTimes(2);
  });
});
