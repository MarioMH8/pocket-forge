import type { AttributeValues } from '@pocket-forge/attribute/domain';
import type { CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat } from '@pocket-forge/combat/domain';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import {
	DuelmonCombat,
	DuelmonCombatant as DuelmonCombatantEntity,
	DuelmonCombatantGroup,
	DuelmonSpeedOrder,
} from '@pocket-forge/duelmon/domain';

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

/**
 * Scenario builder over the Speed order.
 */
class SpeedOrderBuilder {
	/**
	 * Lists the active combatants of a combat.
	 *
	 * @param combat - Combat snapshot.
	 * @returns The active combatants.
	 */
	static activeCombatants(combat: Combat): readonly DuelmonCombatant[] {
		return DuelmonCombat.fromCombat(combat)
			.groups()
			.flatMap(group => group.activeCombatants());
	}

	/**
	 * Finds one active combatant by identifier.
	 *
	 * @param combat - Combat snapshot.
	 * @param id - Combatant identifier.
	 * @returns The active combatant.
	 */
	static combatant(combat: Combat, id: string): DuelmonCombatant {
		const found = this.activeCombatants(combat).find(candidate => candidate.id === id);

		if (!found) {
			throw new Error(`Missing active combatant "${id}"`);
		}

		return found;
	}

	/**
	 * Lists the identifiers of the given combatants.
	 *
	 * @param combatants - Combatants to read.
	 * @returns The identifiers.
	 */
	static ids(combatants: readonly DuelmonCombatant[]): readonly string[] {
		return combatants.map(candidate => candidate.id);
	}

	/**
	 * Sorts the combatants by Speed and lists their identifiers.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatants - Combatants to sort.
	 * @returns The identifiers in resolved order.
	 */
	static orderOf(
		combat: Combat,
		combatants: readonly DuelmonCombatant[] = this.activeCombatants(combat)
	): readonly string[] {
		return this.ids(DuelmonSpeedOrder.fromCombat(combat).sort(combatants));
	}
}

export { CombatantBuilder, CombatantGroupBuilder, SpeedOrderBuilder };
