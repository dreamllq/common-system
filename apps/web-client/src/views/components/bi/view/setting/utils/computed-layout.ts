import { GridLayout, GridLayoutItem } from '../type';

type Position = { x: number, y: number };
type Size = Pick<GridLayoutItem, 'x' | 'y' | 'w' | 'h'>;

function calculateLayout(blocks: GridLayout, gridColumns = 12): GridLayout {
  const sortedBlocks = sortBlocksByPriority(blocks);
  const existingBlocks: GridLayoutItem[] = [];
  const result: GridLayoutItem[] = [];

  for (const block of sortedBlocks) {
    let newX: number;
    let newY: number;

    if (block.static) {
      existingBlocks.push({ ...block });
      result.push({ ...block });
      continue;
    }

    if (block.dragging) {
      const newPosition = findNewPosition(block, existingBlocks);
      newX = newPosition.x;
      newY = newPosition.y;
    } else {
      const newPosition = findPositionForOtherBlock(block, existingBlocks);
      newX = newPosition.x;
      newY = newPosition.y;
    }

    const newBlock = {
      ...block,
      x: newX,
      y: newY 
    };
    existingBlocks.push(newBlock);
    result.push(newBlock);
  }

  return result;
}

function sortBlocksByPriority(blocks: GridLayout): GridLayout {
  return [...blocks].sort((a, b) => {
    if (a.static && !b.static) return -1;
    if (!a.static && b.static) return 1;
    if (a.dragging && !b.dragging) return -1;
    if (!a.dragging && b.dragging) return 1;
    return 0;
  });
}

function isPositionValid(candidate: Size, existingBlocks: Size[]): boolean {
  for (const block of existingBlocks) {
    const cX1 = candidate.x;
    const cX2 = candidate.x + candidate.w - 1;
    const cY1 = candidate.y;
    const cY2 = candidate.y + candidate.h - 1;
    const bX1 = block.x;
    const bX2 = block.x + block.w - 1;
    const bY1 = block.y;
    const bY2 = block.y + block.h - 1;
    if (cX1 <= bX2 && cX2 >= bX1 && cY1 <= bY2 && cY2 >= bY1) {
      return false;
    }
  }
  return true;
}

function findNewPosition(block: GridLayoutItem, existingBlocks: GridLayoutItem[]): Position {
  if (isPositionValid(block, existingBlocks)) {
    return {
      x: block.x,
      y: block.y 
    };
  }

  let maxRight = 0;
  for (const existing of existingBlocks) {
    if (existing.y <= block.y + block.h - 1 && existing.y + existing.h - 1 >= block.y) {
      const endX = existing.x + existing.w;
      if (endX > maxRight) {
        maxRight = endX;
      }
    }
  }

  const newX = maxRight;
  if (newX + block.w <= 12) {
    const tempBlock = {
      x: newX,
      y: block.y,
      w: block.w,
      h: block.h 
    };
    if (isPositionValid(tempBlock, existingBlocks)) {
      return {
        x: newX,
        y: block.y 
      };
    }
  }

  let newY = block.y + 1;
  while (true) {
    const possibleX = findAvailableXInRow(newY, block.w, block.h, existingBlocks);
    if (possibleX !== null) {
      const candidate = {
        x: possibleX,
        y: newY,
        w: block.w,
        h: block.h 
      };
      if (isPositionValid(candidate, existingBlocks)) {
        return candidate;
      }
    }
    newY++;
  }
}

function findAvailableXInRow(y: number, w: number, h: number, existingBlocks: Size[]): number | null {
  let x = 0;
  while (x <= 12 - w) {
    const candidateBlock = {
      x,
      y,
      w,
      h 
    };
    if (isPositionValid(candidateBlock, existingBlocks)) {
      return x;
    }
    x++;
  }
  return null;
}

function findPositionForOtherBlock(block: GridLayoutItem, existingBlocks: GridLayoutItem[]): Position {
  if (isPositionValid(block, existingBlocks)) {
    return {
      x: block.x,
      y: block.y 
    };
  }

  let bestY: number | null = null;
  let bestX: number | null = null;
  for (let y = 0; y < 1000; y++) {
    const possibleX = findAvailableXInRow(y, block.w, block.h, existingBlocks);
    if (possibleX !== null) {
      const candidate = {
        x: possibleX,
        y,
        w: block.w,
        h: block.h 
      };
      if (isPositionValid(candidate, existingBlocks)) {
        if (bestY === null || y < bestY) {
          bestY = y;
          bestX = possibleX;
        }
      }
    }
  }

  if (bestY !== null && bestX !== null) {
    return {
      x: bestX,
      y: bestY 
    };
  }

  return {
    x: 0,
    y: existingBlocks.length 
  };
}

export const computedLayout = calculateLayout;
