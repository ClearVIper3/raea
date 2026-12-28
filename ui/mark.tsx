// A logo as it's shown everywhere, framed by frame.ts from what's in the picture.
import { createMemo, createSignal } from "solid-js";
import { type Framed, frame } from "./frame.ts";

const SIDE = 64,
  seen = new Map<string, Framed>();

function look(img: HTMLImageElement): Framed {
  const by = SIDE / Math.max(img.naturalWidth, img.naturalHeight, 1),
    [w, h] = [img.naturalWidth, img.naturalHeight].map((n) => Math.max(4, Math.round(n * by))),
    pen = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE }).getContext(
      "2d",
      { willReadFrequently: true },
    )!;
  pen.drawImage(img, Math.floor((SIDE - w) / 2), Math.floor((SIDE - h) / 2), w, h);
  return frame(pen.getImageData(0, 0, SIDE, SIDE).data, SIDE, w, h);
}

export const Mark = (p: { src: string; onNone?: () => void }) => {
  const [looked, setLooked] = createSignal(0),
    is = createMemo(() => {
      looked();
      return seen.get(p.src);
    });
  return (
    <span class={["mark", { there: !!is() }]} style={{ background: is()?.on }}>
      <img
        src={p.src}
        alt=""
        class={{ whole: !!is() && !is()!.how }}
        style={{ transform: is()?.how }}
        loading="lazy"
        onError={() => p.onNone?.()}
        onLoad={(e) => {
          try {
            seen.set(p.src, look(e.currentTarget));
          } catch {
            seen.set(p.src, {});
          }
          setLooked((n) => n + 1);
        }}
      />
    </span>
  );
};
