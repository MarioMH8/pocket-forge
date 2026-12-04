import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatOutcome, CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatEngine as CombatEngineEntity, CombatSetup } from '@pocket-forge/combat-engine/domain';
import {
	COMPLETION_CONFIG_DEFINITIONS,
	COMPLETION_CONFIG_KEYS,
	ThresholdCombatCompletionRule,
} from '@pocket-forge/combat-engine/rules';
import type { DuelmonCombatStartRequest, DuelmonCombatTurnResult } from '@pocket-forge/duelmon/domain';
import {
	DuelmonCombat,
	DuelmonCombatHistory,
	DuelmonCombatReport,
	DuelmonCombatStart,
	DuelmonCombatTurn,
	Gen1BattleStats,
} from '@pocket-forge/duelmon/domain';
import { DuelmonCombatMother, DuelmonCombatStartMother } from '@pocket-forge/duelmon/mother/domain';
import { describe, expect, it } from 'bun:test';

/*
 * Product tests for the basic combat history reconstruction (#151).
 *
 * Every scenario goes through the real product path: the fixture catalog and
 * content, `DuelmonCombatStart`, the composed `DuelmonCombatPlugin`, the real
 * action bindings, the real composition and knockout rules, and the real
 * `Gen1UseMoveMechanics`. Nothing in this file replaces the engine, the plugin,
 * the actions, or the recorded history with a double.
 *
 * A complete battle is played from the fixed starting point with a bounded loop
 * and recorded turn by turn. The reconstruction assertions read only the
 * recorded entries and the real final `Combat`; no hidden state is consulted to
 * explain the history.
 */

const CATALOG = DuelmonCombatStartMother.catalog();
const PLUGIN = DuelmonCombatMother.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const TACKLE = 'tackle';
const BINDINGS = DuelmonCombatMother.useMoveBindings([PLAYER_MOVE, OPPONENT_MOVE, TACKLE]);
const BATTLE_RULES: readonly CombatRule[] = [DuelmonCombatMother.compositionRule()];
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

class HistoryReconstructionFixture {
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

	static combatant(
		primitives: CombatPrimitives,
		combatantId: string
	): CombatPrimitives['groups'][number]['combatants'][number] {
		for (const group of primitives.groups) {
			const combatant = group.combatants.find(candidate => candidate.id === combatantId);

			if (combatant) {
				return combatant;
			}
		}

		throw new Error(`Missing combatant "${combatantId}"`);
	}

	static declarations(playerMove = PLAYER_MOVE, opponentMove = OPPONENT_MOVE) {
		return [this.input(PLAYER, playerMove, OPPONENT), this.input(OPPONENT, opponentMove, PLAYER)];
	}

	static drawRules(): readonly CombatRule[] {
		return [
			DuelmonCombatMother.compositionRule(),
			ThresholdCombatCompletionRule.create(
				{
					attributes: {
						[COMPLETION_CONFIG_KEYS.attributeKey]: 'hp',
						[COMPLETION_CONFIG_KEYS.comparison]: 'lte',
						[COMPLETION_CONFIG_KEYS.threshold]: 50,
						[COMPLETION_CONFIG_KEYS.winnerPolicy]: 'threshold-group',
					},
				},
				[...COMPLETION_CONFIG_DEFINITIONS],
				[...Gen1BattleStats.DEFINITIONS]
			).getRight(),
		];
	}

	static engine(rules: readonly CombatRule[]): CombatEngineEntity {
		return new CombatEngineEntity(
			CombatSetup.create({
				actionBindings: BINDINGS,
				actions: PLUGIN,
				rules,
			})
		);
	}

	static failureIds(
		failures: readonly { message: string; path: string | undefined; reason: string }[]
	): readonly string[] {
		return failures.map(failure => `${failure.reason} at ${failure.path ?? '<root>'}: ${failure.message}`);
	}

	static hpOf(combat: CombatPrimitives, combatantId: string): number {
		const combatant = DuelmonCombat.fromCombat(CombatEntity.fromPrimitives(combat))
			.groups()
			.flatMap(group => group.combatants())
			.find(candidate => candidate.id === combatantId);

		if (!combatant) {
			throw new Error(`Missing combatant "${combatantId}"`);
		}

		return combatant.hp;
	}

	static input(actorId: string, moveId: string, targetId: string) {
		return {
			actorId,
			moveId,
			target: { id: targetId, scope: 'combatant' as const },
		};
	}

	static knockoutRules(): readonly CombatRule[] {
		return [DuelmonCombatMother.compositionRule(), DuelmonCombatMother.hpCompletionRule()];
	}

	static play(options: PlayOptions = {}): PlayedBattle {
		const start = options.combat ?? this.combat();
		const turn = this.turn(options.rules ?? this.knockoutRules());
		const turns: DuelmonCombatTurnResult[] = [];
		let combat = start;
		let history = DuelmonCombatHistory.start(start);

		for (let index = 0; index < MAX_TURNS; index += 1) {
			const result = turn.resolve(combat, this.declarations(options.playerMove, options.opponentMove));

			if (result.isLeft()) {
				throw new Error(`Turn ${String(index + 1)} failed: ${this.failureIds(result.getLeft()).join('; ')}`);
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

	static resolveTurn(options: PlayOptions = {}): ResolvedTurn {
		const start = options.combat ?? this.combat();
		const result = this.turn(options.rules ?? BATTLE_RULES).resolve(
			start,
			this.declarations(options.playerMove, options.opponentMove)
		);

		if (result.isLeft()) {
			throw new Error(`Turn failed: ${this.failureIds(result.getLeft()).join('; ')}`);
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

	static start(overrides: CombatOverrides = {}): Combat {
		const result = DuelmonCombatStart.fromContent(
			this.request(overrides),
			CATALOG,
			DuelmonCombatStartMother.DEFINITIONS
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			throw new Error('Expected a valid combat start');
		}

		return result.getRight();
	}

	static turn(rules: readonly CombatRule[] = BATTLE_RULES): DuelmonCombatTurn {
		return new DuelmonCombatTurn(CATALOG, this.engine(rules));
	}
}

describe('Basic combat history reconstruction product scenarios', () => {
	it('reconstructs a complete battle from the history alone', () => {
		const battle = HistoryReconstructionFixture.play();
		const entries = battle.history.entries();
		const actions = entries.flatMap(entry => (entry.action ? [entry.action] : []));
		const resolvedActions = battle.turns.flatMap(turn => turn.actions);
		const [start] = entries;

		expect(start?.kind).toBe('start');
		expect(start?.combat).toEqual(battle.start.toPrimitives());
		expect(start?.text).toBe(DuelmonCombatReport.fromCombat(battle.start).toString());
		expect(entries.map(entry => entry.kind)).toEqual([
			'start',
			'action',
			'action',
			'action',
			'action',
			'action',
			'action',
			'faint',
			'result',
		]);
		expect(actions.map(action => `${action.actorId}:${action.moveId}:${action.targetId}`)).toEqual(
			resolvedActions.map(action => `${action.actorId}:${action.moveId}:${action.targetId}`)
		);
		expect(actions).toHaveLength(6);
		expect(actions.map(action => [action.damage, action.effectiveness])).toEqual([
			[15, 0.5],
			[42, 2],
			[14, 0.5],
			[41, 2],
			[14, 0.5],
			[44, 2],
		]);

		for (const action of resolvedActions) {
			expect(action.damage).toBeGreaterThan(0);
			expect(action.effectiveness).toBeGreaterThan(0);
		}

		for (const [index, entry] of entries.entries()) {
			if (!entry.action) {
				continue;
			}

			const previous = entries[index - 1];

			if (!previous) {
				throw new Error(`Missing snapshot before action entry ${String(index)}`);
			}

			const resolvedAction = resolvedActions[index - 1];

			if (!resolvedAction) {
				throw new Error(`Missing resolved action before action entry ${String(index)}`);
			}

			const before = HistoryReconstructionFixture.hpOf(previous.combat, entry.action.targetId);
			const after = HistoryReconstructionFixture.hpOf(entry.combat, entry.action.targetId);

			expect(after).toBe(Math.max(0, before - (entry.action.damage ?? 0)));
			expect(after).toBeGreaterThanOrEqual(0);
			expect(entry.combat).toEqual(resolvedAction.combat.toPrimitives());
		}

		const faintIndex = entries.findIndex(entry => entry.faint);
		const faint = entries[faintIndex];
		const beforeFaint = entries[faintIndex - 1];

		expect(faintIndex).toBeGreaterThan(0);
		expect(beforeFaint?.kind).toBe('action');
		expect(beforeFaint?.action?.targetId).toBe(faint?.faint?.combatantId);
		expect(faint?.faint).toEqual({ combatantId: PLAYER });
		expect(faint ? HistoryReconstructionFixture.hpOf(faint.combat, PLAYER) : undefined).toBe(0);
		expect(entries.filter(entry => entry.faint)).toHaveLength(1);

		const resultEntry = entries.at(-1);

		expect(resultEntry?.kind).toBe('result');
		expect(resultEntry?.result).toEqual({ status: 'victory', winnerGroupId: 'opponent' });
		expect(battle.outcome.isVictory() ? battle.outcome.winnerGroupId : undefined).toBe('opponent');
		expect(resultEntry?.combat).toEqual(battle.combat.toPrimitives());
		expect(entries.at(-2)?.kind).toBe('faint');

		expect(HistoryReconstructionFixture.hpOf(entries.at(-1)?.combat ?? battle.combat.toPrimitives(), PLAYER)).toBe(
			0
		);
		expect(
			HistoryReconstructionFixture.hpOf(entries.at(-1)?.combat ?? battle.combat.toPrimitives(), OPPONENT)
		).toBe(61);
		expect(battle.combat.status).toBe('completed');

		const finalTurn = battle.turns.at(-1);

		if (!finalTurn) {
			throw new Error('Expected at least one resolved turn');
		}

		expect(battle.combat.toPrimitives()).toEqual(finalTurn.resolution.combat.toPrimitives());
	});

	it('shows the complete battle in readable chronological order', () => {
		const text = HistoryReconstructionFixture.play().history.toString();
		const fragments = [
			`${OPPONENT} (aquafin) [Water] HP 104/104`,
			`${PLAYER} acted first with ${PLAYER_MOVE} on ${OPPONENT} (Speed 70 > 48)\nIt dealt 15 damage. It was not very effective.`,
			`${OPPONENT} acted second with ${OPPONENT_MOVE} on ${PLAYER} (Speed 48 < 70)\nIt dealt 42 damage. It was super effective.`,
			'It dealt 44 damage. It was super effective.',
			`${PLAYER} fainted.`,
			'Group "opponent" wins.',
		];
		const positions = fragments.map(fragment => text.indexOf(fragment));

		expect(positions.every(position => position >= 0)).toBe(true);
		expect(positions).toEqual(positions.toSorted((first, second) => first - second));

		const history = HistoryReconstructionFixture.play().history;

		for (const entry of history.entries()) {
			expect(entry.text).toContain(
				DuelmonCombatReport.fromCombat(CombatEntity.fromPrimitives(entry.combat)).toString()
			);
		}

		for (const excluded of [
			'PP',
			'accuracy',
			'priority',
			'status',
			'stat stage',
			'seed',
			'attack',
			'defense',
			'special',
			'formula',
			'multiplier',
			'level',
		]) {
			expect(text).not.toContain(excluded);
		}

		expect(history.lines()).toEqual(text.split('\n'));
	});

	it('replays the same start and decisions with the same history and text', () => {
		const first = HistoryReconstructionFixture.play();
		const second = HistoryReconstructionFixture.play();

		expect(first.history.toPrimitives()).toEqual(second.history.toPrimitives());
		expect(first.history.toString()).toBe(second.history.toString());
		expect(first.combat.toPrimitives()).toEqual(second.combat.toPrimitives());
	});

	it('records exactly the first action when it completes the battle', () => {
		const battle = HistoryReconstructionFixture.play({
			combat: HistoryReconstructionFixture.combat({ opponentHp: 15 }),
		});
		const entries = battle.history.entries();

		expect(battle.turns).toHaveLength(1);
		expect(battle.turns[0]?.actions).toHaveLength(1);
		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(entries[1]?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		expect(entries[2]?.faint).toEqual({ combatantId: OPPONENT });
		expect(entries[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'player' });
		expect(entries.at(-1)?.combat).toEqual(battle.combat.toPrimitives());
	});

	it('records a draw result without inventing a winner or a faint', () => {
		const battle = HistoryReconstructionFixture.play({
			combat: HistoryReconstructionFixture.combat({ opponentHp: 40, playerHp: 40 }),
			rules: HistoryReconstructionFixture.drawRules(),
		});
		const entries = battle.history.entries();

		expect(battle.outcome.isDraw()).toBe(true);
		expect(battle.outcome.isVictory()).toBe(false);
		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'result']);
		expect(entries.some(entry => entry.kind === 'faint')).toBe(false);
		expect(entries.at(-1)?.result).toEqual({ status: 'draw' });
		expect(entries.at(-1)?.result).not.toHaveProperty('winnerGroupId');
		expect(entries.at(-1)?.combat).toEqual(battle.combat.toPrimitives());
		expect(battle.combat.status).toBe('completed');
	});

	it('records no result while the battle is still active', () => {
		const resolved = HistoryReconstructionFixture.resolveTurn();

		expect(resolved.outcome).toBeUndefined();
		expect(resolved.combat.status).toBe('active');
		expect(resolved.history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(resolved.history.entries().some(entry => entry.kind === 'result')).toBe(false);
		expect(resolved.history.entries().at(-1)?.combat).toEqual(resolved.combat.toPrimitives());
	});

	it('records an immune zero-damage action without a faint', () => {
		const resolved = HistoryReconstructionFixture.resolveTurn({
			combat: HistoryReconstructionFixture.combat({
				opponentMoveIds: [TACKLE],
				opponentSpeciesId: 'wisp',
				playerMoveIds: [TACKLE],
			}),
			opponentMove: TACKLE,
			playerMove: TACKLE,
		});
		const actions = resolved.history.entries().flatMap(entry => (entry.action ? [entry.action] : []));
		const [playerAction] = actions;

		expect(actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(playerAction?.moveId).toBe(TACKLE);
		expect(playerAction?.damage).toBe(0);
		expect(playerAction?.effectiveness).toBe(0);
		expect(resolved.history.entries().some(entry => entry.kind === 'faint')).toBe(false);
		expect(resolved.history.entries()[1]?.text).toContain('It had no effect.');
		expect(HistoryReconstructionFixture.hpOf(resolved.combat.toPrimitives(), OPPONENT)).toBe(110);
	});
});
