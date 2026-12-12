import { supabase, fail } from './supabaseClient';

/** CV envoyé depuis l'admin : rangé dans le stockage Supabase (espace « cv »), son lien est gardé dans le profil. */
const BUCKET = 'cv';
const MAX_CV_BYTES = 10 * 1024 * 1024;

/** CV du dossier public/, utilisé tant qu'aucun CV n'a été envoyé depuis l'admin. */
export const DEFAULT_CV_URL = '/CV-Traore-Rice-Aliman.pdf';
export const CV_FILE_NAME = 'CV_TRAORE_RICE_ALIMAN.pdf';

/** Lien de téléchargement à mettre sur le bouton « Télécharger CV ». */
export function cvDownloadUrl(cvUrl?: string): string {
  return cvUrl ? `${cvUrl}?download=${encodeURIComponent(CV_FILE_NAME)}` : DEFAULT_CV_URL;
}

/** Envoie un nouveau CV (PDF), l'enregistre dans le profil, puis supprime l'ancien fichier. Renvoie le nouveau lien. */
export async function uploadCv(file: File, previousUrl?: string): Promise<string> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error('Le CV doit être un fichier PDF.');
  if (file.size > MAX_CV_BYTES) throw new Error('Le CV dépasse 10 Mo.');
  // Nom unique à chaque envoi : le navigateur des visiteurs ne peut pas garder l'ancien CV en cache.
  const path = `CV-Traore-Rice-Aliman-${Date.now()}.pdf`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: '31536000', contentType: 'application/pdf', upsert: false });
  if (error) fail(error, 'Envoi du CV impossible');
  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  const { data, error: saveError } = await supabase.from('profile').update({ cv_url: url }).eq('id', 1).select('id');
  if (saveError || !data?.length) {
    await supabase.storage.from(BUCKET).remove([path]);
    if (saveError) fail(saveError, 'Enregistrement du CV impossible');
    throw new Error('Enregistrement refusé : connecte-toi avec le compte admin.');
  }

  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (previousUrl?.includes(marker)) {
    const old = decodeURIComponent(previousUrl.split(marker)[1]);
    supabase.storage.from(BUCKET).remove([old]).then(({ error: e }) => e && console.warn('Ancien CV :', e.message));
  }
  return url;
}
