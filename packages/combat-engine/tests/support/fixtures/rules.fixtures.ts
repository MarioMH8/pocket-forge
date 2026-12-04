import type { AttributeDefinition, AttributeValue, AttributeValues } from '@pocket-forge/attribute/domain';
import { AttributeDefinitionMother } from '@pocket-forge/attribute/mother/domain';
import type { Combat, CombatantGroup, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { CombatantGroupMother, CombatantMother, CombatMother } from '@pocket-forge/combat/mother/domain';
import { CombatRuleMother } from '@pocket-forge/combat-engine/mother/domain';
import type { CombatCompositionRulePrimitives, ThresholdCombatCompletionRule } from '@pocket-forge/combat-engine/rules';
import {
	COMPLETION_CONFIG_DEFINITIONS,
	COMPLETION_CONFIG_KEYS,
	OneVersusOneCombatRule,
	ThresholdCombatCompletionRule as ThresholdRule,
	ThresholdCompletionConfig,
} from '@pocket-forge/combat-engine/rules';
import { RandomPocketMother } from '@pocket-forge/rng/mother/domain';

const POWER = AttributeDefinitionMother.number({
	constraints: { max: 100, min: 0 },
	defaultValue: 10,
	key: 'power',
});

const BANNER = AttributeDefinitionMother.string({
	constraints: { maxLength: 20, minLength: 1 },
	defaultValue: 'red',
	key: 'banner',
});

const ATTRIBUTE_DEFINITIONS: readonly AttributeDefinition[] = [POWER, BANNER];

const DEFAULT_COMPLETION_ATTRIBUTES: AttributeValues = {
	[COMPLETION_CONFIG_KEYS.attributeKey]: 'power',
	[COMPLETION_CONFIG_KEYS.comparison]: 'lte',
	[COMPLETION_CONFIG_KEYS.threshold]: 10,
	[COMPLETION_CONFIG_KEYS.winnerPolicy]: 'threshold-group',
};

interface PowerOverrides {
	readonly combat?: number;
	readonly combatant?: number;
	readonly group?: number;
}

class RulesFixture {
	static builtInCombat(overrides?: Partial<CombatPrimitives>, powers?: PowerOverrides): Combat {
		return CombatEntity.fromPrimitives(this.combatPrimitives(overrides, powers));
	}

	static combatPrimitives(overrides?: Partial<CombatPrimitives>, powers?: PowerOverrides): CombatPrimitives {
		return CombatMother.primitives({
			attributes: { power: powers?.combat ?? 50 },
			groups: [
				CombatantGroupMother.primitives({
					attributes: { banner: 'red', power: powers?.group ?? 40 },
					combatants: [
						CombatantMother.primitives({
							attributes: { banner: 'red', power: powers?.combatant ?? 30 },
							groupId: 'group-a',
							id: 'combatant-a',
						}),
					],
					id: 'group-a',
				}),
				CombatantGroupMother.primitives({
					attributes: { banner: 'blue', power: 60 },
					combatants: [
						CombatantMother.primitives({
							attributes: { banner: 'blue', power: 70 },
							groupId: 'group-b',
							id: 'combatant-b',
						}),
					],
					id: 'group-b',
				}),
			],
			id: 'combat-1',
			randomPocket: RandomPocketMother.fixed().toPrimitives(),
			status: 'active',
			...overrides,
		});
	}

	static completionRule(attributes: AttributeValues = DEFAULT_COMPLETION_ATTRIBUTES): ThresholdCombatCompletionRule {
		return ThresholdRule.create(
			{ attributes: { ...attributes } },
			COMPLETION_CONFIG_DEFINITIONS,
			ATTRIBUTE_DEFINITIONS
		).getRight();
	}

	static compositionRule(overrides?: Partial<CombatCompositionRulePrimitives>): OneVersusOneCombatRule {
		return OneVersusOneCombatRule.create(
			CombatRuleMother.primitives({
				groupConstraints: { ...OneVersusOneCombatRule.CONSTRAINTS },
				...overrides,
			}),
			ATTRIBUTE_DEFINITIONS
		).getRight();
	}
}

class CompositionFixture {
	static group(id: string, combatants: number): CombatantGroup {
		return CombatantGroupMother.create({
			combatants: Array.from({ length: combatants }, (_, index) =>
				CombatantMother.primitives({ groupId: id, id: `${id}-combatant-${String(index)}` })
			),
			id,
		});
	}

	static primitives(
		groupConstraints: CombatCompositionRulePrimitives['groupConstraints'],
		overrides?: Partial<CombatCompositionRulePrimitives>
	): CombatCompositionRulePrimitives {
		return CombatRuleMother.primitives({
			groupConstraints: { ...groupConstraints },
			...overrides,
		});
	}
}

class CompletionFixture {
	static rule(overrides?: Partial<ThresholdCompletionConfig>): ThresholdCombatCompletionRule {
		return RulesFixture.completionRule({
			...DEFAULT_COMPLETION_ATTRIBUTES,
			[COMPLETION_CONFIG_KEYS.attributeKey]: overrides?.attributeKey ?? 'power',
			[COMPLETION_CONFIG_KEYS.comparison]: overrides?.comparison ?? 'lte',
			[COMPLETION_CONFIG_KEYS.threshold]: overrides?.threshold ?? 10,
			[COMPLETION_CONFIG_KEYS.winnerPolicy]: overrides?.winnerPolicy ?? 'threshold-group',
		});
	}

	static withCombatantPower(
		combat: Combat,
		values: Record<string, AttributeValue>,
		missingCombatantId?: string
	): Combat {
		const primitives = combat.toPrimitives();

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					const attributes = { ...combatant.attributes };

					if (combatant.id === missingCombatantId) {
						delete attributes['power'];
					}

					const value = values[combatant.id];

					if (value !== undefined) {
						attributes['power'] = value;
					}

					return { ...combatant, attributes };
				}),
			})),
		});
	}
}

class CompletionConfigFixture {
	static attributes(overrides?: AttributeValues): AttributeValues {
		return { ...DEFAULT_COMPLETION_ATTRIBUTES, ...overrides };
	}

	static without(key: string): AttributeValues {
		return Object.fromEntries(
			Object.entries(DEFAULT_COMPLETION_ATTRIBUTES).filter(([entryKey]) => entryKey !== key)
		);
	}
}

export {
	ATTRIBUTE_DEFINITIONS,
	CompletionConfigFixture,
	CompletionFixture,
	CompositionFixture,
	DEFAULT_COMPLETION_ATTRIBUTES,
	RulesFixture,
};
