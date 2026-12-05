import type { Combat } from '@pocket-forge/combat/domain';
import type { CombatOutcome } from '@pocket-forge/combat-engine/domain';

import { DuelmonCombat } from '../combat/duelmon-combat';
import type { DuelmonCombatTurnAction } from '../turn/duelmon-combat-turn-action';
import type { DuelmonCombatTurnResult } from '../turn/duelmon-combat-turn-result';
import type {
	DuelmonCombatHistoryActionPrimitives,
	DuelmonCombatHistoryEntryPrimitives,
	DuelmonCombatHistoryResultPrimitives,
} from './duelmon-combat-history-entry';
import { DuelmonCombatHistoryEntry } from './duelmon-combat-history-entry';

/**
 * Serializable form of the basic Duelmon combat history.
 */
interface DuelmonCombatHistoryPrimitives {
	/**
	 * Entries in the order they were recorded.
	 */
	readonly entries: readonly DuelmonCombatHistoryEntryPrimitives[];
}

/**
 * Ordered, serializable record of what happened in a Duelmon combat.
 *
 * The history keeps the canonical snapshot of each recorded moment; the
 * `Combat` remains the source of truth for the current state.
 */
class DuelmonCombatHistory {
	private readonly list: readonly DuelmonCombatHistoryEntry[];

	private constructor(entries: readonly DuelmonCombatHistoryEntry[]) {
		this.list = Object.freeze([...entries]);
	}

	/**
	 * Hydrates a history from persisted primitives.
	 *
	 * @param primitives - History primitives already validated at write time.
	 * @returns The hydrated history.
	 */
	static fromPrimitives(primitives: DuelmonCombatHistoryPrimitives): DuelmonCombatHistory {
		return new DuelmonCombatHistory(
			primitives.entries.map(entry => DuelmonCombatHistoryEntry.fromPrimitives(entry))
		);
	}

	/**
	 * Starts the history with the combat start entry.
	 *
	 * @param combat - Combat returned by the combat start.
	 * @returns The history with one start entry.
	 */
	static start(combat: Combat): DuelmonCombatHistory {
		return new DuelmonCombatHistory([DuelmonCombatHistoryEntry.start(combat)]);
	}

	/**
	 * Whether the action records a faint for its target.
	 *
	 * The faint is read from the real successor snapshot and the real damage of
	 * the action, never from a manually supplied flag. A miss has no damage, an
	 * immune hit deals zero damage, and an action that leaves the target above
	 * zero hit points cannot faint it. A combatant the history already recorded
	 * as fainted is never recorded twice.
	 *
	 * @param action - Action the turn actually resolved.
	 * @param fainted - Combatants already recorded as fainted, including this turn.
	 * @returns Whether a faint entry belongs immediately after the action.
	 */
	private static faints(action: DuelmonCombatTurnAction, fainted: ReadonlySet<string>): boolean {
		if (action.damage === undefined || action.damage <= 0 || fainted.has(action.targetId)) {
			return false;
		}

		return DuelmonCombat.fromCombat(action.combat)
			.groups()
			.flatMap(group => group.combatants())
			.some(combatant => combatant.id === action.targetId && combatant.isFainted);
	}

	/**
	 * Maps the engine outcome to the public result payload.
	 *
	 * @param outcome - Reached outcome of the resolution.
	 * @returns A victory with its winning group, or a draw with only its status.
	 */
	private static resultOf(outcome: CombatOutcome): DuelmonCombatHistoryResultPrimitives {
		return outcome.isVictory() ? { status: 'victory', winnerGroupId: outcome.winnerGroupId } : { status: 'draw' };
	}

	/**
	 * Entries in the order they were recorded.
	 *
	 * @returns The history entries.
	 */
	entries(): readonly DuelmonCombatHistoryEntry[] {
		return this.list;
	}

	/**
	 * Readable lines of the complete history.
	 *
	 * The projection reads only the recorded entries and their text; it never
	 * keeps or builds a separate manual log. Entries stay in chronological order
	 * and one blank line separates each entry from the next. The returned array is
	 * frozen and detached from the history.
	 *
	 * @returns The history lines.
	 */
	lines(): readonly string[] {
		const lines: string[] = [];

		for (const entry of this.list) {
			if (lines.length > 0) {
				lines.push('');
			}

			lines.push(...entry.text.split('\n'));
		}

		return Object.freeze(lines);
	}

	/**
	 * Appends the real events of one resolved turn.
	 *
	 * Entries follow strict chronological order: one action entry per action the
	 * turn actually resolved, a faint entry immediately after the action whose
	 * real damage leaves its target at zero hit points or below, and one final
	 * result entry when the resolution carries an outcome. Each action entry
	 * keeps its zero-based turn order and declared Move priority. A declaration
	 * the turn skipped or never reached has no action in the result, so it cannot
	 * add an entry. A combat that is still active has no outcome and therefore no
	 * result entry. The returned history is new; the receiver is never mutated.
	 *
	 * @param turn - Result of resolving one turn.
	 * @returns A new history with the real events appended.
	 */
	recordTurn(turn: DuelmonCombatTurnResult): DuelmonCombatHistory {
		const recorded: DuelmonCombatHistoryEntry[] = [];
		const fainted = new Set(this.list.flatMap(entry => (entry.faint ? [entry.faint.combatantId] : [])));

		for (const action of turn.actions) {
			const actionPrimitives: DuelmonCombatHistoryActionPrimitives = {
				actorId: action.actorId,
				...(action.damage !== undefined && { damage: action.damage }),
				...(action.effectiveness !== undefined && { effectiveness: action.effectiveness }),
				...(action.missed === true && { missed: true }),
				moveId: action.moveId,
				order: action.order,
				priority: action.priority,
				speed: action.speed,
				targetId: action.targetId,
				tieBreak: action.tieBreak,
			};

			recorded.push(DuelmonCombatHistoryEntry.action(action.combat, actionPrimitives));

			if (!DuelmonCombatHistory.faints(action, fainted)) {
				continue;
			}

			recorded.push(DuelmonCombatHistoryEntry.faint(action.combat, { combatantId: action.targetId }));
			fainted.add(action.targetId);
		}

		const { outcome } = turn.resolution;

		if (outcome) {
			recorded.push(
				DuelmonCombatHistoryEntry.result(turn.resolution.combat, DuelmonCombatHistory.resultOf(outcome))
			);
		}

		return new DuelmonCombatHistory([...this.list, ...recorded]);
	}

	/**
	 * Serializable form of the history.
	 *
	 * @returns The history primitives.
	 */
	toPrimitives(): DuelmonCombatHistoryPrimitives {
		return { entries: this.list.map(entry => entry.toPrimitives()) };
	}

	/**
	 * Readable text of the complete history.
	 *
	 * @returns The history lines joined by newlines.
	 */
	toString(): string {
		return this.lines().join('\n');
	}
}

export type { DuelmonCombatHistoryPrimitives };
export { DuelmonCombatHistory };

export default DuelmonCombatHistory;
