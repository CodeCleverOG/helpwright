import { ExitCode, HelpwrightError } from '../output.ts';

/**
 * A resource file the app's build reads is broken (invalid JSON, XML or YAML). The app wouldn't
 * build either, so the scan stops like a failed preflight (exit 4), naming the exact place.
 */
export function invalidResource(file: string, line: number, reason: string): HelpwrightError {
  return new HelpwrightError(
    'invalid_resource',
    `${file}:${line}: ${reason}`,
    `Fix ${file} at line ${line}.`,
    ExitCode.preflightFailed,
  );
}

/** 1-based line of each offset in `text`. */
export function lineCounter(text: string): (offset: number) => number {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((starts[mid] ?? 0) <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}
