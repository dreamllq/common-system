import { describe, expect, it } from 'vitest';
import { GridLayoutItem } from '../type';
import { computedLayout } from './computed-layout';

const block = (
  uuid: string,
  x: number,
  y: number,
  w = 2,
  h = 1,
  extra: Partial<GridLayoutItem> = {}
): GridLayoutItem => ({ uuid, x, y, w, h, dragging: false, ...extra });

const position = (result: GridLayoutItem[], uuid: string) => {
  const item = result.find((entry) => entry.uuid === uuid);
  return item ? { x: item.x, y: item.y } : undefined;
};

describe('computedLayout', () => {
  it('keeps blocks that do not overlap where they are', () => {
    const result = computedLayout([block('a', 0, 0), block('b', 4, 0), block('c', 0, 1)]);

    expect(result.map(({ uuid, x, y }) => ({ uuid, x, y }))).toEqual([
      { uuid: 'a', x: 0, y: 0 },
      { uuid: 'b', x: 4, y: 0 },
      { uuid: 'c', x: 0, y: 1 }
    ]);
  });

  it('returns new arrays and objects and leaves the input untouched', () => {
    const input = [block('a', 0, 0), block('dragged', 0, 0, 2, 1, { dragging: true })];
    const snapshot = JSON.parse(JSON.stringify(input));

    const result = computedLayout(input);

    expect(result).not.toBe(input);
    result.forEach((item, index) => expect(item).not.toBe(input[index]));
    expect(input).toEqual(snapshot);
  });

  it('never moves static blocks even when they overlap each other', () => {
    const result = computedLayout([
      block('a', 0, 0),
      block('s1', 0, 0, 2, 1, { static: true }),
      block('s2', 0, 0, 2, 1, { static: true })
    ]);

    expect(position(result, 's1')).toEqual({ x: 0, y: 0 });
    expect(position(result, 's2')).toEqual({ x: 0, y: 0 });
    expect(result.slice(0, 2).map((item) => item.uuid)).toEqual(['s1', 's2']);
  });

  it('moves a regular block away from a static block', () => {
    const result = computedLayout([block('a', 0, 0), block('s1', 0, 0, 2, 1, { static: true })]);

    expect(position(result, 'a')).toEqual({ x: 2, y: 0 });
  });

  it('keeps a dragged block on its drop position and pushes the overlapping block away', () => {
    const result = computedLayout([block('b', 0, 0), block('dragged', 0, 0, 2, 1, { dragging: true })]);

    expect(position(result, 'dragged')).toEqual({ x: 0, y: 0 });
    expect(position(result, 'b')).toEqual({ x: 2, y: 0 });
  });

  it('keeps a dragged block where it was dropped when the spot is free', () => {
    const result = computedLayout([block('b', 0, 0), block('dragged', 5, 2, 2, 1, { dragging: true })]);

    expect(position(result, 'dragged')).toEqual({ x: 5, y: 2 });
  });

  it('relocates the pushed block to the start of the row when the row is full', () => {
    const result = computedLayout([block('b', 10, 0), block('dragged', 10, 0, 2, 1, { dragging: true })]);

    expect(position(result, 'dragged')).toEqual({ x: 10, y: 0 });
    expect(position(result, 'b')).toEqual({ x: 0, y: 0 });
  });

  it('moves a dragged block next to the static block it was dropped on', () => {
    const result = computedLayout([
      block('s', 0, 0, 2, 1, { static: true }),
      block('dragged', 0, 0, 2, 1, { dragging: true })
    ]);

    expect(position(result, 'dragged')).toEqual({ x: 2, y: 0 });
  });

  it('moves a dragged block to the next free row when a static block leaves no room on the right', () => {
    const result = computedLayout([
      block('s', 10, 0, 2, 1, { static: true }),
      block('dragged', 10, 0, 2, 1, { dragging: true })
    ]);

    expect(position(result, 'dragged')).toEqual({ x: 0, y: 1 });
  });

  it('avoids static blocks that span several rows', () => {
    const result = computedLayout([
      block('s', 0, 0, 2, 2, { static: true }),
      block('dragged', 0, 1, 2, 1, { dragging: true })
    ]);

    expect(position(result, 'dragged')).toEqual({ x: 2, y: 1 });
  });

  it('moves an overlapping regular block to the first free spot', () => {
    const result = computedLayout([block('b', 0, 0), block('a', 1, 0)]);

    expect(position(result, 'a')).toEqual({ x: 2, y: 0 });
  });

  it('moves an overlapping regular block below a full row', () => {
    const result = computedLayout([block('b', 0, 0, 12, 1), block('a', 0, 0)]);

    expect(position(result, 'a')).toEqual({ x: 0, y: 1 });
  });

  it('handles an empty layout', () => {
    expect(computedLayout([])).toEqual([]);
  });
});
