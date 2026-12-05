import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { decodeAvatar, drawAvatar, type ProfileAvatar } from '../data/avatar';

export function AvatarPhoto({ name, photo }: { name: string; photo?: ProfileAvatar }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [decoded, setDecoded] = useState<{ source: string; bitmap: ImageBitmap }>();
  const image = photo?.image;
  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    let current: ImageBitmap | undefined;
    void Promise.resolve().then(() => decodeAvatar(image)).then(bitmap => {
      if (cancelled) { bitmap.close(); return; }
      current = bitmap;
      setDecoded({ source: image, bitmap });
    }).catch(() => { if (!cancelled) setDecoded(undefined); });
    return () => { cancelled = true; current?.close(); };
  }, [image]);
  const visible = !!photo && decoded?.source === image;
  useLayoutEffect(() => {
    if (visible && photo && decoded && canvas.current) drawAvatar(canvas.current, decoded.bitmap, photo.crop);
  }, [visible, photo, decoded]);

  return <>
    {!visible && <span aria-hidden="true">{Array.from(name)[0]}</span>}
    {photo && <canvas ref={canvas} width={160} height={160} className="user-avatar-photo" hidden={!visible} aria-hidden="true" />}
  </>;
}
