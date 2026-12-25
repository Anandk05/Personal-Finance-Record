// Re-export platform storage adapter to keep imports backward-compatible.
export {
  LOCAL_STORAGE_KEY,
  listBackups,
  createBackupSnapshot,
  readBackupSnapshot,
  loadInitialState,
  saveStateToServer,
  importFromWorkbook,
  exportToWorkbook,
  downloadJsonBackup,
  parseJsonBackupFile,
} from './storage';
export type { BackupKind, BackupSummary, LoadResult, StorageBackend } from './storage';
