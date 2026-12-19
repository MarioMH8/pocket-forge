import { DuelmonCombatInput } from '@pocket-forge/duelmon/domain';

/**
 * Scenario builder for the combat input declaration.
 */
class CombatInputBuilder {
	/**
	 * Builds a declaration aimed at one combatant.
	 *
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Declared Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @returns The declaration.
	 */
	static declaration(actorId: string, moveId: string, targetId: string): unknown {
		return this.input(actorId, moveId, targetId);
	}

	/**
	 * Builds a declaration aimed at one combatant.
	 *
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Declared Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @returns The declaration.
	 */
	static input(
		actorId: string,
		moveId: string,
		targetId: string
	): {
		actorId: string;
		moveId: string;
		target: { id: string; scope: 'combatant' };
	} {
		return { actorId, moveId, target: { id: targetId, scope: 'combatant' } };
	}

	/**
	 * Parses an unknown declaration.
	 *
	 * @param value - Declaration under test.
	 * @returns The parse result.
	 */
	static parse(value: unknown): ReturnType<typeof DuelmonCombatInput.parse> {
		return DuelmonCombatInput.parse(value);
	}
}

export default CombatInputBuilder;
