// Stable UV coordinates. Each row corresponds to one 2 x 2 portrait texture.
// Columns run from top left to bottom right, always in reading order.
export const plates: readonly (readonly number[])[] = [
  [0, 11, 2, 1],
  [18, 7, 3, 22],
  [15, 53, 10, 51],
  [4, 5, 6, 8],
  [9, 12, 13, 14],
  [16, 17, 24, 25],
  [19, 20, 21, 23],
  [26, 27, 28, 29],
  [30, 31, 32, 33],
  [34, 36, 37, 38],
  [39, 40, 41, 42],
  [43, 44, 45, 46],
  [48, 49, 50, 55],
  [56, 57, 58, 59],
  [35, 52, 54, 360],
  [364, 415, 464, 469],
  [499, 506, 527, 552],
  [47, 388, 393, 597],
  [599, 365, 367, 372],
  [374, 375, 404, 408],
  [429, 435, 443, 444],
  [452, 471, 480, 495],
  [497, 504, 525, 528],
  [530, 540, 546, 556],
  [564, 572, 576, 578],
]
const platesById = new Map(plates.flat().map((id, index) => [id, index]))
export function faceFor(id: number) {
  const visage = platesById.get(id)
  if (visage === undefined) throw new Error('武将未配置面部原画')
  return { visage, atlas: 'visage-' + String.fromCharCode(97 + Math.floor(visage / 4)) }
}
