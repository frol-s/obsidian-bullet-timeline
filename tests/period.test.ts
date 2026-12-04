import { describe, expect, it } from 'vitest';
import { parsePeriodLine } from '../src/period';

describe('parsePeriodLine', () => {
	it('starts a period with a name and an optional color, and ends one with a bare :::', () => {
		expect(parsePeriodLine('::: Renaissance')).toEqual({
			starts: true,
			name: 'Renaissance',
			color: null,
			unknownColor: null,
		});
		expect(parsePeriodLine('::: Industrial Revolution {orange}')).toEqual({
			starts: true,
			name: 'Industrial Revolution',
			color: 'orange',
			unknownColor: null,
		});
		expect(parsePeriodLine('::: {blue}')).toEqual({ starts: true, name: '', color: 'blue', unknownColor: null });
		expect(parsePeriodLine(':::')).toEqual({ starts: false, name: '', color: null, unknownColor: null });
		expect(parsePeriodLine('  :::  ')).toMatchObject({ starts: false });
	});

	it('reports a color that is not written exactly as listed', () => {
		expect(parsePeriodLine('::: Baroque {Orange}')).toMatchObject({ name: 'Baroque', color: null, unknownColor: 'Orange' });
		expect(parsePeriodLine('::: Baroque {}')).toMatchObject({ name: 'Baroque', color: null, unknownColor: '' });
	});

	it('keeps escaped braces and braces before the end in the name', () => {
		expect(parsePeriodLine('::: Set theory \\{ZFC\\}')).toMatchObject({ name: 'Set theory \\{ZFC\\}', color: null });
		expect(parsePeriodLine('::: {red} alert')).toMatchObject({ name: '{red} alert', color: null, unknownColor: null });
	});

	it('ignores every other line', () => {
		for (const line of [':::: Four colons', '- ::: In a bullet', 'Text ::: here', ':: Two colons']) {
			expect(parsePeriodLine(line)).toBeNull();
		}
	});
});
