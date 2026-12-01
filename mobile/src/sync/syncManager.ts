import {
  clearLocalUserData,
  clearSyncedDirtyEntries,
  getDirtyPayload,
  getMeta,
  mergeRemoteData,
  setMeta,
} from '../database/dao';
import { DEFAULT_API_URL, MobileApiError, pullSyncApi, pushSyncApi } from './api';

let inFlightSync: Promise<SyncResult> | null = null;

export interface SyncResult {
  ok: boolean;
  unauthorized?: boolean;
  serverTimestamp?: number;
  error?: string;
}

export async function runMobileSync(): Promise<SyncResult> {
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async (): Promise<SyncResult> => {
    try {
      const token = await getMeta('auth_token');
      if (!token) {
        return { ok: false, unauthorized: true, error: '未登录' };
      }

      const apiUrl = (await getMeta('api_url')) || DEFAULT_API_URL;
      const lastSyncRaw = await getMeta('last_sync_at');
      const lastSyncAt = lastSyncRaw ? Number(lastSyncRaw) || 0 : 0;

      // 1. Push dirty local changes
      const { payload, entries } = await getDirtyPayload();
      const hasChanges =
        (payload.projects?.length ?? 0) > 0 ||
        (payload.tasks?.length ?? 0) > 0 ||
        (payload.tags?.length ?? 0) > 0 ||
        (payload.task_tags?.length ?? 0) > 0;

      if (hasChanges) {
        await pushSyncApi(apiUrl, token, payload);
        await clearSyncedDirtyEntries(entries);
      }

      // 2. Pull incremental remote changes
      const remoteData = await pullSyncApi(apiUrl, token, lastSyncAt);
      await mergeRemoteData(remoteData);
      await setMeta('last_sync_at', String(remoteData.server_timestamp));

      return { ok: true, serverTimestamp: remoteData.server_timestamp };
    } catch (err: any) {
      if (err instanceof MobileApiError && err.status === 401) {
        await clearLocalUserData();
        return { ok: false, unauthorized: true, error: '登录已过期，请重新验证' };
      }
      return { ok: false, error: err?.message || '离线或网络异常，已保留本地数据' };
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}
