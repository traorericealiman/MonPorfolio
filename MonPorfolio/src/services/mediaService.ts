import { supabase, fail } from './supabaseClient';

/**
 * Vidéos principales des projets, rangées dans le stockage Supabase (espace « project-media »,
 * voir supabase/migrations/…_medias_et_cv.sql). Les images, elles, restent dans la base comme avant.
 */
const BUCKET = 'project-media';
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MARKER = `/storage/v1/object/public/${BUCKET}/`;

/** Envoie une vidéo et renvoie son lien public. */
export async function uploadProjectVideo(file: File): Promise<string> {
  if (!file.type.startsWith('video/')) throw new Error(`« ${file.name} » n'est pas une vidéo.`);
  if (file.size > MAX_VIDEO_BYTES) throw new Error(`« ${file.name} » dépasse 50 Mo : compresse-la avant de l'envoyer.`);
  const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: '31536000', contentType: file.type, upsert: false });
  if (error) fail(error, `Envoi impossible (${file.name})`);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Supprime du stockage une vidéo qui n'est plus utilisée. */
export async function removeProjectVideoFile(url: string | undefined): Promise<void> {
  if (!url?.includes(MARKER)) return;
  const { error } = await supabase.storage.from(BUCKET).remove([decodeURIComponent(url.split(MARKER)[1])]);
  if (error) console.warn('Nettoyage de la vidéo :', error.message);
}
