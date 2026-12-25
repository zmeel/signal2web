import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

const eslint = new ESLint();

function functionWithLines(total: number): string {
  const body = Array.from({ length: total - 2 }, (_, index) => `  globalThis.name = '${index}';`);
  return ['export function example() {', ...body, '}', ''].join('\n');
}

async function violatedRules(code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath: 'src/lib/example.ts' });
  return result?.messages.map((message) => message.ruleId) ?? [];
}

test('allows a function of 20 lines', async () => {
  expect(await violatedRules(functionWithLines(20))).toEqual([]);
});

test('rejects a function of 21 lines', async () => {
  expect(await violatedRules(functionWithLines(21))).toContain('max-lines-per-function');
});

test('cannot be switched off with a comment', async () => {
  const code = `/* eslint-disable */\n${functionWithLines(21)}`;
  expect(await violatedRules(code)).toContain('max-lines-per-function');
});
