// Footage with words over it that stand still, that move and that fade, and a card at its end with none under it.
import { film, Part, useFrame } from "raea";
import clip from "./clip.mp4";
const box = { position: "absolute", width: 200, height: 60, borderRadius: 12 } as const;
const Moving = () => {
  const f = useFrame();
  return (
    <div
      style={{
        ...box,
        left: 40,
        top: 200,
        background: "#ff2040",
        translate: `${f() * 5.3} 0`,
        opacity: Math.min(1, f() / 10),
      }}
    />
  );
};
export default film({
  width: 640,
  height: 368,
  fps: 30,
  frames: 105,
  view: () => (
    <>
      <Part from={0} frames={75}>
        <video src={clip} style={{ position: "absolute", inset: 0, width: 640, height: 368 }} />
        <div style={{ ...box, left: 31, top: 41, width: 333, background: "#f9f104" }} />
      </Part>
      <Part from={10} frames={50}>
        <Moving />
      </Part>
      <Part from={75} frames={30}>
        <div style={{ position: "absolute", inset: 0, background: "#1040c0" }} />
      </Part>
    </>
  ),
});
