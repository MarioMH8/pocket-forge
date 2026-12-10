import type {
	AttributeDefinition,
	AttributeRecord,
	AttributeValue,
	AttributeValues,
} from '@pocket-forge/attribute/domain';
import type { CombatPrimitives } from '@pocket-forge/combat/domain';

import type { DuelmonMovePpEntry } from '../combat/duelmon-move-pp';
import { DuelmonMovePp } from '../combat/duelmon-move-pp';
import type { ResolvedDuelmonTarget } from './duelmon-target';

/**
 * Numeric attribute writes and Move PP spends shared by Duelmon actions.
 */
class DuelmonCombatAttributes {
	/**
	 * Spends one use of a Move on a combatant.
	 *
	 * The transform is pure: it returns a new primitives snapshot and never
	 * mutates the receiver. A combatant without the attribute or the Move record
	 * keeps its state. Current uses clamp at zero so the transform never produces
	 * a negative count; declaration validation rejects a Move with no uses left
	 * before the action can run.
	 *
	 * @param primitives - Combat snapshot to transform.
	 * @param combatantId - Combatant paying for the Move.
	 * @param moveId - Move being used.
	 * @returns A new snapshot with one use spent, or the same state when there is nothing to spend.
	 * @example
	 * ```ts
	 * const next = DuelmonCombatAttributes.consumeMovePp(combat.toPrimitives(), 'player-emberling', 'ember-burst');
	 * ```
	 */
	static consumeMovePp(primitives: CombatPrimitives, combatantId: string, moveId: string): CombatPrimitives {
		return {
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant =>
					combatant.id === combatantId
						? { ...combatant, attributes: this.spendMovePp(combatant.attributes, moveId) }
						: combatant
				),
			})),
		};
	}

	/**
	 * Resolves the numeric value currently stored for an attribute.
	 *
	 * @param raw - Current raw attribute value.
	 * @param definition - Definition that governs the attribute.
	 * @returns The current number, the definition default, or zero.
	 */
	static resolveNumeric(raw: AttributeValue | undefined, definition: AttributeDefinition): number {
		if (typeof raw === 'number') {
			return raw;
		}

		if (typeof definition.defaultValue === 'number') {
			return definition.defaultValue;
		}

		return 0;
	}

	/**
	 * Clamps a numeric attribute value to its definition constraints.
	 *
	 * @param value - Candidate value.
	 * @param definition - Definition that governs the attribute.
	 * @returns The value inside the declared minimum and maximum.
	 */
	static saturate(value: number, definition: AttributeDefinition): number {
		const { max, min } = definition.constraints;
		let result = value;

		if (min !== undefined && result < min) {
			result = min;
		}

		if (max !== undefined && result > max) {
			result = max;
		}

		return result;
	}

	/**
	 * Spends one use of a Move in a combatant attribute map.
	 *
	 * @param attributes - Combatant attributes.
	 * @param moveId - Move being used.
	 * @returns The attributes with one use spent, or the same attributes when there is nothing to spend.
	 */
	static spendMovePp(attributes: AttributeValues, moveId: string): AttributeValues {
		const rawMovePp = attributes[DuelmonMovePp.KEY];

		if (!Array.isArray(rawMovePp)) {
			return attributes;
		}

		const entries = rawMovePp as unknown as readonly DuelmonMovePpEntry[];
		const entry = entries.find(candidate => candidate.moveId === moveId);

		if (!entry || !Number.isSafeInteger(entry.current) || entry.current <= 0) {
			return attributes;
		}

		return {
			...attributes,
			[DuelmonMovePp.KEY]: entries.map(candidate =>
				candidate.moveId === moveId ? { ...candidate, current: candidate.current - 1 } : candidate
			) as unknown as AttributeRecord[],
		};
	}

	/**
	 * Replaces one attribute on a resolved target.
	 *
	 * @param primitives - Combat primitives to copy.
	 * @param target - Target that owns the attribute and its write path.
	 * @param attributeKey - Attribute key.
	 * @param value - Replacement value.
	 * @returns A new primitives snapshot with the replacement applied.
	 */
	static update(
		primitives: CombatPrimitives,
		target: ResolvedDuelmonTarget,
		attributeKey: string,
		value: AttributeValue
	): CombatPrimitives {
		return target.writeAttribute(primitives, attributeKey, value);
	}
}

export { DuelmonCombatAttributes };

export default DuelmonCombatAttributes;
