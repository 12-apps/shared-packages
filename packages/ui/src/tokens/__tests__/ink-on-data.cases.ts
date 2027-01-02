import { describe, expect, it } from 'vitest';

import { inkOnData } from '../ink-among';
import { exactSeen } from './measure';

type DataTheme = Parameters<typeof inkOnData>[0];

/** The ink on a colour the data brings, at the number the theme declares (FUT-8239): the same cases for MUI's theme and `UiTheme`. */
export function inkOnDataCases(themeAt: (contrast?: { text?: number; nonText?: number }) => DataTheme): void {
  describe('inkOnData', () => {
    it('returns the first ink that reads, byte for byte, though a later one reads better', () => {
      const first = 'rgba(0, 0, 0, 0.87)';
      expect(inkOnData(themeAt(), '#ffe0b2', [first, '#000'])).toBe(first);
      expect(inkOnData(themeAt(), '#ffe0b2', ['#ffcc80', first])).toBe(first);
    });

    it('writes in black where white makes 3 and not 4.5', () => {
      expect(exactSeen('#fff', '#2196f3')).toBeGreaterThan(3);
      expect(exactSeen('#fff', '#2196f3')).toBeLessThan(4.5);
      expect(inkOnData(themeAt(), '#2196f3', ['#fff'])).toBe('#000');
      expect(inkOnData(themeAt(), '#2196f3', [])).toBe('#000');
    });

    it('asks for the number of a strict theme', () => {
      const ink = '#1565c0';
      expect(exactSeen(ink, '#ffffff')).toBeGreaterThan(4.5);
      expect(exactSeen(ink, '#ffffff')).toBeLessThan(7);
      expect(inkOnData(themeAt(), '#ffffff', [ink])).toBe(ink);
      expect(inkOnData(themeAt({ text: 7 }), '#ffffff', [ink])).toBe('#000');
      expect(inkOnData(themeAt({ text: 7 }), '#1a237e', [ink])).toBe('#fff');
    });

    it('gives the absolute that reads best where none makes the number', () => {
      // 7 is out of reach of both on a mid grey.
      expect(inkOnData(themeAt({ text: 7 }), '#777777', ['#888888'])).toBe('#000');
      expect(inkOnData(themeAt({ text: 7 }), '#707070', ['#888888'])).toBe('#fff');
    });

    it('holds an icon at the number of a mark', () => {
      expect(inkOnData(themeAt(), '#2196f3', ['#fff'], 'nonText')).toBe('#fff');
      expect(inkOnData(themeAt({ nonText: 4.5 }), '#2196f3', ['#fff'], 'nonText')).toBe('#000');
    });
  });
}
