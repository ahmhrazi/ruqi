/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BuiltInMediaAsset {
  id: string;
  label: string;
  url: string;
}

export function resolvePublicAsset(assetPath: string): string {
  if (!assetPath) {
    return assetPath;
  }
  const trimmed = assetPath.trim();
  if (/^(javascript|vbscript):/i.test(trimmed) || /^data:text\/html/i.test(trimmed)) {
    return '';
  }
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return trimmed;
  }
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base;
  if (normalizedBase && !trimmed.startsWith(`${normalizedBase}/`)) {
    return `${normalizedBase}${trimmed}`;
  }
  return trimmed;
}

export const BUILT_IN_MEDIA_ASSETS: BuiltInMediaAsset[] = [
  {
    id: 'asset_scroll',
    label: 'مخطوطة ورقية قديمة',
    url: '/src/assets/images/demo_scroll_manuscript_1796069849656.jpg',
  },
  {
    id: 'asset_compass',
    label: 'بوصلة استكشاف نحاسية',
    url: '/src/assets/images/demo_compass_navigation_1796069849893.jpg',
  },
  {
    id: 'asset_pottery',
    label: 'إناء فخاري أثري',
    url: '/src/assets/images/demo_clay_vessel_1796069850295.jpg',
  },
  {
    id: 'asset_sundial',
    label: 'ساعة شمسية حجرية',
    url: '/src/assets/images/demo_sun_sundial_1796069851275.jpg',
  },
];

export async function compressImageFileToDataUrl(file: File, maxDim = 720): Promise<string> {
  const hasImageExtension = /\.(jpe?g|png|gif|webp|avif|bmp|heic|heif)$/i.test(file.name);
  if (!file.type.startsWith('image/') && !hasImageExtension) {
    throw new Error('يرجى اختيار ملف صورة صالح.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      if (file.size <= 512 * 1024 && rawDataUrl.startsWith('data:image/')) {
        resolve(rawDataUrl);
      } else {
        reject(new Error('تعذر معالجة صيغة هذه الصورة في المتصفح. جرّب صورة بصيغة JPG أو PNG.'));
      }
    };
    img.src = rawDataUrl;
  });
}
