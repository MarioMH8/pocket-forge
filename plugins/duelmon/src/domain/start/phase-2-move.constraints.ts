import { Gen1StatStages } from '../combat/gen1-stat-stages';
import type { DuelmonMove } from '../move/duelmon-move';

/**
 * Showdown flags that change turn or self-KO behavior and stay outside Phase 2.
 */
const UNSUPPORTED_FLAGS = ['charge', 'mustrecharge', 'noreturn', 'recharge'] as const;

/**
 * Phase 2 move-support policy.
 *
 * Phase 2 only starts combats with a selected content set. A damaging Move
 * must target a single opponent and carry no primary status, stat-stage
 * change, secondary effect, or unsupported flag. A Status Move is accepted
 * only when its sole effect is a stat-stage change applied to the user or to a
 * single opponent. A Move may have accuracy below 100 and miss; the accuracy
 * and evasion stages affect that draw when the combat carries them. Priority itself is
 * allowed, so a positive-priority Move can join the set. The semantic Move
 * view hides the attribute keys, so the policy reads domain predicates instead
 * of raw attributes.
 */
class Phase2MoveConstraints {
	/**
	 * Moves included in the current demo content set.
	 *
	 * The dataset does not capture every unique effect (fixed damage, locked
	 * turns, scripted behavior), so the only safe gate is an explicit content
	 * set. A later phase replaces this allowlist with complete move coverage
	 * metadata.
	 */
	static readonly SUPPORTED_MOVE_IDS: readonly string[] = Object.freeze([
		'agility',
		'aqua-burst',
		'double-team',
		'ember-burst',
		'ember-spark',
		'growl',
		'leaf-lash',
		'quick-jab',
		'sand-attack',
		'screech',
		'shade',
		'swords-dance',
		'tackle',
	]);

	/**
	 * Explains why a move cannot start a Phase 2 combat.
	 *
	 * @param move - Semantic view of a neutral catalog move.
	 * @returns The unsupported reason, or `undefined` when the move is supported.
	 * @example
	 * ```ts
	 * Phase2MoveConstraints.unsupportedReason(tackle); // undefined
	 * Phase2MoveConstraints.unsupportedReason(oath); // 'Move "oath" is a Status move...'
	 * ```
	 */
	static unsupportedReason(move: DuelmonMove): string | undefined {
		if (move.isStatus) {
			return this.statusReason(move);
		}

		if (move.power < 1) {
			return `Move "${move.id}" has no base power, which is outside Phase 2`;
		}

		if (move.hasPrimaryStatus) {
			return `Move "${move.id}" applies a primary status, which is outside Phase 2`;
		}

		if (move.hasVolatileStatus) {
			return `Move "${move.id}" applies a volatile status, which is outside Phase 2`;
		}

		if (move.hasSecondaryEffect) {
			return `Move "${move.id}" has a secondary effect, which is outside Phase 2`;
		}

		if (move.changesStages) {
			return `Move "${move.id}" changes stat stages, which is outside Phase 2`;
		}

		if (move.drains) {
			return `Move "${move.id}" drains damage, which is outside Phase 2`;
		}

		if (move.recoils) {
			return `Move "${move.id}" recoils damage, which is outside Phase 2`;
		}

		if (move.isMultiHit) {
			return `Move "${move.id}" hits multiple times, which is outside Phase 2`;
		}

		if (move.hasHighCritRatio) {
			return `Move "${move.id}" has a high critical-hit ratio, which is outside Phase 2`;
		}

		return (
			this.flagReason(move) ?? this.targetReason(move, ['singleOpponent']) ?? this.unsupportedContentReason(move)
		);
	}

	/**
	 * Explains why an unsupported flag keeps a Move outside the slice.
	 *
	 * @param move - Semantic view of a neutral catalog move.
	 * @returns The unsupported reason, or `undefined` when no flag blocks it.
	 */
	private static flagReason(move: DuelmonMove): string | undefined {
		for (const flag of UNSUPPORTED_FLAGS) {
			if (move.hasFlag(flag)) {
				return `Move "${move.id}" has the "${flag}" flag, which is outside Phase 2`;
			}
		}

		return undefined;
	}

	/**
	 * Explains why a Status Move cannot start a Phase 2 combat.
	 *
	 * Only a Status Move whose only effect is a stat-stage change is accepted,
	 * applied to the user or to a single opponent. Any other Status Move stays
	 * outside the slice, and every declared stat must be one the rule resolves.
	 *
	 * @param move - Semantic view of a neutral catalog Status Move.
	 * @returns The unsupported reason, or `undefined` when the move is supported.
	 */
	private static statusReason(move: DuelmonMove): string | undefined {
		if (!move.changesOnlyStages) {
			return `Move "${move.id}" is a Status move, which is outside Phase 2`;
		}

		if (move.boosts?.some(boost => Gen1StatStages.statOf(boost.stat) === undefined) === true) {
			return `Move "${move.id}" changes a stat stage the rule cannot resolve, which is outside Phase 2`;
		}

		return (
			this.flagReason(move) ??
			this.targetReason(move, ['self', 'singleOpponent']) ??
			this.unsupportedContentReason(move)
		);
	}

	/**
	 * Explains why a Move target keeps it outside the slice.
	 *
	 * @param move - Semantic view of a neutral catalog move.
	 * @param allowed - Targets the slice accepts for this Move shape.
	 * @returns The unsupported reason, or `undefined` when the target is allowed.
	 */
	private static targetReason(move: DuelmonMove, allowed: readonly string[]): string | undefined {
		return allowed.includes(move.target)
			? undefined
			: `Move "${move.id}" targets "${move.target}", which is outside Phase 2`;
	}

	/**
	 * Explains why a shape-compatible move is outside the Phase 2 content set.
	 *
	 * @param move - Semantic view of a neutral catalog move.
	 * @returns The unsupported reason, or `undefined` when the move is selected.
	 */
	private static unsupportedContentReason(move: DuelmonMove): string | undefined {
		return this.SUPPORTED_MOVE_IDS.includes(move.id)
			? undefined
			: `Move "${move.id}" is outside the Phase 2 content set`;
	}
}

export { Phase2MoveConstraints };

export default Phase2MoveConstraints;
