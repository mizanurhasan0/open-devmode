import { BoxRect, MeasurementLine, MeasurementResult } from '@/types/design';

/**
 * Computes smart redline distance lines between a selected box and a hovered box.
 * Handles both disjoint boxes (gap) and nested boxes (inner padding/inset).
 */
export function measureDistance(
  selected: BoxRect,
  target: BoxRect
): MeasurementResult | null {
  if (
    selected.x === target.x &&
    selected.y === target.y &&
    selected.width === target.width &&
    selected.height === target.height
  ) {
    return null;
  }

  const lines: MeasurementLine[] = [];
  const sRight = selected.x + selected.width;
  const sBottom = selected.y + selected.height;
  const tRight = target.x + target.width;
  const tBottom = target.y + target.height;

  const sMidX = selected.x + selected.width / 2;
  const sMidY = selected.y + selected.height / 2;

  const isSelectedInsideTarget =
    selected.x >= target.x &&
    selected.y >= target.y &&
    sRight <= tRight &&
    sBottom <= tBottom;

  const isTargetInsideSelected =
    target.x >= selected.x &&
    target.y >= selected.y &&
    tRight <= sRight &&
    tBottom <= sBottom;

  if (isSelectedInsideTarget || isTargetInsideSelected) {
    const inner = isSelectedInsideTarget ? selected : target;
    const outer = isSelectedInsideTarget ? target : selected;
    const iMidX = inner.x + inner.width / 2;
    const iMidY = inner.y + inner.height / 2;

    const top = Math.round(inner.y - outer.y);
    const bottom = Math.round(outer.y + outer.height - (inner.y + inner.height));
    const left = Math.round(inner.x - outer.x);
    const right = Math.round(outer.x + outer.width - (inner.x + inner.width));

    if (top > 0) lines.push({ x1: iMidX, y1: outer.y, x2: iMidX, y2: inner.y, distance: top, orientation: 'vertical' });
    if (bottom > 0) lines.push({ x1: iMidX, y1: inner.y + inner.height, x2: iMidX, y2: outer.y + outer.height, distance: bottom, orientation: 'vertical' });
    if (left > 0) lines.push({ x1: outer.x, y1: iMidY, x2: inner.x, y2: iMidY, distance: left, orientation: 'horizontal' });
    if (right > 0) lines.push({ x1: inner.x + inner.width, y1: iMidY, x2: outer.x + outer.width, y2: iMidY, distance: right, orientation: 'horizontal' });

    return { lines, targetBounds: target };
  }

  // Horizontal gap
  if (sRight < target.x) {
    lines.push({
      x1: sRight,
      y1: sMidY,
      x2: target.x,
      y2: sMidY,
      distance: Math.round(target.x - sRight),
      orientation: 'horizontal',
    });
  } else if (tRight < selected.x) {
    lines.push({
      x1: tRight,
      y1: sMidY,
      x2: selected.x,
      y2: sMidY,
      distance: Math.round(selected.x - tRight),
      orientation: 'horizontal',
    });
  }

  // Vertical gap
  if (sBottom < target.y) {
    lines.push({
      x1: sMidX,
      y1: sBottom,
      x2: sMidX,
      y2: target.y,
      distance: Math.round(target.y - sBottom),
      orientation: 'vertical',
    });
  } else if (tBottom < selected.y) {
    lines.push({
      x1: sMidX,
      y1: tBottom,
      x2: sMidX,
      y2: selected.y,
      distance: Math.round(selected.y - tBottom),
      orientation: 'vertical',
    });
  }

  return { lines, targetBounds: target };
}
