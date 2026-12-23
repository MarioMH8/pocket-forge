import InvalidArgumentError from '@hexadrop/error/invalid-argument';

import type { DuelmonBoost } from '../move/duelmon-move';
import type { Gen1Stat } from './gen1-battle-state';
import { Gen1StatStages } from './gen1-stat-stages';

/**
 * Serialized shape of one stat-stage change.
 *
 * The value object, the resolved turn action, and the history entry share this
 * shape so the change crosses the three layers without being restated.
 */
interface Gen1StageChangePrimitives {
	/**
	 * Stage after the change, in the -6..+6 range.
	 */
	readonly after: number;
	/**
	 * Battle attribute key that carries the stage.
	 */
	readonly attributeKey: string;
	/**
	 * Stage before the change, in the -6..+6 range.
	 */
	readonly before: number;
	/**
	 * Combatant receiving the change.
	 */
	readonly targetId: string;
}

/**
 * One stat-stage change a Move applies to one combatant.
 *
 * The value keeps the stat, its battle attribute key, and the stage before and
 * after the change, so the action can write the new stage and emit one event
 * without recomputing the rule. A change that saturates into the same value is
 * not a change and is never represented.
 */
class Gen1StageChange implements Gen1StageChangePrimitives {
	/**
	 * Stage after the change, in the -6..+6 range.
	 */
	readonly after: number;
	/**
	 * Battle attribute key that carries the stage.
	 */
	readonly attributeKey: string;
	/**
	 * Stage before the change, in the -6..+6 range.
	 */
	readonly before: number;
	/**
	 * Stat whose stage changed.
	 */
	readonly stat: Gen1Stat;
	/**
	 * Combatant receiving the change.
	 */
	readonly targetId: string;

	private constructor(targetId: string, stat: Gen1Stat, before: number, after: number) {
		this.after = after;
		this.attributeKey = Gen1StatStages.attributeKey(stat);
		this.before = before;
		this.stat = stat;
		this.targetId = targetId;
		Object.freeze(this);
	}

	/**
	 * Signed amount the stage actually changed by.
	 *
	 * A saturated change reports the applied difference, not the declared one,
	 * so `+2` applied at `+5` reports `1`.
	 */
	get delta(): number {
		return this.after - this.before;
	}

	/**
	 * Applies every declared boost to a combatant's current stages.
	 *
	 * Each boost sees the stage left by the previous one, so two boosts on the
	 * same stat (or on two keys that collapse into one) apply in sequence. The
	 * result keeps the declaration order and drops a boost that saturates into
	 * the value it already has. A stat key the rule cannot resolve is a
	 * content error, so it is rejected instead of being ignored.
	 *
	 * @param boosts - Stat-stage changes declared by the Move.
	 * @param targetId - Combatant receiving the changes.
	 * @param stages - Current stages of that combatant.
	 * @returns The applied changes, in declaration order.
	 * @throws {InvalidArgumentError} When a boost names an unknown stat.
	 * @example
	 * ```ts
	 * Gen1StageChange.apply([{ stages: 2, stat: 'atk' }], 'player', { attack: 5, ... }).at(0)?.after; // 6
	 * ```
	 */
	static apply(
		boosts: readonly DuelmonBoost[],
		targetId: string,
		stages: Readonly<Record<Gen1Stat, number>>
	): readonly Gen1StageChange[] {
		const changes: Gen1StageChange[] = [];
		const working: Record<Gen1Stat, number> = { ...stages };

		for (const boost of boosts) {
			const stat = Gen1StatStages.statOf(boost.stat);

			if (stat === undefined) {
				throw new InvalidArgumentError(
					`A Move boost names the unknown stat "${boost.stat}"`,
					'Gen1StageChange'
				);
			}

			const before = working[stat];
			const after = Gen1StatStages.apply(before, boost.stages);

			if (after !== before) {
				working[stat] = after;
				changes.push(new Gen1StageChange(targetId, stat, before, after));
			}
		}

		return Object.freeze(changes);
	}
}

export type { Gen1StageChangePrimitives };
export { Gen1StageChange };

export default Gen1StageChange;
