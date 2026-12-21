// Re-export platform storage adapter to keep imports backward-compatible.
export {
  LOCAL_STORAGE_KEY,
  loadInitialState,
  saveStateToServer,
  importFromWorkbook,
  exportToWorkbook,
  downloadJsonBackup,
  parseJsonBackupFile,
} from './storage';
export type { LoadResult, StorageBackend } from './storage';
