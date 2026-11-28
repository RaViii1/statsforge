'use client';
 
import { useState, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { Swords, Upload, X } from 'lucide-react';
 
interface Props {
  onSaved: () => void;
}
 
const inputClass =
  'w-full bg-zinc-950 border border-white/5 rounded-xl px-3.5 py-2.5 text-white text-sm focus:ring-1 focus:ring-orange-500/50 focus:border-orange-500/30 outline-none placeholder:text-zinc-600 transition-colors';
const ICON_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/lol_champion_icons`;
const labelClass = 'text-[10px] uppercase tracking-widest font-semibold text-zinc-500';
 
export default function ChampionLolImport({ onSaved }: Props) {
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formIcon, setFormIcon] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [existingIcon, setExistingIcon] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
 
  useEffect(() => {
    const handler = (e: any) => {
      const c = e.detail;
      setIsEditing(true);
      setFormId(String(c.id ?? ''));
      setFormName(c.name ?? '');
      setFormIcon(null);
      setExistingIcon(c.image_url ? `${ICON_BASE}/${c.image_url}` : null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('edit-lol-champion', handler);
    return () => window.removeEventListener('edit-lol-champion', handler);
  }, []);
 
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setFormIcon(reader.result as string);
    reader.readAsDataURL(f);
    e.target.value = '';
  };
 
  const handleCancel = () => {
    setFormId('');
    setFormName('');
    setFormIcon(null);
    setExistingIcon(null);
    setIsEditing(false);
  };
 
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formId || !formName) { toast.error('ID and name required'); return; }
    setSaving(true);
    try {
      const res = await fetch('/api/lol/champions/db', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: formId, name: formName, icon: formIcon }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast.success(isEditing ? 'Champion updated' : 'Champion saved');
      handleCancel();
      onSaved();
    } catch (e: any) {
      toast.error(e?.message ?? 'Save failed');
    } finally {
      setSaving(false);
    }
  };
 
  const hasInput = isEditing || formId || formName || formIcon;
  const preview = formIcon ?? existingIcon;
 
  return (
    <div className="space-y-4">
      <div className="bg-[#111112] border border-white/5 rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <Swords className="w-3.5 h-3.5 text-orange-400" />
            </div>
            <span className="text-sm font-semibold text-white">
              {isEditing ? 'Edit Champion' : 'New Champion'}
            </span>
          </div>
          {hasInput && (
            <button
              type="button"
              onClick={handleCancel}
              className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-white transition-colors px-2.5 py-1.5 rounded-lg hover:bg-white/5"
            >
              <X className="w-3 h-3" /> {isEditing ? 'Cancel' : 'Clear'}
            </button>
          )}
        </div>
 
        <form onSubmit={save} className="p-5 space-y-4">
          {/* Icon + ID/Name row */}
          <div className="flex gap-3 items-start">
            <div className="flex-shrink-0 space-y-1.5">
              <label className={`${labelClass} block`}>Icon</label>
              <div className="relative w-[72px] h-[72px] rounded-xl overflow-hidden bg-zinc-900 border border-white/5 group cursor-pointer">
                {preview ? (
                  <img src={preview} alt="icon" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1">
                    <Swords className="w-4 h-4 text-zinc-600" />
                    <span className="text-[9px] text-zinc-700">Select</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                >
                  <Upload className="w-4 h-4 text-white" />
                </button>
                <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
              </div>
              {formIcon && (
                <button
                  type="button"
                  onClick={() => setFormIcon(null)}
                  className="text-[9px] text-red-400 hover:text-red-300 transition-colors mt-1.5 block"
                >
                  Undo
                </button>
              )}
            </div>
 
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <label className={labelClass}>
                  Champion ID <span className="text-orange-500">*</span>
                </label>
                <input
                  value={formId}
                  onChange={(e) => setFormId(e.target.value)}
                  placeholder="e.g. 1"
                  disabled={isEditing}
                  className={`${inputClass} ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
              </div>
            </div>
          </div>
 
          <div className="space-y-1.5">
            <label className={labelClass}>
              Name <span className="text-orange-500">*</span>
            </label>
            <input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Annie"
              className={inputClass}
            />
          </div>
 
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm py-3 rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2 mt-1"
          >
            {saving ? (
              <span className="w-4 h-4 border border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              isEditing ? 'Update Champion' : 'Save Champion'
            )}
          </button>
        </form>
      </div>
 
    </div>
  );
}
 