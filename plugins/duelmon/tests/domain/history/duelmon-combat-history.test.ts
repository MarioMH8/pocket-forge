import { CombatResolution } from '@pocket-forge/combat-engine/domain';
import {
	DuelmonCombatHistory,
	DuelmonCombatHistoryEntry,
	DuelmonCombatStart,
	DuelmonCombatTurnResult,
} from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { HistoryBuilder } from '../../support/builders/history.builders';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';

describe('DuelmonCombatHistory', () => {
	it('records the start as its first entry', () => {
		const entries = HistoryBuilder.history().entries();

		expect(entries).toHaveLength(1);
		expect(entries[0]?.kind).toBe('start');
	});

	it('exposes a frozen entry list', () => {
		expect(Object.isFrozen(HistoryBuilder.history().entries())).toBe(true);
	});

	it('serializes and hydrates the same entries', () => {
		const primitives = HistoryBuilder.history().toPrimitives();

		expect(DuelmonCombatHistory.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('keeps every persisted entry in order', () => {
		const primitives = HistoryBuilder.history().toPrimitives();
		const first = primitives.entries[0];

		if (!first) {
			throw new Error('Missing start entry');
		}

		const duplicated = { entries: [first, first] };
		const hydrated = DuelmonCombatHistory.fromPrimitives(duplicated);

		expect(hydrated.entries()).toHaveLength(2);
		expect(hydrated.toPrimitives()).toEqual(duplicated);
	});

	it('is deterministic for the same combat', () => {
		expect(HistoryBuilder.history().toPrimitives()).toEqual(HistoryBuilder.history().toPrimitives());
	});

	it('records the start from the same combat the start contract returns', () => {
		const combat = DuelmonCombatStart.fromContent(
			DuelmonCombatStartBuilder.request(),
			DuelmonCombatStartBuilder.catalog(),
			DuelmonCombatStartBuilder.DEFINITIONS
		).getRight();

		const entry = DuelmonCombatHistory.start(combat).entries()[0];

		expect(entry?.combat).toEqual(combat.toPrimitives());
		expect(entry?.text).toContain('player-emberling (emberling) [Fire] HP 99/99');
	});

	it('appends one action entry per resolved action in the turn order', () => {
		const result = HistoryBuilder.turnResult();
		const recorded = HistoryBuilder.history().recordTurn(result);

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
		).toEqual(['ember-burst', 'aqua-burst']);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.targetId)
		).toEqual([OPPONENT, PLAYER]);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.speed)
		).toEqual([70, 48]);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.action?.tieBreak)
		).toEqual([false, false]);
		expect(
			recorded
				.entries()
				.slice(1)
				.map(entry => entry.combat)
		).toEqual(result.actions.map(action => action.combat.toPrimitives()));
	});

	it('does not mutate the previous history', () => {
		const previous = HistoryBuilder.history();
		const before = previous.toPrimitives();
		const recorded = previous.recordTurn(HistoryBuilder.turnResult());

		expect(recorded).not.toBe(previous);
		expect(previous.entries()).toHaveLength(1);
		expect(previous.toPrimitives()).toEqual(before);
		expect(recorded.entries()).toHaveLength(3);
	});

	it('adds no entry for a turn without resolved actions', () => {
		const previous = HistoryBuilder.history();
		const empty = DuelmonCombatTurnResult.create(
			CombatResolution.create(HistoryBuilder.combatWithHp(99, 104), []),
			[]
		);

		expect(previous.recordTurn(empty).toPrimitives()).toEqual(previous.toPrimitives());
	});

	it('round-trips recorded action entries through primitives', () => {
		const primitives = HistoryBuilder.history().recordTurn(HistoryBuilder.turnResult()).toPrimitives();

		expect(primitives.entries.map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(DuelmonCombatHistory.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('is deterministic for the same start and turn', () => {
		expect(HistoryBuilder.history().recordTurn(HistoryBuilder.turnResult()).toPrimitives()).toEqual(
			HistoryBuilder.history().recordTurn(HistoryBuilder.turnResult()).toPrimitives()
		);
	});

	it('hydrates faint and result entries in record order', () => {
		const previous = HistoryBuilder.history();
		const start = previous.entries()[0];

		if (!start) {
			throw new Error('Missing start entry');
		}

		const faint = DuelmonCombatHistoryEntry.faint(HistoryBuilder.combatWithHp(99, 0), {
			combatantId: OPPONENT,
		});
		const victory = DuelmonCombatHistoryEntry.result(HistoryBuilder.combatWithHp(0, 84), {
			status: 'victory',
			winnerGroupId: PLAYER,
		});
		const primitives = { entries: [start.toPrimitives(), faint.toPrimitives(), victory.toPrimitives()] };
		const hydrated = DuelmonCombatHistory.fromPrimitives(primitives);

		expect(hydrated.entries().map(entry => entry.kind)).toEqual(['start', 'faint', 'result']);
		expect(hydrated.entries().map(entry => entry.faint?.combatantId)).toEqual([undefined, OPPONENT, undefined]);
		expect(hydrated.entries().map(entry => entry.result)).toEqual([
			undefined,
			undefined,
			{ status: 'victory', winnerGroupId: PLAYER },
		]);
		expect(DuelmonCombatHistory.fromPrimitives(hydrated.toPrimitives()).toPrimitives()).toEqual(primitives);
	});

	it('round-trips action entries with damage and effectiveness', () => {
		const action = DuelmonCombatHistoryEntry.action(HistoryBuilder.combatWithHp(99, 84), {
			actorId: PLAYER,
			damage: 20,
			effectiveness: 2,
			moveId: 'ember-burst',
			order: 0,
			priority: 0,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		const primitives = { entries: [action.toPrimitives()] };

		expect(DuelmonCombatHistory.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('appends a faint immediately after the action that knocks its target out', () => {
		const result = HistoryBuilder.knockoutTurn();
		const recorded = HistoryBuilder.history().recordTurn(result);

		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(recorded.entries()[2]?.faint).toEqual({ combatantId: OPPONENT });
		expect(recorded.entries()[2]?.combat).toEqual(result.actions[0]?.combat.toPrimitives());
		expect(recorded.entries()[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'player' });
	});

	it('appends a draw result without inventing a winner', () => {
		const result = HistoryBuilder.drawTurn();
		const recorded = HistoryBuilder.history().recordTurn(result);

		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'result']);
		expect(recorded.entries().at(-1)?.result).toEqual({ status: 'draw' });
		expect(recorded.entries().at(-1)?.result).not.toHaveProperty('winnerGroupId');
	});

	it('records a faint without a result while the combat continues', () => {
		const result = HistoryBuilder.knockoutWithoutOutcomeTurn();
		const recorded = HistoryBuilder.history().recordTurn(result);

		expect(result.resolution.outcome).toBeUndefined();
		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint']);
		expect(recorded.entries().at(-1)?.faint).toEqual({ combatantId: OPPONENT });
		expect(recorded.entries().at(-1)?.combat).toEqual(result.resolution.combat.toPrimitives());
	});

	it('adds no faint for a miss, an immune hit, or an action that leaves the target standing', () => {
		for (const result of [
			HistoryBuilder.missedTurn(),
			HistoryBuilder.immuneKnockoutTurn(),
			HistoryBuilder.damageWithoutFaintTurn(),
		]) {
			const recorded = HistoryBuilder.history().recordTurn(result);

			expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action']);
			expect(recorded.entries().some(entry => entry.kind === 'faint')).toBe(false);
		}
	});

	it('records and explains a missed action without damage or a faint', () => {
		const recorded = HistoryBuilder.history().recordTurn(HistoryBuilder.missedTurn());
		const action = recorded.entries()[1];

		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'action']);
		expect(action?.action).toMatchObject({ missed: true, moveId: 'gamble' });
		expect(action?.action?.damage).toBeUndefined();
		expect(action?.action?.effectiveness).toBeUndefined();
		expect(action?.text).toContain('It missed.');
		expect(action?.text).not.toContain('It dealt');
		expect(action?.text).not.toContain('no effect');
		expect(recorded.entries().some(entry => entry.kind === 'faint')).toBe(false);
	});

	it('does not duplicate a faint the history already contains', () => {
		const result = HistoryBuilder.knockoutTurn();
		const [start] = HistoryBuilder.history().entries();

		if (!start) {
			throw new Error('Missing start entry');
		}

		const previous = DuelmonCombatHistory.fromPrimitives({
			entries: [
				start.toPrimitives(),
				DuelmonCombatHistoryEntry.faint(HistoryBuilder.combatWithHp(99, 0), {
					combatantId: OPPONENT,
				}).toPrimitives(),
			],
		});
		const recorded = previous.recordTurn(result);
		const faints = recorded.entries().filter(entry => entry.kind === 'faint');

		expect(faints).toHaveLength(1);
		expect(faints[0]?.faint).toEqual({ combatantId: OPPONENT });
		expect(recorded.entries().map(entry => entry.kind)).toEqual(['start', 'faint', 'action', 'result']);
	});

	it('round-trips a complete history and keeps its final snapshot coherent', () => {
		const result = HistoryBuilder.knockoutTurn();
		const recorded = HistoryBuilder.history().recordTurn(result);
		const primitives = recorded.toPrimitives();
		const hydrated = DuelmonCombatHistory.fromPrimitives(primitives);

		expect(hydrated.toPrimitives()).toEqual(primitives);
		expect(hydrated.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(hydrated.entries().at(-1)?.combat).toEqual(result.resolution.combat.toPrimitives());
		expect(hydrated.entries().at(-1)?.combat).toEqual(recorded.entries().at(-1)?.combat);
	});

	it('renders a start-only history as its start entry text', () => {
		const history = HistoryBuilder.history();
		const [start] = history.entries();

		if (!start) {
			throw new Error('Missing start entry');
		}

		expect(history.lines()).toEqual(start.text.split('\n'));
		expect(history.toString()).toBe(start.text);
	});

	it('renders the complete history in chronological order', () => {
		const history = HistoryBuilder.history().recordTurn(HistoryBuilder.knockoutTurn());
		const text = history.toString();
		const fragments = [
			'Group "opponent" (active: opponent-aquafin)',
			'player-emberling acted first with ember-burst on opponent-aquafin',
			'It dealt 20 damage. It was super effective.',
			'opponent-aquafin fainted.',
			'Group "player" wins.',
		];
		const positions = fragments.map(fragment => text.indexOf(fragment));

		expect(positions.every(position => position >= 0)).toBe(true);
		expect(positions).toEqual(positions.toSorted((first, second) => first - second));
	});

	it('separates every entry with exactly one blank line and freezes the lines', () => {
		const history = HistoryBuilder.history().recordTurn(HistoryBuilder.knockoutTurn());
		const lines = history.lines();
		let cursor = 0;

		expect(Object.isFrozen(lines)).toBe(true);

		for (const [index, entry] of history.entries().entries()) {
			const expected = entry.text.split('\n');

			expect(lines.slice(cursor, cursor + expected.length)).toEqual(expected);
			cursor += expected.length;

			if (index === history.entries().length - 1) {
				continue;
			}

			expect(lines[cursor]).toBe('');
			expect(lines[cursor + 1]).not.toBe('');
			cursor += 1;
		}

		expect(cursor).toBe(lines.length);
	});

	it('joins the lines into a readable text', () => {
		const history = HistoryBuilder.history().recordTurn(HistoryBuilder.knockoutTurn());

		expect(history.toString()).toBe(history.lines().join('\n'));
	});

	it('does not expose internal formulas or attribute keys', () => {
		const text = HistoryBuilder.history().recordTurn(HistoryBuilder.knockoutTurn()).toString();

		for (const excluded of [
			'stat stage',
			'seed',
			'formula',
			'multiplier',
			'level',
			'movePp',
			'attackStage',
			'defenseStage',
			'specialStage',
			'speedStage',
			'accuracyStage',
			'evasionStage',
			'sleepTurns',
			'toxicCounter',
		]) {
			expect(text).not.toContain(excluded);
		}
	});

	it('is deterministic and keeps the history itself immutable', () => {
		const history = HistoryBuilder.history().recordTurn(HistoryBuilder.knockoutTurn());
		const before = history.toPrimitives();

		expect(history.lines()).toEqual(history.lines());
		expect(history.toString()).toBe(history.toString());
		expect(history.toPrimitives()).toEqual(before);
		expect(history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
	});
});
