import { expect, test } from 'vitest';
import { safeFileName } from '../../src/lib/client/messages/attachments.ts';

test.each([
  ['holiday photo.jpg', 'holiday photo.jpg'],
  ['../../etc/passwd', '_.._etc_passwd'],
  ['.bashrc', 'bashrc'],
  ['invoice\u202efdp.exe', 'invoice_fdp.exe'],
  ['', 'attachment']
])('turns %j into %j', (name, expected) => {
  expect(safeFileName(name)).toBe(expected);
});
