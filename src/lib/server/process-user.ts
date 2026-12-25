/** Running as root would turn any flaw in the app into full control of the container. */
export function refuseRoot(userId: number | undefined): void {
  if (userId === 0) throw new Error('Signal2Web refuses to run as root. See the README.');
}
