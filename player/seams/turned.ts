// What a decoded picture needs before it can be drawn, whatever it's drawn with.
/** Which way the file's own picture lies: its corner, and the way across and down, for each turn a phone gives it. */
export const TURNED: Record<number, number[]> = {
  0: [1, 0, 0, 1, 0, 0],
  90: [0, -1, 1, 0, 0, 1],
  180: [-1, 0, 0, -1, 1, 1],
  270: [0, 1, -1, 0, 1, 0],
};
/** Chrome on a Mac gives WebGPU what the chip decodes through Apple's own curve for video, a gamma of 1.961, and only
 *  that: WebGL, and a picture decoded in software, have it as it's written. */
export const apple = ({ format }: VideoFrame) =>
  format === "NV12" && /Mac OS X.* Chrome\//.test(navigator.userAgent);
