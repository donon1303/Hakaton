export interface AvatarCrop { zoom: number; x: number; y: number }
export interface ProfileAvatar { image: string; crop: AvatarCrop }
export const initialAvatarCrop: AvatarCrop = { zoom: 1, x: 0, y: 0 };

const maxFileSize = 5 * 1024 * 1024;
const formats = ['image/png', 'image/jpeg', 'image/webp'];

export async function prepareAvatar(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const prefix = (expected: number[], offset = 0) => expected.every((byte, index) => byte === bytes[index + offset]);
  const mime = prefix([137, 80, 78, 71, 13, 10, 26, 10]) ? 'image/png'
    : prefix([255, 216, 255]) ? 'image/jpeg'
      : prefix([82, 73, 70, 70]) && prefix([87, 69, 66, 80], 8) ? 'image/webp' : '';
  if (!mime || (file.type && (!formats.includes(file.type) || file.type !== mime))) {
    throw new Error('Загрузи изображение PNG, JPEG или WebP.');
  }
  if (file.size > maxFileSize) throw new Error('Размер фотографии должен быть не больше 5 МБ.');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('Не удалось открыть изображение. Проверь, что файл не повреждён.'); }
  try {
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error('Разрешение фотографии слишком большое.');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#30232d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', .84);
  } finally {
    bitmap.close();
  }
}

export function decodeAvatar(image: string) {
  const prefix = 'data:image/jpeg;base64,';
  if (!image.startsWith(prefix) || image.length > 1_000_000) throw new Error('Invalid avatar');
  const bytes = Uint8Array.from(atob(image.slice(prefix.length)), character => character.charCodeAt(0));
  return createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
}

export function drawAvatar(canvas: HTMLCanvasElement, bitmap: ImageBitmap, crop: AvatarCrop) {
  const size = Math.min(bitmap.width, bitmap.height) / crop.zoom;
  const left = (bitmap.width - size) * (crop.x + 100) / 200;
  const top = (bitmap.height - size) * (crop.y + 100) / 200;
  canvas.getContext('2d')?.drawImage(bitmap, left, top, size, size, 0, 0, canvas.width, canvas.height);
}
