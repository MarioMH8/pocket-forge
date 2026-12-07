import type { Combat } from '@pocket-forge/combat/domain';
import type { DuelmonCombatTurnResult } from '@pocket-forge/duelmon/domain';

import CombatInputBuilder from './combat-input.builders';
import { CombatBuilder } from './turn.builders';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const OPPONENT_MOVE = 'aqua-burst';
const MOVES: readonly string[] = [
	'agility',
	'aqua-burst',
	'ember-burst',
	'ember-spark',
	'growl',
	'sand-attack',
	'swords-dance',
	'tackle',
];

/**
 * Scenario builder for the stat-stage product suite.
 *
 * It resolves one declared turn per side through the real turn service with the
 * Moves the whole suite needs bound, so a scenario only states its two Moves and
 * the stage setup.
 */
class StageScenario {
	/**
	 * Reads the damage one actor dealt in a resolved turn.
	 *
	 * @param turn - Resolved turn.
	 * @param actorId - Acting combatant.
	 * @returns The damage, or `undefined` when the action dealt none.
	 */
	static damageOf(turn: DuelmonCombatTurnResult, actorId: string): number | undefined {
		return turn.actions.find(action => action.actorId === actorId)?.damage;
	}

	/**
	 * Reads the order of the actors in a resolved turn.
	 *
	 * @param turn - Resolved turn.
	 * @returns The actor identifiers in resolution order.
	 */
	static orderOf(turn: DuelmonCombatTurnResult): readonly string[] {
		return turn.actions.map(action => action.actorId);
	}

	/**
	 * Resolves one declared turn, one Move per side, and unwraps the result.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param playerTarget - Target of the player's Move.
	 * @param opponentMove - Move declared by the opponent.
	 * @returns The resolved turn.
	 * @throws {Error} When the turn fails.
	 */
	static resolve(
		combat: Combat,
		playerMove: string,
		playerTarget: string,
		opponentMove: string = OPPONENT_MOVE
	): DuelmonCombatTurnResult {
		const result = CombatBuilder.turn(undefined, undefined, MOVES).resolve(combat, [
			CombatInputBuilder.input(PLAYER, playerMove, playerTarget),
			CombatInputBuilder.input(OPPONENT, opponentMove, PLAYER),
		]);

		if (result.isLeft()) {
			throw new Error(
				result
					.getLeft()
					.map(error => error.message)
					.join(', ')
			);
		}

		return result.getRight();
	}
}

export { StageScenario };

export default StageScenario;
