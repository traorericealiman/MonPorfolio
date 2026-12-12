import { useState } from 'react';
import { ExternalLink, FileText, Loader2, Upload } from 'lucide-react';
import { uploadCv, useContent } from '../../lib/contentStore';
import { DEFAULT_CV_URL } from '../../services';

/** Envoi du CV : le bouton « Télécharger CV » du site pointe aussitôt vers le nouveau fichier. */
export function CvCard() {
  const { profile } = useContent();
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      await uploadCv(file);
      setMessage({ ok: true, text: `« ${file.name} » est maintenant le CV du site.` });
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message || "Échec de l'envoi du CV." });
    } finally {
      setUploading(false);
    }
  };

  const current = profile.cvUrl || DEFAULT_CV_URL;
  const sentAt = Number(profile.cvUrl?.match(/-(\d{13})\.pdf$/)?.[1]);

  return (
    <div className="mb-6 bg-white rounded-2xl border border-zinc-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center flex-shrink-0">
        <FileText className="text-blue-500" size={22} />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-zinc-900">CV</h3>
        <p className="text-sm text-zinc-500">
          {profile.cvUrl
            ? `CV envoyé depuis l'admin${sentAt ? ` le ${new Date(sentAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.`
            : 'CV par défaut du site (aucun CV envoyé depuis l’admin pour le moment).'}{' '}
          <a href={current} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
            Voir <ExternalLink size={12} />
          </a>
        </p>
        {message && <p className={`text-sm mt-1.5 ${message.ok ? 'text-green-600' : 'text-red-500'}`}>{message.text}</p>}
      </div>
      <label
        className={`flex items-center justify-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-sm font-bold transition-colors shadow-sm ${uploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
      >
        {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
        {uploading ? 'Envoi…' : 'Envoyer un nouveau CV (PDF)'}
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}
