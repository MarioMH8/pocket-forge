import { DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import { RecordingResolver } from '../support/doubles/combat.fakes';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 2 turn order (#181).
 *
 * Every scenario starts from the real content contract, composes the real
 * `DuelmonCombatPlugin`, the real action bindings, the real composition and
 * knockout rules, and the real `Gen1UseMoveMechanics`. The only double is a
 * recording resolver that delegates to the real plugin and keeps the combat it
 * received, so the order random state can be inspected before an action draws.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const OPPONENT_MOVE = 'aqua-burst';
const QUICK_JAB = 'quick-jab';

describe('Phase 2 turn order product scenarios', () => {
	it('acts with a priority +1 Move before a priority 0 Move even when slower', () => {
		const combatState = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 10 },
			playerMoves: [QUICK_JAB],
		});
		const turn = TurnOrderScenarioBuilder.resolved(combatState, QUICK_JAB);

		expect(turn.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(turn.actions.map(action => action.priority)).toEqual([1, 0]);
		expect(CombatAccessors.moveUsedPairs(turn.resolution.events)).toEqual([
			`${PLAYER}:${QUICK_JAB}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('acts with the faster creature first when the priorities match', () => {
		const combatState = TurnOrderScenarioBuilder.combat({ opponent: { speed: 100 }, player: { speed: 70 } });
		const turn = TurnOrderScenarioBuilder.resolved(combatState);

		expect(turn.actions.map(action => action.actorId)).toEqual([OPPONENT, PLAYER]);
		expect(turn.actions.map(action => action.priority)).toEqual([0, 0]);
		expect(turn.actions.map(action => action.speed)).toEqual([100, 70]);
	});

	it('decides an exact priority and Speed tie with the combat random state', () => {
		const playerFirst = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 42 })
		);
		const opponentFirst = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 99 })
		);

		expect(playerFirst.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(opponentFirst.actions.map(action => action.actorId)).toEqual([OPPONENT, PLAYER]);
		expect(playerFirst.actions.map(action => action.tieBreak)).toEqual([true, true]);
		expect(opponentFirst.actions.map(action => action.tieBreak)).toEqual([true, true]);
	});

	it('is reproducible from the same starting point and declarations', () => {
		const combatState = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 70 },
			seed: 99,
		});
		const first = TurnOrderScenarioBuilder.resolved(combatState);
		const second = TurnOrderScenarioBuilder.resolved(combatState);
		const before = combatState.toPrimitives();

		expect(first.actions.map(action => action.actorId)).toEqual(second.actions.map(action => action.actorId));
		expect(first.resolution.combat.toPrimitives()).toEqual(second.resolution.combat.toPrimitives());
		expect(first.resolution.events).toEqual(second.resolution.events);
		expect(combatState.toPrimitives()).toEqual(before);
	});

	it('advances the random state only for a tie and keeps it in the resolved combat', () => {
		const noTieCombat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 70 },
			seed: 42,
		});
		const tiedCombat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 70 },
			seed: 42,
		});
		const noTieResolver = new RecordingResolver();
		const tiedResolver = new RecordingResolver();
		const noTie = TurnOrderScenarioBuilder.turn(noTieResolver).resolve(
			noTieCombat,
			TurnOrderScenarioBuilder.declarations()
		);
		const tied = TurnOrderScenarioBuilder.turn(tiedResolver).resolve(
			tiedCombat,
			TurnOrderScenarioBuilder.declarations()
		);

		expect(noTie.isRight()).toBe(true);
		expect(tied.isRight()).toBe(true);

		if (noTie.isLeft() || tied.isLeft()) {
			return;
		}

		expect(noTieResolver.received[0]?.randomPocket.toPrimitives()).toEqual(noTieCombat.randomPocket.toPrimitives());
		expect(tiedResolver.received[0]?.randomPocket.toPrimitives()).not.toEqual(
			tiedCombat.randomPocket.toPrimitives()
		);
		expect(tied.getRight().resolution.combat.randomPocket.toPrimitives()).not.toEqual(
			tiedCombat.randomPocket.toPrimitives()
		);
	});

	it('records priority, Speed, and the random tie in the history', () => {
		const combatState = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 70 },
			seed: 99,
		});
		const turn = TurnOrderScenarioBuilder.resolved(combatState);
		const entries = DuelmonCombatHistory.start(combatState).recordTurn(turn).entries();
		const actionEntries = entries.filter(entry => entry.kind === 'action');
		const priorityCombat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 10 },
			playerMoves: [QUICK_JAB],
		});
		const priorityTurn = TurnOrderScenarioBuilder.resolved(priorityCombat, QUICK_JAB);
		const priorityEntry = DuelmonCombatHistory.start(priorityCombat).recordTurn(priorityTurn).entries()[1];

		expect(actionEntries.map(entry => entry.action?.order)).toEqual([0, 1]);
		expect(actionEntries.map(entry => entry.action?.priority)).toEqual([0, 0]);
		expect(actionEntries.map(entry => entry.action?.speed)).toEqual([70, 70]);
		expect(actionEntries.map(entry => entry.action?.tieBreak)).toEqual([true, true]);
		expect(actionEntries[0]?.text.startsWith(`${OPPONENT} acted first with ${OPPONENT_MOVE} on ${PLAYER}`)).toBe(
			true
		);
		expect(actionEntries[0]?.text).toContain('(Priority 0, Speed 70 = 70, random tie-break)');
		expect(priorityEntry?.text.startsWith(`${PLAYER} acted first with ${QUICK_JAB} on ${OPPONENT}`)).toBe(true);
		expect(priorityEntry?.text).toContain('(Priority +1, Speed 10 < 100)');
	});

	it('treats a Move without a positive or negative priority declaration as priority 0', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.combat({ opponent: { speed: 100 }, player: { speed: 70 } })
		);

		expect(turn.actions.map(action => action.priority)).toEqual([0, 0]);
	});

	it('applies the speed stage but not paralysis to the order', () => {
		const staged = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.combat({
				opponent: { attributes: { speedStage: -6 }, speed: 60 },
				player: { attributes: { speedStage: 6, status: 'paralysis' }, speed: 50 },
			})
		);

		expect(staged.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(staged.actions.map(action => action.speed)).toEqual([200, 15]);
	});
});
