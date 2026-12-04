import type { DuelmonMove } from '../move/duelmon-move';

/**
 * Showdown flags that change turn or self-KO behavior and stay outside Phase 2.
 */
const UNSUPPORTED_FLAGS = ['charge', 'mustrecharge', 'noreturn', 'recharge'] as const;

/**
 * Phase 2 move-support policy.
 *
 * Phase 2 only starts combats with a selected content set: damaging moves that
 * always hit, target a single opponent, and carry no primary status, stat-stage
 * change, secondary effect, or unsupported flag. Priority itself is allowed, so
 * a positive-priority Move can join the set; stat stages and paralysis remain
 * outside the current slice. The semantic Move view hides the attribute keys, so
 * the policy reads domain predicates instead of raw attributes.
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
		'aqua-burst',
		'ember-burst',
		'leaf-lash',
		'quick-jab',
		'shade',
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
			return `Move "${move.id}" is a Status move, which is outside Phase 2`;
		}

		if (move.power < 1) {
			return `Move "${move.id}" has no base power, which is outside Phase 2`;
		}

		if (move.accuracy < 100) {
			return `Move "${move.id}" can miss, which is outside Phase 2`;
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

		for (const flag of UNSUPPORTED_FLAGS) {
			if (move.hasFlag(flag)) {
				return `Move "${move.id}" has the "${flag}" flag, which is outside Phase 2`;
			}
		}

		if (move.target !== 'singleOpponent') {
			return `Move "${move.id}" targets "${move.target}", which is outside Phase 2`;
		}

		if (!this.SUPPORTED_MOVE_IDS.includes(move.id)) {
			return `Move "${move.id}" is outside the Phase 2 content set`;
		}

		return undefined;
	}
}

export { Phase2MoveConstraints };

export default Phase2MoveConstraints;
