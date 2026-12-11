import { TOOL_NAME } from '@helpwright/core';

export interface TextSink {
  write(text: string): unknown;
}

export interface Logger {
  debug(message: string): void;
}

/** Debug logs go to stderr only, so stdout stays clean for `--json`. */
export function createLogger(stderr: TextSink, enabled: boolean): Logger {
  const start = performance.now();
  return {
    debug(message) {
      if (!enabled) return;
      const elapsed = Math.round(performance.now() - start);
      stderr.write(`[${TOOL_NAME} +${elapsed}ms] ${message}\n`);
    },
  };
}
