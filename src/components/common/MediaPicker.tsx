/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import {
  BUILT_IN_MEDIA_ASSETS,
  compressImageFileToDataUrl,
  resolvePublicAsset,
} from '../../core/media';

interface MediaPickerProps {
  value?: string;
  onChange: (nextUrl: string | undefined) => void;
  label?: string;
}

export const MediaPicker: React.FC<MediaPickerProps> = ({
  value,
  onChange,
  label = 'صورة مرفقة (اختياري)',
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showGallery, setShowGallery] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      onChange(compressed);
    } catch (uploadErr) {
      setErr(uploadErr instanceof Error ? uploadErr.message : 'تعذر تحميل الصورة.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            إزالة الصورة
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Upload className="h-4 w-4 text-slate-500" />
          {busy ? 'جاري المعالجة...' : 'رفع صورة من الجهاز'}
        </button>

        <button
          type="button"
          onClick={() => setShowGallery((prev) => !prev)}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <ImageIcon className="h-4 w-4 text-slate-500" />
          {showGallery ? 'إخفاء الرسوم الجاهزة' : 'اختيار من الرسوم الجاهزة'}
        </button>
      </div>

      {err && <p className="text-xs text-rose-600">{err}</p>}

      {showGallery && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          {BUILT_IN_MEDIA_ASSETS.map((asset) => {
            const active = value === asset.url;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  onChange(asset.url);
                  setShowGallery(false);
                }}
                className={`group flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-center transition-colors ${
                  active
                    ? 'border-[#3287B8] bg-[#83D0D8]/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <img
                  src={resolvePublicAsset(asset.url)}
                  alt={asset.label}
                  referrerPolicy="no-referrer"
                  className="h-16 w-full rounded-md object-cover"
                />
                <span className="text-[11px] font-medium text-slate-700 truncate w-full">
                  {asset.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {value && (
        <div className="relative w-36 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <img
            src={resolvePublicAsset(value)}
            alt="معاينة الوسائط المرفقة"
            referrerPolicy="no-referrer"
            className="h-24 w-full object-cover"
          />
        </div>
      )}
    </div>
  );
};
