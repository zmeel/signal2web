import { tick } from 'svelte';

/** Goes one step back in the history, which the browser does only a moment later. */
export async function goBack(): Promise<void> {
  const isDone = new Promise((done) => addEventListener('popstate', done, { once: true }));
  history.back();
  await isDone;
  await tick();
}
