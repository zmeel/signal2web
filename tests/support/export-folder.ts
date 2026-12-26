import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * An export with invented people and messages. It was written by the exporter of Signal's own
 * library, so its format is the real one.
 */
export const exportFolder = join(import.meta.dirname, 'signal-export');

/** The files the way a browser passes them on when somebody chooses the folder. */
export function readExportFolder(changes: Record<string, string> = {}): File[] {
  const entries = readdirSync(exportFolder, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => {
      const file = new File([changes[name] ?? readFileSync(join(parentPath, name))], name);
      const path = join(parentPath, name).slice(exportFolder.length);
      return Object.defineProperty(file, 'webkitRelativePath', {
        value: `signal-export-2026-12-01${path}`
      });
    });
}

/** The same export, made without choosing to include media. */
export function readExportWithoutMedia(): File[] {
  return readExportFolder().filter((file) => !file.webkitRelativePath.includes('/files/'));
}
