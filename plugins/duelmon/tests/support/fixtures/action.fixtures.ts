import type { AttributeValue, AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { CombatantGroupMother } from '@pocket-forge/combat/mother/domain';
import type {
	CombatActionBindingPrimitives,
	CombatRule,
	CombatRulePrimitives,
} from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet, CombatEngine, CombatSetup } from '@pocket-forge/combat-engine/domain';
import type { CombatCompositionRulePrimitives } from '@pocket-forge/combat-engine/rules';
import { OneVersusOneCombatRule, ThresholdCombatCompletionRule } from '@pocket-forge/combat-engine/rules';
import {
	DuelmonCombatInput,
	DuelmonTarget,
	Gen1Damage,
	ModifyAttributeAction,
	ModifyAttributeConfig,
} from '@pocket-forge/duelmon/domain';
import { DuelmonCombatMother } from '@pocket-forge/duelmon/mother/domain';
import { RandomPocketMother } from '@pocket-forge/rng/mother/domain';

const ACTOR_ID = 'combatant-a';
const ATTACKER_ID = 'combatant-a';
const MOVE_ID = 'move-1';
const TARGET_ID = 'combatant-b';
const ATTACKER_MOVES = ['ember-burst', 'tackle', 'gamble', 'low-sweep'];
const MODIFY_ATTRIBUTE_ACTION = new ModifyAttributeAction(DuelmonCombatMother.ATTRIBUTE_DEFINITIONS);

const COMPOSITION_PRIMITIVES: CombatCompositionRulePrimitives = {
	attributes: {},
	groupConstraints: { ...OneVersusOneCombatRule.CONSTRAINTS },
};

const COMPLETION_PRIMITIVES: CombatRulePrimitives = {
	attributes: { ...DuelmonCombatMother.DEFAULT_COMPLETION_ATTRIBUTES },
};

const EXTENSIBLE_BINDINGS: readonly CombatActionBindingPrimitives[] = [
	{
		actionId: ModifyAttributeAction.ID,
		config: {
			[ModifyAttributeConfig.KEYS.amount]: 25,
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'subtract',
			[ModifyAttributeConfig.KEYS.scope]: 'combatant',
		},
		moveId: 'move-1',
	},
	{
		actionId: ModifyAttributeAction.ID,
		config: {
			[ModifyAttributeConfig.KEYS.amount]: 45,
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'set',
			[ModifyAttributeConfig.KEYS.probability]: 1,
			[ModifyAttributeConfig.KEYS.scope]: 'group',
		},
		moveId: 'move-2',
	},
];

interface ComposedExtensibleCombat {
	readonly actionBindings: CombatActionBindingSet;
	readonly completion: CombatRule;
	readonly composition: CombatRule;
	readonly engine: CombatEngine;
	readonly plugin: ReturnType<typeof DuelmonCombatMother.plugin>;
}

/**
 * Scenario builder over the authored action binding catalog.
 */
class ActionCatalogFixture {
	/**
	 * Builds one `modifyAttribute` binding with sensible defaults.
	 *
	 * @param overrides - Binding fields that replace the defaults.
	 * @returns The binding primitives.
	 */
	static binding(overrides?: Partial<CombatActionBindingPrimitives>): CombatActionBindingPrimitives {
		return {
			actionId: ModifyAttributeAction.ID,
			config: {
				[ModifyAttributeConfig.KEYS.amount]: 5,
				[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
				[ModifyAttributeConfig.KEYS.operation]: 'add',
				[ModifyAttributeConfig.KEYS.scope]: 'combatant',
			},
			moveId: 'move-1',
			...overrides,
		};
	}

	/**
	 * Hydrates the bindings against the Duelmon action catalog.
	 *
	 * @param bindings - Authored bindings under test.
	 * @returns The hydrated binding set result.
	 */
	static create(
		bindings: readonly CombatActionBindingPrimitives[]
	): ReturnType<typeof CombatActionBindingSet.create> {
		return CombatActionBindingSet.create({ bindings }, DuelmonCombatMother.plugin().actions);
	}
}

/**
 * Scenario builder over the `modifyAttribute` action.
 */
class ModifyAttributeFixture {
	/**
	 * Resolves `modifyAttribute` against the Mother combat.
	 *
	 * @param overrides - Configuration values that replace the defaults.
	 * @param target - Declaration target.
	 * @returns The source combat and the resolution result.
	 */
	static resolve(
		overrides: Record<string, AttributeValue>,
		target = DuelmonTarget.create('combatant', ACTOR_ID)
	): { combat: Combat; result: ReturnType<ModifyAttributeAction['resolve']> } {
		const combat = DuelmonCombatMother.create();
		const actionBindings = DuelmonCombatMother.actionBindings({
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'add',
			[ModifyAttributeConfig.KEYS.scope]: 'combatant',
			...overrides,
		});
		const binding = actionBindings.find(MOVE_ID);

		if (!binding) {
			throw new Error('Missing binding');
		}

		const input = DuelmonCombatInput.create(ACTOR_ID, MOVE_ID, target);

		return {
			combat,
			result: MODIFY_ATTRIBUTE_ACTION.resolve({ actionBindings, combat, input }, input, binding),
		};
	}
}

/**
 * Scenario builder over the `useMove` action.
 */
class UseMoveFixture {
	/**
	 * Builds a two-group combat with the given attacker and target attributes.
	 *
	 * @param attackerStats - Attacker battle attributes.
	 * @param targetSpecies - Target species identifier.
	 * @param targetStats - Target battle attributes.
	 * @param overrides - Combat primitives that replace the defaults.
	 * @returns The combat snapshot.
	 */
	static combatWith(
		attackerStats: AttributeValues,
		targetSpecies: string,
		targetStats: AttributeValues,
		overrides: Partial<CombatPrimitives> = {}
	): Combat {
		return CombatEntity.fromPrimitives({
			attributes: {},
			groups: [
				CombatantGroupMother.primitives({
					attributes: { activeCombatantIds: [ATTACKER_ID] },
					combatants: [
						DuelmonCombatMother.combatant(
							ATTACKER_ID,
							'group-a',
							'emberling',
							attackerStats,
							ATTACKER_MOVES
						),
					],
					id: 'group-a',
				}),
				CombatantGroupMother.primitives({
					attributes: { activeCombatantIds: [TARGET_ID] },
					combatants: [DuelmonCombatMother.combatant(TARGET_ID, 'group-b', targetSpecies, targetStats)],
					id: 'group-b',
				}),
			],
			id: 'combat-1',
			randomPocket: RandomPocketMother.fixed().toPrimitives(),
			status: 'active',
			...overrides,
		});
	}

	/**
	 * Builds battle attributes with sensible defaults.
	 *
	 * @param overrides - Attributes that replace the defaults.
	 * @returns The battle attributes.
	 */
	static stats(overrides: AttributeValues = {}): AttributeValues {
		return {
			attack: 100,
			defense: 80,
			hp: 100,
			level: 50,
			maxHp: 100,
			special: 120,
			speed: 50,
			...overrides,
		};
	}
}

/**
 * Scenario builder over the Gen 1 damage formula.
 */
class DamageFixture {
	/**
	 * Calculates the damage amount.
	 *
	 * @param input - Damage input.
	 * @returns The damage amount.
	 */
	static damage(input: Parameters<typeof Gen1Damage.calculate>[0]): number {
		return Gen1Damage.calculate(input).amount;
	}
}

/**
 * Scenario builder over the Duelmon combat plugin.
 */
class PluginFixture {
	/**
	 * Builds the action bindings for one `modifyAttribute` Move.
	 *
	 * @param overrides - Configuration values that replace the defaults.
	 * @param moveId - Move identifier bound to the action.
	 * @returns The hydrated binding set.
	 */
	static actionBindings(overrides: AttributeValues, moveId = MOVE_ID): CombatActionBindingSet {
		return DuelmonCombatMother.actionBindings(this.config(overrides), moveId);
	}

	/**
	 * Builds the `modifyAttribute` configuration with sensible defaults.
	 *
	 * @param overrides - Configuration values that replace the defaults.
	 * @returns The configuration values.
	 */
	static config(overrides: AttributeValues): AttributeValues {
		return {
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'set',
			[ModifyAttributeConfig.KEYS.scope]: 'combat',
			...overrides,
		};
	}
}

/**
 * Scenario builder over a combat with authored composition and completion rules.
 */
class ExtensibleCombatFixture {
	/**
	 * Lists the authored bindings of the extensible scenario.
	 *
	 * @returns The binding primitives.
	 */
	static bindings(): readonly CombatActionBindingPrimitives[] {
		return EXTENSIBLE_BINDINGS;
	}

	/**
	 * Composes the rules, plugin, bindings, and engine of the extensible scenario.
	 *
	 * @returns The composed scenario.
	 */
	static compose(): ComposedExtensibleCombat {
		const composition = this.createCompositionRule();
		const completion = this.createCompletionRule();
		const plugin = DuelmonCombatMother.plugin();
		const actionBindings = CombatActionBindingSet.create(
			{ bindings: EXTENSIBLE_BINDINGS },
			plugin.actions
		).getRight();
		const rules: readonly CombatRule[] = [composition, completion];

		return {
			actionBindings,
			completion,
			composition,
			engine: new CombatEngine(CombatSetup.create({ actionBindings, actions: plugin, rules })),
			plugin,
		};
	}

	/**
	 * Builds the completion rule of the extensible scenario.
	 *
	 * @returns The completion rule.
	 */
	static createCompletionRule(): CombatRule {
		return ThresholdCombatCompletionRule.create(
			COMPLETION_PRIMITIVES,
			[...DuelmonCombatMother.COMPLETION_ATTRIBUTE_DEFINITIONS],
			[...DuelmonCombatMother.ATTRIBUTE_DEFINITIONS]
		).getRight();
	}

	/**
	 * Builds the composition rule of the extensible scenario.
	 *
	 * @returns The composition rule.
	 */
	static createCompositionRule(): CombatRule {
		return OneVersusOneCombatRule.create(COMPOSITION_PRIMITIVES, [
			...DuelmonCombatMother.ATTRIBUTE_DEFINITIONS,
		]).getRight();
	}
}

export {
	ActionCatalogFixture,
	DamageFixture,
	ExtensibleCombatFixture,
	ModifyAttributeFixture,
	PluginFixture,
	UseMoveFixture,
};
