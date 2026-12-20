function config(env) {
  const url = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY || '';
  const bucket = env.SUPABASE_BUCKET || 'student-recordings';
  if (!url || !key) throw new Error('recording_storage_not_configured');
  return { url, key, bucket };
}

function objectUrl(url, bucket, path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return url + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodedPath;
}

function headers(key, extra = {}) {
  return { apikey: key, ...extra };
}

export async function uploadStudentRecording(env, path, bytes, mimeType, fetcher = fetch) {
  const { url, key, bucket } = config(env);
  const response = await fetcher(objectUrl(url, bucket, path), {
    method: 'POST',
    headers: headers(key, { 'Content-Type': mimeType, 'x-upsert': 'false' }),
    body: bytes,
  });
  if (!response.ok) throw new Error('recording_storage_upload_failed');
  return true;
}

export async function getStudentRecording(env, path, fetcher = fetch) {
  const { url, key, bucket } = config(env);
  const response = await fetcher(objectUrl(url, bucket, path), {
    method: 'GET',
    headers: headers(key),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(response.status === 404 ? 'recording_not_found' : 'recording_storage_read_failed');
  return response;
}

export async function deleteStudentRecording(env, path, fetcher = fetch) {
  const { url, key, bucket } = config(env);
  const response = await fetcher(objectUrl(url, bucket, path), {
    method: 'DELETE',
    headers: headers(key),
  });
  if (!response.ok && response.status !== 404) throw new Error('recording_storage_delete_failed');
  return true;
}

export async function purgeExpiredRecordings(env, fetcher = fetch) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return { deleted: 0, skipped: true };
  const now = new Date().toISOString();
  const rows = await env.DB.prepare(
    'SELECT id, storage_path FROM student_recordings WHERE expires_at <= ? ORDER BY expires_at LIMIT 100'
  ).bind(now).all();
  let deleted = 0;
  let failed = 0;
  for (const row of rows.results || []) {
    try {
      await deleteStudentRecording(env, row.storage_path, fetcher);
      await env.DB.prepare('DELETE FROM student_recordings WHERE id=?').bind(row.id).run();
      deleted++;
    } catch {
      failed++;
    }
  }
  const reservations = await env.DB.prepare(
    'SELECT id, storage_path FROM recording_upload_reservations WHERE expires_at <= ? ORDER BY expires_at LIMIT 100'
  ).bind(now).all();
  for (const reservation of reservations.results || []) {
    try {
      if (reservation.storage_path) await deleteStudentRecording(env,reservation.storage_path,fetcher);
      await env.DB.prepare('DELETE FROM recording_upload_reservations WHERE id=?').bind(reservation.id).run();
    } catch {
      failed++;
    }
  }
  return { deleted, failed, skipped: false };
}
