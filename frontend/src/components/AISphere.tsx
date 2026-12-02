import { useEffect, useRef } from 'react';
import { startSphere } from './drawSphere';

export function AISphere() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) return startSphere(canvas.current);
  }, []);
  return <canvas ref={canvas} width={220} height={220} aria-hidden="true" />;
}
