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

const MAX_STAGE = 6;
const MIN_STAGE = -6;
const MAX_SLEEP_TURNS = 7;
const MAX_TOXIC_COUNTER = 15;

/**
 * Status values in the Gen 1 vocabulary.
 */
const STATUS_VALUES: readonly Gen1Status[] = Object.freeze([
	'none',
	'burn',
	'freeze',
	'paralysis',
	'poison',
	'sleep',
	'toxic',
]);

const STATUS_SET: ReadonlySet<string> = new Set<string>(STATUS_VALUES);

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
	 * Initial values of the Gen 1 battle state.
	 */
	static readonly INITIAL_VALUES: Readonly<AttributeValues> = Object.freeze({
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
	 * Definition of the remaining sleep turns.
	 */
	static readonly SLEEP_TURNS_DEFINITION = AttributeDefinitionEntity.create({
		constraints: { max: MAX_SLEEP_TURNS, min: 0 },
		defaultValue: 0,
		key: 'sleepTurns',
		required: true,
		type: 'number',
	});

	/**
	 * Attribute key that carries the stage of each stat.
	 */
	static readonly STAGE_ATTRIBUTE_KEYS = Object.freeze({
		accuracy: 'accuracyStage',
		attack: 'attackStage',
		defense: 'defenseStage',
		evasion: 'evasionStage',
		special: 'specialStage',
		speed: 'speedStage',
	} as const satisfies Record<Gen1Stat, string>);

	/**
	 * Definitions for the six stat stages.
	 */
	static readonly STAGE_DEFINITIONS: Readonly<Record<Gen1Stat, AttributeDefinition>> = Object.freeze({
		accuracy: this.stageDefinition('accuracy'),
		attack: this.stageDefinition('attack'),
		defense: this.stageDefinition('defense'),
		evasion: this.stageDefinition('evasion'),
		special: this.stageDefinition('special'),
		speed: this.stageDefinition('speed'),
	});

	/**
	 * Stats that carry a stage, in the order the report renders them.
	 */
	static readonly STATS: readonly Gen1Stat[] = Object.freeze([
		'attack',
		'defense',
		'special',
		'speed',
		'accuracy',
		'evasion',
	]);

	/**
	 * Definition of the single primary status.
	 */
	static readonly STATUS_DEFINITION = AttributeDefinitionEntity.create({
		constraints: { validValues: [...STATUS_VALUES] },
		defaultValue: 'none',
		key: 'status',
		required: true,
		type: 'enum',
	});

	/**
	 * Definition of the toxic counter.
	 *
	 * Ordinary poison has no counter; only toxic tracks its escalation.
	 */
	static readonly TOXIC_COUNTER_DEFINITION = AttributeDefinitionEntity.create({
		constraints: { max: MAX_TOXIC_COUNTER, min: 0 },
		defaultValue: 0,
		key: 'toxicCounter',
		required: true,
		type: 'number',
	});

	/**
	 * Every combatant attribute that composes the Gen 1 battle state.
	 */
	static get DEFINITIONS(): readonly AttributeDefinition[] {
		return Object.freeze([
			...Object.values(this.STAGE_DEFINITIONS),
			this.STATUS_DEFINITION,
			this.SLEEP_TURNS_DEFINITION,
			this.TOXIC_COUNTER_DEFINITION,
		]);
	}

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
		return STATUS_SET.has(value);
	}

	/**
	 * Builds the definition of one stat stage.
	 *
	 * @param stat - Stat whose stage is defined.
	 * @returns The stage definition with its zero initial value.
	 */
	private static stageDefinition(stat: Gen1Stat): AttributeDefinition {
		return AttributeDefinitionEntity.create({
			constraints: { max: MAX_STAGE, min: MIN_STAGE },
			defaultValue: 0,
			key: this.STAGE_ATTRIBUTE_KEYS[stat],
			required: true,
			type: 'number',
		});
	}
}

export type { Gen1Stat, Gen1Status };
export { Gen1BattleState };

export default Gen1BattleState;
