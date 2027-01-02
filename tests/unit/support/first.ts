/** For a list that cannot be empty, unless something is wrong. */
export function first<Item>(items: readonly Item[]): Item {
  const [item] = items;
  if (item === undefined) throw new Error('The list is empty');
  return item;
}
