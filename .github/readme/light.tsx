// The README's picture of `rays`: the same scene drawn as usual, then with its light followed.
import { film } from "raea";

const orange = "#ff6a13",
  cream = "#ffe3c2";
const Orange = (p: { at: [number, number, number]; r?: number }) => (
  <mesh position={p.at} scale={p.r ?? 0.62}>
    <sphereGeometry args={[1, 96, 64]} />
    <meshStandardMaterial color={orange} roughness={0.42} />
  </mesh>
);
export default film({
  width: 1200,
  height: 900,
  fps: 30,
  frames: 1,
  rays: process.env.RAYS ? +process.env.RAYS : undefined,
  view: () => (
    <>
      <perspectiveCamera args={[32]} position={[0.4, 2.1, 8.4]} lookAt={[0, 0.95, 0]} />
      <hemisphereLight args={["#fff1e0", "#7a4a2a", 0.55]} />
      <rectAreaLight
        args={["#fff0dc", 14, 3.2, 3.2]}
        position={[-3.6, 5.2, 3.4]}
        lookAt={[0, 0.6, 0]}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color={cream} roughness={0.32} />
      </mesh>
      <mesh position={[0, 6, -3.2]}>
        <planeGeometry args={[30, 14]} />
        <meshStandardMaterial color={cream} roughness={0.9} />
      </mesh>
      <Orange at={[-1.75, 0.62, 0.3]} />
      <Orange at={[-0.75, 0.62, -0.75]} />
      <Orange at={[2.15, 0.45, 0.95]} r={0.45} />
      <mesh position={[1.25, 1.05, -0.55]}>
        <sphereGeometry args={[1.05, 128, 96]} />
        <meshStandardMaterial color="#ffffff" metalness={1} roughness={0.03} />
      </mesh>
      <mesh position={[0.05, 0.7, 1.15]}>
        <sphereGeometry args={[0.7, 128, 96]} />
        <meshPhysicalMaterial color="#ffffff" transmission={1} ior={1.5} roughness={0} />
      </mesh>
    </>
  ),
});
