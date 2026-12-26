/** How far an import is, for showing it on the page. */
export class ImportProgress {
  /** Messages that were handled, whether they were new or not. */
  done = $state(0);
  added = $state(0);
  /** Files that were added to messages from an earlier import. */
  addedFiles = $state(0);
  missingFiles = $state(0);
}
