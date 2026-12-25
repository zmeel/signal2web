import { expect, test, vi } from 'vitest';
import { describeError, log } from '../../src/lib/server/logger.ts';
import { SignalApiError } from '../../src/lib/server/signal/signal-api-error.ts';

test('never logs the message of an error, because it may quote private data', () => {
  const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  log('request_failed', describeError(new Error('private text\nat second line')));
  const output = String(write.mock.calls[0]?.[0]);
  write.mockRestore();
  expect(output).toContain('request_failed');
  expect(output).toContain('logger.test.ts');
  expect(output).not.toContain('private text');
  expect(output).not.toContain('second line');
});

test('says why Signal refused something, in a fixed word', () => {
  const fields = describeError(new SignalApiError('timeout'));
  expect(fields).toMatchObject({ errorName: 'SignalApiError', reason: 'timeout' });
});
