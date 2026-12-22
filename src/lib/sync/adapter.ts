/**
 * Interface adapter sinkronisasi untuk Fase 2 (mis. GitHub Private Gist / Repository).
 * Pada Fase 1 (MVP), seluruh data berjalan 100% lokal di IndexedDB tanpa server.
 */
export interface SyncPayload {
  version: number;
  exportedAt: string;
  checksum: string;
  data: string;
}

export interface SyncStatus {
  enabled: boolean;
  provider: 'none' | 'github_gist';
  lastSyncedAt?: string;
  message?: string;
}

export interface SyncAdapter {
  readonly providerName: string;
  getStatus(): Promise<SyncStatus>;
  push(payload: SyncPayload): Promise<{ syncedAt: string }>;
  pull(): Promise<SyncPayload | null>;
}
