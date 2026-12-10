import { DuelmonMoveAvailability, DuelmonMovePp } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

const MOVE = 'ember-burst';
const OTHER_MOVE = 'tackle';

describe('DuelmonMoveAvailability', () => {
	it('keeps a Move available while it has uses left', () => {
		const state = DuelmonMovePp.fromPrimitives([
			{ current: 1, max: 25, moveId: MOVE },
			{ current: 25, max: 25, moveId: OTHER_MOVE },
		]);

		expect(DuelmonMoveAvailability.isAvailable(state, MOVE)).toBe(true);
		expect(DuelmonMoveAvailability.isAvailable(state, OTHER_MOVE)).toBe(true);
	});

	it('makes a Move unavailable when its current uses reach zero', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 0, max: 25, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.isAvailable(state, MOVE)).toBe(false);
	});

	it('reads the current uses instead of the catalog maximum', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 0, max: 64, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.isAvailable(state, MOVE)).toBe(false);
	});

	it('does not apply the rule of one Move to another', () => {
		const state = DuelmonMovePp.fromPrimitives([
			{ current: 0, max: 25, moveId: MOVE },
			{ current: 35, max: 35, moveId: OTHER_MOVE },
		]);

		expect(DuelmonMoveAvailability.isAvailable(state, MOVE)).toBe(false);
		expect(DuelmonMoveAvailability.isAvailable(state, OTHER_MOVE)).toBe(true);
	});

	it('keeps a Move without a record available', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 0, max: 25, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.isAvailable(state, OTHER_MOVE)).toBe(true);
	});

	it('keeps every Move available when the combat does not track Move PP', () => {
		expect(DuelmonMoveAvailability.isAvailable(undefined, MOVE)).toBe(true);
	});

	it('explains a rejection in player language', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 0, max: 25, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.unavailableReason(state, MOVE)).toBe('Move "ember-burst" has no uses left');
	});

	it('has no reason for an available Move', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 1, max: 25, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.unavailableReason(state, MOVE)).toBeUndefined();
	});

	it('is deterministic for the same state', () => {
		const state = DuelmonMovePp.fromPrimitives([{ current: 0, max: 25, moveId: MOVE }]);

		expect(DuelmonMoveAvailability.unavailableReason(state, MOVE)).toBe(
			DuelmonMoveAvailability.unavailableReason(state, MOVE)
		);
	});
});
