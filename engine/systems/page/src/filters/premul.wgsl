@group(0) @binding(0) var src: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
    let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
    return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
fn linear(c: vec3f) -> vec3f {
    return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
}
// premultiplied in the encoded values (as bevy_ui's page holds them); the target's sRGB view encodes what's written
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
    let c = textureLoad(src, vec2i(p.xy), 0);
    return vec4f(linear(c.rgb * c.a), c.a);
}
@fragment fn fs_straight(@builtin(position) p: vec4f) -> @location(0) vec4f {
    let c = textureLoad(src, vec2i(p.xy), 0);
    return vec4f(linear(c.rgb), c.a);
}
fn encoded(c: vec3f) -> vec3f {
    return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}
// a camera's picture (premultiplied in its stored, sRGB-encoded values) made straight as raea's render makes its
// layered 3D (sdk/react motion.rs scene_straight): its alpha the largest of its four values, so light left in the
// clear (a sky, a glow) keeps; read decoded through an sRGB view, written through one
@fragment fn fs_unpremul(@builtin(position) p: vec4f) -> @location(0) vec4f {
    let c = textureLoad(src, vec2i(p.xy), 0);
    let e = round(encoded(c.rgb) * 255.0);
    let a = max(max(e.r, e.g), max(e.b, round(c.a * 255.0)));
    if c.a >= 1.0 || a == 0.0 {
        return c;
    }
    return vec4f(linear(min(floor((e * 255.0 + floor(a / 2.0)) / a), vec3f(255.0)) / 255.0), a / 255.0);
}
// a page cut at its footage (split.rs): what's under it, the footage, what's over it, blended as Vello does (premultiplied,
// in the encoded values), the footage sampled as its fine.wgsl samples an image at IMAGE_QUALITY_MEDIUM
struct Footage { at: vec4f, texel: vec4f, size: vec2f, origin: vec2f }
@group(0) @binding(1) var over: texture_2d<f32>;
@group(0) @binding(2) var footage: texture_2d<f32>;
@group(0) @binding(3) var<uniform> f: Footage;
fn premultiplied(c: vec4f) -> vec4f {
    return vec4f(c.rgb * c.a, c.a);
}
fn texel(at: vec2f) -> vec4f {
    return premultiplied(textureLoad(footage, vec2i(at + f.origin), 0));
}
@fragment fn fs_footage(@builtin(position) p: vec4f) -> @location(0) vec4f {
    var c = premultiplied(textureLoad(src, vec2i(p.xy), 0));
    if all(p.xy >= f.at.xy) && all(p.xy < f.at.zw) {
        let uv = p.xy * f.texel.xy + f.texel.zw - 0.5;
        let at = clamp(uv, vec2f(0.0), f.size - 1.0);
        let q = vec4f(floor(at), ceil(at));
        let t = fract(uv);
        let v = mix(mix(texel(q.xy), texel(q.xw), t.y), mix(texel(q.zy), texel(q.zw), t.y), t.x);
        c = c * (1.0 - v.a) + v;
    }
    let o = premultiplied(textureLoad(over, vec2i(p.xy), 0));
    c = c * (1.0 - o.a) + o;
    return vec4f(linear(c.rgb), c.a);
}
// the 3D under a whole page (live play's, which a window would show): its colour as stored, opaque, as a window
// presents it whatever alpha a material wrote (a Material's own shader may write any)
@fragment fn fs_opaque(@builtin(position) p: vec4f) -> @location(0) vec4f {
    return vec4f(textureLoad(src, vec2i(p.xy), 0).rgb, 1.0);
}
