import { motionChangedEvent } from '../data/appPreferences';

// A glass shell with a slowly turning, warped latitude/longitude lattice.
export function startSphere(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  if (!ctx) return;
  const surface = document.createElement('canvas');
  const surfaceCtx = surface.getContext('2d')!;
  if (!surfaceCtx) return;
  const points: [number, number, number][] = [];
  const rows = 67;
  const columns = 134;
  let lastFrame = 0;
  let frameId = 0;
  let phase = 0;

  for (let row = 1; row < rows; row++) {
    const latitude = Math.PI * (row / rows - .5);
    for (let column = 0; column < columns; column++) {
      const longitude = column * Math.PI * 2 / columns;
      const bend = .20 * Math.sin(2 * longitude + 2.6 * latitude)
        + .09 * Math.cos(3 * longitude - 4 * latitude);
      const lat = latitude + Math.cos(latitude) * bend;
      const lon = longitude + .28 * Math.sin(latitude * 3.3 + longitude * .8) * Math.cos(latitude);
      const x = Math.cos(lat) * Math.sin(lon);
      const y = Math.sin(lat);
      const z = Math.cos(lat) * Math.cos(lon);
      // A mild twist around a local pole bends the grid into the glass.
      const ax = .91, ay = .26, az = Math.sqrt(1 - ax * ax - ay * ay);
      const projection = x * ax + y * ay + z * az;
      const twist = .87 * Math.exp(-5.2 * (1 - projection));
      const c = Math.cos(twist), s = Math.sin(twist);
      points.push([
        x * c + (ay * z - az * y) * s + ax * projection * (1 - c),
        y * c + (az * x - ax * z) * s + ay * projection * (1 - c),
        z * c + (ax * y - ay * x) * s + az * projection * (1 - c)
      ]);
    }
  }

  function paintMaterial(size: number) {
    surface.width = surface.height = size;
    const material = surfaceCtx.createImageData(size, size);
    const radius = size * .478;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x + .5 - size / 2) / radius;
        const ny = (y + .5 - size / 2) / radius;
        const distance = Math.hypot(nx, ny);
        if (distance > 1) continue;
        const z = Math.sqrt(1 - distance * distance);
        const fresnel = (1 - z) ** 2.3;
        const warm = Math.max(0, ny + .14) ** 1.65 * (1 - z) ** 1.34;
        const violet = Math.max(0, -.69 * nx - .74 * ny);
        const dx = nx + .635;
        const dy = ny + .53;
        const along = dx * .58 - dy * .81;
        const across = dx * .81 + dy * .58;
        const light = Math.exp(-((along / .12) ** 2 + (across / .052) ** 2));
        const bloom = Math.exp(-((along / .24) ** 2 + (across / .135) ** 2));
        const bounce = Math.exp(-(((nx - .56) / .16) ** 2 + ((ny - .78) / .105) ** 2));
        const fine = Math.sin((x * 53 + y * 109) * 8.51) * 1.4;
        const mix = fresnel * (27 + violet * 26);
        const i = (y * size + x) * 4;
        material.data[i] = 43 + mix + 180 * warm + 189 * light + 65 * bloom + 43 * bounce + fine;
        material.data[i + 1] = 30 + mix * .85 + 91 * warm + 184 * light + 57 * bloom + 21 * bounce + fine;
        material.data[i + 2] = 42 + mix * 1.18 + 54 * warm + 192 * light + 92 * bloom + 14 * bounce + fine;
        material.data[i + 3] = 255 * Math.min(1, (1 - distance) * radius + .2);
      }
    }
    surfaceCtx.putImageData(material, 0, 0);
  }

  function draw() {
    const size = canvas.width;
    const radius = size * .475;
    const cos = Math.cos(phase - .22);
    const sin = Math.sin(phase - .22);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(surface, 0, 0);
    // Fix the light in place while the points move through it.
    const tilt = .24;
    const roll = -.17;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    ctx.strokeStyle = 'rgb(205 161 183)';
    ctx.lineWidth = size * .0018;
    let previous: [number, number] | null = null;
    let index = -1;
    for (const [px, py, pz] of points) {
      index++;
      const x = px * cos + pz * sin;
      const depth = pz * cos - px * sin;
      const y = py * ct - depth * st;
      const z = py * st + depth * ct;
      if (z < .09) { previous = null; continue; }
      const sx = x * cr - y * sr;
      const sy = x * sr + y * cr;
      const sideLight = Math.max(0, -sx * .5 - sy * .6);
      const amber = Math.max(0, sy);
      const opacity = (.30 + .14 * sideLight + .16 * amber) * Math.min(1, z * 4);
      ctx.fillStyle = amber > .48 ? 'rgb(249 184 157)' : 'rgb(206 176 209)';
      ctx.globalAlpha = opacity;
      const dot = radius * (.0051 + .0048 * z) * (.87 + .16 * Math.cos(index * 2.39));
      const screenX = size / 2 + radius * sx, screenY = size / 2 + radius * sy;
      if (previous && index % columns !== 0 && Math.floor(index / columns) % 2 === 0) {
        ctx.globalAlpha = (.07 + .09 * amber) * Math.min(1, z * 3);
        ctx.beginPath();
        ctx.moveTo(previous[0], previous[1]);
        ctx.lineTo(screenX, screenY);
        ctx.stroke();
        ctx.globalAlpha = opacity;
      }
      previous = [screenX, screenY];
      ctx.beginPath();
      ctx.arc(size / 2 + radius * sx, size / 2 + radius * sy, dot, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    const size = Math.max(1, Math.round(canvas.getBoundingClientRect().width * Math.min(2.5, Math.max(2, devicePixelRatio))));
    if (size === surface.width && size === canvas.width) return;
    canvas.width = canvas.height = size;
    paintMaterial(size);
    draw();
  }
  function animate(time: number) {
    if (time - lastFrame >= 80) {
      if (lastFrame) phase += Math.min(time - lastFrame, 180) * .000045;
      lastFrame = time;
      draw();
    }
    frameId = requestAnimationFrame(animate);
  }
  function schedule() {
    cancelAnimationFrame(frameId);
    lastFrame = 0;
    if (!document.hidden && document.documentElement.dataset.motion !== 'minimal') frameId = requestAnimationFrame(animate);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener("resize", resize);
  document.addEventListener(motionChangedEvent, schedule);
  document.addEventListener('visibilitychange', schedule);
  resize();
  schedule();
  return () => {
    cancelAnimationFrame(frameId);
    observer.disconnect();
    window.removeEventListener("resize", resize);
    document.removeEventListener(motionChangedEvent, schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}
