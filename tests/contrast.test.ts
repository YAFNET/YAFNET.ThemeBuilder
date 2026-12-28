import { describe, expect, it } from 'vitest';

import { contrast, parseColor } from '../src/contrast';

describe('contrast', () => {
  it('reads the colors of the browser', () => {
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
    expect(parseColor('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3, 0.5]);
    expect(parseColor('color(srgb 1 0 0 / 0.5)')).toEqual([255, 0, 0, 0.5]);
    expect(parseColor('none')).toBeNull();
  });

  it('is 21 for black on white and 1 for the same color', () => {
    expect(contrast([0, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(21);
    expect(contrast([9, 9, 9, 1], [9, 9, 9, 1])).toBeCloseTo(1);
  });

  it('mixes a transparent text with its background', () => {
    expect(contrast([0, 0, 0, 0.5], [255, 255, 255, 1])).toBeCloseTo(3.98, 1);
  });
});
