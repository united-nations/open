/* Squarified treemap layout (Bruls, Huizing and van Wijk, 2000): rows of
 * cells along the shorter side, each row closed when the next cell would
 * make the worst aspect ratio of the row worse. Items must be sorted by
 * value, largest first. Coordinates are in the units of width and height. */

export type Box = { x: number; y: number; width: number; height: number };

export function squarify<T>(
  items: readonly { value: number; data: T }[],
  box: Box,
): (Box & { data: T })[] {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  if (!items.length || total <= 0 || box.width <= 0 || box.height <= 0)
    return [];
  const scale = (box.width * box.height) / total;
  const areas = items.map((item) => ({
    area: Math.max(0, item.value) * scale,
    data: item.data,
  }));
  const out: (Box & { data: T })[] = [];
  let free = { ...box };
  let row: typeof areas = [];

  const worst = (list: typeof areas, side: number) => {
    const sum = list.reduce((acc, item) => acc + item.area, 0);
    if (sum <= 0) return Infinity;
    let max = 0;
    let min = Infinity;
    for (const item of list) {
      max = Math.max(max, item.area);
      min = Math.min(min, item.area);
    }
    const s2 = side * side;
    const sum2 = sum * sum;
    return Math.max((s2 * max) / sum2, sum2 / (s2 * Math.max(min, 1e-9)));
  };

  const layoutRow = (list: typeof areas) => {
    const sum = list.reduce((acc, item) => acc + item.area, 0);
    const horizontal = free.width >= free.height;
    if (horizontal) {
      // A column at the left of the free box.
      const width = free.height > 0 ? sum / free.height : 0;
      let y = free.y;
      for (const item of list) {
        const height = width > 0 ? item.area / width : 0;
        out.push({ x: free.x, y, width, height, data: item.data });
        y += height;
      }
      free = {
        x: free.x + width,
        y: free.y,
        width: Math.max(0, free.width - width),
        height: free.height,
      };
    } else {
      // A row at the top of the free box.
      const height = free.width > 0 ? sum / free.width : 0;
      let x = free.x;
      for (const item of list) {
        const width = height > 0 ? item.area / height : 0;
        out.push({ x, y: free.y, width, height, data: item.data });
        x += width;
      }
      free = {
        x: free.x,
        y: free.y + height,
        width: free.width,
        height: Math.max(0, free.height - height),
      };
    }
  };

  for (const item of areas) {
    const side = Math.min(free.width, free.height);
    if (!row.length || worst([...row, item], side) <= worst(row, side)) {
      row.push(item);
    } else {
      layoutRow(row);
      row = [item];
    }
  }
  if (row.length) layoutRow(row);
  return out;
}
