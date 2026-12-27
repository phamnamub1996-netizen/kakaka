import type http from 'node:http';
import { verifyBearerToken } from '../middleware/auth.ts';
import { isTransientSqlConnectionError, SqlDatabaseUnavailableError } from '../db/index.ts';
import {
  clearUserSearchHistory,
  deleteUserSearchHistoryItem,
  getUserSearchHistory,
  queryUnifiedSearch,
  recordUserSearch,
  syncProjectsToSearchCatalog,
  type ProjectSyncInput,
} from '../db/search.ts';

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown,
  isHead = false,
): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(isHead ? undefined : body);
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

export async function handleSearchApiRoutes(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
  method: string,
): Promise<boolean> {
  if (!pathname.startsWith('/api/search')) {
    return false;
  }

  const verifiedUser = await verifyBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    return true;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');

  try {
    // GET /api/search?q=...&category=...&limit=...
    if (pathname === '/api/search' && (method === 'GET' || method === 'HEAD')) {
      const q = (parsedUrl.searchParams.get('q') || '').slice(0, 120);
      const category = (parsedUrl.searchParams.get('category') || '').trim();
      const limitParam = Number(parsedUrl.searchParams.get('limit') || '12');
      const limit = Number.isFinite(limitParam) ? limitParam : 12;

      const result = await queryUnifiedSearch({
        uid: verifiedUser.uid,
        email: verifiedUser.email,
        displayName: verifiedUser.displayName,
        rawQuery: q,
        category: category || undefined,
        limit,
      });

      sendJson(res, 200, { ok: true, ...result }, method === 'HEAD');
      return true;
    }

    // GET /api/search/history
    if (pathname === '/api/search/history' && (method === 'GET' || method === 'HEAD')) {
      const history = await getUserSearchHistory(
        verifiedUser.uid,
        verifiedUser.email,
        verifiedUser.displayName,
      );
      sendJson(res, 200, { ok: true, history }, method === 'HEAD');
      return true;
    }

    // POST /api/search/history
    if (pathname === '/api/search/history' && method === 'POST') {
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: (err as Error).message });
        return true;
      }

      const query = typeof body.query === 'string' ? body.query : '';
      if (!query.trim()) {
        sendJson(res, 400, { ok: false, error: 'Missing search query' });
        return true;
      }

      const entry = await recordUserSearch({
        uid: verifiedUser.uid,
        email: verifiedUser.email,
        displayName: verifiedUser.displayName,
        query,
        selectedItemKey:
          typeof body.selectedItemKey === 'string' ? body.selectedItemKey : undefined,
        selectedLabel: typeof body.selectedLabel === 'string' ? body.selectedLabel : undefined,
        selectedAction:
          typeof body.selectedAction === 'string' ? body.selectedAction : undefined,
      });

      sendJson(res, 200, { ok: true, entry });
      return true;
    }

    // DELETE /api/search/history
    if (pathname === '/api/search/history' && method === 'DELETE') {
      const deletedCount = await clearUserSearchHistory(verifiedUser.uid);
      sendJson(res, 200, { ok: true, deletedCount });
      return true;
    }

    // DELETE /api/search/history/:id
    if (pathname.startsWith('/api/search/history/') && method === 'DELETE') {
      const rawId = pathname.slice('/api/search/history/'.length);
      const historyId = Number(rawId);
      if (!Number.isInteger(historyId) || historyId <= 0) {
        sendJson(res, 400, { ok: false, error: 'Invalid history id' });
        return true;
      }

      const deleted = await deleteUserSearchHistoryItem(verifiedUser.uid, historyId);
      sendJson(res, 200, { ok: true, deleted });
      return true;
    }

    // POST /api/search/sync
    if (pathname === '/api/search/sync' && method === 'POST') {
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: (err as Error).message });
        return true;
      }

      const rawProjects = Array.isArray(body.projects)
        ? (body.projects as ProjectSyncInput[])
        : [];
      const syncedCount = await syncProjectsToSearchCatalog(rawProjects);
      sendJson(res, 200, { ok: true, syncedCount });
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'Not Found' });
    return true;
  } catch (error) {
    if (error instanceof SqlDatabaseUnavailableError || isTransientSqlConnectionError(error)) {
      const code =
        error instanceof SqlDatabaseUnavailableError ? error.code : 'DB_UNAVAILABLE';
      sendJson(res, 503, {
        ok: false,
        degraded: true,
        code,
        error: 'Dịch vụ tìm kiếm Cloud SQL tạm thời chưa sẵn sàng.',
      });
      return true;
    }
    console.error('Search API route failed:', error);
    sendJson(res, 500, {
      ok: false,
      error: 'Không thể xử lý yêu cầu tìm kiếm lúc này. Vui lòng thử lại.',
    });
    return true;
  }
}
