import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  NoColorSpace,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Engine } from '../audio/engine.ts';
import { BLEND, KNOB, PITCH, TOUCH_Z } from './layout.ts';
import { METALS, type Metal } from './metals.ts';
import type { Screen } from './screen.ts';
import { TURN_SECONDS, type DeckState } from './state.ts';

type Packed = {
  shapes: { position: [number, number]; normal: [number, number]; roles: Record<string, [number, number]> }[];
  parts: { name: string; shape: number; at: [number, number, number]; turn: number }[];
};
const ROLES = ['body', 'platter', 'key', 'key2', 'knob', 'ink', 'inkPart', 'a', 'b'] as const;
type Role = (typeof ROLES)[number];

/** Which color a part takes. The keys alternate outwards from play. */
function metalRole(name: string): Role {
  if (name === 'body') return 'body';
  if (name.startsWith('platter')) return 'platter';
  if (name.startsWith('play')) return 'key';
  if (name.startsWith('pad')) {
    const n = Number(name.at(-1));
    return (name[4] === 'a' ? n % 2 === 0 : n % 2 === 1) ? 'key' : 'key2';
  }
  return 'knob';
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A photo studio: one big light overhead and behind, a tall one on the left, a faint one on the right. */
const STUDIO = `
varying vec3 v;
void main() {
  vec3 d = normalize(v);
  float top = smoothstep(.62, .98, dot(d, vec3(-.22, .60, .77)));
  float left = smoothstep(.60, .95, dot(d, vec3(-.80, -.25, .54)));
  float right = smoothstep(.80, .98, dot(d, vec3(.86, .20, .46)));
  // The table throws some light back up, which keeps the sides from going black.
  float table = smoothstep(.12, -.35, d.z);
  gl_FragColor = vec4(vec3(.16 + .5 * table + 2.1 * top + 1.2 * left + .8 * right), 1.);
}`;

/** Inside the slots and gaps, where little light gets in. */
const SLOTS = 'if (abs(vAt.x) < 77.5 && abs(vAt.y) < 37.5) outgoingLight *= mix(.12, 1., smoothstep(8.5, 12.2, vAt.z));\n';

/** The fine texture of blasted metal, too small to see as dots but enough to soften the shine. */
function satin(material: MeshStandardMaterial, shade?: Texture, turned = false) {
  material.onBeforeCompile = (s) => {
    s.uniforms.shade = { value: shade ?? null };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying float vUp;\nvarying vec3 vAround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;\nvUp = normal.z;\nvAround = normalMatrix * vec3(-position.y, position.x, 0.);');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAt;
varying float vUp;
varying vec3 vAround;
uniform sampler2D shade;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grain(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{ vec3 q = vAt * 9.; normal = normalize(normal + (vec3(grain(q), grain(q + 31.), grain(q + 67.)) - .5) * .04); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `${shade ? SLOTS + 'outgoingLight *= mix(1., texture2D(shade, vAt.xy / vec2(160., 80.) + .5).r, smoothstep(.5, .95, vUp));' : ''}
#include <opaque_fragment>`,
      );
    // Turned on a lathe: the grooves run in circles, so light gathers in a fan from the middle.
    if (turned)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
if (length(vAround) > .01) { material.anisotropyT = normalize(vAround); material.anisotropyB = normalize(cross(normal, material.anisotropyT)); }`,
      );
  };
  material.customProgramCacheKey = () => (shade ? 'shaded' : turned ? 'turned' : 'plain');
  return material;
}

export class DeckScene {
  readonly renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(17, 1, 50, 6000);
  private group = new Group();
  private parts = new Map<string, Object3D>();
  private rest = new Map<string, number>();
  private pressed = new Map<string, number>();
  private colors = Object.fromEntries(ROLES.map((r) => [r, new Color()])) as Record<Role, Color>;
  private shine = 1;
  private ground = new Color();
  private painted: { material: MeshStandardMaterial; role: Role }[] = [];
  private cueMaterials: MeshStandardMaterial[] = [];
  private goal: Metal = METALS[0];
  private light = new Vector2();
  private lightGoal = new Vector2();
  private floor!: ShaderMaterial;
  private ray = new Raycaster();
  private lastFrame = 0;
  private busyUntil = 0;
  tall = false;

  constructor(
    canvas: HTMLCanvasElement,
    private deck: DeckState,
    private engine: Engine,
    private screen: Screen,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.add(this.group);
    const studio = new Scene();
    studio.add(
      new Mesh(
        new SphereGeometry(10, 48, 32),
        new ShaderMaterial({
          side: BackSide,
          vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: STUDIO,
        }),
      ),
    );
    const maker = new PMREMGenerator(this.renderer);
    this.scene.environment = maker.fromScene(studio, 0, 0.1, 100).texture;
    maker.dispose();
    this.scene.environmentIntensity = 0.55;
    const lamp = new DirectionalLight('#ffffff', 0.8);
    lamp.position.set(-150, 130, 330);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 5;
    lamp.shadow.normalBias = 0.12;
    lamp.shadow.bias = -0.0006;
    Object.assign(lamp.shadow.camera, { left: -95, right: 95, top: 70, bottom: -70, near: 200, far: 560 });
    this.group.add(lamp, lamp.target);
  }

  async load(base: string) {
    const textures = new TextureLoader();
    const [file, top, below] = await Promise.all([
      fetch(`${base}deck.bin`).then((r) => {
        if (!r.ok) throw new Error('The deck could not be loaded');
        return r.arrayBuffer();
      }),
      textures.loadAsync(`${base}top-shade.webp`),
      textures.loadAsync(`${base}floor-shade.webp`),
    ]);
    for (const t of [top, below]) t.colorSpace = NoColorSpace;
    top.anisotropy = 8;
    const headLength = new DataView(file).getUint32(0, true);
    const packed = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, headLength))) as Packed;
    const start = 4 + headLength;

    const make = (role: string, name: string) => {
      const side: Role = /_b/.test(name) ? 'b' : 'a';
      if (role === 'glass') return new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
      if (role === 'metal') {
        const m = name.startsWith('platter')
          ? satin(new MeshPhysicalMaterial({ metalness: 1, roughness: 0.34, anisotropy: 0.5 }), undefined, true)
          : satin(new MeshStandardMaterial({ metalness: 1, roughness: 0.38 }), name === 'body' ? top : undefined);
        if (name.startsWith('cue')) this.cueMaterials.push(m);
        else this.painted.push({ material: m, role: metalRole(name) });
        return m;
      }
      const m = new MeshStandardMaterial({ metalness: role === 'cap' ? 0.35 : 0, roughness: role === 'cap' ? 0.38 : 0.7 });
      this.painted.push({ material: m, role: role === 'ink' ? (name === 'body' ? 'ink' : 'inkPart') : side });
      return m;
    };
    const shared = new Map<string, ReturnType<typeof make>>();

    for (const part of packed.parts) {
      const shape = packed.shapes[part.shape];
      const holder = new Group();
      const position = new BufferAttribute(new Int16Array(file, start + shape.position[0], shape.position[1]), 3);
      const normal = new BufferAttribute(new Int8Array(file, start + shape.normal[0], shape.normal[1]), 3, true);
      // Unpacked to millimetres once, so shading and picking can use real sizes.
      const millimetres = new BufferAttribute(Float32Array.from(position.array, (v) => v / 200), 3);
      for (const [role, [at, count]] of Object.entries(shape.roles)) {
        const g = new BufferGeometry();
        g.setAttribute('position', millimetres);
        g.setAttribute('normal', normal);
        g.setIndex(new BufferAttribute(new Uint16Array(file, start + at, count), 1));
        if (role === 'glass') {
          const uv = new Float32Array((millimetres.count as number) * 2);
          for (let i = 0; i < millimetres.count; i++) {
            uv[i * 2] = millimetres.getX(i) / 30.6 + 0.5;
            uv[i * 2 + 1] = millimetres.getY(i) / 13.1 + 0.5;
          }
          g.setAttribute('uv', new BufferAttribute(uv, 2));
        }
        const own = part.name === 'body' || part.name.startsWith('platter') || part.name.startsWith('cue');
        const key = own ? `${role}-${part.name}` : `${role}-${role === 'metal' ? metalRole(part.name) : /_b/.test(part.name) ? 'b' : 'a'}`;
        if (!shared.has(key)) shared.set(key, make(role, part.name));
        const mesh = new Mesh(g, shared.get(key));
        mesh.castShadow = role !== 'ink' && role !== 'glass';
        mesh.receiveShadow = role !== 'glass';
        holder.add(mesh);
      }
      holder.position.set(...part.at);
      // Faders and knobs start in the middle here, whatever the design file was showing.
      if (part.name === 'blend') holder.position.x = 0;
      if (part.name.startsWith('pitch')) {
        holder.position.y = PITCH.y;
        holder.rotation.z = part.turn;
      }
      this.group.add(holder);
      this.parts.set(part.name, holder);
      this.rest.set(part.name, holder.position.z);
    }

    this.floor = new ShaderMaterial({
      uniforms: { shade: { value: below }, color: { value: this.ground } },
      vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
uniform sampler2D shade;
uniform vec3 color;
varying vec2 at;
void main() {
  vec2 p = at / vec2(400., 320.);
  float edge = 1. - smoothstep(.36, .49, max(abs(p.x), abs(p.y)));
  float dark = 1. - texture2D(shade, p + .5).r;
  // A second, offset copy stands in for the shadow of the big light.
  float thrown = 1. - texture2D(shade, (at - vec2(5., -6.)) / vec2(400., 320.) + .5).r;
  gl_FragColor = vec4(color * (1. - edge * (dark * .62 + thrown * .22)), 1.);
  #include <colorspace_fragment>
}`,
    });
    const plane = new Mesh(new PlaneGeometry(9000, 9000), this.floor);
    plane.position.z = -1.2;
    // What you see through the slots: the dark inside of the case.
    const inside = new Mesh(new PlaneGeometry(154, 74), new MeshBasicMaterial({ color: '#0c0d0e' }));
    inside.position.z = 4;
    this.group.add(plane, inside);
    this.setMetal(METALS[0], true);
  }

  setMetal(m: Metal, now = false) {
    this.goal = m;
    if (now || reduced()) this.mixColors(1);
    this.wake(1500);
  }

  private mixColors(k: number) {
    for (const r of ROLES) this.colors[r].lerp(new Color(this.goal[r]), k);
    this.ground.lerp(new Color(this.goal.ground), k);
    this.shine += (this.goal.shine - this.shine) * k;
    for (const p of this.painted) {
      p.material.color.copy(this.colors[p.role]);
      if (!['ink', 'inkPart', 'a', 'b'].includes(p.role)) p.material.metalness = this.shine;
    }
    for (const m of this.cueMaterials) m.metalness = this.shine;
  }

  /** The studio light leans a little as you move, which is what makes metal look like metal. */
  lean(x: number, y: number) {
    if (reduced()) return;
    this.lightGoal.set(x, y);
    this.wake(900);
  }

  press(name: string, on: boolean) {
    this.pressed.set(name, on ? 1 : 0);
    this.wake(300);
  }

  /** Keep drawing for a while. The page rests when nothing moves. */
  wake(ms = 200) {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + ms);
  }

  resize(width: number, height: number, top: number, bottom: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    const room = height - top - bottom;
    this.tall = width / room < 0.95;
    this.group.rotation.z = this.tall ? -Math.PI / 2 : 0;
    const cam = this.camera;
    cam.aspect = width / height;
    cam.setViewOffset(width, height, 0, (bottom - top) / 2, width, height);
    const lean = this.tall ? 0.1 : 0.36;
    const w = this.tall ? 42 : 82;
    const h = this.tall ? 82 : 42;
    const place = (d: number) => {
      cam.position.set(0, -Math.sin(lean) * d, Math.cos(lean) * d);
      cam.up.set(0, 1, 0);
      cam.lookAt(0, this.tall ? 0 : -1, 6);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
    };
    let near = 200;
    let far = 5000;
    const margin = Math.max(12, Math.min(width * 0.06, 90));
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2;
      place(d);
      let fits = true;
      for (const x of [-w, w])
        for (const y of [-h, h])
          for (const z of [0, 14]) {
            const p = new Vector3(x, y, z).project(cam);
            const px = ((p.x + 1) / 2) * width;
            const py = ((1 - p.y) / 2) * height;
            if (px < margin || px > width - margin || py < top + 8 || py > height - bottom - 8) fits = false;
          }
      if (fits) far = d;
      else near = d;
    }
    place(far);
    this.wake(300);
  }

  /** A point on the page, as millimetres on the deck. */
  toDeck(x: number, y: number, z = TOUCH_Z): [number, number] | null {
    const size = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((x - size.left) / size.width) * 2 - 1, 1 - ((y - size.top) / size.height) * 2), this.camera);
    const hit = this.ray.ray.intersectPlane(new Plane(new Vector3(0, 0, 1), -z), new Vector3());
    if (!hit) return null;
    this.group.updateMatrixWorld();
    this.group.worldToLocal(hit);
    return [hit.x, hit.y];
  }

  /** A point on the deck, as a place on the page. */
  toPage(x: number, y: number): [number, number] {
    const size = this.renderer.domElement.getBoundingClientRect();
    this.group.updateMatrixWorld();
    const p = this.group.localToWorld(new Vector3(x, y, TOUCH_Z)).project(this.camera);
    return [size.left + ((p.x + 1) / 2) * size.width, size.top + ((1 - p.y) / 2) * size.height];
  }

  frame(now: number) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const moving = this.engine.report.speed.some((s) => Math.abs(s) > 0.001);
    if (!moving && now > this.busyUntil) return;
    this.mixColors(1 - Math.exp(-dt * 9));
    this.light.lerp(this.lightGoal, 1 - Math.exp(-dt * 5));
    this.scene.environmentRotation.set(this.light.y * 0.16, this.light.x * 0.22, 0);
    const ease = 1 - Math.exp(-dt * 38);
    (['a', 'b'] as const).forEach((n, i) => {
      const s = i as 0 | 1;
      const d = this.deck.sides[s];
      const turn = -(this.engine.time(s) / TURN_SECONDS) * Math.PI * 2;
      this.parts.get(`platter_${n}`)!.rotation.z = turn;
      this.parts.get(`knob_${n}`)!.rotation.z = -d.tone * KNOB.turn;
      this.parts.get(`pitch_${n}`)!.position.y = PITCH.y + d.pitch * PITCH.travel;
      this.pressed.set(`cue_${n}`, d.cue ? 0.7 : 0);
      this.cueMaterials[i]?.color.lerp(d.cue ? this.colors.a : this.colors.knob, ease);
    });
    this.parts.get('blend')!.position.x = this.deck.fade * BLEND.travel;
    for (const [name, amount] of this.pressed) {
      const part = this.parts.get(name);
      if (part) part.position.z += (this.rest.get(name)! - amount * 0.85 - part.position.z) * ease;
    }
    this.screen.draw();
    this.renderer.render(this.scene, this.camera);
  }
}
