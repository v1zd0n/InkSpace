/**
 * A crumpled paper ball falling, bouncing and rolling on the page, in px and seconds: gravity
 * pulls it down, the floor (the top of the footer) and the sides throw it back a little, and it
 * rolls to a stop. Pure functions, one step at a time, so the page can draw every frame.
 */
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How far it has turned, in degrees, as it rolls. */
  angle: number;
}

export interface Room {
  left: number;
  right: number;
  floor: number;
}

export const gravity = 2600;
/** How fast paper can fall: the air holds it back (px/s). */
export const terminalSpeed = 3600;
/** How much of its speed a ball keeps when it hits the floor or a side. */
export const bounce = 0.32;
/** The fastest it can be thrown, so it never leaves the page in one flick. */
export const maxThrow = 2600;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The ball after `dt` seconds in a room, for a ball `size` px wide. */
export function stepBall(ball: Ball, dt: number, room: Room, size: number): Ball {
  let { x, y, vx, vy } = ball;
  vy = Math.min(vy + gravity * dt, terminalSpeed);
  vx *= Math.pow(0.6, dt);
  x += vx * dt;
  y += vy * dt;

  const right = room.right - size;
  if (x < room.left) {
    x = room.left;
    vx = Math.abs(vx) * bounce;
  } else if (x > right) {
    x = right;
    vx = -Math.abs(vx) * bounce;
  }

  const floor = room.floor - size;
  if (y >= floor) {
    y = floor;
    vy = Math.abs(vy) < 120 ? 0 : -Math.abs(vy) * bounce;
    // Rolling on the floor slows it down quickly.
    vx *= Math.pow(0.08, dt);
    if (Math.abs(vx) < 4) vx = 0;
  }

  const angle = ball.angle + ((vx * dt) / (size / 2)) * (180 / Math.PI);
  return { x, y, vx, vy, angle };
}

/** The ball after `seconds`, in small steps so a slow frame never lets it pass through the floor. */
export function advance(ball: Ball, seconds: number, room: Room, size: number): Ball {
  let next = ball;
  let left = Math.min(seconds, 0.1);
  while (left > 0) {
    const dt = Math.min(left, 1 / 120);
    next = stepBall(next, dt, room, size);
    left -= dt;
  }
  return next;
}

/** Whether the ball lies still on the floor. */
export function atRest(ball: Ball, room: Room, size: number): boolean {
  return ball.vx === 0 && ball.vy === 0 && ball.y >= room.floor - size - 0.5;
}

/** The speed a ball is thrown with when let go, from how the pointer last moved. */
export function throwSpeed(dx: number, dy: number, seconds: number): { vx: number; vy: number } {
  if (seconds <= 0) return { vx: 0, vy: 0 };
  return {
    vx: clamp(dx / seconds, -maxThrow, maxThrow),
    vy: clamp(dy / seconds, -maxThrow, maxThrow),
  };
}
