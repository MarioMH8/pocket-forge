import type { AttributeDefinition, AttributeValues } from '@pocket-forge/attribute/domain';
import { AttributeDefinition as AttributeDefinitionEntity } from '@pocket-forge/attribute/domain';

/**
 * Gen 1 stat that carries a stage.
 */
type Gen1Stat = 'accuracy' | 'attack' | 'defense' | 'evasion' | 'special' | 'speed';

/**
 * Primary status a combatant can carry.
 *
 * Gen 1 allows one primary status at a time, so the attribute holds a single
 * value instead of a list.
 */
type Gen1Status = 'burn' | 'freeze' | 'none' | 'paralysis' | 'poison' | 'sleep' | 'toxic';

const GEN1_MAX_STAGE = 6;
const GEN1_MIN_STAGE = -6;
const GEN1_MAX_SLEEP_TURNS = 7;
const GEN1_MAX_TOXIC_COUNTER = 15;

/**
 * Combatant attribute that carries each stat stage.
 */
const GEN1_STAGE_ATTRIBUTE_KEYS = Object.freeze({
	accuracy: 'accuracyStage',
	attack: 'attackStage',
	defense: 'defenseStage',
	evasion: 'evasionStage',
	special: 'specialStage',
	speed: 'speedStage',
} as const satisfies Record<Gen1Stat, string>);

/**
 * Stats that carry a stage, in the order the report renders them.
 */
const GEN1_STATS: readonly Gen1Stat[] = Object.freeze(['attack', 'defense', 'special', 'speed', 'accuracy', 'evasion']);

/**
 * Status values in the Gen 1 vocabulary.
 */
const GEN1_STATUSES: readonly Gen1Status[] = Object.freeze([
	'none',
	'burn',
	'freeze',
	'paralysis',
	'poison',
	'sleep',
	'toxic',
]);

const GEN1_STATUS_SET: ReadonlySet<string> = new Set<string>(GEN1_STATUSES);

/**
 * Definitions for the six stat stages.
 */
const GEN1_STAGE_DEFINITIONS: Readonly<Record<Gen1Stat, AttributeDefinition>> = Object.freeze({
	accuracy: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.accuracy,
		required: true,
		type: 'number',
	}),
	attack: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.attack,
		required: true,
		type: 'number',
	}),
	defense: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.defense,
		required: true,
		type: 'number',
	}),
	evasion: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.evasion,
		required: true,
		type: 'number',
	}),
	special: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.special,
		required: true,
		type: 'number',
	}),
	speed: AttributeDefinitionEntity.create({
		constraints: { max: GEN1_MAX_STAGE, min: GEN1_MIN_STAGE },
		defaultValue: 0,
		key: GEN1_STAGE_ATTRIBUTE_KEYS.speed,
		required: true,
		type: 'number',
	}),
});

/**
 * Definition of the single primary status.
 */
const GEN1_STATUS_DEFINITION = AttributeDefinitionEntity.create({
	constraints: { validValues: [...GEN1_STATUSES] },
	defaultValue: 'none',
	key: 'status',
	required: true,
	type: 'enum',
});

/**
 * Definition of the remaining sleep turns.
 */
const GEN1_SLEEP_TURNS_DEFINITION = AttributeDefinitionEntity.create({
	constraints: { max: GEN1_MAX_SLEEP_TURNS, min: 0 },
	defaultValue: 0,
	key: 'sleepTurns',
	required: true,
	type: 'number',
});

/**
 * Definition of the toxic counter.
 *
 * Ordinary poison has no counter; only toxic tracks its escalation.
 */
const GEN1_TOXIC_COUNTER_DEFINITION = AttributeDefinitionEntity.create({
	constraints: { max: GEN1_MAX_TOXIC_COUNTER, min: 0 },
	defaultValue: 0,
	key: 'toxicCounter',
	required: true,
	type: 'number',
});

/**
 * Every combatant attribute that composes the Gen 1 battle state.
 */
const GEN1_BATTLE_STATE_DEFINITIONS: readonly AttributeDefinition[] = Object.freeze([
	...Object.values(GEN1_STAGE_DEFINITIONS),
	GEN1_STATUS_DEFINITION,
	GEN1_SLEEP_TURNS_DEFINITION,
	GEN1_TOXIC_COUNTER_DEFINITION,
]);

/**
 * Initial values of the Gen 1 battle state.
 */
const GEN1_BATTLE_STATE_INITIAL_VALUES: Readonly<AttributeValues> = Object.freeze({
	accuracyStage: 0,
	attackStage: 0,
	defenseStage: 0,
	evasionStage: 0,
	sleepTurns: 0,
	specialStage: 0,
	speedStage: 0,
	status: 'none',
	toxicCounter: 0,
});

/**
 * Schema of the Gen 1 battle state beyond the base stats.
 *
 * The state is carried as individual combatant attributes: six stat stages in
 * the -6..+6 range, one primary status, and the sleep and toxic counters. Every
 * definition is required and declares its initial value, so a started combat
 * never depends on an implicit zero. The definitions validate the bounds; the
 * stats and status mechanics that move them arrive in later stories.
 *
 * @example
 * ```ts
 * const attributes = Gen1BattleState.initialValues();
 *
 * attributes.attackStage; // 0
 * attributes.status; // 'none'
 * ```
 */
class Gen1BattleState {
	/**
	 * Every combatant attribute that composes the Gen 1 battle state.
	 */
	static readonly DEFINITIONS = GEN1_BATTLE_STATE_DEFINITIONS;
	/**
	 * Initial values of the Gen 1 battle state.
	 */
	static readonly INITIAL_VALUES = GEN1_BATTLE_STATE_INITIAL_VALUES;
	/**
	 * Longest Gen 1 sleep.
	 */
	static readonly MAX_SLEEP_TURNS = GEN1_MAX_SLEEP_TURNS;
	/**
	 * Highest stat stage.
	 */
	static readonly MAX_STAGE = GEN1_MAX_STAGE;
	/**
	 * Highest Gen 1 toxic counter.
	 */
	static readonly MAX_TOXIC_COUNTER = GEN1_MAX_TOXIC_COUNTER;
	/**
	 * Lowest stat stage.
	 */
	static readonly MIN_STAGE = GEN1_MIN_STAGE;
	/**
	 * Definition of the remaining sleep turns.
	 */
	static readonly SLEEP_TURNS_DEFINITION = GEN1_SLEEP_TURNS_DEFINITION;
	/**
	 * Attribute key that carries the stage of each stat.
	 */
	static readonly STAGE_ATTRIBUTE_KEYS = GEN1_STAGE_ATTRIBUTE_KEYS;
	/**
	 * Definitions for the six stat stages.
	 */
	static readonly STAGE_DEFINITIONS = GEN1_STAGE_DEFINITIONS;
	/**
	 * Stats that carry a stage, in the order the report renders them.
	 */
	static readonly STATS = GEN1_STATS;
	/**
	 * Definition of the single primary status.
	 */
	static readonly STATUS_DEFINITION = GEN1_STATUS_DEFINITION;
	/**
	 * Every primary status value.
	 */
	static readonly STATUSES = GEN1_STATUSES;
	/**
	 * Definition of the toxic counter.
	 */
	static readonly TOXIC_COUNTER_DEFINITION = GEN1_TOXIC_COUNTER_DEFINITION;

	/**
	 * Builds a detached copy of the initial values.
	 *
	 * @returns The initial Gen 1 battle state.
	 */
	static initialValues(): AttributeValues {
		return { ...this.INITIAL_VALUES };
	}

	/**
	 * Narrows a string to a primary status value.
	 *
	 * @param value - Candidate value.
	 * @returns Whether the value is a Gen 1 primary status.
	 */
	static isStatus(value: string): value is Gen1Status {
		return GEN1_STATUS_SET.has(value);
	}
}

export type { Gen1Stat, Gen1Status };
export { Gen1BattleState };

export default Gen1BattleState;
