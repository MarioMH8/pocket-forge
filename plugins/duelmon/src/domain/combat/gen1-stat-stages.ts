import InvalidArgumentError from '@hexadrop/error/invalid-argument';

import type { Gen1Stat } from './gen1-battle-state';
import { Gen1BattleState } from './gen1-battle-state';

/**
 * Dataset stat key, as declared by a Move boost.
 *
 * The extracted Showdown data uses the short keys; a fixture may also declare
 * the neutral stat name. Both resolve to the same Gen 1 stat.
 */
type Gen1DatasetStat =
	'accuracy' | 'atk' | 'attack' | 'def' | 'defense' | 'evasion' | 'spa' | 'spd' | 'spe' | 'special' | 'speed';

/**
 * Numeric multiplier expressed as an integer numerator and denominator.
 *
 * The numerator and denominator are kept apart because the Gen 1 formula
 * truncates the result of the division, so the product of two stages cannot be
 * replaced by a single floating-point factor.
 */
interface Gen1StatMultiplier {
	readonly denominator: number;
	readonly numerator: number;
}

const DATASET_STATS: Readonly<Record<Gen1DatasetStat, Gen1Stat>> = Object.freeze({
	accuracy: 'accuracy',
	atk: 'attack',
	attack: 'attack',
	def: 'defense',
	defense: 'defense',
	evasion: 'evasion',
	spa: 'special',
	spd: 'special',
	spe: 'speed',
	special: 'special',
	speed: 'speed',
});

/**
 * Gen 1 percentage applied to attack, defense, special, and speed, indexed from
 * stage -6 to stage +6.
 */
const STAGE_PERCENTAGES: readonly number[] = Object.freeze([25, 28, 33, 40, 50, 66, 100, 150, 200, 250, 300, 350, 400]);

const STAGE_ATTRIBUTE_KEY_SET: ReadonlySet<string> = new Set(Object.values(Gen1BattleState.STAGE_ATTRIBUTE_KEYS));

const PERCENT = 100;
const ACCURACY_SCALE = 3;
const MIN_ACCURACY = 1;
const MAX_ACCURACY = 100;

/**
 * Gen 1 stat-stage rule.
 *
 * The six combatant stages live in the battle state as individual attributes in
 * the -6..+6 range. This rule owns their multipliers and saturation so damage,
 * turn order, and accuracy share one definition instead of repeating formulas.
 *
 * A stage change saturates at -6 and +6: a change that would leave the range
 * keeps the closest bound. Attack, defense, special, and speed multiply their
 * battle stat by the stage percentage and truncate the result; the accuracy and
 * evasion stages combine into one difference before multiplying the Move
 * accuracy.
 *
 * @example
 * ```ts
 * Gen1StatStages.stat(100, -1); // 66
 * Gen1StatStages.apply(5, 3); // 6
 * Gen1StatStages.accuracy(90, -1, 0); // 67
 * ```
 */
class Gen1StatStages {
	/**
	 * Highest stage a stat can reach.
	 */
	static readonly MAX = 6;
	/**
	 * Lowest stage a stat can reach.
	 */
	static readonly MIN = -6;

	/**
	 * Resolves the effective accuracy after the accuracy and evasion stages.
	 *
	 * The Move keeps skipping the draw when its base accuracy is full or it
	 * always hits, so a full-accuracy Move stays unmissable even against evasion.
	 *
	 * @param baseAccuracy - Catalog accuracy, from 1 to 100.
	 * @param accuracyStage - Attacker accuracy stage, in the -6..+6 range.
	 * @param evasionStage - Defender evasion stage, in the -6..+6 range.
	 * @returns The effective accuracy, between 1 and 100.
	 * @example
	 * ```ts
	 * Gen1StatStages.accuracy(90, -1, 0); // 67
	 * ```
	 */
	static accuracy(baseAccuracy: number, accuracyStage: number, evasionStage: number): number {
		const multiplier = this.accuracyMultiplier(this.accuracyStage(accuracyStage, evasionStage));
		const accuracy = Math.floor((baseAccuracy * multiplier.numerator) / multiplier.denominator);

		return Math.min(MAX_ACCURACY, Math.max(MIN_ACCURACY, accuracy));
	}

	/**
	 * Multiplier of one accuracy or evasion stage.
	 *
	 * A non-negative stage multiplies by `(3 + stage) / 3`; a negative stage
	 * divides by `3 / (3 - stage)`.
	 *
	 * @param stage - Accuracy or evasion stage difference, in the -6..+6 range.
	 * @returns The integer multiplier.
	 */
	static accuracyMultiplier(stage: number): Gen1StatMultiplier {
		const clamped = this.clamp(stage);

		return clamped >= 0
			? { denominator: ACCURACY_SCALE, numerator: ACCURACY_SCALE + clamped }
			: { denominator: ACCURACY_SCALE - clamped, numerator: ACCURACY_SCALE };
	}

	/**
	 * Combines the accuracy and evasion stages into one difference.
	 *
	 * @param accuracyStage - Attacker accuracy stage, in the -6..+6 range.
	 * @param evasionStage - Defender evasion stage, in the -6..+6 range.
	 * @returns The combined stage, saturated at -6 and +6.
	 */
	static accuracyStage(accuracyStage: number, evasionStage: number): number {
		this.assertInteger(accuracyStage, 'accuracy stage');
		this.assertInteger(evasionStage, 'evasion stage');

		return this.clamp(accuracyStage - evasionStage);
	}

	/**
	 * Applies a stage delta to the current stage with saturation.
	 *
	 * @param current - Stage before the change, in the -6..+6 range.
	 * @param delta - Stage change declared by a Move or an effect.
	 * @returns The stage after the change, saturated at -6 and +6.
	 * @throws {InvalidArgumentError} When the current stage or the delta is not an integer.
	 * @example
	 * ```ts
	 * Gen1StatStages.apply(4, 3); // 6
	 * Gen1StatStages.apply(-5, -2); // -6
	 * ```
	 */
	static apply(current: number, delta: number): number {
		this.assertInteger(current, 'current stage');
		this.assertInteger(delta, 'stage delta');

		return this.clamp(current + delta);
	}

	/**
	 * Resolves the attribute key that carries one stat stage.
	 *
	 * @param stat - Gen 1 stat.
	 * @returns The battle attribute key, such as `attackStage`.
	 */
	static attributeKey(stat: Gen1Stat): string {
		return Gen1BattleState.STAGE_ATTRIBUTE_KEYS[stat];
	}

	/**
	 * Clamps a stage to the -6..+6 range.
	 *
	 * @param stage - Candidate stage.
	 * @returns The stage inside its range.
	 */
	static clamp(stage: number): number {
		return Math.min(this.MAX, Math.max(this.MIN, stage));
	}

	/**
	 * Whether a battle attribute key carries a stat stage.
	 *
	 * @param key - Candidate attribute key.
	 * @returns Whether the key is one of the six stage attributes.
	 */
	static isStageAttributeKey(key: string): boolean {
		return STAGE_ATTRIBUTE_KEY_SET.has(key);
	}

	/**
	 * Index of a stage inside the Gen 1 percentage table.
	 *
	 * @param stage - Stat stage, in the -6..+6 range.
	 * @returns The zero-based index of the stage.
	 * @throws {InvalidArgumentError} When the stage is not an integer.
	 */
	static stageIndex(stage: number): number {
		this.assertInteger(stage, 'stage');

		return this.clamp(stage) - this.MIN;
	}

	/**
	 * Applies a stage to a battle stat with the Gen 1 truncation.
	 *
	 * @param value - Battle stat read from the combat state.
	 * @param stage - Stage of that stat, in the -6..+6 range.
	 * @returns The effective stat, truncated.
	 * @example
	 * ```ts
	 * Gen1StatStages.stat(100, 2); // 200
	 * ```
	 */
	static stat(value: number, stage: number): number {
		const multiplier = this.statMultiplier(stage);

		return Math.floor((value * multiplier.numerator) / multiplier.denominator);
	}

	/**
	 * Multiplier of one attack, defense, special, or speed stage.
	 *
	 * @param stage - Stat stage, in the -6..+6 range.
	 * @returns The integer multiplier declared by the Gen 1 table.
	 * @example
	 * ```ts
	 * Gen1StatStages.statMultiplier(-1); // { denominator: 100, numerator: 66 }
	 * ```
	 */
	static statMultiplier(stage: number): Gen1StatMultiplier {
		const percentage = STAGE_PERCENTAGES[this.stageIndex(stage)] ?? PERCENT;

		return { denominator: PERCENT, numerator: percentage };
	}

	/**
	 * Resolves a dataset stat key to the Gen 1 stat it changes.
	 *
	 * Special Attack and Special Defense collapse into one special stat, so
	 * `spa` and `spd` both resolve to `special`.
	 *
	 * @param key - Stat key declared by a Move boost.
	 * @returns The Gen 1 stat, or `undefined` for an unknown key.
	 */
	static statOf(key: string): Gen1Stat | undefined {
		return DATASET_STATS[key as Gen1DatasetStat];
	}

	/**
	 * Resolves the Gen 1 stat a stage attribute key carries.
	 *
	 * @param key - Battle attribute key, such as `attackStage`.
	 * @returns The Gen 1 stat, or `undefined` for a key that is not a stage.
	 */
	static statOfAttributeKey(key: string): Gen1Stat | undefined {
		return Gen1BattleState.STATS.find(stat => Gen1BattleState.STAGE_ATTRIBUTE_KEYS[stat] === key);
	}

	/**
	 * Rejects a stage value that cannot be applied exactly.
	 *
	 * @param value - Candidate stage or delta.
	 * @param name - Readable name for the failure.
	 * @throws {InvalidArgumentError} When the value is not an integer.
	 */
	private static assertInteger(value: number, name: string): void {
		if (!Number.isSafeInteger(value)) {
			throw new InvalidArgumentError(
				`Gen 1 ${name} must be an integer, received ${String(value)}`,
				'Gen1StatStages'
			);
		}
	}
}

export type { Gen1DatasetStat, Gen1StatMultiplier };
export { Gen1StatStages };

export default Gen1StatStages;
