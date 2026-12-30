// A Three.js scene as rays.slang wants it: every point and triangle, the boxes round them, what they're made of and what
// lights them.
import * as THREE from "three/webgpu";

/** Something in it can't be followed by light. */
const cant = (what: string) => {
  throw new Error(`rays can't draw ${what}: leave it out, or make the film without \`rays\``);
};
type Tree = { boxes: Float32Array; order: Uint32Array };
/** Boxes in boxes, from the box of each thing: two children side by side, or up to `most` things. */
export function tree(of: Float32Array, most: number): Tree {
  const n = of.length / 6,
    order = Uint32Array.from({ length: n }, (_, i) => i),
    boxes = new Float32Array(Math.max(1, 2 * n) * 8),
    whole = new Uint32Array(boxes.buffer),
    todo = [0, 0, n];
  let next = 1;
  const b = [0, 0, 0, 0, 0, 0];
  while (todo.length) {
    const z = todo.pop()!,
      a = todo.pop()!,
      at = todo.pop()! * 8;
    b.fill(1e30, 0, 3).fill(-1e30, 3);
    for (let i = a; i < z; i++)
      for (let q = order[i] * 6, k = 0; k < 3; k++) {
        if (of[q + k] < b[k]) b[k] = of[q + k];
        if (of[q + k + 3] > b[k + 3]) b[k + 3] = of[q + k + 3];
      }
    for (let k = 0; k < 3; k++) {
      boxes[at + k] = b[k];
      boxes[at + 4 + k] = b[k + 3];
    }
    if (z - a <= most) {
      whole[at + 3] = a;
      whole[at + 7] = z - a;
      continue;
    }
    // halved across its longest side
    const w = [b[3] - b[0], b[4] - b[1], b[5] - b[2]],
      x = w[0] > w[1] && w[0] > w[2] ? 0 : w[1] > w[2] ? 1 : 2,
      key = (i: number) => of[order[i] * 6 + x] + of[order[i] * 6 + 3 + x],
      m = (a + z) >> 1;
    for (let l = a, r = z - 1; l < r; ) {
      const p = key((l + r) >> 1);
      let i = l,
        j = r;
      while (i <= j) {
        while (key(i) < p) i++;
        while (key(j) > p) j--;
        if (i <= j) {
          const t = order[i];
          order[i++] = order[j];
          order[j--] = t;
        }
      }
      if (m <= j) r = j;
      else if (m >= i) l = i;
      else break;
    }
    whole[at + 3] = next;
    todo.push(next, a, m, next + 1, m, z);
    next += 2;
  }
  return { boxes: boxes.subarray(0, next * 8), order };
}

type Shape = { is: string; points: Float32Array; triangles: Uint32Array; boxes: Float32Array };
const v = new THREE.Vector3();
/** A mesh's points and triangles, as they are now. */
function shape(mesh: any, is: string, boxed: boolean): Shape {
  const g: THREE.BufferGeometry = mesh.geometry,
    { position, uv } = g.attributes as any,
    n: number = position.count,
    points = new Float32Array(n * 8),
    moves = mesh.isSkinnedMesh || mesh.morphTargetInfluences?.length;
  let normal: any = g.attributes.normal;
  const index = g.index,
    count = Math.floor((index?.count ?? n) / 3),
    all = Uint32Array.from({ length: count * 3 }, (_, i) => (index ? index.getX(i) : i));
  for (let i = 0; i < n; i++) {
    if (moves) mesh.getVertexPosition(i, v);
    else v.fromBufferAttribute(position, i);
    points.set([v.x, v.y, v.z, uv ? uv.getX(i) : 0], i * 8);
  }
  if (moves || !normal) {
    const bent = new THREE.BufferGeometry();
    bent.setAttribute(
      "position",
      new THREE.BufferAttribute(
        Float32Array.from({ length: n * 3 }, (_, i) => points[Math.floor(i / 3) * 8 + (i % 3)]),
        3,
      ),
    );
    if (index) bent.setIndex(index);
    bent.computeVertexNormals();
    normal = bent.attributes.normal;
  }
  for (let i = 0; i < n; i++)
    points.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv ? uv.getY(i) : 0], i * 8 + 4);
  const its = new Uint32Array(count);
  for (const { start, count: many, materialIndex } of Array.isArray(mesh.material) ? g.groups : [])
    its.fill(materialIndex ?? 0, Math.floor(start / 3), Math.floor((start + many) / 3));
  const { boxes, order } = boxed
    ? tree(
        (() => {
          const of = new Float32Array(count * 6);
          for (let i = 0; i < count; i++)
            for (let k = 0; k < 3; k++) {
              const [a, b, c] = [0, 1, 2].map((j) => points[all[i * 3 + j] * 8 + k]);
              of[i * 6 + k] = Math.min(a, b, c);
              of[i * 6 + 3 + k] = Math.max(a, b, c);
            }
          return of;
        })(),
        3,
      )
    : { boxes: new Float32Array(0), order: Uint32Array.from({ length: count }, (_, i) => i) };
  const triangles = new Uint32Array(count * 4);
  order.forEach((t, i) => {
    triangles.set([all[t * 3], all[t * 3 + 1], all[t * 3 + 2], its[t]], i * 4);
  });
  return { is, points, triangles, boxes };
}

export type Packed = {
  points?: Float32Array;
  triangles?: Uint32Array;
  /** of each shape, its first triangle and how many */
  shapes: Uint32Array;
  /** the boxes round the things, which change as they move, then those in each shape */
  boxes: Float32Array;
  things: Float32Array;
  stuffs: Float32Array;
  lamps: Float32Array;
  pictures?: Uint32Array;
  sky: number[];
  ground: number[];
  up: number[];
  lets: boolean;
};
const THING = 28,
  STUFF = 20,
  LAMP = 20;
/** Packs a scene, frame after frame. `boxed` is for where the chip can't find what a ray meets by itself. */
export function packer(boxed: boolean) {
  let shapes = new Map<string, Shape>(),
    laid = "",
    drawn = "",
    was = new Map<string, number[]>();
  const starts = new Map<string, [triangle: number, box: number, shape: number]>();
  let inner = new Float32Array(0);
  return (scene: THREE.Scene): Packed => {
    const meshes: any[] = [],
      lights: any[] = [];
    scene.traverseVisible((o: any) => {
      if (o.isLight) lights.push(o);
      else if (o.isSprite || o.isLine || o.isPoints) cant(`<${o.type}>`);
      else if (o.isMesh && !o.userData.surface && !o.userData.rays) meshes.push(o);
    });
    // what's there, each shape once
    const now = new Map<string, Shape>(),
      stuffs: number[] = [],
      seen = new Map<any, number>(),
      maps = new Map<string, any>(),
      things: { at: THREE.Matrix4; shape: string; stuff: number; name: string }[] = [];
    let lets = false;
    /** Where a picture is among those there are. */
    const picture = (t: any, plain = false) => {
      if (!t) return -1;
      const { data } = t.image ?? {};
      if (!data || !(data instanceof Uint8Array || data instanceof Uint8ClampedArray))
        cant("a picture that isn't a file's");
      const name = `${t.uuid} ${t.version} ${plain}`;
      if (!maps.has(name)) maps.set(name, { t, plain });
      return [...maps.keys()].indexOf(name);
    };
    const stuff = (m: any) => {
      for (const k in m)
        if (/Node$/.test(k) && k !== "outputNode" && m[k]?.isNode)
          cant("footage on something in 3D, or a material with a shader of its own");
      if (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial && !m.isMeshLambertMaterial)
        cant(`<${m.type}>: meshStandardMaterial and meshPhysicalMaterial are what light is for`);
      const unlit = m.isMeshBasicMaterial,
        soft = m.transparent || m.alphaTest > 0,
        through = m.transmission ?? 0,
        glow = m.emissive?.clone().multiplyScalar(m.emissiveIntensity ?? 1) ?? { r: 0, g: 0, b: 0 },
        far = m.attenuationDistance ?? Infinity,
        takes = (["r", "g", "b"] as const).map((k) =>
          Number.isFinite(far) ? -Math.log(Math.max(m.attenuationColor[k], 1e-4)) / far : 0,
        );
      lets ||= soft || through > 0;
      const maps = [
        picture(m.map, !soft),
        picture(m.roughnessMap ?? m.metalnessMap),
        picture(m.normalMap),
        picture(m.emissiveMap),
      ];
      stuffs.push(
        m.color.r,
        m.color.g,
        m.color.b,
        unlit ? 1 : (m.roughness ?? 1),
        m.metalness ?? 0,
        through,
        m.ior ?? 1.5,
        soft ? m.opacity : 1,
        glow.r,
        glow.g,
        glow.b,
        unlit ? 1 : 0,
        ...takes,
        m.side === THREE.DoubleSide ? 1 : 0,
        ...maps,
      );
    };
    const at = new THREE.Matrix4();
    for (const mesh of meshes) {
      const g = mesh.geometry,
        p = g.attributes.position;
      if (!p || !(g.index?.count ?? p.count)) continue;
      const moves = mesh.isSkinnedMesh || mesh.morphTargetInfluences?.length,
        name = `${g.uuid} ${p.version} ${p.data?.version} ${g.index?.version} ${Array.isArray(mesh.material) && g.groups.length}${moves ? ` ${mesh.uuid} ${mesh.skeleton?.boneMatrices?.join() ?? ""} ${mesh.morphTargetInfluences ?? ""}` : ""}`;
      if (moves) mesh.skeleton?.update();
      if (!now.has(name)) now.set(name, shapes.get(name) ?? shape(mesh, name, boxed));
      let first = seen.get(mesh.material);
      if (first === undefined) {
        seen.set(mesh.material, (first = stuffs.length / STUFF));
        for (const m of [mesh.material].flat()) stuff(m);
      }
      if (mesh.isInstancedMesh) {
        if (mesh.instanceColor) cant("instances that each have a colour of their own");
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, at);
          things.push({
            at: at.clone().premultiply(mesh.matrixWorld),
            shape: name,
            stuff: first,
            name: `${mesh.uuid} ${i}`,
          });
        }
      } else things.push({ at: mesh.matrixWorld, shape: name, stuff: first, name: mesh.uuid });
    }
    shapes = now;
    const n = things.length,
      top = boxed ? Math.max(2 * n, 1) : 0,
      layout = `${[...now.keys()].join("\n")}\n${top}`;
    let points: Float32Array | undefined, triangles: Uint32Array | undefined;
    if (layout !== laid) {
      laid = layout;
      starts.clear();
      const all = [...now.values()],
        sum = (f: (s: Shape) => number) => all.reduce((t, s) => t + f(s), 0);
      points = new Float32Array(sum((s) => s.points.length) || 8);
      triangles = new Uint32Array(sum((s) => s.triangles.length) || 4);
      inner = new Float32Array(top * 8 + sum((s) => s.boxes.length));
      const whole = new Uint32Array(inner.buffer);
      let p = 0,
        t = 0,
        b = top * 8;
      all.forEach((s, i) => {
        starts.set(s.is, [t / 4, b / 8, i]);
        points!.set(s.points, p);
        for (let k = 0; k < s.triangles.length; k++)
          triangles![t + k] = s.triangles[k] + (k % 4 === 3 ? 0 : p / 8);
        inner.set(s.boxes, b);
        for (let k = b; k < b + s.boxes.length; k += 8)
          whole[k + 3] += whole[k + 7] ? t / 4 : b / 8;
        p += s.points.length;
        t += s.triangles.length;
        b += s.boxes.length;
      });
    }
    const rows = new Float32Array(Math.max(n, 1) * THING),
      of = new Uint32Array(rows.buffer),
      then = new Map<string, number[]>(),
      round = new Float32Array(n * 6);
    things.forEach(({ at, shape, stuff, name }, i) => {
      const e = at.elements,
        r = [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]],
        [t, b, k] = starts.get(shape)!;
      rows.set(r, i * THING);
      rows.set(was.get(name) ?? r, i * THING + 12);
      of.set([t, b, stuff, k], i * THING + 24);
      then.set(name, r);
      if (boxed)
        for (let k = 0; k < 3; k++) {
          let lo = r[k * 4 + 3],
            hi = lo;
          for (let c = 0; c < 3; c++) {
            const x = r[k * 4 + c] * inner[b * 8 + c],
              y = r[k * 4 + c] * inner[b * 8 + 4 + c];
            lo += Math.min(x, y);
            hi += Math.max(x, y);
          }
          round[i * 6 + k] = lo;
          round[i * 6 + 3 + k] = hi;
        }
    });
    was = then;
    if (boxed && n) {
      const { boxes, order } = tree(round, 1),
        whole = new Uint32Array(boxes.buffer);
      for (let k = 0; k < boxes.length; k += 8)
        if (whole[k + 7]) whole[k + 3] = order[whole[k + 3]];
      inner.set(boxes);
    } else if (boxed) inner.set([1e30, 1e30, 1e30, 0, -1e30, -1e30, -1e30, 0]);
    // what lights it
    const sky = [0, 0, 0],
      ground = [0, 0, 0],
      up = [0, 1, 0],
      lamps: number[][] = [];
    for (const l of lights) {
      const c = [l.color.r, l.color.g, l.color.b].map((x) => x * l.intensity),
        p = v.setFromMatrixPosition(l.matrixWorld).toArray(),
        to = l.target
          ? new THREE.Vector3()
              .setFromMatrixPosition(l.target.matrixWorld)
              .sub(v)
              .normalize()
              .toArray()
          : [0, -1, 0];
      if (l.isAmbientLight || l.isHemisphereLight) {
        // as much on a face as there is from everywhere over it
        const under = l.isHemisphereLight
          ? [l.groundColor.r, l.groundColor.g, l.groundColor.b].map((x) => x * l.intensity)
          : c;
        for (let k = 0; k < 3; k++) {
          sky[k] += c[k] / Math.PI;
          ground[k] += under[k] / Math.PI;
        }
        if (l.isHemisphereLight) up.splice(0, 3, ...v.normalize().toArray());
      } else if (l.isRectAreaLight) {
        const x = new THREE.Vector3()
            .setFromMatrixColumn(l.matrixWorld, 0)
            .multiplyScalar(l.width / 2),
          y = new THREE.Vector3()
            .setFromMatrixColumn(l.matrixWorld, 1)
            .multiplyScalar(l.height / 2),
          faces = new THREE.Vector3().setFromMatrixColumn(l.matrixWorld, 2).normalize().negate();
        const area = 4 * x.length() * y.length();
        lamps.push([
          ...p,
          0,
          ...x.toArray(),
          area,
          ...y.toArray(),
          0,
          ...faces.toArray(),
          0,
          ...c,
          area,
        ]);
      } else if (l.isDirectionalLight)
        // about four times as wide as the sun, for an edge to its shadows
        lamps.push([...p, 2, 0, 0, 0, 0.02, 0, 0, 0, 0, ...to, 0, ...c, 1]);
      else if (l.isPointLight || l.isSpotLight)
        lamps.push([
          ...p,
          l.isSpotLight ? 3 : 1,
          l.decay,
          l.distance,
          0,
          0,
          l.isSpotLight ? Math.cos(l.angle) : 0,
          l.isSpotLight ? Math.cos(l.angle * (1 - l.penumbra)) + 1e-4 : 0,
          0,
          0,
          ...to,
          0,
          ...c,
          1,
        ]);
      else cant(`<${l.type}>`);
    }
    // each is asked for its light about as often as it has some, and none hardly ever
    const power = lamps.map((l) => (l[16] + l[17] + l[18]) * l[19]),
      whole = power.reduce((a, b) => a + b, 0) || 1;
    lamps.forEach((l, i) => {
      l[19] = 0.5 / lamps.length + (0.5 * power[i]) / whole;
    });
    const names = [...maps.keys()].join();
    let pictures: Uint32Array | undefined;
    if (names !== drawn || !names) {
      drawn = names;
      let at = maps.size * 8;
      const all = new Uint32Array(
          [...maps.values()].reduce((t, { t: { image: i } }) => t + i.width * i.height, at) || 1,
        ),
        parts = new Float32Array(all.buffer);
      [...maps.values()].forEach(({ t, plain }, i) => {
        const { width, height, data } = t.image,
          bytes = new Uint32Array(new Uint8Array(data).buffer);
        all.set(bytes.subarray(0, width * height), at);
        all.set(
          [
            at,
            width,
            height,
            (t.colorSpace === THREE.SRGBColorSpace ? 1 : 0) |
              (t.wrapS === THREE.ClampToEdgeWrapping ? 2 : 0) |
              (plain ? 4 : 0) |
              (t.magFilter === THREE.NearestFilter ? 8 : 0),
          ],
          i * 8,
        );
        const { x, y } = t.repeat,
          o = t.offset;
        parts.set(t.flipY ? [x, -y, o.x, 1 - o.y] : [x, y, o.x, o.y], i * 8 + 4);
        at += width * height;
      });
      pictures = all;
    }
    return {
      points,
      triangles,
      shapes: Uint32Array.from(
        [...now.values()].flatMap((s) => [starts.get(s.is)![0], s.triangles.length / 4]),
      ),
      boxes: inner,
      things: rows,
      stuffs: Float32Array.from(stuffs.length ? stuffs : Array(STUFF).fill(0)),
      lamps: Float32Array.from(lamps.length ? lamps.flat() : Array(LAMP).fill(0)),
      pictures,
      sky,
      ground,
      up,
      lets,
    };
  };
}
