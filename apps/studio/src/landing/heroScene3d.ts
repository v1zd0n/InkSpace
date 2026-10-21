import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The 3D scene behind the start page's title: a sheet of paper with a sketch, and the blocks of
 * a site rising from it – a menu bar, a picture, lines of text, a button – floating and turning
 * a little towards the pointer. Decoration only: the title and its text say the same in words.
 */

const brand = { red: '#ff5a5a', orange: '#ff8b5a', amber: '#ffa95a', gold: '#ffd45a' };

/** How a block lies on the sketch and where it floats in the finished site. */
interface Piece {
  mesh: Mesh;
  flat: Vector3;
  float: Vector3;
  /** Its own rhythm, so the blocks do not move in step. */
  phase: number;
}

/** The sketch on the paper: what each block was drawn as, in warm ink. */
function sketchTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#fffdfb';
    context.fillRect(0, 0, 1024, 1024);
    context.fillStyle = '#efe6df';
    for (let y = 24; y < 1024; y += 32) {
      for (let x = 24; x < 1024; x += 32) context.fillRect(x, y, 3, 3);
    }
    context.strokeStyle = '#c0362c';
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const line = (points: [number, number][]) => {
      context.beginPath();
      points.forEach(([x, y], index) =>
        index === 0 ? context.moveTo(x, y) : context.lineTo(x + Math.sin(x) * 2, y),
      );
      context.stroke();
    };
    // Menu, title, a picture with an X, text as zigzags, a button.
    for (const y of [86, 106, 126])
      line([
        [850, y],
        [930, y],
      ]);
    line([
      [96, 104],
      [520, 100],
    ]);
    line([
      [96, 190],
      [700, 186],
      [704, 560],
      [94, 566],
      [96, 190],
    ]);
    line([
      [120, 214],
      [680, 540],
    ]);
    line([
      [680, 212],
      [118, 544],
    ]);
    for (const y of [650, 720]) {
      const teeth: [number, number][] = [];
      for (let x = 96; x <= 860; x += 40) teeth.push([x, y + (teeth.length % 2 ? -18 : 0)]);
      line(teeth);
    }
    line([
      [96, 820],
      [400, 818],
      [402, 916],
      [94, 918],
      [96, 820],
    ]);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A picture for the image block: a warm sky and hills, like the sites the studio makes. */
function photoTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  if (context) {
    const sky = context.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#ffe7dc');
    sky.addColorStop(1, '#ffb199');
    context.fillStyle = sky;
    context.fillRect(0, 0, 512, 320);
    context.fillStyle = brand.gold;
    context.beginPath();
    context.arc(390, 96, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = brand.orange;
    context.beginPath();
    context.moveTo(0, 250);
    context.bezierCurveTo(120, 170, 220, 210, 320, 236);
    context.bezierCurveTo(400, 256, 460, 200, 512, 214);
    context.lineTo(512, 320);
    context.lineTo(0, 320);
    context.fill();
    context.fillStyle = '#c0362c';
    context.beginPath();
    context.moveTo(0, 290);
    context.bezierCurveTo(160, 240, 300, 300, 512, 270);
    context.lineTo(512, 320);
    context.lineTo(0, 320);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const glossy = (color: string, opacity = 1) =>
  new MeshPhysicalMaterial({
    color: new Color(color),
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    transparent: opacity < 1,
    opacity,
  });

/** Where the finished blocks float, from where they were drawn on the paper. */
function pieces(): Piece[] {
  const made: Piece[] = [];
  const add = (mesh: Mesh, flat: [number, number, number], float: [number, number, number]) => {
    made.push({
      mesh,
      flat: new Vector3(...flat),
      float: new Vector3(...float),
      phase: made.length * 1.37,
    });
  };
  // The site's card, behind everything.
  add(
    new Mesh(new RoundedBoxGeometry(3.6, 2.6, 0.08, 6, 0.12), glossy('#fffdfb', 0.94)),
    [0, -0.5, -0.02],
    [0.25, 0.1, 0.35],
  );
  // Menu bar with three dots.
  add(
    new Mesh(new RoundedBoxGeometry(3.2, 0.26, 0.12, 4, 0.08), glossy(brand.red)),
    [0, 0.42, 0.02],
    [0.25, 1.32, 0.95],
  );
  // The picture.
  const photo = new MeshStandardMaterial({ map: photoTexture(), roughness: 0.4 });
  add(
    new Mesh(new RoundedBoxGeometry(1.7, 1.06, 0.1, 4, 0.07), [
      glossy('#ffd0bc'),
      glossy('#ffd0bc'),
      glossy('#ffd0bc'),
      glossy('#ffd0bc'),
      photo,
      glossy('#ffd0bc'),
    ]),
    [-0.62, -0.32, 0.03],
    [-0.72, 0.3, 1.45],
  );
  // Three lines of text.
  [0, 1, 2].forEach((row) =>
    add(
      new Mesh(new RoundedBoxGeometry(1.25 - row * 0.2, 0.09, 0.07, 3, 0.035), glossy('#3d322c')),
      [0.98, -0.02 - row * 0.2, 0.03],
      [1.12 - row * 0.1, 0.55 - row * 0.24, 1.1 + row * 0.12],
    ),
  );
  // The button.
  add(
    new Mesh(new RoundedBoxGeometry(0.9, 0.3, 0.16, 6, 0.14), glossy(brand.gold)),
    [0.78, -0.95, 0.04],
    [0.95, -0.55, 1.9],
  );
  // A round avatar.
  add(
    new Mesh(new SphereGeometry(0.17, 40, 24), glossy(brand.orange)),
    [-1.35, -1.15, 0.05],
    [-1.35, -0.8, 1.6],
  );
  return made;
}

/** Small shapes around the scene, slowly turning. */
function accents(): Mesh[] {
  return [
    new Mesh(new IcosahedronGeometry(0.22, 0), glossy(brand.amber, 0.9)),
    new Mesh(new TorusGeometry(0.2, 0.06, 18, 48), glossy(brand.red, 0.92)),
    new Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 4, 0.06), glossy(brand.gold, 0.88)),
  ].map((mesh, index) => {
    mesh.position.set([0.9, 3.9, 3.3][index]!, [1.9, 1.0, -1.75][index]!, [-0.6, 0.2, 0.6][index]!);
    return mesh;
  });
}

/** Specks of warm light drifting around the scene. */
function dust(count = 260): Points {
  const positions: number[] = [];
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 0; index < count; index++) {
    positions.push((random() - 0.5) * 9, (random() - 0.5) * 5.5, (random() - 0.5) * 4 - 0.5);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new Points(
    geometry,
    new PointsMaterial({ color: brand.gold, size: 0.025, transparent: true, opacity: 0.75 }),
  );
}

/** Eases from 0 to 1 and stays there: slow at both ends. */
export function easeInOut(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2;
}

export interface HeroScene {
  /** Starts or stops the motion; a stopped scene shows the finished site, still. */
  setStill(still: boolean): void;
  /** Where the pointer is over the scene, from -1 to 1 on each axis. */
  point(x: number, y: number): void;
  resize(): void;
  dispose(): void;
}

/** Builds the scene into `canvas`; null where the browser has no WebGL. */
export function createHeroScene(canvas: HTMLCanvasElement): HeroScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const environment = new PMREMGenerator(renderer);
  scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0.2, 9);

  scene.add(new AmbientLight('#fff4ee', 0.6));
  const key = new DirectionalLight('#fff0e0', 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rimRed = new PointLight(brand.red, 18, 12);
  rimRed.position.set(-4, 1.5, 2);
  scene.add(rimRed);
  const rimGold = new PointLight(brand.gold, 14, 12);
  rimGold.position.set(4, -1.5, 3);
  scene.add(rimGold);

  // The paper lies tilted under the site; the site rises from it.
  const stage = new Group();
  stage.rotation.set(-0.35, -0.42, 0.04);
  stage.position.set(2.15, -0.15, 0);
  stage.scale.setScalar(0.78);
  scene.add(stage);

  const sketch = sketchTexture();
  const paper = new Mesh(
    new PlaneGeometry(4.4, 4.4),
    new MeshStandardMaterial({
      map: sketch,
      emissiveMap: sketch,
      emissive: new Color('#ffffff'),
      emissiveIntensity: 0.55,
      roughness: 0.85,
    }),
  );
  paper.position.set(0, -0.3, -0.12);
  stage.add(paper);

  const site = pieces();
  for (const piece of site) stage.add(piece.mesh);
  const shapes = accents();
  for (const shape of shapes) scene.add(shape);
  const specks = dust();
  scene.add(specks);

  const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
  let still = false;
  let frame = 0;
  let started = performance.now();

  const place = (time: number) => {
    const rise = still ? 1 : easeInOut((time - started - 300) / 2600);
    const seconds = time / 1000;
    for (const piece of site) {
      piece.mesh.position.lerpVectors(piece.flat, piece.float, rise);
      const bob = still ? 0 : Math.sin(seconds * 0.9 + piece.phase) * 0.05 * rise;
      piece.mesh.position.y += bob;
      piece.mesh.rotation.x = still ? 0 : Math.sin(seconds * 0.6 + piece.phase) * 0.04 * rise;
    }
    shapes.forEach((shape, index) => {
      shape.rotation.x = still ? 0.4 : seconds * (0.25 + index * 0.08);
      shape.rotation.y = still ? 0.6 : seconds * (0.32 + index * 0.05);
      if (!still) shape.position.y += Math.sin(seconds + index) * 0.0012;
    });
    specks.rotation.y = still ? 0 : seconds * 0.015;
    pointer.smoothX += (pointer.x - pointer.smoothX) * 0.05;
    pointer.smoothY += (pointer.y - pointer.smoothY) * 0.05;
    stage.rotation.y = -0.42 + pointer.smoothX * 0.18;
    stage.rotation.x = -0.35 + rise * 0.22 - pointer.smoothY * 0.1;
    renderer.render(scene, camera);
  };

  const loop = (time: number) => {
    place(time);
    frame = still ? 0 : requestAnimationFrame(loop);
  };

  const resize = () => {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // On narrow screens the scene moves back so the whole site stays in view.
    camera.position.z = width / height < 1 ? 13 : 9;
    camera.updateProjectionMatrix();
    if (still) place(performance.now());
  };
  resize();
  frame = requestAnimationFrame(loop);

  return {
    setStill(next) {
      if (next === still) return;
      still = next;
      cancelAnimationFrame(frame);
      if (still) place(performance.now());
      else {
        started = performance.now() - 3000;
        frame = requestAnimationFrame(loop);
      }
    },
    point(x, y) {
      pointer.x = x;
      pointer.y = y;
      if (still) place(performance.now());
    },
    resize,
    dispose() {
      cancelAnimationFrame(frame);
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials as Material[]) {
            const textured = material as Material & { map?: { dispose(): void } | null };
            textured.map?.dispose();
            material.dispose();
          }
        }
      });
      environment.dispose();
      renderer.dispose();
    },
  };
}
