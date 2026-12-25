/** Chats or messages chosen to do something with together. */
export class Selection {
  isActive = $state(false);
  ids = $state.raw<readonly string[]>([]);

  has(id: string): boolean {
    return this.ids.includes(id);
  }

  toggle(id: string): void {
    this.choose(this.has(id) ? this.ids.filter((one) => one !== id) : [...this.ids, id]);
  }

  choose(ids: readonly string[]): void {
    this.isActive = true;
    this.ids = ids;
  }

  stop(): void {
    this.isActive = false;
    this.ids = [];
  }
}
