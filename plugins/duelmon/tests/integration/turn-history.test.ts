import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatHistory, DuelmonCombatReport } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartFixture } from '../support/fixtures/combat-start.fixtures';
import { CombatScenarioFixture, TurnHistoryFixture } from '../support/fixtures/turn.fixtures';
import CombatAccessors from '../support/helpers/combat.accessors';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

describe('Turn history', () => {
	it('records the real action order after the start', () => {
		const combatState = CombatStartFixture.started();
		const history = DuelmonCombatHistory.start(combatState);
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = history.recordTurn(turnResult);

		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.actorId)
		).toEqual([PLAYER, OPPONENT]);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.moveId)
		).toEqual([PLAYER_MOVE, OPPONENT_MOVE]);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.targetId)
		).toEqual([OPPONENT, PLAYER]);
		expect(turnResult.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(CombatAccessors.eventAttackerIds(turnResult.resolution.events)).toEqual([PLAYER, OPPONENT]);
	});

	it('records the successor snapshot of each action', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);

		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.combat)
		).toEqual(turnResult.actions.map(action => action.combat.toPrimitives()));
		expect(recorded.entries().at(-1)?.combat).toEqual(turnResult.resolution.combat.toPrimitives());
	});

	it('records one readable entry per action with the report of its snapshot', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(result.getRight());
		const entry = recorded.entries()[1];

		if (!entry) {
			throw new Error('Missing first action entry');
		}

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Speed 70 > 48)');
		expect(entry.text).toContain(
			DuelmonCombatReport.fromCombat(CombatEntity.fromPrimitives(entry.combat)).toString()
		);
	});

	it('records the damage and effectiveness of the real resolution in the action entries', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);
		const moveUsed = turnResult.resolution.events.filter(event => event.type === 'move-used');
		const entries = recorded.entries().slice(1);

		expect(turnResult.actions.map(action => [action.damage, action.effectiveness])).toEqual(
			moveUsed.map(event => [Number(event.payload['damage']), Number(event.payload['effectiveness'])])
		);
		expect(entries.map(entry => [entry.action?.damage, entry.action?.effectiveness])).toEqual(
			turnResult.actions.map(action => [action.damage, action.effectiveness])
		);

		const [first, second] = turnResult.actions;
		const [firstEntry, secondEntry] = entries;

		if (!first || !second || !firstEntry || !secondEntry) {
			throw new Error('Expected two resolved actions');
		}

		expect(first.effectiveness).toBe(0.5);
		expect(second.effectiveness).toBe(2);
		expect(firstEntry.text).toContain(`It dealt ${String(first.damage)} damage. It was not very effective.`);
		expect(secondEntry.text).toContain(`It dealt ${String(second.damage)} damage. It was super effective.`);
	});

	it('records exactly the completing action when the first action ends the battle', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 1 });
		const result = CombatScenarioFixture.turn(TurnHistoryFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);
		const actions = recorded.entries().filter(entry => entry.kind === 'action');

		expect(turnResult.resolution.combat.status).toBe('completed');
		expect(turnResult.actions).toHaveLength(1);
		expect(actions).toHaveLength(1);
		expect(actions[0]?.action?.actorId).toBe(PLAYER);
		expect(actions.some(entry => entry.action?.actorId === OPPONENT)).toBe(false);
		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(recorded.entries()[2]?.faint).toEqual({ combatantId: OPPONENT });
		expect(recorded.entries()[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'player' });
		expect(recorded.entries().at(-1)?.combat).toEqual(turnResult.resolution.combat.toPrimitives());
	});

	it('records a faint without a result while the combat continues', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 1 });
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);
		const faints = recorded.entries().filter(entry => entry.kind === 'faint');

		expect(turnResult.resolution.outcome).toBeUndefined();
		expect(turnResult.resolution.combat.status).toBe('active');
		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint']);
		expect(faints).toHaveLength(1);
		expect(faints[0]?.faint).toEqual({ combatantId: OPPONENT });
		expect(faints[0]?.combat).toEqual(turnResult.actions[0]?.combat.toPrimitives());
	});

	it('records a draw result without inventing a winner', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 40, playerHp: 40 });
		const result = CombatScenarioFixture.turn(TurnHistoryFixture.drawRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const recorded = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);
		const [, actionEntry, resultEntry] = recorded.entries();

		expect(turnResult.resolution.outcome?.isDraw()).toBe(true);
		expect(turnResult.resolution.outcome?.isVictory()).toBe(false);
		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'result']);
		expect(recorded.entries().some(entry => entry.kind === 'faint')).toBe(false);
		expect(actionEntry?.action?.actorId).toBe(PLAYER);
		expect(resultEntry?.result).toEqual({ status: 'draw' });
		expect(resultEntry?.result).not.toHaveProperty('winnerGroupId');
		expect(resultEntry?.combat).toEqual(turnResult.resolution.combat.toPrimitives());
	});

	it('does not duplicate an action', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const actions = DuelmonCombatHistory.start(combatState)
			.recordTurn(result.getRight())
			.entries()
			.slice(1)
			.flatMap(entry =>
				entry.action ? [`${entry.action.actorId}:${entry.action.moveId}:${entry.action.targetId}`] : []
			);

		expect(new Set(actions).size).toBe(actions.length);
	});

	it('appends a second turn without duplicating or losing the previous entries', () => {
		const combatState = CombatStartFixture.started();
		const firstTurn = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(firstTurn.isRight()).toBe(true);

		if (firstTurn.isLeft()) {
			return;
		}

		const firstHistory = DuelmonCombatHistory.start(combatState).recordTurn(firstTurn.getRight());
		const secondTurn = CombatScenarioFixture.turn().resolve(
			firstTurn.getRight().resolution.combat,
			CombatScenarioFixture.declarations()
		);

		expect(secondTurn.isRight()).toBe(true);

		if (secondTurn.isLeft()) {
			return;
		}

		const secondHistory = firstHistory.recordTurn(secondTurn.getRight());

		expect(firstHistory.entries()).toHaveLength(3);
		expect(secondHistory.entries().map(entry => entry.action?.actorId ?? entry.kind)).toEqual([
			'start',
			PLAYER,
			OPPONENT,
			PLAYER,
			OPPONENT,
		]);
		expect(secondHistory.toPrimitives().entries.slice(0, 3)).toEqual([...firstHistory.toPrimitives().entries]);
		expect(secondHistory.entries().at(-1)?.combat).toEqual(secondTurn.getRight().resolution.combat.toPrimitives());
	});

	it('does not mutate the previous history and round-trips the recorded one', () => {
		const combatState = CombatStartFixture.started();
		const previous = DuelmonCombatHistory.start(combatState);
		const before = previous.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const recorded = previous.recordTurn(result.getRight());
		const primitives = recorded.toPrimitives();

		expect(recorded).not.toBe(previous);
		expect(previous.entries()).toHaveLength(1);
		expect(previous.toPrimitives()).toEqual(before);
		expect(DuelmonCombatHistory.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('shows the complete battle in chronological order through the real plugin', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 1 });
		const result = CombatScenarioFixture.turn(TurnHistoryFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const history = DuelmonCombatHistory.start(combatState).recordTurn(result.getRight());
		const text = history.toString();
		const fragments = [
			'Group "opponent" (active: opponent-aquafin)',
			'player-emberling acted first with ember-burst on opponent-aquafin',
			'opponent-aquafin fainted.',
			'Group "player" wins.',
		];
		const positions = fragments.map(fragment => text.indexOf(fragment));

		expect(positions.every(position => position >= 0)).toBe(true);
		expect(positions).toEqual(positions.toSorted((first, second) => first - second));
		expect(history.lines()).toEqual(text.split('\n'));
		expect(result.getRight().resolution.combat.status).toBe('completed');
	});

	it('is reproducible from the same starting point', () => {
		const first = CombatScenarioFixture.turn().resolve(
			CombatStartFixture.started(),
			CombatScenarioFixture.declarations()
		);
		const second = CombatScenarioFixture.turn().resolve(
			CombatStartFixture.started(),
			CombatScenarioFixture.declarations()
		);

		expect(first.isRight()).toBe(true);
		expect(second.isRight()).toBe(true);

		if (first.isLeft() || second.isLeft()) {
			return;
		}

		expect(
			DuelmonCombatHistory.start(CombatStartFixture.started()).recordTurn(first.getRight()).toPrimitives()
		).toEqual(
			DuelmonCombatHistory.start(CombatStartFixture.started()).recordTurn(second.getRight()).toPrimitives()
		);
	});
});
