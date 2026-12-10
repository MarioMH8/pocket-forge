import type { AttributeValues } from '@pocket-forge/attribute/domain';
import type { CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat } from '@pocket-forge/combat/domain';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import { DuelmonCombatant as DuelmonCombatantEntity, DuelmonCombatantGroup } from '@pocket-forge/duelmon/domain';

import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';

/**
 * Scenario builder over the semantic Combatant view.
 */
class CombatantBuilder {
	/**
	 * Reads the first combatant of the start primitives.
	 *
	 * @param primitives - Combat primitives.
	 * @returns The combatant primitives.
	 */
	static firstCombatant(primitives: CombatPrimitives): CombatantPrimitives {
		const group = primitives.groups[0];
		const combatant = group?.combatants[0];

		if (!combatant) {
			throw new Error('Missing start combatant');
		}

		return combatant;
	}

	/**
	 * Wraps the first combatant in the semantic view.
	 *
	 * @param primitives - Combat primitives.
	 * @returns The Combatant view.
	 */
	static view(primitives: CombatPrimitives = DuelmonCombatStartBuilder.primitives()): DuelmonCombatant {
		const combat = Combat.fromPrimitives(primitives);
		const combatant = combat.groups[0]?.combatants[0];

		if (!combatant) {
			throw new Error('Missing start combatant');
		}

		return DuelmonCombatantEntity.fromCombatant(combatant);
	}

	/**
	 * Replaces the first combatant attributes in the start primitives.
	 *
	 * @param attributes - Replacement battle attributes.
	 * @returns The combat primitives.
	 */
	static withAttributes(attributes: AttributeValues): CombatPrimitives {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const [first, second] = primitives.groups;

		if (!first || !second) {
			throw new Error('The start combat requires two groups');
		}

		return {
			...primitives,
			groups: [{ ...first, combatants: [{ ...this.firstCombatant(primitives), attributes }] }, second],
		};
	}

	/**
	 * Builds the first combatant view with replaced battle attributes.
	 *
	 * @param overrides - Attributes that replace the start values.
	 * @returns The combatant view.
	 */
	static withState(overrides: AttributeValues): DuelmonCombatant {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...this.firstCombatant(primitives).attributes, ...overrides };

		return this.view(this.withAttributes(attributes));
	}
}

/**
 * Scenario builder over the semantic Combatant Group view.
 */
class CombatantGroupBuilder {
	/**
	 * Wraps one start group in the semantic view.
	 *
	 * @param index - Group position.
	 * @returns The Combatant Group view.
	 */
	static group(index = 0): DuelmonCombatantGroup {
		const entry = DuelmonCombatStartBuilder.combat().groups[index];

		if (!entry) {
			throw new Error(`Missing group at index ${String(index)}`);
		}

		return DuelmonCombatantGroup.fromGroup(entry);
	}
}

export { CombatantBuilder, CombatantGroupBuilder };
