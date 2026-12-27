// What a tag takes: a page element's style and attributes, a Three.js class's own properties, or one of raea's three.
import type * as THREE from "three/webgpu";
import type { Style, SoundProps, VideoProps, LookProps } from "./scene";

type Tuple<T> = T extends THREE.Vector3 | THREE.Euler ? [number, number, number] | number : T extends THREE.Vector2 ? [number, number] | number : T extends THREE.Color ? THREE.ColorRepresentation : T;
type Props<T> = { [K in keyof T]?: T[K] extends (...a: infer A) => unknown ? A | (K extends "lookAt" ? [number, number, number] : never) : Tuple<T[K]> };
type Three = { [K in keyof typeof THREE as K extends string ? Uncapitalize<K> : never]: (typeof THREE)[K] extends new (...a: infer A) => infer T ? Props<T> & { args?: Partial<A>; children?: unknown } : never };
type Tag = { style?: Style; class?: string; id?: string; depth?: number; children?: unknown };
type Html = Record<"div" | "span" | "p" | "h1" | "h2" | "h3" | "b" | "i" | "br" | "ul" | "li" | "svg" | "path" | "button", Tag & Record<string, unknown>> & { img: Tag & { src: string } };

export namespace JSX {
  // whatever Solid takes as a child, and what a Three.js property holds
  type Element = any;
  interface ElementChildrenAttribute { children: unknown }
  interface IntrinsicElements extends Omit<Three, keyof Html>, Html { video: VideoProps; sound: SoundProps; look: LookProps }
}
