import { useId, useLayoutEffect, useRef } from 'react';

import { art } from './art';
import {
  erasing,
  guides,
  inked,
  movesOf,
  restingTip,
  script,
  shiftPath,
  stage,
  type Step,
  type Tool,
  type ToolName,
  tools,
  turnsOf,
  word,
} from './toolScript';
import { useLandingMotion } from './motion';

const seconds = (value: number) => `${value.toFixed(2)}s`;

const pictures: Record<ToolName, string> = {
  coralPencil: art.pencilCoral,
  bluePencil: art.pencilBlue,
  tangerinePencil: art.pencilTangerine,
  brush: art.fineBrush,
  paintBrush: art.paintBrush,
  eraser: art.eraser,
  sharpener: art.sharpener,
};

/** The order the tools lie in, the one on top last: the brushes are the biggest. */
const order: readonly ToolName[] = [
  'sharpener',
  'eraser',
  'bluePencil',
  'coralPencil',
  'tangerinePencil',
  'paintBrush',
  'brush',
];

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
  const turns = first && last ? turnsOf(tool, steps) : null;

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
          {turns && first && last && (
            <animateTransform
              attributeName="transform"
              type="rotate"
              values={turns.values.join(';')}
              keyTimes={turns.keyTimes.join(';')}
              calcMode="spline"
              keySplines={turns.values
                .slice(1)
                .map(() => '0.4 0 0.2 1')
                .join(';')}
              begin={seconds(first.start)}
              dur={seconds(last.end - first.start)}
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
 * guide lines, the blue pencil sketches the axes of the letters of "InkSpace" and is sharpened,
 * the fine brush goes along them and the letters show where it passes – in the type of the logo
 * and the titles, the dark coral of "Ние ще го построим." –, the flat brush lays a gold stroke
 * under the name, the tangerine pencil draws stars round it and the eraser rubs the guide lines
 * out. With less motion the finished name lies there with the tools beside it. Decoration: the logo and the title of the page say the name in words.
 */
export function Lettering() {
  const { still } = useLandingMotion();
  const id = useId();
  const erased = `${id}-erased`;
  const stageRef = useRef<SVGSVGElement>(null);
  const brushed = `${id}-brushed`;
  const finished = ['highlight', 'star'];
  const lines = Object.values(script)
    .flat()
    .filter((step) => step.kind === 'draw' && step.line !== 'rub')
    .filter((step) => !still || (step.kind === 'draw' && finished.includes(step.line)));
  const drawn = (line: string) =>
    lines.filter((step) => step.kind === 'draw' && step.line === line);
  const guideLines = drawn('guide');
  const highlightLines = drawn('highlight');
  const sketchLines = drawn('sketch');
  const inkLines = drawn('ink');
  const starLines = drawn('star');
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
          {/* Where the brush has passed: the letters show there, and all of them once it has
              gone along the last axis. */}
          <mask
            id={brushed}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={stage.width}
            height={stage.height}
          >
            {inkLines.map((step) => (
              <LetterLine key={step.start} step={step} still={still} />
            ))}
            <rect width={stage.width} height={stage.height} fill="#ffffff" opacity="0">
              {!still && (
                <set attributeName="opacity" to="1" begin={seconds(inked)} fill="freeze" />
              )}
            </rect>
          </mask>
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
          {guideLines.map((step) => (
            <LetterLine key={step.start} step={step} still={still} />
          ))}
        </g>
        {highlightLines.map((step) => (
          <LetterLine key={step.start} step={step} still={still} />
        ))}
        {sketchLines.map((step) => (
          <LetterLine key={step.start} step={step} still={still} />
        ))}
        <text
          className="lettering__word"
          x={word.x}
          y={word.baseline}
          textAnchor="middle"
          mask={still ? undefined : `url(#${brushed})`}
        >
          {word.text}
        </text>
        {starLines.map((step) => (
          <LetterLine key={step.start} step={step} still={still} filled />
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
function LetterLine({
  step,
  still,
  filled = false,
}: {
  step: Step;
  still: boolean;
  /** Filled once it is drawn round (a star). */
  filled?: boolean;
}) {
  if (step.kind !== 'draw') return null;
  return (
    <path
      className={`lettering__line lettering__line--${step.line}`}
      d={step.path}
      pathLength={1}
      fillOpacity={filled && !still ? 0 : undefined}
      strokeDasharray={still ? undefined : '1 2'}
      strokeDashoffset={still ? undefined : unseen}
    >
      {filled && !still && (
        <animate
          attributeName="fill-opacity"
          from="0"
          to="1"
          begin={seconds(step.end)}
          dur="0.2s"
          fill="freeze"
        />
      )}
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
