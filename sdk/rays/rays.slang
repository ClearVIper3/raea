// A scene drawn by following its light, and the picture made smooth after. This one source is made into what each chip runs
// best (rays.sh): `trace` for a Mac asks its own ray tracing hardware what a ray meets, and everywhere else a tree of boxes
// is walked here. ../rays.ts fills these and picks between the two.
struct Point { float4 p; float4 n; };                    // where it is and its u, which way it faces and its v
struct Thing { float4 r[3]; float4 was[3]; uint4 of; };  // object to world, now and a frame ago; its shape's tree, first material
struct Stuff {
  float4 ink;    // colour, roughness
  float4 kind;   // metal, how much light goes through, how much it bends, opacity
  float4 glow;   // what it gives off, and 1 where nothing lights it
  float4 takes;  // what's lost of light in it, by the length; 1 where it's seen from both sides
  float4 maps;   // pictures of its colour, its roughness and metal, its bumps and its glow, or -1
};
struct Lamp { float4 at; float4 x; float4 y; float4 to; float4 gives; };  // its kind; half its sides; its area; where it points; its share
struct Eye { float4 x, y, z, p; };                                        // half the view's width and height are in x.w and y.w
struct Job {
  Eye now, was;
  float4 sky, ground, up;  // what comes from where there's nothing; in ground.w, whether anything lets light through
  uint w, h, paths, seed;
  uint lamps, bounces;
  uint step;   // how far apart neighbours are, or the row it starts at
  uint first;  // whether there was no frame before
};
/** What a dot is of, for smoothing: 32 bytes. */
struct Dot { uint2 light; uint facing; float far; uint moved, thing, ink; float luck; };  // luck: how far off its light may be

[[vk::binding(0)]] ConstantBuffer<Job> job;
#ifdef CHIP
[[vk::binding(1)]] RaytracingAccelerationStructure world;
#else
[[vk::binding(1)]] StructuredBuffer<float4> boxes;       // two each: the least corner and what's first, the most and how many
#endif
[[vk::binding(2)]] StructuredBuffer<Point> points;
[[vk::binding(3)]] StructuredBuffer<uint4> triangles;    // three points, and which of the shape's materials
[[vk::binding(4)]] StructuredBuffer<Thing> things;
[[vk::binding(5)]] StructuredBuffer<Stuff> stuffs;
[[vk::binding(6)]] StructuredBuffer<Lamp> lamps;
[[vk::binding(7)]] StructuredBuffer<uint> pictures;      // eight about each, then all their dots
[[vk::binding(8)]] RWStructuredBuffer<Dot> dots;

static const float PI = 3.14159265;
static const float FAR = 1e9;
static uint dice;
uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float chance() { dice = pcg(dice); return float(dice >> 8) / 16777216.0; }

// ---- what a ray meets
struct Hit { float t; uint thing, triangle; float2 uv; };
#ifdef CHIP
bool meets(float3 o, float3 d, float far, bool any, out Hit h) {
  RayDesc r; r.Origin = o; r.Direction = d; r.TMin = 0; r.TMax = far;
  h = {};
  if (any) {
    RayQuery<RAY_FLAG_FORCE_OPAQUE | RAY_FLAG_ACCEPT_FIRST_HIT_AND_END_SEARCH> q;
    q.TraceRayInline(world, RAY_FLAG_NONE, 0xff, r); q.Proceed();
    return q.CommittedStatus() == COMMITTED_TRIANGLE_HIT;
  }
  RayQuery<RAY_FLAG_FORCE_OPAQUE> q;
  q.TraceRayInline(world, RAY_FLAG_NONE, 0xff, r); q.Proceed();
  if (q.CommittedStatus() != COMMITTED_TRIANGLE_HIT) return false;
  h.t = q.CommittedRayT(); h.thing = q.CommittedInstanceIndex(); h.uv = q.CommittedTriangleBarycentrics();
  h.triangle = q.CommittedPrimitiveIndex() + things[h.thing].of.x;
  return true;
}
#else
float enters(uint k, float3 o, float3 i, float far) {
  float3 p = (boxes[k * 2].xyz - o) * i, q = (boxes[k * 2 + 1].xyz - o) * i, x = min(p, q), y = max(p, q);
  float a = max(max(x.x, x.y), max(x.z, 0.0)), b = min(min(y.x, y.y), min(y.z, far));
  return a <= b * 1.0000004 ? a : 1e30;
}
/** Down the tree round the things, and into each thing's own, in its own space. */
bool meets(float3 o, float3 d, float far, bool any, out Hit h) {
  h = {}; h.t = far;
  bool got = false;
  uint stack[48]; int n = 1; stack[0] = 0;
  int inner = -1; uint now = 0;
  float3 O = o, D = d, I = 1 / d;
  while (n > 0) {
    if (inner >= 0 && n <= inner) { inner = -1; O = o; D = d; I = 1 / d; }
    uint k = stack[--n], first = asuint(boxes[k * 2].w), many = asuint(boxes[k * 2 + 1].w);
    if (many == 0) {
      float a = enters(first, O, I, h.t), b = enters(first + 1, O, I, h.t);
      bool near = a <= b;
      if (max(a, b) < 1e30) stack[n++] = near ? first + 1 : first;
      if (min(a, b) < 1e30) stack[n++] = near ? first : first + 1;
    } else if (inner < 0) {
      now = first;
      Thing s = things[now];
      float3x3 m = float3x3(s.r[0].xyz, s.r[1].xyz, s.r[2].xyz);
      float3 a = float3(m[0].x, m[1].x, m[2].x), b = float3(m[0].y, m[1].y, m[2].y), c = float3(m[0].z, m[1].z, m[2].z);
      float3 bc = cross(b, c), ca = cross(c, a), ab = cross(a, b), from = o - float3(s.r[0].w, s.r[1].w, s.r[2].w);
      float det = dot(a, bc);
      if (abs(det) < 1e-30) continue;
      O = float3(dot(from, bc), dot(from, ca), dot(from, ab)) / det;
      D = float3(dot(d, bc), dot(d, ca), dot(d, ab)) / det;
      I = 1 / D;
      inner = n; stack[n++] = s.of.y;
    } else {
      for (uint i = first; i < first + many; i++) {
        uint4 t = triangles[i];
        float3 p = points[t.x].p.xyz, e = points[t.y].p.xyz - p, f = points[t.z].p.xyz - p, P = cross(D, f);
        float det = dot(e, P);
        if (det == 0) continue;
        float3 T = O - p, Q = cross(T, e);
        float u = dot(T, P) / det, v = dot(D, Q) / det, z = dot(f, Q) / det;
        if (u < 0 || v < 0 || u + v > 1 || z <= 0 || z >= h.t) continue;
        h.t = z; h.uv = float2(u, v); h.triangle = i; h.thing = now; got = true;
        if (any) return true;
      }
    }
  }
  return got;
}
#endif

// ---- what's there
/** A picture's colour at a place, between its four nearest dots. */
float4 picture(int which, float2 uv) {
  uint k = uint(which) * 8, at = pictures[k], w = pictures[k + 1], h = pictures[k + 2], how = pictures[k + 3];
  uv = uv * float2(asfloat(pictures[k + 4]), asfloat(pictures[k + 5])) + float2(asfloat(pictures[k + 6]), asfloat(pictures[k + 7]));
  float2 p = ((how & 2) != 0 ? saturate(uv) : uv - floor(uv)) * float2(w, h) - 0.5, f = p - floor(p);
  int2 q = int2(floor(p));
  if ((how & 8) != 0) f = round(f);  // its dots are to be seen
  float4 all = 0;
  for (int i = 0; i < 4; i++) {
    int2 r = q + int2(i & 1, i >> 1), size = int2(w, h);
    r = (how & 2) != 0 ? clamp(r, 0, size - 1) : (r + size) % size;
    uint c = pictures[at + uint(r.y) * w + uint(r.x)];
    float4 one = float4(c & 255, (c >> 8) & 255, (c >> 16) & 255, c >> 24) / 255.0;
    if ((how & 4) != 0) one.a = 1;
    if ((how & 1) != 0) one.rgb = select(one.rgb <= 0.04045, one.rgb / 12.92, pow((one.rgb + 0.055) / 1.055, 2.4));
    all += one * ((i & 1) != 0 ? f.x : 1 - f.x) * ((i >> 1) != 0 ? f.y : 1 - f.y);
  }
  return all;
}
struct Place { float3 p, flat, n, ink, glow, takes; float rough, metal, through, bends, opacity; bool out, unlit; };
float3 turned(Thing s, float3 n) {
  float3 a = float3(s.r[0].x, s.r[1].x, s.r[2].x), b = float3(s.r[0].y, s.r[1].y, s.r[2].y), c = float3(s.r[0].z, s.r[1].z, s.r[2].z);
  float3 m = cross(b, c) * n.x + cross(c, a) * n.y + cross(a, b) * n.z;
  return dot(a, cross(b, c)) < 0 ? -m : m;
}
Place place(Hit h, float3 o, float3 d) {
  Place x; Thing s = things[h.thing]; uint4 t = triangles[h.triangle];
  Point a = points[t.x], b = points[t.y], c = points[t.z];
  float3 w = float3(1 - h.uv.x - h.uv.y, h.uv);
  x.p = o + d * h.t;
  x.flat = normalize(turned(s, cross(b.p.xyz - a.p.xyz, c.p.xyz - a.p.xyz)));
  x.n = normalize(turned(s, a.n.xyz * w.x + b.n.xyz * w.y + c.n.xyz * w.z));
  float2 uv = float2(a.p.w, a.n.w) * w.x + float2(b.p.w, b.n.w) * w.y + float2(c.p.w, c.n.w) * w.z;
  Stuff m = stuffs[s.of.z + t.w];
  x.ink = m.ink.rgb; x.rough = m.ink.w; x.metal = m.kind.x; x.through = m.kind.y; x.bends = m.kind.z; x.opacity = m.kind.w;
  x.glow = m.glow.rgb; x.unlit = m.glow.w > 0; x.takes = m.takes.rgb;
  if (m.maps.x >= 0) { float4 k = picture(int(m.maps.x), uv); x.ink *= k.rgb; x.opacity *= k.a; }
  if (m.maps.y >= 0) { float4 k = picture(int(m.maps.y), uv); x.rough *= k.g; x.metal *= k.b; }
  if (m.maps.w >= 0) x.glow *= picture(int(m.maps.w), uv).rgb;
  if (m.maps.z >= 0) {
    float3 e = b.p.xyz - a.p.xyz, f = c.p.xyz - a.p.xyz;
    float2 g = float2(b.p.w, b.n.w) - float2(a.p.w, a.n.w), k = float2(c.p.w, c.n.w) - float2(a.p.w, a.n.w);
    float det = g.x * k.y - k.x * g.y;
    if (abs(det) > 1e-12) {
      float3 u = (e * k.y - f * g.y) / det;
      u = float3(dot(s.r[0].xyz, u), dot(s.r[1].xyz, u), dot(s.r[2].xyz, u));
      u = normalize(u - x.n * dot(u, x.n));
      float3 v = cross(x.n, u) * (det < 0 ? -1.0 : 1.0), q = picture(int(m.maps.z), uv).xyz * 2 - 1;
      x.n = normalize(u * q.x + v * q.y + x.n * q.z);
    }
  }
  x.out = dot(x.flat, d) > 0;
  if (x.out) { x.flat = -x.flat; x.n = -x.n; if (m.takes.w == 0 && x.through == 0) x.opacity = 0; }
  // a face that bends away from who sees it is brought back to its edge
  float k = dot(x.n, -d);
  if (k < 1e-3) x.n = normalize(x.n - d * (1e-3 - k));
  x.rough = clamp(x.rough, 0.03, 1.0);
  return x;
}

// ---- how light leaves it
void across(float3 n, out float3 a, out float3 b) {
  float s = n.z >= 0 ? 1.0 : -1.0, k = -1.0 / (s + n.z), m = n.x * n.y * k;
  a = float3(1 + s * n.x * n.x * k, s * m, -s * n.x); b = float3(m, s + n.y * n.y * k, -n.y);
}
float spread(float nh, float a) { float a2 = a * a, x = nh * nh * (a2 - 1) + 1; return a2 / max(PI * x * x, 1e-12); }
float hidden(float nv, float a) { return 2 * nv / max(nv + sqrt(a * a + (1 - a * a) * nv * nv), 1e-9); }
float3 shine(Place x) { return lerp(float3(0.04), x.ink, x.metal); }
float3 edge(float3 f0, float c) { return f0 + (1 - f0) * pow(saturate(1 - c), 5.0); }
float shiny(Place x, float3 v) {
  float3 f = edge(shine(x), dot(x.n, v)), d = x.ink * (1 - x.metal);
  float a = dot(f, float3(0.33)), b = dot(d, float3(0.33));
  return clamp(a / max(a + b, 1e-4), 0.15, 1.0);
}
/** What it sends from l to v, times the slant, and how likely `bounce` was to go there. */
float4 sends(Place x, float3 v, float3 l) {
  float nl = dot(x.n, l), nv = dot(x.n, v);
  if (nl <= 0 || nv <= 0 || dot(x.flat, l) <= 0) return 0;
  float a = x.rough * x.rough; float3 h = normalize(v + l);
  float d = spread(saturate(dot(x.n, h)), a), g = hidden(nv, a), s = shiny(x, v);
  float3 f = edge(shine(x), dot(v, h));
  return float4(f * (d * g * hidden(nl, a) / (4 * nv)) + (1 - f) * x.ink * (1 - x.metal) * nl / PI,
                s * d * g / (4 * nv) + (1 - s) * nl / PI);
}
/** A small face of a rough one, as somebody at v sees them. */
float3 facet(float3 n, float a, float3 v) {
  float3 t, b; across(n, t, b);
  float3 w = normalize(float3(a * dot(v, t), a * dot(v, b), dot(v, n)));
  float turn = chance() * 2 * PI, z = (1 - chance()) * (1 + w.z) - w.z, r = sqrt(saturate(1 - z * z));
  float3 c = float3(r * cos(turn), r * sin(turn), z) + w, h = normalize(float3(a * c.x, a * c.y, max(1e-6, c.z)));
  return normalize(t * h.x + b * h.y + n * h.z);
}
float3 bounce(Place x, float3 v) {
  if (chance() < shiny(x, v)) return reflect(-v, facet(x.n, x.rough * x.rough, v));
  float3 t, b; across(x.n, t, b);
  float u = chance(), turn = chance() * 2 * PI, r = sqrt(u);
  return normalize(t * (r * cos(turn)) + b * (r * sin(turn)) + x.n * sqrt(1 - u));
}

// ---- where light comes from
float3 sky(float3 d) { return lerp(job.ground.rgb, job.sky.rgb, dot(d, job.up.xyz) * 0.5 + 0.5); }
/** What of a lamp's light gets by. */
float3 passes(float3 o, float3 d, float far) {
  Hit h;
  if (job.ground.w == 0) return meets(o, d, far, true, h) ? 0 : 1;
  float3 left = 1;
  for (int i = 0; i < 12; i++) {
    if (!meets(o, d, far, false, h)) return left;
    Place x = place(h, o, d);
    left *= lerp(1.0, x.through * (x.out ? exp(-x.takes * h.t) : x.ink), x.opacity);
    if (max(left.r, max(left.g, left.b)) < 1e-3) return 0;
    float on = max(1e-4, h.t * 1e-5);
    o = x.p + d * on; far -= h.t + on;
  }
  return 0;
}
/** A flat lamp that a ray meets before anything else, and how likely it was to be asked for its light. */
float3 lamp(float3 o, float3 d, float far, float was) {
  float3 got = 0;
  for (uint i = 0; i < job.lamps; i++) {
    Lamp l = lamps[i];
    if (l.at.w != 0) continue;
    float c = -dot(d, l.to.xyz);
    if (c <= 0) continue;
    float t = dot(o - l.at.xyz, l.to.xyz) / c;
    if (t <= 0 || t >= far) continue;
    float3 q = o + d * t - l.at.xyz;
    if (abs(dot(q, l.x.xyz)) > dot(l.x.xyz, l.x.xyz) || abs(dot(q, l.y.xyz)) > dot(l.y.xyz, l.y.xyz)) continue;
    float p = t * t / (c * l.x.w) * l.gives.w;
    got += l.gives.rgb * (was * was / (was * was + p * p));
  }
  return got;
}
float3 lit(Place x, float3 v, float3 from) {
  if (job.lamps == 0) return 0;
  float u = chance(); uint k = 0;
  while (k + 1 < job.lamps && u >= lamps[k].gives.w) { u -= lamps[k].gives.w; k++; }
  Lamp e = lamps[k];
  float3 l; float far = FAR, p = e.gives.w; float3 gives = e.gives.rgb; bool flat = e.at.w == 0;
  float r = sqrt(chance()), turn = chance() * 2 * PI;
  if (e.at.w == 2) {
    float3 a, b; across(e.to.xyz, a, b);
    l = normalize(-e.to.xyz + (a * cos(turn) + b * sin(turn)) * r * e.x.w);
  } else {
    float3 at = e.at.xyz;
    if (flat) at += e.x.xyz * (2 * chance() - 1) + e.y.xyz * (2 * chance() - 1);
    l = at - x.p; far = length(l); l /= far;
    float c = -dot(l, e.to.xyz);
    if (flat) { if (c <= 0) return 0; p *= far * far / (c * e.x.w); }
    else {
      gives *= pow(max(far, 0.01), -e.x.x);
      if (e.x.y > 0) { float k = saturate(1 - pow(far / e.x.y, 4.0)); gives *= k * k; }
      if (e.at.w == 3) gives *= smoothstep(e.y.x, e.y.y, c);
    }
  }
  float4 f = sends(x, v, l);
  if (all(f.rgb <= 1e-8) || all(gives <= 0)) return 0;
  float share = flat ? p / (p * p + f.w * f.w) : 1 / p;
  return f.rgb * gives * share * passes(from, l, far * (1 - 1e-4));
}

struct Seen { float3 light, ink, n; float far; uint thing; float2 moved; };
float2 seen(Eye c, float3 p) {
  float3 v = p - c.p.xyz; float z = -dot(v, c.z.xyz);
  return float2(dot(v, c.x.xyz) / (z * c.x.w), -dot(v, c.y.xyz) / (z * c.y.w));
}
/** One way light could have come to a dot. Its colour is apart from the light on it, so smoothing doesn't blur a picture. */
Seen path(float3 o, float3 d) {
  Seen s = {}; s.ink = 1; s.thing = 0xffffffffu; s.n = -d;
  float3 left = 1, light = 0; float was = -1; bool looked = false; uint turns = 0;
  for (uint i = 0; i < job.bounces + 24 && turns < job.bounces; i++) {
    Hit h; bool any = meets(o, d, FAR, false, h);
    if (was > 0) light += left * lamp(o, d, any ? h.t : FAR, was);
    if (!any) { if (looked) light += left * sky(d); break; }
    Place x = place(h, o, d);
    float on = max(1e-4, h.t * 1e-5) + 1e-6 * length(x.p);
    // the first thing there is what the dot is of, whether this way stops at it or goes on through
    if (s.thing == 0xffffffffu && x.opacity > 0.1) {
      s.far = distance(x.p, job.now.p.xyz); s.n = x.n; s.thing = h.thing;
      Thing g = things[h.thing]; uint4 t = triangles[h.triangle]; float3 w = float3(1 - h.uv.x - h.uv.y, h.uv);
      float4 p = float4(points[t.x].p.xyz * w.x + points[t.y].p.xyz * w.y + points[t.z].p.xyz * w.z, 1);
      s.moved = (seen(job.was, float3(dot(g.was[0], p), dot(g.was[1], p), dot(g.was[2], p))) - seen(job.now, x.p)) * 0.5;
    }
    if (chance() >= x.opacity) { o = x.p + d * on; continue; }
    if (!looked) { looked = true; s.ink = x.unlit || x.through > 0 ? 1 : max(lerp(x.ink, 1, 0.04), 0.02); }
    light += left * x.glow;
    if (x.unlit) { light += left * x.ink; break; }
    float3 v = -d;
    if (x.through > 0 && chance() < x.through) {
      if (x.out) left *= exp(-x.takes * h.t);
      float3 n = x.rough > 0.04 ? facet(x.n, x.rough * x.rough, v) : x.n;
      float k = x.out ? x.bends : 1 / x.bends, c = max(dot(n, v), 1e-4), in2 = 1 - k * k * (1 - c * c), f = 1;
      if (in2 > 0) {
        float z = sqrt(in2), a = (k * c - z) / (k * c + z), b = (c - k * z) / (c + k * z);
        f = 0.5 * (a * a + b * b);
      }
      if (chance() < f) { d = reflect(d, n); o = x.p + x.flat * on; }
      else { d = normalize(d * k + n * (k * c - sqrt(in2))); o = x.p - x.flat * on; if (!x.out) left *= x.ink; }
      was = 1e6;  // as good as a mirror: a lamp in it is seen as it is
    } else {
      o = x.p + x.flat * on;
      light += left * lit(x, v, o);
      d = bounce(x, v);
      float4 f = sends(x, v, d);
      if (f.w <= 0) break;
      left *= f.rgb / f.w; was = f.w; turns++;
    }
    if (i > 2) {
      float keep = min(max(left.x, max(left.y, left.z)), 0.95);
      if (chance() >= keep) break;
      left /= keep;
    }
  }
  s.light = light; if (!looked) s.thing = 0xffffffffu;
  return s;
}

float bright(float3 c) { return dot(c, float3(0.3, 0.6, 0.1)); }
uint2 packed(float4 c) { uint4 h = f32tof16(c); return uint2(h.x | (h.y << 16), h.z | (h.w << 16)); }
float4 opened(uint2 p) { return f16tof32(uint4(p.x & 0xffff, p.x >> 16, p.y & 0xffff, p.y >> 16)); }
uint facing(float3 n) {
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  float2 s = float2(n.x >= 0 ? 1.0 : -1.0, n.y >= 0 ? 1.0 : -1.0), p = n.z >= 0 ? n.xy : (1 - abs(n.yx)) * s;
  uint2 q = uint2(round((p * 0.5 + 0.5) * 65535)); return q.x | (q.y << 16);
}
float3 faces(uint u) {
  float2 p = float2(u & 0xffff, u >> 16) / 65535.0 * 2 - 1; float3 n = float3(p, 1 - abs(p.x) - abs(p.y));
  float t = saturate(-n.z); n.x += n.x >= 0 ? -t : t; n.y += n.y >= 0 ? -t : t; return normalize(n);
}
uint coloured(float4 c) { uint4 b = uint4(round(sqrt(saturate(c)) * 255)); return b.x | (b.y << 8) | (b.z << 16) | (b.w << 24); }
float4 colour(uint u) { float4 c = float4(u & 255, (u >> 8) & 255, (u >> 16) & 255, u >> 24) / 255.0; return c * c; }

[shader("compute")] [numthreads(8, 8, 1)]
void trace(uint3 part : SV_DispatchThreadID) {
  // some rows at a time, or a slow chip's driver would think it had stopped
  uint3 id = part + uint3(0, job.step, 0);
  if (id.x >= job.w || id.y >= job.h) return;
  dice = pcg(id.y * job.w + id.x + pcg(job.seed * 9781u + 1u));
  float3 light = 0, ink = 0; float there = 0, square = 0; Seen first = {}; first.thing = 0xffffffffu; first.n = job.now.z.xyz;
  for (uint i = 0; i < job.paths; i++) {
    // spread evenly over the dot, the same in each, so an edge is clean. The first goes through its middle
    float2 within = job.paths == 1 ? float2(chance(), chance()) : frac(0.5 + float(i) * float2(0.7548776662, 0.5698402910));
    float2 q = (float2(id.xy) + within) / float2(job.w, job.h) * 2 - 1;
    Eye c = job.now;
    Seen s = path(c.p.xyz, normalize(c.x.xyz * (q.x * c.x.w) - c.y.xyz * (q.y * c.y.w) - c.z.xyz));
    if (s.thing == 0xffffffffu) continue;
    if (there == 0) first = s;
    there++; ink += s.ink;
    if (all(isfinite(s.light))) { float3 l = min(s.light, 24 * s.ink); light += l; square += bright(l) * bright(l); }
  }
  float k = 1 / max(there, 1); Dot x = {}; ink = max(ink * k, 0.02);
  x.light = packed(float4(light * k / ink, 1)); x.facing = facing(first.n); x.far = there > 0 ? first.far : FAR;
  uint2 m = f32tof16(first.moved); x.moved = m.x | (m.y << 16); x.thing = first.thing; x.ink = coloured(float4(ink, there / job.paths));
  float mean = bright(light) * k; x.luck = max(square * k - mean * mean, 0) * k / max(bright(ink) * bright(ink), 1e-4);
  dots[id.y * job.w + id.x] = x;
}

// ---- made smooth, on WebGPU everywhere
[[vk::binding(9)]] StructuredBuffer<Dot> before;         // the frame before this
[[vk::binding(10)]] RWStructuredBuffer<uint2> from;
[[vk::binding(11)]] RWStructuredBuffer<uint2> to;
[[vk::binding(12)]] [format("rgba16f")] WTexture2D<float4> shown;
[[vk::binding(13)]] [format("r32f")] WTexture2D<float> depth;

/** What was seen here a frame ago is kept where it's still the same thing. Only a game has one: a film's frames each stand by
 *  themselves, so it looks the same whichever of them is made first. */
[shader("compute")] [numthreads(8, 8, 1)]
void keep(uint3 id : SV_DispatchThreadID) {
  if (id.x >= job.w || id.y >= job.h) return;
  int2 p = int2(id.xy), size = int2(job.w, job.h); uint at = id.y * job.w + id.x;
  Dot x = dots[at]; float3 c = opened(x.light).rgb, sum = 0, square = 0, most = 0, next = 0; float n = 1, alike = 0, luck = x.luck;
  if (x.thing == 0xffffffffu) { to[at] = x.light; return; }
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    int2 s = clamp(p + int2(i, j), 0, size - 1); Dot y = dots[uint(s.y) * job.w + uint(s.x)];
    float3 k = opened(y.light).rgb; sum += k; square += k * k;
    if (y.thing == x.thing && (i != 0 || j != 0)) {
      if (bright(k) > bright(most)) { next = most; most = k; } else if (bright(k) > bright(next)) next = k;
      alike++; luck += y.luck;
    }
  }
  // one dot far brighter than all those round it is luck, not light
  bool unsure = job.paths == 1 || sqrt(x.luck) > 0.2 * bright(c);
  if (unsure && alike > 3 && bright(c) > bright(next)) c = next;
  float3 many = sum / 9;
  // with one way tried there's nothing to tell its luck by but the dots round it
  luck = job.paths > 1 ? luck / (alike + 1) : bright(max(square / 9 - many * many, 0));
  float2 q = f16tof32(uint2(x.moved & 0xffff, x.moved >> 16)) * float2(size) + float2(p);
  int2 r = int2(round(q));
  if (job.first == 0 && all(r >= 0) && all(r < size)) {
    uint b = uint(r.y) * job.w + uint(r.x); Dot y = before[b];
    if (y.thing == x.thing && dot(faces(y.facing), faces(x.facing)) > 0.8) {
      sum /= 9; float3 wide = sqrt(max(square / 9 - sum * sum, 0)) * 2.5 + 0.02; float4 old = opened(from[b]);
      n = min(old.w + 1, 24); c = lerp(clamp(old.rgb, sum - wide, sum + wide), c, 1 / n);
    }
  }
  // in the place of where it was, which is done with: the dots round it still read its own luck
  dots[at].moved = asuint(sqrt(luck / n));
  to[at] = packed(float4(c, n));
}
/** Neighbours that are alike share their light. */
[shader("compute")] [numthreads(8, 8, 1)]
void share(uint3 id : SV_DispatchThreadID) {
  if (id.x >= job.w || id.y >= job.h) return;
  static const float near[3] = {0.375, 0.25, 0.0625};
  int2 p = int2(id.xy), size = int2(job.w, job.h); uint at = id.y * job.w + id.x;
  Dot x = dots[at]; float4 c = opened(from[at]);
  if (x.thing == 0xffffffffu) { to[at] = from[at]; return; }
  float3 n = faces(x.facing), sum = c.rgb * 0.140625; float all = 0.140625, l = bright(c.rgb);
  float loose = 4 * asfloat(x.moved) / sqrt(float(job.step)) + 0.01 * l + 1e-4;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    int2 q = p + int2(i, j) * int(job.step);
    if ((i == 0 && j == 0) || any(q < 0) || any(q >= size)) continue;
    uint k = uint(q.y) * job.w + uint(q.x); Dot y = dots[k];
    if (y.thing != x.thing) continue;
    float3 d = opened(from[k]).rgb;
    float w = near[abs(i)] * near[abs(j)] * pow(saturate(dot(n, faces(y.facing))), 64.0) *
      exp(-abs(x.far - y.far) / (x.far * 0.02 * float(job.step) + 1e-4) - abs(l - bright(d)) / loose);
    sum += d * w; all += w;
  }
  to[at] = packed(float4(sum / all, c.w));
}
/** The light on it in its colour, as much of it as it covers, and how far off it is for what's drawn after. */
[shader("compute")] [numthreads(8, 8, 1)]
void show(uint3 id : SV_DispatchThreadID) {
  if (id.x >= job.w || id.y >= job.h) return;
  uint at = id.y * job.w + id.x; Dot x = dots[at]; float4 ink = colour(x.ink);
  float2 q = (float2(id.xy) + 0.5) / float2(job.w, job.h) * 2 - 1; Eye e = job.now;
  float slant = 1 / length(float3(q.x * e.x.w, q.y * e.y.w, 1));
  shown.Store(id.xy, float4(opened(from[at]).rgb * ink.rgb, ink.a));
  depth.Store(id.xy, x.thing == 0xffffffffu ? FAR : x.far * slant);
}
