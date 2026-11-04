import { useId, useLayoutEffect, useRef } from 'react';

import { art } from './art';
import {
  erasing,
  guides,
  movesOf,
  restingTip,
  script,
  shiftPath,
  stage,
  type Step,
  type Tool,
  type ToolName,
  tools,
} from './toolScript';
import { useLandingMotion } from './motion';

const seconds = (value: number) => `${value.toFixed(2)}s`;

const pictures: Record<ToolName, string> = {
  coralPencil: art.pencilCoral,
  bluePencil: art.pencilBlue,
  brush: art.fineBrush,
  eraser: art.eraser,
  sharpener: art.sharpener,
};

/** The order the tools lie in, the one on top last; the brush is the biggest. */
const order: readonly ToolName[] = ['sharpener', 'eraser', 'bluePencil', 'coralPencil', 'brush'];

/**
 * A tool on the desk, drawn so its tip is where it lies (`restingTip`). While the page moves it
 * follows its steps: through the air to where it works, turning to be held, along the lines it
 * draws (the same paths as the lines, so its tip is always at their end), and back again.
 */
function DeskTool({
  name,
  tool,
  steps,
  still,
}: {
  name: ToolName;
  tool: Tool;
  steps: readonly Step[];
  still: boolean;
}) {
  const tip = restingTip(tool);
  const scale = tool.width / tool.picture.width;
  const moves = still ? [] : movesOf(tool, steps);
  const first = moves[0];
  const last = moves.at(-1);
  const turn = (() => {
    if (!first || !last) return null;
    const total = last.end - first.start;
    const share = (time: number) => ((time - first.start) / total).toFixed(3);
    return {
      begin: seconds(first.start),
      dur: seconds(total),
      keyTimes: `0;${share(first.end)};${share(last.start)};1`,
    };
  })();

  return (
    <g className={`tool tool--${name}`} transform={`translate(${tip.x} ${tip.y})`}>
      <g>
        {moves.map((move) =>
          move.travel ? (
            <animateMotion
              key={move.start}
              path={shiftPath(move.path, -tip.x, -tip.y)}
              begin={seconds(move.start)}
              dur={seconds(move.end - move.start)}
              calcMode="spline"
              keyPoints="0;1"
              keyTimes="0;1"
              keySplines="0.45 0 0.25 1"
              fill="freeze"
            />
          ) : (
            <animateMotion
              key={move.start}
              path={shiftPath(move.path, -tip.x, -tip.y)}
              begin={seconds(move.start)}
              dur={seconds(move.end - move.start)}
              calcMode="paced"
              fill="freeze"
            />
          ),
        )}
        <g transform={`rotate(${tool.rest.angle})`}>
          {turn && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              values={`${tool.rest.angle};${tool.working};${tool.working};${tool.rest.angle}`}
              keyTimes={turn.keyTimes}
              calcMode="spline"
              keySplines="0.4 0 0.2 1;0 0 1 1;0.4 0 0.2 1"
              begin={turn.begin}
              dur={turn.dur}
              fill="freeze"
            />
          )}
          <image
            href={pictures[name]}
            x={-tool.picture.tip.x * scale}
            y={-tool.picture.tip.y * scale}
            width={tool.width}
            height={tool.picture.height * scale}
          />
        </g>
      </g>
    </g>
  );
}

/**
 * The start of the start page: the tools on the desk letter the name of the studio and go back to
 * their places (`toolScript.ts`). The lamp turns to the name (`Hero`), the coral pencil rules the
 * guide lines, the blue pencil sketches "Sketchy" in one hand, the fine brush inks it in coral,
 * and the eraser rubs the guide lines out. With less motion the inked name lies there with the
 * tools beside it. Decoration: the logo and the title of the page say the name in words.
 */
export function Lettering() {
  const { still } = useLandingMotion();
  const id = useId();
  const erased = `${id}-erased`;
  const stageRef = useRef<SVGSVGElement>(null);
  const lines = Object.values(script)
    .flat()
    .filter((step) => step.kind === 'draw' && step.line !== 'rub')
    .filter((step) => !still || (step.kind === 'draw' && step.line === 'ink'));
  const wipe = { from: guides.from - 24, to: guides.to + 24 };

  // The scene starts when the page shows, also when it is come back to from another page.
  useLayoutEffect(() => {
    const svg = stageRef.current;
    if (svg && typeof svg.setCurrentTime === 'function') svg.setCurrentTime(0);
  }, []);

  return (
    <div className="lettering" aria-hidden="true">
      <svg
        ref={stageRef}
        className="lettering__stage"
        viewBox={`0 0 ${stage.width} ${stage.height}`}
        focusable="false"
      >
        <defs>
          {/* What the eraser has not reached yet: a sheet that slides off to the right with it. */}
          <mask
            id={erased}
            maskUnits="userSpaceOnUse"
            x="-100"
            y="0"
            width={stage.width + 200}
            height={stage.height}
          >
            <rect
              x={wipe.from}
              y="0"
              width={stage.width + 100}
              height={stage.height}
              fill="#ffffff"
            >
              {!still && (
                <animate
                  attributeName="x"
                  from={wipe.from}
                  to={wipe.to}
                  begin={seconds(erasing.start)}
                  dur={seconds(erasing.end - erasing.start)}
                  fill="freeze"
                />
              )}
            </rect>
          </mask>
        </defs>

        <g mask={`url(#${erased})`}>
          {lines
            .filter((step) => step.kind === 'draw' && step.line === 'guide')
            .map((step) => (
              <LetterLine key={step.start} step={step} still={still} />
            ))}
        </g>
        {lines
          .filter((step) => step.kind === 'draw' && step.line === 'sketch')
          .map((step) => (
            <LetterLine key={step.start} step={step} still={still} />
          ))}
        {/* The ink in a graphite line: every edge under all the coral, so where the strokes
            cross they run into each other. */}
        {lines
          .filter((step) => step.kind === 'draw' && step.line === 'ink')
          .map((step) => (
            <LetterLine key={step.start} step={step} still={still} edge />
          ))}
        {lines
          .filter((step) => step.kind === 'draw' && step.line === 'ink')
          .map((step) => (
            <LetterLine key={step.start} step={step} still={still} />
          ))}

        {order.map((name) => (
          <DeskTool
            key={name}
            name={name}
            tool={tools[name]}
            steps={name === 'sharpener' ? [] : script[name]}
            still={still}
          />
        ))}
      </svg>
    </div>
  );
}

/**
 * Where a line waits before it is drawn: its dash a little before its start, so not even the
 * round end of it shows.
 */
const unseen = 1.01;

/**
 * A line a tool draws, drawn as fast as the tool moves along it (on the same clock as the tool:
 * the animations of the picture).
 */
function LetterLine({ step, still, edge = false }: { step: Step; still: boolean; edge?: boolean }) {
  if (step.kind !== 'draw') return null;
  return (
    <path
      className={`lettering__line lettering__line--${edge ? 'edge' : step.line}`}
      d={step.path}
      pathLength={1}
      strokeDasharray={still ? undefined : '1 2'}
      strokeDashoffset={still ? undefined : unseen}
    >
      {!still && (
        <animate
          attributeName="stroke-dashoffset"
          from={unseen}
          to="0"
          begin={seconds(step.start)}
          dur={seconds(step.end - step.start)}
          fill="freeze"
        />
      )}
    </path>
  );
}
