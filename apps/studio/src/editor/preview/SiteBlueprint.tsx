import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { layerNames, layerSvg, planLandscape } from '../../art/landscape/landscape';
import { lessMotion } from '../../art/snail/motion';
import { Snail } from '../../art/snail/Snail';
import { useAssistantStore } from '../assistant/assistantStore';
import type { SiteConcept } from '../assistant/siteParts';
import { useSketchTime } from '../assistant/sketchTime';
import { blueprintOf, partMs, sheetWidth, sketchMs, startOf, writtenParts } from './blueprint';

const asPicture = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/**
 * While the snail writes a site, its plan over the preview: a sheet of paper in the colours of
 * the site, on which the snail pencils every part, paints the land of the opening and letters
 * the name of the world; a part whose words are written is hatched. Decoration for the eyes: the
 * chat says in words where the snail is. With less motion the finished plan is simply shown.
 */
export function SiteBlueprint() {
  const concept = useAssistantStore((state) => state.siteConcept);
  const progress = useAssistantStore((state) => state.siteProgress);
  if (!concept) return null;
  return (
    <>
      <Sheet key={concept.world.name} concept={concept} phase={progress?.phase ?? 'build'} />
      <SkipSketch />
    </>
  );
}

/** Shows the site at once, when it is ready before the sketch is. */
function SkipSketch() {
  const { t } = useTranslation();
  const atOnce = useAssistantStore((state) => state.buildsAtOnce);
  const until = useSketchTime((state) => state.until);
  if (!atOnce || until === null) return null;
  return (
    <button
      type="button"
      className="button button--small site-blueprint__skip"
      onClick={() => useSketchTime.getState().skip()}
    >
      {t('editor.assistant.show.skipSketch')}
    </button>
  );
}

function Sheet({ concept, phase }: { concept: SiteConcept; phase: string }) {
  const { t } = useTranslation();
  const plan = useMemo(() => blueprintOf(concept), [concept]);
  const [still] = useState(lessMotion);
  const colours = concept.tokens.colors;
  const land = useMemo(() => {
    if (
      !colours?.primary ||
      !colours.secondary ||
      !colours.background ||
      !colours.text ||
      !colours.accent
    )
      return null;
    const painted = planLandscape({
      ...concept.landscape,
      palette: {
        primary: colours.primary,
        secondary: colours.secondary,
        background: colours.background,
        text: colours.text,
        accent: colours.accent,
      },
      seed: concept.world.name,
    });
    return layerNames.map((name) => ({
      name,
      ...painted[name],
      src: asPicture(layerSvg(painted[name])),
    }));
  }, [concept, colours]);

  // The words are written while the plan is looked at: hatched part by part.
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (phase !== 'words') return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);
  const written = writtenParts(plan.parts.length, phase, seconds);

  // A site that is ready sooner waits for the pencil (not with less motion).
  useEffect(() => {
    if (!still) useSketchTime.getState().begin(sketchMs(plan.parts.length));
    return () => useSketchTime.getState().skip();
  }, [plan, still]);

  // The snail goes with its pencil: along the outline of the part being drawn, then it waits by
  // the part being written.
  const sheetRef = useRef<SVGSVGElement>(null);
  const [pen, setPen] = useState<{ x: number; y: number; left: boolean; drawing: boolean }>({
    x: sheetWidth / 2,
    y: 30,
    left: false,
    drawing: false,
  });
  useEffect(() => {
    if (still) return;
    const svg = sheetRef.current;
    if (!svg) return;
    const outlines = [...svg.querySelectorAll<SVGPathElement>('[data-outline]')];
    const began = performance.now();
    let frame = 0;
    let last = { x: 0, y: 0 };
    const move = (now: number) => {
      const time = now - began;
      const index = Math.min(outlines.length - 1, Math.floor((time - startOf(0)) / partMs));
      const path = outlines[Math.max(0, index)];
      if (path && typeof path.getTotalLength === 'function') {
        const along = Math.min(
          1,
          Math.max(0, (time - startOf(Math.max(0, index))) / (partMs * 0.75)),
        );
        const point = path.getPointAtLength(path.getTotalLength() * along);
        const left = Math.abs(point.x - last.x) > 0.5 ? point.x < last.x : undefined;
        setPen((old) => ({
          x: point.x,
          y: point.y,
          left: left ?? old.left,
          drawing: true,
        }));
        last = point;
      }
      if (time < startOf(outlines.length)) frame = requestAnimationFrame(move);
      else setPen((old) => ({ ...old, drawing: false }));
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [plan, still]);
  const waiting = plan.parts[Math.min(written, plan.parts.length - 1)];
  const snail =
    pen.drawing || still || !waiting
      ? pen
      : { x: waiting.x + waiting.width - 30, y: waiting.y + waiting.height / 2, left: true };

  return (
    <div
      aria-hidden="true"
      className="site-blueprint"
      data-still={still}
      style={
        {
          '--sheet-paper': colours?.background,
          '--sheet-ink': colours?.text,
          '--sheet-primary': colours?.primary,
          '--sheet-accent': colours?.accent,
        } as CSSProperties
      }
    >
      <div
        className="site-blueprint__sheet"
        style={{ aspectRatio: `${sheetWidth} / ${plan.height}` }}
      >
        <svg
          ref={sheetRef}
          viewBox={`0 0 ${sheetWidth} ${plan.height}`}
          className="site-blueprint__plan"
        >
          <defs>
            <pattern
              id="blueprint-hatch"
              width="9"
              height="9"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(38)"
            >
              <line x1="0" y1="0" x2="0" y2="9" className="site-blueprint__hatch" />
            </pattern>
          </defs>
          {plan.parts.map((part, index) => (
            <g key={part.key} style={{ '--part-start': `${startOf(index)}ms` } as CSSProperties}>
              {part.pattern === 'hero' && land && (
                <svg
                  x={part.x + 6}
                  y={part.y + 6}
                  width={part.width - 12}
                  height={part.height - 12}
                  viewBox="0 0 1920 880"
                  preserveAspectRatio="xMidYMax slice"
                >
                  {land.map((layer, at) => (
                    <image
                      key={layer.name}
                      href={layer.src}
                      className="site-blueprint__land"
                      style={{ '--land-delay': `${900 + at * 520}ms` } as CSSProperties}
                      x={0}
                      y={880 - layer.height}
                      width={layer.width}
                      height={layer.height}
                    />
                  ))}
                </svg>
              )}
              <rect
                className="site-blueprint__written"
                data-written={index < written}
                x={part.x}
                y={part.y}
                width={part.width}
                height={part.height}
              />
              {part.lines.map((d, at) => (
                <path
                  key={at}
                  d={d}
                  pathLength={1}
                  className="site-blueprint__line"
                  data-outline={at === 0 ? '' : undefined}
                  style={
                    {
                      '--line-delay': at ? `${partMs * 0.55 + at * 60}ms` : '0ms',
                      '--line-ms': at ? '420ms' : `${partMs * 0.75}ms`,
                    } as CSSProperties
                  }
                />
              ))}
              {part.pattern !== 'hero' && (
                <text x={part.x + 24} y={part.y + 34} className="site-blueprint__label">
                  {t(`editor.assistant.site.patterns.${part.pattern}`)}
                </text>
              )}
            </g>
          ))}
          {plan.parts[0]?.pattern === 'hero' && (
            <text
              x={sheetWidth / 2}
              y={plan.parts[0].y + plan.parts[0].height * 0.34}
              className="site-blueprint__world"
            >
              {concept.world.name}
            </text>
          )}
        </svg>
        <div
          className="site-blueprint__snail"
          data-left={snail.left}
          data-waiting={!pen.drawing}
          style={{
            left: `${(snail.x / sheetWidth) * 100}%`,
            top: `${(snail.y / plan.height) * 100}%`,
          }}
        >
          <Snail play={[pen.drawing ? 'crawl' : 'think']} />
        </div>
      </div>
    </div>
  );
}
