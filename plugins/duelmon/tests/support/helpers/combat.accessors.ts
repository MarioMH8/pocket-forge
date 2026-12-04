import type { AttributeRecord, AttributeValue, AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat } from '@pocket-forge/combat/domain';
import type { CombatEvent } from '@pocket-forge/combat-engine/domain';
import { DuelmonCombat } from '@pocket-forge/duelmon/domain';

/**
 * Reads values out of a Combat snapshot and its ordered events.
 *
 * Every member is a pure accessor: it never asserts, never mutates the
 * snapshot and never depends on `bun:test`, so the fixtures and the test cases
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
	 * Reduces the current PP of one Move in an attribute map.
	 *
	 * @param attributes - Combatant attributes.
	 * @param moveId - Move being paid for.
	 * @returns The attributes with the Move PP decreased, or the same attributes when there is no PP entry.
	 */
	static consumeMovePp(attributes: AttributeValues, moveId: string): AttributeValues {
		const movePp = attributes['movePp'];

		if (!this.isAttributeRecordArray(movePp)) {
			return attributes;
		}

		return {
			...attributes,
			movePp: movePp.map(entry =>
				entry['moveId'] === moveId && typeof entry['current'] === 'number'
					? { ...entry, current: Math.max(0, entry['current'] - 1) }
					: entry
			),
		};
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
		const combatant = DuelmonCombat.fromCombat(combat)
			.groups()
			.flatMap(group => group.combatants())
			.find(candidate => candidate.id === combatantId);

		if (!combatant) {
			throw new Error(`Missing combatant "${combatantId}"`);
		}

		return combatant.hp;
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
		const combatant = combat
			.toPrimitives()
			.groups.flatMap(group => group.combatants)
			.find(candidate => candidate.id === combatantId);
		const movePp = combatant?.attributes['movePp'];

		if (!this.isAttributeRecordArray(movePp)) {
			return undefined;
		}

		const current = movePp.find(entry => entry['moveId'] === moveId)?.['current'];

		return typeof current === 'number' ? current : undefined;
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

	private static isAttributeRecord(value: AttributeValue | undefined): value is AttributeRecord {
		return typeof value === 'object' && !Array.isArray(value);
	}

	private static isAttributeRecordArray(value: AttributeValue | undefined): value is AttributeRecord[] {
		return Array.isArray(value) && value.every(entry => this.isAttributeRecord(entry));
	}

	private static payloadOf(event: CombatEvent): Record<string, unknown> {
		return event.payload;
	}
}

export default CombatAccessors;
