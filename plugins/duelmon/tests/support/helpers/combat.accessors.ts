import type { AttributeValue } from '@pocket-forge/attribute/domain';
import type { Combat } from '@pocket-forge/combat/domain';
import type { CombatEvent } from '@pocket-forge/combat-engine/domain';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import { DuelmonCombat } from '@pocket-forge/duelmon/domain';

/**
 * Reads values out of a Combat snapshot and its ordered events.
 *
 * Every member is a pure accessor: it never asserts, never mutates the
 * snapshot and never depends on `bun:test`, so the builders and the test cases
 * can share one implementation.
 */
class CombatAccessors {
	/**
	 * Reads the `power` attribute stored on the Combat itself.
	 *
	 * @param combat - Combat snapshot.
	 * @returns The raw attribute value, or `undefined` when it is absent.
	 */
	static combatPower(combat: Combat): AttributeValue | undefined {
		return combat.attributes.toPrimitives()['power'];
	}

	/**
	 * Reads one combatant through the semantic combat view.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant identifier.
	 * @returns The combatant view.
	 * @throws {Error} When the combatant is absent.
	 */
	static combatant(combat: Combat, combatantId: string): DuelmonCombatant {
		const combatant = DuelmonCombat.fromCombat(combat).combatant(combatantId);

		if (!combatant) {
			throw new Error(`Missing combatant "${combatantId}"`);
		}

		return combatant;
	}

	/**
	 * Reads the raw `hp` attribute of one combatant.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant identifier.
	 * @returns The raw attribute value, or `undefined` when the combatant or the attribute is absent.
	 */
	static combatantHp(combat: Combat, combatantId: string): AttributeValue | undefined {
		return combat.groups
			.flatMap(group => group.combatants)
			.find(combatant => combatant.id === combatantId)
			?.attributes.toPrimitives()['hp'];
	}

	/**
	 * Reads the `power` attribute stored on one combatant.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant identifier.
	 * @returns The raw attribute value, or `undefined` when the combatant or the attribute is absent.
	 */
	static combatantPower(combat: Combat, combatantId: string): AttributeValue | undefined {
		return combat.groups
			.flatMap(group => group.combatants)
			.find(combatant => combatant.id === combatantId)
			?.attributes.toPrimitives()['power'];
	}

	/**
	 * Lists the attacker of every `move-used` event, in event order.
	 *
	 * @param events - Ordered resolution events.
	 * @returns The attacker identifiers.
	 */
	static eventAttackerIds(events: readonly CombatEvent[]): readonly string[] {
		return events.filter(event => event.type === 'move-used').map(event => this.attackerIdOf(event));
	}

	/**
	 * Renders structured failures as `<reason> at <path>: <message>` strings.
	 *
	 * @param failures - Structured failures, in the order they were produced.
	 * @returns One readable line per failure.
	 */
	static failureIds(
		failures: readonly { message: string; path: string | undefined; reason: string }[]
	): readonly string[] {
		return failures.map(failure => `${failure.reason} at ${failure.path ?? '<root>'}: ${failure.message}`);
	}

	/**
	 * Reads the `power` attribute stored on one combatant group.
	 *
	 * @param combat - Combat snapshot.
	 * @param groupId - Group identifier.
	 * @returns The raw attribute value, or `undefined` when the group or the attribute is absent.
	 */
	static groupPower(combat: Combat, groupId: string): AttributeValue | undefined {
		return combat.groups.find(group => group.id === groupId)?.attributes.toPrimitives()['power'];
	}

	/**
	 * Reads the current hp of one combatant through the semantic combat view.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant identifier.
	 * @returns The current hp.
	 */
	static hpOf(combat: Combat, combatantId: string): number {
		return this.combatant(combat, combatantId).hp;
	}

	/**
	 * Reads the current PP of one Move known by one combatant.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant identifier.
	 * @param moveId - Move identifier.
	 * @returns The current PP, or `undefined` when there is no PP entry.
	 */
	static movePpCurrent(combat: Combat, combatantId: string, moveId: string): number | undefined {
		return DuelmonCombat.fromCombat(combat).combatant(combatantId)?.optionalMovePp()?.entry(moveId)?.current;
	}

	/**
	 * Lists every used Move as `<attackerId>:<moveId>`, in event order.
	 *
	 * @param events - Ordered resolution events.
	 * @returns The attacker and Move pairs.
	 */
	static moveUsedPairs(events: readonly CombatEvent[]): readonly string[] {
		return events
			.filter(event => event.type === 'move-used')
			.map(event => {
				const payload = this.payloadOf(event);

				return `${String(payload['attackerId'])}:${String(payload['moveId'])}`;
			});
	}

	private static attackerIdOf(event: CombatEvent): string {
		return String(this.payloadOf(event)['attackerId']);
	}

	private static payloadOf(event: CombatEvent): Record<string, unknown> {
		return event.payload;
	}
}

export default CombatAccessors;
