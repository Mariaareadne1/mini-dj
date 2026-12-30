import * as T from 'three';
import type { Side } from '../audio/mixer.ts';
import { DOT, lightness, oneWheel, type Inside, type Look, type ShapeId } from './catalog.ts';
import type { Lcd } from './lcd.ts';
import { finish, plain } from './materials.ts';

/** One solid piece of a deck. The packed model says what it is and how it moves. */
export type Part = {
  name: string;
  role: string;
  at: [number, number, number];
  turn: number;
  tilt?: number;
  /** Which wheel it spins with. */
  spin?: 'a' | 'b';
  knob?: number;
  /** Travel, then 1 if it runs front to back, then its middle. */
  slide?: [number, number, number, number];
  /** Where a two-way switch sits for each song. */
  sw?: [number, number];
  collar?: number;
  /** 1 for something you press, or the name of the key it is printed on. */
  press?: number | string;
  tap?: string;
  size?: [number, number];
  mesh: T.Mesh;
  home: T.Vector3;
  lit?: T.Material | null;
};
type Packed = Omit<Part, 'mesh' | 'home'> & { p: [number, number]; n: [number, number]; i: [number, number]; w: number; uv?: number[] };
export type Model = { id: ShapeId; top: number; size: [number, number]; tall?: number; parts: Part[]; group: T.Group; by: Map<string, Part> };

const INSIDE = new Set(['pcb', 'chip', 'solder', 'partA', 'partB', 'gold', 'led', 'boss', 'battery', 'batband']);
const NO_SHADOW = new Set(['ink', 'lcd', 'glowA', 'glowB']);
/** What a clear case shows when its look didn't come with colors for the inside. */
const PLAIN_INSIDE: Inside = {
  pcb: '#f4f5f6', chip: '#3a3d42', partA: '#d5d8da', partB: '#5fd0ca', gold: '#b9bec4', solder: '#d5d8da', battery: '#e9ebed', batband: '#5fd0ca', shiny: ['battery'],
};
const CORNERS: Partial<Record<ShapeId, number>> = { round: 55, pebble: 35, thumbs: 25, wheel: 16 };

const STUDIO = /* glsl */ `varying vec3 v;uniform float dark;
void main(){vec3 d=normalize(v);
  float top=smoothstep(.62,.98,dot(d,vec3(-.22,.60,.77))),left=smoothstep(.60,.95,dot(d,vec3(-.80,-.25,.54))),right=smoothstep(.80,.98,dot(d,vec3(.86,.20,.46)));
  float strip=smoothstep(.05,.0,abs(d.x*.5+d.z*.35-.42))*smoothstep(-.2,.3,d.z);
  float table=smoothstep(.12,-.35,d.z);
  gl_FragColor=vec4(vec3(.15+.5*table+2.1*top+1.2*left+.8*right+.7*strip)*mix(1.,.5,dark),1.);}`;

/** The table: a flat color with a soft shadow where the deck touches it. */
const TABLE = /* glsl */ `varying vec2 at;uniform vec3 color,glowA,glowB;uniform vec2 half_;uniform float round_;
float box(vec2 p){vec2 q=abs(p)-half_+round_;return length(max(q,0.))+min(max(q.x,q.y),0.)-round_;}
void main(){float d=box(at),e=box(at-vec2(7.,-6.));
  float k=.55*exp(-max(d,0.)/3.)+.20*exp(-max(e,0.)/16.);
  vec3 c=color*(1.-min(k,.8));
  c+=mix(glowA,glowB,smoothstep(-40.,40.,at.x))*exp(-max(d,0.)/22.)*.22;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export class Stage {
  model: Model | null = null;
  busyUntil = 0;
  look!: Look;
  /** Space in CSS pixels to keep clear above and below the deck. */
  margin: [number, number] = [0, 0];
  readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(20, 1, 20, 4000);
  private root = new T.Group();
  private studios: T.Texture[];
  private lamp = new T.DirectionalLight('#fff6ec', 0.9);
  private table: T.ShaderMaterial;
  private floor = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#0c0d0e' }));
  private screen: T.MeshBasicMaterial;
  private made = new Map<string, T.Material>();
  private models = new Map<ShapeId, Promise<Model>>();
  private lamplit: T.MeshPhysicalMaterial | null = null;
  private ray = new T.Raycaster();
  private aim = new T.Vector3();
  private yaw = 0.16;
  private lean = 0.78;
  private distance = 500;
  private width = 0;
  private height = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private lcd: Lcd,
  ) {
    const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = T.NeutralToneMapping;
    r.shadowMap.enabled = true;
    this.scene.add(this.root);
    this.camera.up.set(0, 0, 1);

    this.studios = [0, 1].map((dark) => {
      const room = new T.Scene();
      const vertexShader = 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
      room.add(new T.Mesh(new T.SphereGeometry(10, 48, 32), new T.ShaderMaterial({ side: T.BackSide, uniforms: { dark: { value: dark } }, vertexShader, fragmentShader: STUDIO })));
      const maker = new T.PMREMGenerator(r);
      const { texture } = maker.fromScene(room, 0, 0.1, 100);
      maker.dispose();
      return texture;
    });

    const lamp = this.lamp;
    lamp.position.set(-150, 100, 330);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 5;
    lamp.shadow.normalBias = 0.15;
    lamp.shadow.bias = -0.0006;
    Object.assign(lamp.shadow.camera, { left: -110, right: 110, top: 110, bottom: -90, near: 150, far: 560 });
    this.scene.add(lamp, lamp.target);

    this.table = new T.ShaderMaterial({
      uniforms: {
        color: { value: new T.Color() },
        half_: { value: new T.Vector2(80, 40) },
        round_: { value: 8 },
        glowA: { value: new T.Color(0) },
        glowB: { value: new T.Color(0) },
      },
      vertexShader: 'varying vec2 at;void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: TABLE,
    });
    const table = new T.Mesh(new T.PlaneGeometry(9000, 9000), this.table);
    table.position.z = -0.4;
    this.floor.position.z = 4;
    this.root.add(table, this.floor);
    this.screen = new T.MeshBasicMaterial({ map: lcd.texture, toneMapped: false });
  }

  /** Keeps drawing for a moment. Nothing is drawn while the deck sits still. */
  wake(ms = 250) {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + ms);
  }

  load(id: ShapeId) {
    let model = this.models.get(id);
    if (!model) {
      model = this.fetchModel(id);
      this.models.set(id, model);
      model.catch(() => this.models.delete(id));
    }
    return model;
  }

  private async fetchModel(id: ShapeId): Promise<Model> {
    const answer = await fetch(`./${id}.json`);
    if (!answer.ok) throw new Error(`${id} did not load`);
    const { blob, parts: packed, ...rest } = (await answer.json()) as { blob: string; parts: Packed[]; id: ShapeId; top: number; size: [number, number]; tall?: number };
    const zipped = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0));
    const data = await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const group = new T.Group();
    const parts = packed.map(({ p, n, i, w, uv, ...part }): Part => {
      const g = new T.BufferGeometry();
      // Positions are packed as 200ths of a millimeter.
      g.setAttribute('position', new T.BufferAttribute(Float32Array.from(new Int16Array(data, ...p), (v) => v / 200), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Int8Array(data, ...n), 3, true));
      g.setIndex(new T.BufferAttribute(w ? new Uint32Array(data, ...i) : new Uint16Array(data, ...i), 1));
      if (uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
      const mesh = new T.Mesh(g);
      mesh.position.set(...part.at);
      mesh.rotation.set(T.MathUtils.degToRad(part.tilt ?? 0), 0, T.MathUtils.degToRad(part.turn));
      const made: Part = { ...part, mesh, home: mesh.position.clone() };
      mesh.userData.part = made;
      group.add(mesh);
      return made;
    });
    return { ...rest, parts, group, by: new Map(parts.map((p) => [p.name, p])) };
  }

  show(model: Model) {
    if (this.model) this.root.remove(this.model.group);
    this.model = model;
    this.root.add(model.group);
    this.table.uniforms.half_.value.set(model.size[0] / 2, model.size[1] / 2);
    this.table.uniforms.round_.value = CORNERS[model.id] ?? 9;
    this.lcd.fit(model.parts.find((p) => p.role === 'lcd')!.size!);
    this.frame();
  }

  paint(look: Look) {
    const model = this.model!;
    this.look = look;
    for (const p of model.parts) p.lit = null;
    for (const m of this.made.values()) if (m !== this.screen) m.dispose();
    this.lamplit?.dispose();
    this.lamplit = null;
    this.made.clear();

    const clear = look.case[1] === 'clear' || look.case[1] === 'milk';
    const shared = oneWheel(model.id);
    for (const p of model.parts) {
      const { role, mesh } = p;
      const hidden =
        (INSIDE.has(role) && !clear) || (role.startsWith('glow') && !look.glow && !shared) || (role === 'base' && !clear) || (role === 'dots' && !look.dots);
      mesh.visible = !hidden;
      let m = this.made.get(role);
      if (!m) this.made.set(role, (m = this.materialFor(role, look)));
      mesh.material = m;
      const see = m instanceof T.MeshPhysicalMaterial && m.transmission > 0;
      mesh.castShadow = !see && !NO_SHADOW.has(role);
      mesh.receiveShadow = !see && role !== 'lcd';
    }

    // An opaque case gets a dark floor, so nothing shows through the gaps around the keys.
    this.floor.visible = !clear;
    const [w, h] = { round: [0.62, 0.62], pebble: [0.8, 0.84] }[model.id as string] ?? [0.9, 0.9];
    this.floor.scale.set(model.size[0] * w, model.size[1] * h, 1);

    const u = this.table.uniforms;
    u.color.value.set(look.ground);
    u.glowA.value.set(look.glow ? DOT : '#000');
    u.glowB.value.set(look.glow ? look.songB : '#000');
    this.scene.environment = this.studios[look.dark ? 1 : 0];
    this.scene.environmentIntensity = look.dark ? 0.75 : 0.62;
    this.lamp.intensity = look.dark ? 0.55 : 0.9;
    this.wake(600);
  }

  private materialFor(role: string, look: Look): T.Material {
    const inside = look.inside ?? PLAIN_INSIDE;
    const song = role.endsWith('B') ? look.songB : DOT;
    const keysB = look.keysB ?? look.keys;
    switch (role) {
      case 'body':
      case 'base':
        return finish(look.case);
      case 'platterA':
      case 'platterB':
        return finish(look.wheels);
      case 'keysA':
        return finish(look.keys);
      case 'keysB':
        return finish(keysB);
      case 'button':
        return finish(look.buttons ?? look.controls);
      case 'knob':
      case 'fader':
        return finish(look.controls);
      case 'capA':
      case 'capB':
        return look.glow ? finish([song, 'lit']) : plain(song, 0.42);
      case 'held':
      case 'songA':
      case 'songB':
        return finish([song, look.glow ? 'lit' : 'gloss']);
      // Marks printed on a lit key have to be dark.
      case 'arrowA':
      case 'heldmark':
        return plain(look.keys[1] === 'lit' ? '#0d1014' : DOT);
      case 'arrowB':
        return plain(keysB[1] === 'lit' ? '#0d1014' : song);
      case 'glowA':
      case 'glowB':
        return new T.MeshBasicMaterial({ color: song, toneMapped: false });
      case 'ink':
        return plain(look.ink, 0.7);
      case 'letter':
        return plain(lightness(song) > 0.4 ? '#1d2024' : '#ffffff');
      case 'lcd':
        return this.screen;
      case 'glass':
        return plain('#050607', 0.06);
      case 'dots':
        return plain(look.dots ?? '#ffffff', 0.4);
      case 'led':
        return look.glow ? new T.MeshBasicMaterial({ color: '#d2fbf7', toneMapped: false }) : plain('#fff8e0', 0.3);
      case 'solder':
        return plain(inside.solder, 0.25, 1);
      case 'boss':
        return plain(inside.partB, 0.4);
      case 'pcb':
      case 'chip':
      case 'partA':
      case 'partB':
      case 'gold':
      case 'battery':
      case 'batband':
        return plain(inside[role], 0.38, inside.shiny.includes(role) ? 0.7 : 0);
      default:
        return plain('#0c0d0f');
    }
  }

  /** On a shared wheel, everything the wheel controls takes the color of the song it holds. */
  hold(side: Side) {
    const color = side ? this.look.songB : DOT;
    for (const role of ['capA', 'glowA', 'held', 'heldmark']) {
      const m = this.made.get(role) as T.MeshPhysicalMaterial | undefined;
      if (!m || (role === 'heldmark' && this.look.keys[1] === 'lit')) continue;
      m.color.set(color);
      if (this.look.glow) m.emissive?.set(color);
    }
    this.wake();
  }

  /** Cue and sync light up while they are on. */
  light(p: Part, on: boolean) {
    if (on && !p.lit) {
      p.lit = p.mesh.material as T.Material;
      this.lamplit ??= finish([DOT, 'lit']);
      p.mesh.material = this.lamplit;
    } else if (!on && p.lit) {
      p.mesh.material = p.lit;
      p.lit = null;
    }
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.frame();
  }

  private place(distance: number) {
    const { x, y, z } = this.aim;
    this.camera.position.set(x, y - Math.cos(this.lean) * distance, z + Math.sin(this.lean) * distance);
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
  }

  /** Backs the camera up until the whole deck fits between the margins. */
  private frame() {
    const model = this.model;
    if (!model || !this.width) return;
    const { width, height } = this;
    const [above, below] = this.margin;
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, 0, (below - above) / 2, width, height);
    this.root.rotation.z = this.yaw;
    this.root.updateMatrixWorld();
    const tall = model.tall ?? 0;
    this.aim.set(0, tall ? 8 : 0, 5 + tall * 0.36);

    const [w, h] = model.size;
    const points: T.Vector3[] = [];
    if (model.id === 'round') {
      for (let a = 0; a < 24; a++) for (const z of [0, 18]) points.push(new T.Vector3(Math.cos((a / 12) * Math.PI) * 56, Math.sin((a / 12) * Math.PI) * 56, z));
    } else {
      for (const x of [-w / 2, w / 2]) {
        for (const y of [-h / 2, h / 2]) for (const z of [0, 20]) points.push(new T.Vector3(x, y, z));
        if (tall) points.push(new T.Vector3(x, h / 2 + 32, tall));
      }
    }
    for (const p of points) this.root.localToWorld(p);
    const top = 1 - (2 * above) / height;
    const bottom = -1 + (2 * below) / height;
    const middle = (top + bottom) / 2;
    const room = ((top - bottom) / 2) * 0.9;
    const side = width < 600 ? 0.93 : 0.86;
    const fits = (distance: number) => {
      this.place(distance);
      return points.every((p) => {
        const q = p.clone().project(this.camera);
        return Math.abs(q.x) < side && Math.abs(q.y - middle) < room;
      });
    };
    let near = 100;
    let far = 3000;
    for (let i = 0; i < 24; i++) {
      const half = (near + far) / 2;
      if (fits(half)) far = half;
      else near = half;
    }
    this.distance = far;
    this.place(far);
    this.wake(900);
  }

  orbit(dx: number, dy: number) {
    this.yaw += dx * 0.008;
    this.lean = Math.min(1.5, Math.max(0.22, this.lean + dy * 0.006));
    this.root.rotation.z = this.yaw;
    this.place(this.distance);
    this.wake();
  }

  private point(x: number, y: number) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.camera);
  }

  pick(x: number, y: number): Part | null {
    if (!this.model) return null;
    this.point(x, y);
    const solid = this.model.parts.filter((p) => p.mesh.visible && !INSIDE.has(p.role) && p.role !== 'ink').map((p) => p.mesh);
    return this.ray.intersectObjects(solid, false)[0]?.object.userData.part ?? null;
  }

  /** A point on the page, in millimeters on the deck's top face. */
  toDeck(x: number, y: number): [number, number] | null {
    this.point(x, y);
    this.root.updateMatrixWorld();
    const ray = this.ray.ray.clone().applyMatrix4(this.root.matrixWorld.clone().invert());
    const hit = ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -(this.model!.top + 1)), new T.Vector3());
    return hit && [hit.x, hit.y];
  }

  draw() {
    this.renderer.render(this.scene, this.camera);
  }

  /** The deck from its best side, with its name underneath. */
  picture(title: string, address: string) {
    const before = { width: this.width, height: this.height, margin: this.margin, yaw: this.yaw, lean: this.lean, ratio: this.renderer.getPixelRatio() };
    const [W, H] = [1600, 1200];
    Object.assign(this, { width: W, height: H, margin: [40, 150], yaw: 0.16, lean: 0.78 });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.frame();
    this.draw();
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const g = out.getContext('2d')!;
    g.drawImage(this.canvas, 0, 0);
    g.fillStyle = this.look.dark ? '#eef1f5' : '#1d1f21';
    g.font = '600 46px "Inter Tight Variable", sans-serif';
    g.fillText(title, 72, H - 72);
    g.font = '450 30px "Inter Tight Variable", sans-serif';
    g.textAlign = 'right';
    g.fillText(address, W - 72, H - 72);

    const { width, height, margin, yaw, lean, ratio } = before;
    Object.assign(this, { width, height, margin, yaw, lean });
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.frame();
    this.draw();
    return out;
  }
}
