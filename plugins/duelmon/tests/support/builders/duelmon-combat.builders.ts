import type { AttributeDefinition, AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import { AttributeDefinitionMother } from '@pocket-forge/attribute/mother/domain';
import type { Combat, CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { CombatantGroupMother, CombatantMother } from '@pocket-forge/combat/mother/domain';
import type {
	CombatActionBindingPrimitives,
	CombatActionBindingSet,
	CombatRule,
} from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet as CombatActionBindingSetEntity } from '@pocket-forge/combat-engine/domain';
import { CombatRuleMother } from '@pocket-forge/combat-engine/mother/domain';
import {
	COMPLETION_CONFIG_DEFINITIONS,
	COMPLETION_CONFIG_KEYS,
	OneVersusOneCombatRule,
	ThresholdCombatCompletionRule,
} from '@pocket-forge/combat-engine/rules';
import { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';
import {
	DuelmonCombatPlugin,
	Gen1BattleState,
	Gen1BattleStats,
	Gen1UseMoveMechanics,
	ModifyAttributeAction,
	ModifyAttributeConfig,
	UseMoveAction,
} from '@pocket-forge/duelmon/domain';
import { DuelmonDatasetMother } from '@pocket-forge/duelmon-dataset/mother/domain';
import { RandomPocketMother } from '@pocket-forge/rng/mother/domain';

import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';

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
const PLUGIN_ATTRIBUTE_DEFINITIONS: readonly AttributeDefinition[] = [
	...ATTRIBUTE_DEFINITIONS,
	...Gen1BattleStats.DEFINITIONS,
];
const COMPLETION_ATTRIBUTE_DEFINITIONS: readonly AttributeDefinition[] = [
	...ATTRIBUTE_DEFINITIONS,
	...COMPLETION_CONFIG_DEFINITIONS,
];

const DEFAULT_COMPLETION_ATTRIBUTES: AttributeValues = {
	[COMPLETION_CONFIG_KEYS.attributeKey]: 'power',
	[COMPLETION_CONFIG_KEYS.comparison]: 'lte',
	[COMPLETION_CONFIG_KEYS.threshold]: 10,
	[COMPLETION_CONFIG_KEYS.winnerPolicy]: 'threshold-group',
};

const DUELMON_BINDINGS: readonly CombatActionBindingPrimitives[] = [
	{
		actionId: ModifyAttributeAction.ID,
		config: {
			[ModifyAttributeConfig.KEYS.amount]: 5,
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'add',
			[ModifyAttributeConfig.KEYS.scope]: 'combatant',
		},
		moveId: 'move-1',
	},
	{
		actionId: ModifyAttributeAction.ID,
		config: {
			[ModifyAttributeConfig.KEYS.amount]: 25,
			[ModifyAttributeConfig.KEYS.attributeKey]: 'power',
			[ModifyAttributeConfig.KEYS.operation]: 'set',
			[ModifyAttributeConfig.KEYS.probability]: 0.5,
			[ModifyAttributeConfig.KEYS.scope]: 'group',
		},
		moveId: 'move-2',
	},
];

interface PowerOverrides {
	readonly combat?: number;
	readonly combatant?: number;
	readonly group?: number;
}

interface UseMoveCombatOptions {
	readonly attackerActive?: boolean;
	readonly attackerMoves?: readonly string[];
	readonly targetActive?: boolean;
}

interface SpeedOrderCombatantOptions {
	readonly attributes?: AttributeValues;
	readonly speed?: number;
}

interface SpeedOrderCombatOptions {
	readonly opponent?: SpeedOrderCombatantOptions;
	readonly player?: SpeedOrderCombatantOptions;
	readonly playerFirst?: boolean;
}

const USE_MOVE_ATTACKER_MOVES: readonly string[] = ['ember-burst', 'tackle', 'gamble', 'low-sweep'];

/**
 * Scenario builder for Duelmon combats, actions, and the composed plugin.
 */
export default class DuelmonCombatBuilder {
	/**
	 * Project attribute definitions used by `modifyAttribute` tests.
	 */
	static readonly ATTRIBUTE_DEFINITIONS = ATTRIBUTE_DEFINITIONS;
	/**
	 * Completion definitions for the threshold ruleset.
	 */
	static readonly COMPLETION_ATTRIBUTE_DEFINITIONS = COMPLETION_ATTRIBUTE_DEFINITIONS;
	/**
	 * Default completion configuration.
	 */
	static readonly DEFAULT_COMPLETION_ATTRIBUTES = DEFAULT_COMPLETION_ATTRIBUTES;
	/**
	 * Definitions available to the composed plugin, including Gen 1 stats.
	 */
	static readonly PLUGIN_ATTRIBUTE_DEFINITIONS = PLUGIN_ATTRIBUTE_DEFINITIONS;

	private static catalogCache: DuelmonCatalog | undefined;

	/**
	 * Builds an action binding set containing one modifyAttribute binding.
	 *
	 * @param config - Binding configuration values.
	 * @param moveId - Bound move identifier.
	 * @returns The validated action binding set.
	 */
	static actionBindings(config: AttributeValues, moveId = 'move-1'): CombatActionBindingSet {
		return CombatActionBindingSetEntity.create(
			{ bindings: [{ actionId: ModifyAttributeAction.ID, config, moveId }] },
			this.plugin().actions
		).getRight();
	}

	/**
	 * Builds the authored modifyAttribute bindings.
	 *
	 * @returns Fresh binding primitives.
	 */
	static bindings(): CombatActionBindingPrimitives[] {
		return DUELMON_BINDINGS.map(binding => ({ ...binding, config: { ...binding.config } }));
	}

	/**
	 * Returns the catalog built from the dataset.
	 *
	 * @returns The validated Duelmon catalog.
	 */
	static catalog(): DuelmonCatalog {
		this.catalogCache ??= DuelmonCatalog.fromDataset(DuelmonDatasetMother.create()).getRight();

		return this.catalogCache;
	}

	/**
	 * Builds one combatant primitive with a species and battle stats.
	 *
	 * @param id - Combatant identifier.
	 * @param groupId - Owning group identifier.
	 * @param speciesId - Species identifier from the dataset.
	 * @param attributes - Battle attributes.
	 * @param moveIds - Loadout move identifiers from the dataset.
	 * @returns Combatant primitives.
	 */
	static combatant(
		id: string,
		groupId: string,
		speciesId: string,
		attributes: AttributeValues,
		moveIds: readonly string[] = []
	): CombatantPrimitives {
		return CombatantMother.primitives({
			attributes: { ...Gen1BattleState.initialValues(), ...attributes },
			creature: this.creature(speciesId, moveIds),
			groupId,
			id,
		});
	}

	/**
	 * Builds the threshold completion rule.
	 *
	 * @param attributes - Completion configuration attributes.
	 * @returns The completion rule.
	 */
	static completionRule(attributes: AttributeValues = DEFAULT_COMPLETION_ATTRIBUTES): CombatRule {
		return ThresholdCombatCompletionRule.create(
			{ attributes: { ...attributes } },
			[...COMPLETION_CONFIG_DEFINITIONS],
			[...ATTRIBUTE_DEFINITIONS]
		).getRight();
	}

	/**
	 * Builds the `1v1` composition rule.
	 *
	 * @returns The composition rule.
	 */
	static compositionRule(): CombatRule {
		return OneVersusOneCombatRule.create(
			CombatRuleMother.primitives({
				groupConstraints: { ...OneVersusOneCombatRule.CONSTRAINTS },
			}),
			[...ATTRIBUTE_DEFINITIONS]
		).getRight();
	}

	/**
	 * Builds a modifyAttribute combat snapshot.
	 *
	 * @param overrides - Combat primitive fields to replace.
	 * @param powers - Power values per scope.
	 * @returns The combat snapshot.
	 */
	static create(overrides: Partial<CombatPrimitives> = {}, powers: PowerOverrides = {}): Combat {
		return CombatEntity.fromPrimitives(this.primitives(overrides, powers));
	}

	/**
	 * Builds the creature snapshot referenced by a combatant.
	 *
	 * @param speciesId - Species identifier from the dataset.
	 * @param moveIds - Loadout move identifiers from the dataset.
	 * @returns Creature primitives.
	 */
	static creature(speciesId: string, moveIds: readonly string[] = []): CombatantPrimitives['creature'] {
		const catalog = this.catalog();

		return {
			abilities: [],
			attributes: {},
			id: `${speciesId}-creature`,
			moves: moveIds.map(moveId => {
				const move = catalog.findMove(moveId);

				if (!move) {
					throw new Error(`Missing catalog move "${moveId}"`);
				}

				return move.toPrimitives();
			}),
			species: { attributes: {}, id: speciesId },
		};
	}

	/**
	 * Builds the Gen 1 knockout completion rule.
	 *
	 * The combat ends when a combatant reaches zero hit points or below, and the
	 * opposing group wins. It is the real threshold rule, not a test approximation
	 * of the completion state.
	 *
	 * @returns The knockout completion rule.
	 */
	static hpCompletionRule(): CombatRule {
		return ThresholdCombatCompletionRule.create(
			{
				attributes: {
					[COMPLETION_CONFIG_KEYS.attributeKey]: 'hp',
					[COMPLETION_CONFIG_KEYS.comparison]: 'lte',
					[COMPLETION_CONFIG_KEYS.threshold]: 0,
					[COMPLETION_CONFIG_KEYS.winnerPolicy]: 'opposing-group',
				},
			},
			[...COMPLETION_CONFIG_DEFINITIONS],
			[...Gen1BattleStats.DEFINITIONS]
		).getRight();
	}

	/**
	 * Builds the initial Move PP records for a loadout.
	 *
	 * @param moveIds - Loadout Move identifiers.
	 * @returns One record per Move with its catalog maximum.
	 */
	static movePp(moveIds: readonly string[]): AttributeRecord[] {
		return DuelmonCombatStartBuilder.movePp(moveIds);
	}

	/**
	 * Builds the composed Duelmon plugin with explicit Gen 1 mechanics.
	 *
	 * @returns The plugin under test.
	 */
	static plugin(): DuelmonCombatPlugin {
		return new DuelmonCombatPlugin(PLUGIN_ATTRIBUTE_DEFINITIONS, this.catalog(), new Gen1UseMoveMechanics());
	}

	/**
	 * Builds combat primitives with power values at each scope.
	 *
	 * @param overrides - Combat primitive fields to replace.
	 * @param powers - Power values per scope.
	 * @returns Combat primitives.
	 */
	static primitives(overrides: Partial<CombatPrimitives> = {}, powers: PowerOverrides = {}): CombatPrimitives {
		return {
			attributes: { power: powers.combat ?? 50 },
			groups: [
				CombatantGroupMother.primitives({
					attributes: { banner: 'red', power: powers.group ?? 40 },
					combatants: [
						CombatantMother.primitives({
							attributes: { banner: 'red', power: powers.combatant ?? 30 },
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
		};
	}

	/**
	 * Builds a one-versus-one combat with two active combatants for order tests.
	 *
	 * The player combatant is faster than the opponent by default. Extra
	 * attributes override the battle state, so tests can add stat stages or a
	 * status condition without changing the Speed value.
	 *
	 * @param options - Speeds, extra attributes, and group order.
	 * @returns The combat snapshot.
	 */
	static speedOrderCombat(options: SpeedOrderCombatOptions = {}): Combat {
		const player = CombatantGroupMother.primitives({
			attributes: { activeCombatantIds: ['player-emberling'] },
			combatants: [
				this.combatant('player-emberling', 'player', 'emberling', {
					attack: 57,
					defense: 48,
					hp: 99,
					level: 50,
					maxHp: 99,
					special: 65,
					speed: options.player?.speed ?? 70,
					...options.player?.attributes,
				}),
			],
			id: 'player',
		});
		const opponent = CombatantGroupMother.primitives({
			attributes: { activeCombatantIds: ['opponent-aquafin'] },
			combatants: [
				this.combatant('opponent-aquafin', 'opponent', 'aquafin', {
					attack: 53,
					defense: 70,
					hp: 104,
					level: 50,
					maxHp: 104,
					special: 55,
					speed: options.opponent?.speed ?? 48,
					...options.opponent?.attributes,
				}),
			],
			id: 'opponent',
		});

		return CombatEntity.fromPrimitives({
			attributes: {},
			groups: options.playerFirst === false ? [opponent, player] : [player, opponent],
			id: 'combat-1',
			randomPocket: RandomPocketMother.fixed().toPrimitives(),
			status: 'active',
		});
	}

	/**
	 * Builds an action binding set that binds every move to `useMove`.
	 *
	 * @param moveIds - Move identifiers to bind.
	 * @returns The validated action binding set.
	 */
	static useMoveBindings(moveIds: readonly string[] = ['ember-burst']): CombatActionBindingSet {
		return CombatActionBindingSetEntity.create(
			{
				bindings: moveIds.map(moveId => ({
					actionId: UseMoveAction.ID,
					config: {},
					moveId,
				})),
			},
			this.plugin().actions
		).getRight();
	}

	/**
	 * Builds the attacker and target combat used by `useMove` tests.
	 *
	 * @param overrides - Combat primitive fields to replace.
	 * @param options - Attacker loadout and active subsets for both groups.
	 * @returns The combat snapshot.
	 */
	static useMoveCombat(overrides: Partial<CombatPrimitives> = {}, options: UseMoveCombatOptions = {}): Combat {
		const attackerMoves = options.attackerMoves ?? USE_MOVE_ATTACKER_MOVES;
		const attackerAttributes: AttributeValues = {
			attack: 100,
			defense: 80,
			hp: 100,
			level: 50,
			maxHp: 100,
			movePp: this.movePp(attackerMoves),
			special: 120,
			speed: 50,
		};

		return CombatEntity.fromPrimitives({
			attributes: {},
			groups: [
				CombatantGroupMother.primitives({
					attributes: { activeCombatantIds: options.attackerActive === false ? [] : ['combatant-a'] },
					combatants: [
						this.combatant('combatant-a', 'group-a', 'emberling', attackerAttributes, attackerMoves),
					],
					id: 'group-a',
				}),
				CombatantGroupMother.primitives({
					attributes: { activeCombatantIds: options.targetActive === false ? [] : ['combatant-b'] },
					combatants: [
						this.combatant('combatant-b', 'group-b', 'sprout', {
							attack: 90,
							defense: 100,
							hp: 100,
							level: 50,
							maxHp: 100,
							special: 90,
							speed: 50,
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

	/**
	 * Replaces attributes of one combatant.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant whose attributes are replaced.
	 * @param overrides - Attributes that replace the current values.
	 * @returns The combat snapshot with the replacement.
	 */
	static withCombatantAttributes(combat: Combat, combatantId: string, overrides: AttributeValues): Combat {
		const primitives = combat.toPrimitives();

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant =>
					combatant.id === combatantId
						? { ...combatant, attributes: { ...combatant.attributes, ...overrides } }
						: combatant
				),
			})),
		});
	}

	/**
	 * Replaces the Moves one combatant knows and their Move PP.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant whose loadout is replaced.
	 * @param moveIds - Move identifiers from the catalog.
	 * @returns The combat snapshot with the replacement.
	 * @throws {Error} When a Move is missing from the catalog.
	 */
	static withCombatantMoves(combat: Combat, combatantId: string, moveIds: readonly string[]): Combat {
		const moves = moveIds.map(moveId => {
			const found = this.catalog().findMove(moveId);

			if (!found) {
				throw new Error(`Missing catalog move "${moveId}"`);
			}

			return found.toPrimitives();
		});
		const primitives = combat.toPrimitives();

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant =>
					combatant.id === combatantId
						? {
								...combatant,
								attributes: { ...combatant.attributes, movePp: this.movePp(moveIds) },
								creature: { ...combatant.creature, moves: [...moves] },
							}
						: combatant
				),
			})),
		});
	}

	/**
	 * Replaces the current uses of one Move known by one combatant.
	 *
	 * @param combat - Combat snapshot.
	 * @param combatantId - Combatant that knows the Move.
	 * @param moveId - Move identifier.
	 * @param current - Replacement current uses.
	 * @returns The combat snapshot with the replacement.
	 */
	static withMovePpCurrent(combat: Combat, combatantId: string, moveId: string, current: number): Combat {
		const primitives = combat.toPrimitives();

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					if (combatant.id !== combatantId) {
						return combatant;
					}

					const rawMovePp = combatant.attributes['movePp'];

					if (!Array.isArray(rawMovePp)) {
						return combatant;
					}

					return {
						...combatant,
						attributes: {
							...combatant.attributes,
							movePp: (rawMovePp as AttributeRecord[]).map(record =>
								record['moveId'] === moveId ? { ...record, current } : record
							),
						},
					};
				}),
			})),
		});
	}

	/**
	 * Removes the Move PP attribute from every combatant.
	 *
	 * Models a snapshot built before the Move PP slice, so tests can pin the
	 * compatibility behaviour of the readers.
	 *
	 * @param combat - Combat snapshot.
	 * @returns The combat snapshot without any `movePp` attribute.
	 */
	static withoutMovePp(combat: Combat): Combat {
		const primitives = structuredClone(combat.toPrimitives());

		for (const group of primitives.groups) {
			for (const combatant of group.combatants) {
				delete combatant.attributes['movePp'];
			}
		}

		return CombatEntity.fromPrimitives(primitives);
	}
}
