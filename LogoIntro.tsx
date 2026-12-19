import React, { useEffect, useRef, useState } from "react";

interface Vec2 {
  x: number;
  y: number;
}

interface TrailSample {
  x: number;
  y: number;
  angle: number;
}

interface DotSpec {
  id: number;
  relX: number;
  relY: number;
  routeT: number;
  routeSideOffset: number;
  trailSteps: number;
  rowBack: number;
  rowSide: number;
}

// 16 точек: 1 левая + 3 ряда по 5 точек вплотную к выемке стрелки
const DOT_SPECS: DotSpec[] = [
  { id: 1, relX: -148, relY: 0, routeT: 0.14, routeSideOffset: 0, trailSteps: 26, rowBack: 148, rowSide: 0 },

  { id: 2, relX: -120, relY: -26, routeT: 0.19, routeSideOffset: -14, trailSteps: 24, rowBack: 124, rowSide: -24 },
  { id: 3, relX: -100, relY: -26, routeT: 0.24, routeSideOffset: 12, trailSteps: 22, rowBack: 106, rowSide: -24 },
  { id: 4, relX: -80, relY: -26, routeT: 0.29, routeSideOffset: -12, trailSteps: 20, rowBack: 88, rowSide: -24 },
  { id: 5, relX: -60, relY: -26, routeT: 0.34, routeSideOffset: 14, trailSteps: 18, rowBack: 70, rowSide: -24 },
  { id: 6, relX: -40, relY: -26, routeT: 0.39, routeSideOffset: -10, trailSteps: 16, rowBack: 52, rowSide: -24 },

  { id: 7, relX: -120, relY: 0, routeT: 0.44, routeSideOffset: 10, trailSteps: 24, rowBack: 124, rowSide: 0 },
  { id: 8, relX: -100, relY: 0, routeT: 0.49, routeSideOffset: -14, trailSteps: 22, rowBack: 106, rowSide: 0 },
  { id: 9, relX: -80, relY: 0, routeT: 0.54, routeSideOffset: 12, trailSteps: 20, rowBack: 88, rowSide: 0 },
  { id: 10, relX: -60, relY: 0, routeT: 0.59, routeSideOffset: -10, trailSteps: 18, rowBack: 70, rowSide: 0 },
  { id: 11, relX: -40, relY: 0, routeT: 0.64, routeSideOffset: 10, trailSteps: 16, rowBack: 52, rowSide: 0 },

  { id: 12, relX: -120, relY: 26, routeT: 0.68, routeSideOffset: -12, trailSteps: 24, rowBack: 124, rowSide: 24 },
  { id: 13, relX: -100, relY: 26, routeT: 0.72, routeSideOffset: 14, trailSteps: 22, rowBack: 106, rowSide: 24 },
  { id: 14, relX: -80, relY: 26, routeT: 0.76, routeSideOffset: -12, trailSteps: 20, rowBack: 88, rowSide: 24 },
  { id: 15, relX: -60, relY: 26, routeT: 0.80, routeSideOffset: 10, trailSteps: 18, rowBack: 70, rowSide: 24 },
  { id: 16, relX: -40, relY: 26, routeT: 0.84, routeSideOffset: -8, trailSteps: 16, rowBack: 52, rowSide: 24 },
];

function buildSmoothWaypoints(width: number, height: number, finalX: number, finalY: number): Vec2[] {
  const leftX = Math.max(48, width * 0.09);
  const spanX = finalX - leftX;

  return [
    { x: leftX, y: height * 0.18 },
    { x: leftX + spanX * 0.16, y: height * 0.36 },
    { x: leftX + spanX * 0.26, y: height * 0.64 },
    { x: leftX + spanX * 0.34, y: height * 0.36 },
    { x: leftX + spanX * 0.42, y: height * 0.38 },
    { x: leftX + spanX * 0.43, y: height * 0.78 },
    { x: leftX + spanX * 0.50, y: height * 0.78 },
    { x: leftX + spanX * 0.53, y: height * 0.38 },
    { x: leftX + spanX * 0.61, y: height * 0.40 },
    { x: leftX + spanX * 0.61, y: height * 0.58 },
    { x: leftX + spanX * 0.78, y: finalY },
    { x: finalX, y: finalY },
  ];
}

function sampleCatmullRom(points: Vec2[], t: number): Vec2 {
  const clamped = Math.max(0, Math.min(1, t));
  const segCount = points.length - 1;
  const scaled = clamped * segCount;
  const i = Math.min(Math.floor(scaled), segCount - 1);
  const localT = scaled - i;

  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(segCount, i + 2)];

  const t2 = localT * localT;
  const t3 = t2 * localT;

  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * localT +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * localT +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function getRouteDotPosition(points: Vec2[], spec: DotSpec): Vec2 {
  const pt = sampleCatmullRom(points, spec.routeT);
  const ahead = sampleCatmullRom(points, Math.min(1, spec.routeT + 0.02));
  const angle = Math.atan2(ahead.y - pt.y, ahead.x - pt.x);
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);

  return {
    x: pt.x + perpX * spec.routeSideOffset,
    y: pt.y + perpY * spec.routeSideOffset,
  };
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngleRad(current: number, target: number, factor: number): number {
  const diff = normalizeAngleRad(target - current);
  return normalizeAngleRad(current + diff * factor);
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function easeInCubic(t: number): number {
  return t * t * t;
}

export const LogoIntro: React.FC = () => {
  const [hidden, setHidden] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const logoGroupRef = useRef<SVGGElement>(null);
  const arrowRef = useRef<SVGGElement>(null);
  const dotRefs = useRef<(SVGCircleElement | null)[]>([]);
  const titleRef = useRef<SVGTextElement>(null);

  useEffect(() => {
    const prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setHidden(true);
      return;
    }

    const width = Math.max(640, window.innerWidth);
    const height = Math.max(480, window.innerHeight);
    const finalArrowX = width * 0.56;
    const finalArrowY = height * 0.5;
    const waypoints = buildSmoothWaypoints(width, height, finalArrowX, finalArrowY);

    const dots = DOT_SPECS.map((spec) => {
      const routePos = getRouteDotPosition(waypoints, spec);
      return {
        x: routePos.x,
        y: routePos.y,
        targetX: finalArrowX + spec.relX,
        targetY: finalArrowY + spec.relY,
        picked: false,
        pickupBlend: 0,
      };
    });

    const trailHistory: TrailSample[] = [];
    const MAX_HISTORY = 180;

    const startTime = performance.now();
    const TRAVEL_MS = 6400;
    const HOLD_MS = 550;
    const REVEAL_MS = 1250;
    const TITLE_HOLD_MS = 1100;
    const SWIPE_MS = 920;
    const TOTAL_MS = TRAVEL_MS + HOLD_MS + REVEAL_MS + TITLE_HOLD_MS + SWIPE_MS;

    let smoothedAngle = 0;
    let initializedAngle = false;
    let lastNow = startTime;
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / TRAVEL_MS);
      const t = easeInOutSine(rawT);

      const dockBlend = rawT <= 0.68 ? 0 : easeInOutSine((rawT - 0.68) / 0.32);

      const revealStart = TRAVEL_MS + HOLD_MS;
      const revealRaw = Math.max(0, Math.min(1, (elapsed - revealStart) / REVEAL_MS));
      const revealEase = easeInOutSine(revealRaw);
      const dropOffsetY = revealEase * Math.min(125, height * 0.16);
      const dropScale = 1 - revealEase * 0.12;
      const pivotX = finalArrowX - 94;
      const pivotY = finalArrowY;

      const swipeStart = revealStart + REVEAL_MS + TITLE_HOLD_MS;
      const swipeRaw = Math.max(0, Math.min(1, (elapsed - swipeStart) / SWIPE_MS));
      const swipeEase = easeInCubic(swipeRaw);
      const swipeShiftX = swipeEase * (width + 260);

      if (overlayRef.current) {
        const overlayOpacity = swipeRaw <= 0 ? 1 : Math.max(0, 1 - easeInOutSine(swipeRaw));
        overlayRef.current.style.transform = "translate3d(0, 0, 0)";
        overlayRef.current.style.opacity = overlayOpacity.toFixed(3);
        overlayRef.current.style.pointerEvents = swipeRaw > 0.6 ? "none" : "auto";
      }

      if (logoGroupRef.current) {
        const tx = pivotX * (1 - dropScale) + swipeShiftX * 0.18;
        const ty = pivotY * (1 - dropScale) + dropOffsetY;
        logoGroupRef.current.setAttribute(
          "transform",
          `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${dropScale.toFixed(3)})`
        );
      }

      if (titleRef.current) {
        const appearAlpha = revealRaw <= 0 ? 0 : Math.min(1, easeInOutSine(revealRaw));
        const fadeOutAlpha = 1 - Math.min(1, swipeRaw * 1.6);
        const titleAlpha = appearAlpha * fadeOutAlpha;
        const titleY = finalArrowY - 118 + (1 - revealEase) * 14;
        titleRef.current.setAttribute("x", String(finalArrowX - 74));
        titleRef.current.setAttribute("y", String(titleY.toFixed(1)));
        titleRef.current.style.opacity = titleAlpha.toFixed(3);
      }

      if (rawT < 1) {
        const pos = sampleCatmullRom(waypoints, t);
        const ahead = sampleCatmullRom(waypoints, Math.min(1, t + 0.03));
        const rawAngle = Math.atan2(ahead.y - pos.y, ahead.x - pos.x);

        if (!initializedAngle) {
          smoothedAngle = rawAngle;
          initializedAngle = true;
        } else {
          const straighten = t > 0.72 ? (t - 0.72) / 0.28 : 0;
          const desiredAngle = rawAngle * (1 - straighten);
          smoothedAngle = lerpAngleRad(smoothedAngle, desiredAngle, 0.12);
        }

        const angleDeg = (smoothedAngle * 180) / Math.PI;
        const fadeIn = Math.min(1, elapsed / 300);

        trailHistory.push({ x: pos.x, y: pos.y, angle: smoothedAngle });
        if (trailHistory.length > MAX_HISTORY) {
          trailHistory.shift();
        }

        if (arrowRef.current) {
          arrowRef.current.style.opacity = String(fadeIn);
          arrowRef.current.setAttribute(
            "transform",
            `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`
          );
        }

        DOT_SPECS.forEach((spec, idx) => {
          const dot = dots[idx];
          const routePos = getRouteDotPosition(waypoints, spec);
          const distToChevron = Math.hypot(pos.x - routePos.x, pos.y - routePos.y);

          if (!dot.picked && (rawT >= spec.routeT || distToChevron <= 58)) {
            dot.picked = true;
          }

          if (!dot.picked) {
            dot.x = routePos.x;
            dot.y = routePos.y;
          } else {
            dot.pickupBlend = Math.min(1, dot.pickupBlend + dt * 3.5);
            const sampleIndex = Math.max(0, trailHistory.length - 1 - spec.trailSteps);
            const sample = trailHistory[sampleIndex] ?? { x: pos.x, y: pos.y, angle: smoothedAngle };

            const dirX = Math.cos(sample.angle);
            const dirY = Math.sin(sample.angle);
            const perpX = -dirY;
            const perpY = dirX;

            const trailX = sample.x - dirX * (spec.rowBack * 0.35) + perpX * spec.rowSide;
            const trailY = sample.y - dirY * (spec.rowBack * 0.35) + perpY * spec.rowSide;

            const blend = easeInOutSine(dot.pickupBlend);
            const followedX = routePos.x + (trailX - routePos.x) * blend;
            const followedY = routePos.y + (trailY - routePos.y) * blend;

            const desiredX = followedX + (dot.targetX - followedX) * dockBlend;
            const desiredY = followedY + (dot.targetY - followedY) * dockBlend;

            const rate = 1 - Math.exp(-14 * dt);
            dot.x += (desiredX - dot.x) * rate;
            dot.y += (desiredY - dot.y) * rate;
          }

          const el = dotRefs.current[idx];
          if (el) {
            el.style.opacity = String(Math.min(1, elapsed / 360));
            el.setAttribute("cx", dot.x.toFixed(1));
            el.setAttribute("cy", dot.y.toFixed(1));
          }
        });
      } else {
        if (arrowRef.current) {
          arrowRef.current.style.opacity = "1";
          arrowRef.current.setAttribute(
            "transform",
            `translate(${finalArrowX.toFixed(1)}, ${finalArrowY.toFixed(1)}) rotate(0)`
          );
        }

        DOT_SPECS.forEach((spec, idx) => {
          const dot = dots[idx];
          dot.x = dot.targetX;
          dot.y = dot.targetY;

          const el = dotRefs.current[idx];
          if (el) {
            el.style.opacity = "1";
            el.setAttribute("cx", dot.x.toFixed(1));
            el.setAttribute("cy", dot.y.toFixed(1));
          }
        });
      }

      if (elapsed < TOTAL_MS) {
        rafId = requestAnimationFrame(frame);
      } else {
        setHidden(true);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  if (hidden) return null;

  const vw = Math.max(640, typeof window !== "undefined" ? window.innerWidth : 1280);
  const vh = Math.max(480, typeof window !== "undefined" ? window.innerHeight : 720);
  const previewWaypoints = buildSmoothWaypoints(vw, vh, vw * 0.56, vh * 0.5);

  return (
    <div
      ref={overlayRef}
      className="splash-overlay"
      onClick={() => setHidden(true)}
      role="status"
      aria-label="Загрузка приложения"
    >
      <style>{`
        .splash-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #170c11;
          cursor: pointer;
          overflow: hidden;
          isolation: isolate;
          backface-visibility: hidden;
          will-change: opacity;
        }
        .splash-svg {
          width: 100vw;
          height: 100vh;
          display: block;
          overflow: visible;
        }
      `}</style>

      <svg
        className="splash-svg"
        viewBox={`0 0 ${vw} ${vh}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <text
          ref={titleRef}
          x={vw * 0.56 - 74}
          y={vh * 0.5 - 118}
          textAnchor="middle"
          fill="#f6ecec"
          fontFamily='Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          fontSize="76"
          fontWeight="600"
          letterSpacing="-0.035em"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          AI TeamLead
        </text>

        <g ref={logoGroupRef}>
          {DOT_SPECS.map((spec, idx) => {
            const initPos = getRouteDotPosition(previewWaypoints, spec);
            return (
              <circle
                key={spec.id}
                ref={(el) => {
                  dotRefs.current[idx] = el;
                }}
                cx={initPos.x}
                cy={initPos.y}
                r="7.5"
                fill="#cfa9ba"
                style={{ opacity: 0 }}
              />
            );
          })}

          {/* Средняя ширина шеврона: плотные рукава без чрезмерной массивности */}
          <g ref={arrowRef} style={{ opacity: 0 }}>
            <path
              d="
                M -64 -66
                L -20 -66
                Q -4 -66 10 -53
                L 68 -7
                Q 76 0 68 7
                L 10 53
                Q -4 66 -20 66
                L -64 66
                L 2 12
                Q 11 0 2 -12
                Z
              "
              fill="#f7a882"
            />
            <path
              d="
                M 38 -15
                Q 40 -2 51 0
                Q 40 2 38 15
                Q 36 2 25 0
                Q 36 -2 38 -15
                Z
              "
              fill="#170c11"
            />
          </g>
        </g>
      </svg>
    </div>
  );
};