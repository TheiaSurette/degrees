import type { Graph } from "./graph";
export const demo: Graph = {
  viewer: "maya",
  people: [
    ["maya", "Maya Chen"],
    ["jules", "Jules Rivera"],
    ["alex", "Alex Morgan"],
    ["imani", "Imani Reed"],
    ["theo", "Theo Park"],
    ["sam", "Sam Ortiz"],
    ["robin", "Robin Lee"],
  ].map(([id, name]) => ({ id, name, handle: id })),
  links: [
    ["maya", "jules", "bandmates"],
    ["maya", "alex", "former coworkers"],
    ["maya", "imani", "neighbors"],
    ["maya", "theo", "book club"],
    ["jules", "imani", "choir friends"],
    ["jules", "sam", "studio mates"],
    ["alex", "sam", "cycling club"],
  ].map(([a, b, label]) => ({ a, b, labels: [label] })),
};
