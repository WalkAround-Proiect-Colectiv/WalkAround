export interface SerialQueue {
  enqueue(task: () => Promise<void>): Promise<void>;
}

/**
 * Runs asynchronous tasks one at a time in FIFO order so continuation clips
 * always upload after earlier parts, even if a prior task fails.
 */
export function createSerialQueue(): SerialQueue {
  let tail: Promise<void> = Promise.resolve();

  return {
    enqueue(task: () => Promise<void>): Promise<void> {
      const run = tail.then(task, task);
      tail = run.catch(() => {});
      return run;
    },
  };
}
