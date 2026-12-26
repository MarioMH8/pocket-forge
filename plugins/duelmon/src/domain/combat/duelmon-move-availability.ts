import type { DuelmonMovePp } from './duelmon-move-pp';

/**
 * Availability rule for the Moves of a combatant.
 *
 * A Move is available only while its Move PP record has uses left. The rule
 * reads the current uses of the battle state, never the catalog maximum, and a
 * combat that does not track Move PP keeps every Move available. The selectable
 * Move list and the turn declaration read this same rule, so a Move cannot be
 * listed as selectable and then rejected, or the other way round. It never
 * picks a fallback Move when none is available: that case is out of Phase 2.
 */
class DuelmonMoveAvailability {
	/**
	 * Player-readable reason shared by the report and the rejection.
	 */
	static readonly NO_USES_REASON = 'no uses left';

	/**
	 * Whether a Move can be declared in the current combat state.
	 *
	 * @param movePp - Move PP state of the combatant, when it tracks it.
	 * @param moveId - Move identifier.
	 * @returns `false` only when the Move has a record with zero uses left.
	 * @example
	 * ```ts
	 * DuelmonMoveAvailability.isAvailable(movePp, 'ember-burst'); // false at 0/25
	 * ```
	 */
	static isAvailable(movePp: DuelmonMovePp | undefined, moveId: string): boolean {
		const current = movePp?.entry(moveId)?.current;

		return current === undefined || current > 0;
	}

	/**
	 * Explains why a Move cannot be declared.
	 *
	 * @param movePp - Move PP state of the combatant, when it tracks it.
	 * @param moveId - Move identifier.
	 * @returns The reason, or `undefined` when the Move is available.
	 * @example
	 * ```ts
	 * DuelmonMoveAvailability.unavailableReason(movePp, 'ember-burst');
	 * // 'Move "ember-burst" has no uses left'
	 * ```
	 */
	static unavailableReason(movePp: DuelmonMovePp | undefined, moveId: string): string | undefined {
		return this.isAvailable(movePp, moveId) ? undefined : `Move "${moveId}" has ${this.NO_USES_REASON}`;
	}
}

export { DuelmonMoveAvailability };

export default DuelmonMoveAvailability;
