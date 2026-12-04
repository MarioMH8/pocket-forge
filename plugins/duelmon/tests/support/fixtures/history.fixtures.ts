import type { Combat, CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatOutcome, CombatResolution } from '@pocket-forge/combat-engine/domain';
import type { DuelmonCombatStartRequest } from '@pocket-forge/duelmon/domain';
import {
	DuelmonCombatHistory,
	DuelmonCombatHistoryEntry,
	DuelmonCombatTurnAction,
	DuelmonCombatTurnResult,
} from '@pocket-forge/duelmon/domain';
import { DuelmonCombatStartMother } from '@pocket-forge/duelmon/mother/domain';

import CombatAccessors from '../helpers/combat.accessors';
import { CombatStartFixture } from './combat-start.fixtures';
import { CombatScenarioFixture, TurnHistoryFixture } from './turn.fixtures';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const MAX_TURNS = 10;

type DeepMutable<T> = T extends readonly (infer U)[]
	? DeepMutable<U>[]
	: T extends object
		? { -readonly [K in keyof T]: DeepMutable<T[K]> }
		: T;

type MutableRequest = DeepMutable<DuelmonCombatStartRequest>;

interface CombatOverrides {
	readonly opponentHp?: number;
	readonly opponentMoveIds?: readonly string[];
	readonly opponentSpeciesId?: string;
	readonly playerHp?: number;
	readonly playerMoveIds?: readonly string[];
}

interface PlayOptions {
	readonly combat?: Combat;
	readonly opponentMove?: string;
	readonly playerMove?: string;
	readonly rules?: readonly CombatRule[];
}

interface PlayedBattle {
	readonly combat: Combat;
	readonly history: DuelmonCombatHistory;
	readonly outcome: CombatOutcome;
	readonly start: Combat;
	readonly turns: readonly DuelmonCombatTurnResult[];
}

interface ResolvedTurn {
	readonly combat: Combat;
	readonly history: DuelmonCombatHistory;
	readonly outcome: CombatOutcome | undefined;
	readonly start: Combat;
	readonly turnResult: DuelmonCombatTurnResult;
}

const ACTION = {
	actorId: PLAYER,
	moveId: 'ember-burst',
	speed: 70,
	targetId: OPPONENT,
	tieBreak: false,
};

const ACTION_WITH_DAMAGE = {
	...ACTION,
	damage: 20,
	effectiveness: 2,
};

const FAINT = { combatantId: OPPONENT };

const VICTORY = { status: 'victory', winnerGroupId: 'player' } as const;

const DRAW = { status: 'draw' } as const;

/**
 * Scenario builder over the combat history contract.
 */
class HistoryFixture {
	/**
	 * Builds the Mother combat with the given HP values.
	 *
	 * @param playerHp - Player HP.
	 * @param opponentHp - Opponent HP.
	 * @returns The combat snapshot.
	 */
	static combatWithHp(playerHp: number, opponentHp: number): Combat {
		const primitives: CombatPrimitives = DuelmonCombatStartMother.primitives();
		const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!player || !opponent) {
			throw new Error('Start fixture is missing a combatant');
		}

		player.attributes['hp'] = playerHp;
		opponent.attributes['hp'] = opponentHp;

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Builds a turn that deals damage without fainting the target.
	 *
	 * @returns The turn result.
	 */
	static damageWithoutFaintTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(99, 84);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, []), [
			DuelmonCombatTurnAction.create(PLAYER, 'ember-burst', OPPONENT, combat, 70, false, 20, 2),
		]);
	}

	/**
	 * Builds a turn that ends in a draw.
	 *
	 * @returns The turn result.
	 */
	static drawTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(40, 25);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, [], CombatOutcome.draw()), [
			DuelmonCombatTurnAction.create(PLAYER, 'ember-burst', OPPONENT, combat, 70, false, 15, 0.5),
		]);
	}

	/**
	 * Starts the history over the Mother combat.
	 *
	 * @returns The combat history.
	 */
	static history(): DuelmonCombatHistory {
		return DuelmonCombatHistory.start(DuelmonCombatStartMother.combat());
	}

	/**
	 * Builds an immune knockout turn.
	 *
	 * @returns The turn result.
	 */
	static immuneKnockoutTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(99, 0);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, []), [
			DuelmonCombatTurnAction.create(PLAYER, 'shade', OPPONENT, combat, 70, false, 0, 0),
		]);
	}

	/**
	 * Builds a knockout turn with a victory outcome.
	 *
	 * @returns The turn result.
	 */
	static knockoutTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(99, 0);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, [], CombatOutcome.victory('player')), [
			DuelmonCombatTurnAction.create(PLAYER, 'ember-burst', OPPONENT, combat, 70, false, 20, 2),
		]);
	}

	/**
	 * Builds a knockout turn without a completion outcome.
	 *
	 * @returns The turn result.
	 */
	static knockoutWithoutOutcomeTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(99, 0);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, []), [
			DuelmonCombatTurnAction.create(PLAYER, 'ember-burst', OPPONENT, combat, 70, false, 20, 2),
		]);
	}

	/**
	 * Builds a missed knockout turn.
	 *
	 * @returns The turn result.
	 */
	static missedKnockoutTurn(): DuelmonCombatTurnResult {
		const combat = this.combatWithHp(99, 0);

		return DuelmonCombatTurnResult.create(CombatResolution.create(combat, []), [
			DuelmonCombatTurnAction.create(PLAYER, 'gamble', OPPONENT, combat, 70, false),
		]);
	}

	/**
	 * Builds a turn with one action per side.
	 *
	 * @returns The turn result.
	 */
	static turnResult(): DuelmonCombatTurnResult {
		const first = this.combatWithHp(99, 84);
		const second = this.combatWithHp(94, 84);

		return DuelmonCombatTurnResult.create(CombatResolution.create(second, []), [
			DuelmonCombatTurnAction.create(PLAYER, 'ember-burst', OPPONENT, first, 70, false),
			DuelmonCombatTurnAction.create(OPPONENT, 'aqua-burst', PLAYER, second, 48, false),
		]);
	}
}

/**
 * Scenario builder over the combat history entries.
 */
class HistoryEntryFixture {
	/**
	 * Builds an action entry.
	 *
	 * @returns The history entry.
	 */
	static actionEntry(): ReturnType<typeof DuelmonCombatHistoryEntry.action> {
		return this.actionEntryWith(ACTION);
	}

	/**
	 * Builds an action entry with damage and effectiveness.
	 *
	 * @returns The history entry.
	 */
	static actionEntryWithDamage(): ReturnType<typeof DuelmonCombatHistoryEntry.action> {
		return this.actionEntryWith(ACTION_WITH_DAMAGE);
	}

	/**
	 * Builds the combat after the target fainted.
	 *
	 * @returns The combat snapshot.
	 */
	static combatAfterFaint(): Combat {
		return HistoryFixture.combatWithHp(99, 0);
	}

	/**
	 * Builds the combat after a damaging hit.
	 *
	 * @returns The combat snapshot.
	 */
	static combatAfterHit(): Combat {
		return HistoryFixture.combatWithHp(99, 84);
	}

	/**
	 * Builds a draw result entry.
	 *
	 * @returns The history entry.
	 */
	static drawEntry(): ReturnType<typeof DuelmonCombatHistoryEntry.result> {
		return DuelmonCombatHistoryEntry.result(this.combatAfterFaint(), DRAW);
	}

	/**
	 * Builds the start entry over the Mother combat.
	 *
	 * @returns The history entry.
	 */
	static entry(): ReturnType<typeof DuelmonCombatHistoryEntry.start> {
		return DuelmonCombatHistoryEntry.start(DuelmonCombatStartMother.combat());
	}

	/**
	 * Builds a faint entry.
	 *
	 * @returns The history entry.
	 */
	static faintEntry(): ReturnType<typeof DuelmonCombatHistoryEntry.faint> {
		return DuelmonCombatHistoryEntry.faint(this.combatAfterFaint(), FAINT);
	}

	/**
	 * Builds a victory result entry.
	 *
	 * @returns The history entry.
	 */
	static victoryEntry(): ReturnType<typeof DuelmonCombatHistoryEntry.result> {
		return DuelmonCombatHistoryEntry.result(this.combatAfterFaint(), VICTORY);
	}

	private static actionEntryWith(
		action: typeof ACTION | typeof ACTION_WITH_DAMAGE
	): ReturnType<typeof DuelmonCombatHistoryEntry.action> {
		return DuelmonCombatHistoryEntry.action(this.combatAfterHit(), action);
	}
}

/**
 * Scenario builder over the basic combat history reconstruction.
 */
class HistoryReconstructionFixture {
	/**
	 * Builds the starting combat with the given content and HP overrides.
	 *
	 * @param overrides - Values that replace the starting snapshot.
	 * @returns The combat snapshot.
	 */
	static combat(overrides: CombatOverrides = {}): Combat {
		const primitives = this.start(overrides).toPrimitives();
		const player = this.combatant(primitives, PLAYER);
		const opponent = this.combatant(primitives, OPPONENT);

		if (overrides.playerHp !== undefined) {
			player.attributes['hp'] = overrides.playerHp;
		}

		if (overrides.opponentHp !== undefined) {
			opponent.attributes['hp'] = overrides.opponentHp;
		}

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Finds one combatant inside the combat primitives.
	 *
	 * @param primitives - Combat primitives.
	 * @param combatantId - Combatant identifier.
	 * @returns The combatant primitives.
	 */
	static combatant(primitives: CombatPrimitives, combatantId: string): CombatantPrimitives {
		for (const group of primitives.groups) {
			const combatant = group.combatants.find(candidate => candidate.id === combatantId);

			if (combatant) {
				return combatant;
			}
		}

		throw new Error(`Missing combatant "${combatantId}"`);
	}

	/**
	 * Builds the draw completion rule.
	 *
	 * @returns The composed rules.
	 */
	static drawRules(): readonly CombatRule[] {
		return TurnHistoryFixture.drawRules();
	}

	/**
	 * Builds the knockout completion rules.
	 *
	 * @returns The composed rules.
	 */
	static knockoutRules(): readonly CombatRule[] {
		return TurnHistoryFixture.knockoutRules();
	}

	/**
	 * Plays a complete battle turn by turn.
	 *
	 * @param options - Starting combat, declared Moves and rules.
	 * @returns The played battle.
	 */
	static play(options: PlayOptions = {}): PlayedBattle {
		const start = options.combat ?? this.combat();
		const turn = CombatScenarioFixture.turn(options.rules ?? this.knockoutRules());
		const turns: DuelmonCombatTurnResult[] = [];
		let combat = start;
		let history = DuelmonCombatHistory.start(start);

		for (let index = 0; index < MAX_TURNS; index += 1) {
			const result = turn.resolve(
				combat,
				CombatScenarioFixture.declarations(options.playerMove, options.opponentMove)
			);

			if (result.isLeft()) {
				throw new Error(
					`Turn ${String(index + 1)} failed: ${CombatAccessors.failureIds(result.getLeft()).join('; ')}`
				);
			}

			const turnResult = result.getRight();

			turns.push(turnResult);
			history = history.recordTurn(turnResult);
			combat = turnResult.resolution.combat;

			if (turnResult.resolution.outcome) {
				return { combat, history, outcome: turnResult.resolution.outcome, start, turns };
			}
		}

		throw new Error(`The combat did not complete within ${String(MAX_TURNS)} turns`);
	}

	/**
	 * Builds the start request with the given content overrides.
	 *
	 * @param overrides - Values that replace the Mother request.
	 * @returns The start request.
	 */
	static request(overrides: CombatOverrides = {}): DuelmonCombatStartRequest {
		const request = structuredClone(DuelmonCombatStartMother.request()) as MutableRequest;
		const player = request.groups[0]?.combatants[0];
		const opponent = request.groups[1]?.combatants[0];

		if (!player || !opponent) {
			throw new Error('Start fixture is missing a combatant');
		}

		if (overrides.playerMoveIds !== undefined) {
			player.moveIds = [...overrides.playerMoveIds];
		}

		if (overrides.opponentMoveIds !== undefined) {
			opponent.moveIds = [...overrides.opponentMoveIds];
		}

		if (overrides.opponentSpeciesId !== undefined) {
			opponent.speciesId = overrides.opponentSpeciesId;
		}

		return request;
	}

	/**
	 * Resolves one turn with the given starting combat and rules.
	 *
	 * @param options - Starting combat, declared Moves and rules.
	 * @returns The resolved turn.
	 */
	static resolveTurn(options: PlayOptions = {}): ResolvedTurn {
		const start = options.combat ?? this.combat();
		const result = CombatScenarioFixture.turn(options.rules).resolve(
			start,
			CombatScenarioFixture.declarations(options.playerMove, options.opponentMove)
		);

		if (result.isLeft()) {
			throw new Error(`Turn failed: ${CombatAccessors.failureIds(result.getLeft()).join('; ')}`);
		}

		const turnResult = result.getRight();

		return {
			combat: turnResult.resolution.combat,
			history: DuelmonCombatHistory.start(start).recordTurn(turnResult),
			outcome: turnResult.resolution.outcome,
			start,
			turnResult,
		};
	}

	/**
	 * Starts the fixture content with the given overrides.
	 *
	 * @param overrides - Values that replace the Mother request.
	 * @returns The started combat.
	 */
	static start(overrides: CombatOverrides = {}): Combat {
		const result = CombatStartFixture.fromContent(this.request(overrides));

		if (result.isLeft()) {
			throw new Error('Expected a valid combat start');
		}

		return result.getRight();
	}
}

export { HistoryEntryFixture, HistoryFixture, HistoryReconstructionFixture };
