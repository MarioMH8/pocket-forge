import InvalidArgumentError from '@hexadrop/error/invalid-argument';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';

import { DuelmonCombat } from '../combat/duelmon-combat';
import { Gen1StatStages } from '../combat/gen1-stat-stages';
import { DuelmonCombatReport } from '../report/duelmon-combat-report';

/**
 * Event recorded by a Duelmon Combat History Entry.
 *
 * `start` records the initial combat, `action` records one action the turn
 * actually resolved, `faint` records a combatant that fainted, and `result`
 * records the final outcome of the combat.
 */
type DuelmonCombatHistoryEntryKind = 'action' | 'faint' | 'result' | 'start';

/**
 * One stat-stage change recorded with an action.
 */
interface DuelmonCombatHistoryStageChange {
	/**
	 * Stage after the change.
	 */
	readonly after: number;
	/**
	 * Battle attribute key that carries the stage.
	 */
	readonly attributeKey: string;
	/**
	 * Stage before the change.
	 */
	readonly before: number;
	/**
	 * Combatant whose stage changed.
	 */
	readonly targetId: string;
}

/**
 * Actor, Move, target, and order information of a recorded action.
 */
interface DuelmonCombatHistoryActionPrimitives {
	/**
	 * Acting combatant identifier.
	 */
	readonly actorId: string;
	/**
	 * Damage dealt by the action.
	 *
	 * Present together with {@link effectiveness} only when the action dealt
	 * damage; a miss leaves both absent.
	 */
	readonly damage?: number;
	/**
	 * Type effectiveness multiplier of the action.
	 *
	 * Present together with {@link damage} only when the action dealt damage; a
	 * miss leaves both absent.
	 */
	readonly effectiveness?: number;
	/**
	 * Whether the action missed its accuracy check.
	 *
	 * Present only when the action missed; a hit leaves it absent.
	 */
	readonly missed?: true;
	/**
	 * Resolved Move identifier.
	 */
	readonly moveId: string;
	/**
	 * Zero-based position of the action in the resolved turn.
	 */
	readonly order: number;
	/**
	 * Move priority read from the declared Move.
	 */
	readonly priority: number;
	/**
	 * Actor Speed read from the state used to order the turn.
	 */
	readonly speed: number;
	/**
	 * Stat-stage changes the action applied, in event order.
	 *
	 * Absent when the action changed no stage.
	 */
	readonly stages?: readonly DuelmonCombatHistoryStageChange[];
	/**
	 * Target combatant identifier.
	 */
	readonly targetId: string;
	/**
	 * Whether a random tie-break decided the action position.
	 */
	readonly tieBreak: boolean;
}

/**
 * Combatant that fainted during the recorded combat.
 */
interface DuelmonCombatHistoryFaintPrimitives {
	/**
	 * Identifier of the combatant that fainted.
	 */
	readonly combatantId: string;
}

/**
 * Final outcome of the recorded combat.
 *
 * A draw carries only its status; a victory also carries the identifier of the
 * winning Combatant Group.
 */
type DuelmonCombatHistoryResultPrimitives =
	{ readonly status: 'draw' } | { readonly status: 'victory'; readonly winnerGroupId: string };

/**
 * Serializable form of a Duelmon Combat History Entry.
 *
 * The payload field of each kind is present exactly when `kind` matches it:
 * `action` if and only if `kind === 'action'`, `faint` if and only if
 * `kind === 'faint'`, and `result` if and only if `kind === 'result'`. A start
 * entry keeps all of them absent, so existing primitives stay compatible.
 */
interface DuelmonCombatHistoryEntryPrimitives {
	/**
	 * Actor, Move, and target of the recorded action, for `action` entries.
	 */
	readonly action?: DuelmonCombatHistoryActionPrimitives;
	/**
	 * Canonical `Combat.toPrimitives()` snapshot of the recorded moment.
	 */
	readonly combat: CombatPrimitives;
	/**
	 * Combatant that fainted, for `faint` entries.
	 */
	readonly faint?: DuelmonCombatHistoryFaintPrimitives;
	/**
	 * Event the entry records.
	 */
	readonly kind: DuelmonCombatHistoryEntryKind;
	/**
	 * Final outcome of the recorded combat, for `result` entries.
	 */
	readonly result?: DuelmonCombatHistoryResultPrimitives;
	/**
	 * Readable text of the recorded moment.
	 */
	readonly text: string;
}

/**
 * One immutable item of the basic combat history.
 *
 * The entry keeps the canonical `Combat.toPrimitives()` snapshot and the
 * readable report text, both built from the same `Combat` used by battle
 * resolution. It never keeps a manual copy of the state. An action entry also
 * keeps the actor, Move, target, and order information of the action it
 * records, a faint entry keeps the fainted combatant, and a result entry keeps
 * the final outcome.
 */
class DuelmonCombatHistoryEntry {
	/**
	 * Event the entry records.
	 */
	readonly kind: DuelmonCombatHistoryEntryKind;
	/**
	 * Readable text of the recorded moment.
	 */
	readonly text: string;
	private readonly actionIdentity: DuelmonCombatHistoryActionPrimitives | undefined;
	private readonly faintIdentity: DuelmonCombatHistoryFaintPrimitives | undefined;
	private readonly resultIdentity: DuelmonCombatHistoryResultPrimitives | undefined;
	private readonly snapshot: CombatPrimitives;

	private constructor(primitives: DuelmonCombatHistoryEntryPrimitives) {
		DuelmonCombatHistoryEntry.assertInvariants(primitives);
		this.kind = primitives.kind;
		this.text = primitives.text;
		this.actionIdentity = primitives.action ? structuredClone(primitives.action) : undefined;
		this.faintIdentity = primitives.faint ? structuredClone(primitives.faint) : undefined;
		this.resultIdentity = primitives.result ? structuredClone(primitives.result) : undefined;
		this.snapshot = structuredClone(primitives.combat);
	}

	/**
	 * Actor, Move, and target of the recorded action.
	 *
	 * @returns A detached copy of the action identifiers, or `undefined` for a
	 * start entry.
	 */
	get action(): DuelmonCombatHistoryActionPrimitives | undefined {
		return this.actionIdentity ? structuredClone(this.actionIdentity) : undefined;
	}

	/**
	 * Canonical combat snapshot of the recorded moment.
	 *
	 * @returns A detached copy of the `Combat.toPrimitives()` snapshot.
	 */
	get combat(): CombatPrimitives {
		return structuredClone(this.snapshot);
	}

	/**
	 * Combatant that fainted in the recorded moment.
	 *
	 * @returns A detached copy of the faint payload, or `undefined` for another
	 * entry kind.
	 */
	get faint(): DuelmonCombatHistoryFaintPrimitives | undefined {
		return this.faintIdentity ? structuredClone(this.faintIdentity) : undefined;
	}

	/**
	 * Final outcome of the recorded combat.
	 *
	 * @returns A detached copy of the result payload, or `undefined` for another
	 * entry kind.
	 */
	get result(): DuelmonCombatHistoryResultPrimitives | undefined {
		return this.resultIdentity ? structuredClone(this.resultIdentity) : undefined;
	}

	/**
	 * Records one action the turn actually resolved.
	 *
	 * @param combat - Successor combat snapshot produced by the action.
	 * @param action - Actor, Move, target, and order information of the action.
	 * @returns The action entry.
	 */
	static action(combat: Combat, action: DuelmonCombatHistoryActionPrimitives): DuelmonCombatHistoryEntry {
		const outcome = this.actionOutcomeLine(action);
		const pp = this.actionPpLine(combat, action);

		return new DuelmonCombatHistoryEntry({
			action,
			combat: combat.toPrimitives(),
			kind: 'action',
			text: [
				this.actionLine(combat, action),
				...(outcome ? [outcome] : []),
				...this.actionStageLines(action),
				...(pp ? [pp] : []),
				'',
				DuelmonCombatReport.fromCombat(combat).toString(),
			].join('\n'),
		});
	}

	/**
	 * Records a combatant that fainted.
	 *
	 * @param combat - Combat snapshot at the moment of the faint.
	 * @param faint - Identifier of the combatant that fainted.
	 * @returns The faint entry.
	 */
	static faint(combat: Combat, faint: DuelmonCombatHistoryFaintPrimitives): DuelmonCombatHistoryEntry {
		return new DuelmonCombatHistoryEntry({
			combat: combat.toPrimitives(),
			faint,
			kind: 'faint',
			text: [`${faint.combatantId} fainted.`, '', DuelmonCombatReport.fromCombat(combat).toString()].join('\n'),
		});
	}

	/**
	 * Hydrates an entry from persisted primitives.
	 *
	 * @param primitives - Entry primitives already validated at write time.
	 * @returns The hydrated entry.
	 * @throws {InvalidArgumentError} When the payload of an entry kind is missing,
	 * unexpected, or the action damage/effectiveness pair is incomplete.
	 */
	static fromPrimitives(primitives: DuelmonCombatHistoryEntryPrimitives): DuelmonCombatHistoryEntry {
		return new DuelmonCombatHistoryEntry(primitives);
	}

	/**
	 * Records the final outcome of a combat.
	 *
	 * @param combat - Completed combat snapshot that reached the outcome.
	 * @param result - Final outcome, with the winning group for a victory.
	 * @returns The result entry.
	 */
	static result(combat: Combat, result: DuelmonCombatHistoryResultPrimitives): DuelmonCombatHistoryEntry {
		return new DuelmonCombatHistoryEntry({
			combat: combat.toPrimitives(),
			kind: 'result',
			result,
			text: [this.resultLine(result), '', DuelmonCombatReport.fromCombat(combat).toString()].join('\n'),
		});
	}

	/**
	 * Records the start of a combat.
	 *
	 * @param combat - Combat returned by the combat start.
	 * @returns The start entry.
	 */
	static start(combat: Combat): DuelmonCombatHistoryEntry {
		return new DuelmonCombatHistoryEntry({
			combat: combat.toPrimitives(),
			kind: 'start',
			text: DuelmonCombatReport.fromCombat(combat).toString(),
		});
	}

	/**
	 * Builds the readable explanation of why the action ran in its position.
	 *
	 * The line uses the recorded order, priority, and Speed. It names the other
	 * Speed from the same successor snapshot so the reader can compare the
	 * combatants, and it marks a random tie-break explicitly. The successor
	 * snapshot keeps the same Speed values the turn used to order the action,
	 * because Phase 2 actions do not modify Speed.
	 *
	 * @param combat - Successor combat snapshot of the action.
	 * @param action - Recorded action with its order information.
	 * @returns The action line that precedes the report.
	 */
	private static actionLine(combat: Combat, action: DuelmonCombatHistoryActionPrimitives): string {
		const combatants = DuelmonCombat.fromCombat(combat).combatants();
		const other =
			combatants.find(combatant => combatant.id === action.targetId) ??
			combatants.find(combatant => combatant.id !== action.actorId);
		const otherSpeed = other === undefined ? undefined : Gen1StatStages.stat(other.speed, other.statStages().speed);
		const order = action.order === 0 ? 'first' : 'second';
		const priority = action.priority > 0 ? `+${String(action.priority)}` : String(action.priority);
		const speed = `Speed ${String(action.speed)}${
			otherSpeed === undefined
				? ''
				: action.speed === otherSpeed
					? ` = ${String(otherSpeed)}`
					: ` ${action.speed > otherSpeed ? '>' : '<'} ${String(otherSpeed)}`
		}`;
		const tie = action.tieBreak ? ', random tie-break' : '';

		return `${action.actorId} acted ${order} with ${action.moveId} on ${action.targetId} (Priority ${priority}, ${speed}${tie})`;
	}

	/**
	 * Builds the readable explanation of the damage and effectiveness.
	 *
	 * The line uses only the recorded action values: a miss reports that the
	 * Move failed, damage is the real result of the resolution, and effectiveness
	 * is its type multiplier. A miss leaves both damage and effectiveness absent,
	 * so it never shows damage, effectiveness, or immunity.
	 *
	 * @param action - Recorded action with its optional miss, damage, and
	 * effectiveness.
	 * @returns The outcome line, or `undefined` when the action dealt no damage.
	 */
	private static actionOutcomeLine(action: DuelmonCombatHistoryActionPrimitives): string | undefined {
		if (action.missed === true) {
			return 'It missed.';
		}

		if (action.damage === undefined || action.effectiveness === undefined) {
			return undefined;
		}

		if (action.effectiveness === 0) {
			return 'It had no effect.';
		}

		/*
		 * A Status Move resolves with zero damage and a neutral multiplier, so it
		 * has no damage line to print.
		 */
		if (action.damage <= 0) {
			return undefined;
		}

		if (action.effectiveness > 1) {
			return `It dealt ${String(action.damage)} damage. It was super effective.`;
		}

		if (action.effectiveness > 0 && action.effectiveness < 1) {
			return `It dealt ${String(action.damage)} damage. It was not very effective.`;
		}

		return `It dealt ${String(action.damage)} damage.`;
	}

	/**
	 * Builds the readable remaining uses of the Move the action resolved.
	 *
	 * The value is read from the recorded successor snapshot, the same state the
	 * embedded report renders. A snapshot without Move PP keeps the entry text
	 * unchanged, so synthetic histories stay valid.
	 *
	 * @param combat - Successor combat snapshot of the action.
	 * @param action - Recorded action with its actor and Move.
	 * @returns The remaining-uses line, or `undefined` when the snapshot has no PP.
	 */
	private static actionPpLine(combat: Combat, action: DuelmonCombatHistoryActionPrimitives): string | undefined {
		const actor = DuelmonCombat.fromCombat(combat).combatant(action.actorId);
		const pp = actor?.optionalMovePp()?.entry(action.moveId);

		return pp ? `${action.moveId} has ${String(pp.current)}/${String(pp.max)} uses left.` : undefined;
	}

	/**
	 * Builds one readable line per recorded stat-stage change.
	 *
	 * The line names the stat, the direction, the applied amount, and the stage
	 * before and after, which are the same values the successor state holds.
	 *
	 * @param action - Recorded action with its optional stage changes.
	 * @returns The stage lines, in event order.
	 */
	private static actionStageLines(action: DuelmonCombatHistoryActionPrimitives): readonly string[] {
		return (action.stages ?? []).map(stage => {
			const stat = Gen1StatStages.statOfAttributeKey(stage.attributeKey) ?? stage.attributeKey;
			const direction = stage.after > stage.before ? 'rose' : 'fell';
			const amount = Math.abs(stage.after - stage.before);

			return `${stage.targetId}'s ${stat} ${direction} by ${String(amount)} (stage ${String(stage.before)} → ${String(stage.after)}).`;
		});
	}

	/**
	 * Enforces the payload of each entry kind.
	 *
	 * The action, faint, and result payloads are present exactly when the entry
	 * kind matches them, and a start entry keeps all of them absent. Damage and
	 * effectiveness are present together only when the action dealt damage. A
	 * missed action carries neither, so the miss and damage payloads cannot
	 * contradict each other.
	 *
	 * @param primitives - Entry primitives to check.
	 * @throws {InvalidArgumentError} When a payload does not match the entry kind,
	 * the action damage/effectiveness pair is incomplete, or a missed action
	 * carries damage or effectiveness.
	 */
	private static assertInvariants(primitives: DuelmonCombatHistoryEntryPrimitives): void {
		if ((primitives.kind === 'action') !== (primitives.action !== undefined)) {
			throw new InvalidArgumentError(
				'Action identifiers are required exactly when the entry kind is "action"',
				'DuelmonCombatHistoryEntry'
			);
		}

		if ((primitives.kind === 'faint') !== (primitives.faint !== undefined)) {
			throw new InvalidArgumentError(
				'Faint identifiers are required exactly when the entry kind is "faint"',
				'DuelmonCombatHistoryEntry'
			);
		}

		if ((primitives.kind === 'result') !== (primitives.result !== undefined)) {
			throw new InvalidArgumentError(
				'Result identifiers are required exactly when the entry kind is "result"',
				'DuelmonCombatHistoryEntry'
			);
		}

		if (
			primitives.action !== undefined &&
			(primitives.action.damage === undefined) !== (primitives.action.effectiveness === undefined)
		) {
			throw new InvalidArgumentError(
				'Action damage and effectiveness are present together only when the action dealt damage',
				'DuelmonCombatHistoryEntry'
			);
		}

		if (
			primitives.action?.missed === true &&
			(primitives.action.damage !== undefined || primitives.action.effectiveness !== undefined)
		) {
			throw new InvalidArgumentError(
				'A missed action cannot carry damage or effectiveness',
				'DuelmonCombatHistoryEntry'
			);
		}

		const seen = new Set<string>();
		const stages = primitives.action?.stages ?? [];

		for (const stage of stages) {
			if (
				!Gen1StatStages.isStageAttributeKey(stage.attributeKey) ||
				stage.targetId.length === 0 ||
				!Number.isSafeInteger(stage.before) ||
				!Number.isSafeInteger(stage.after) ||
				stage.before === stage.after
			) {
				throw new InvalidArgumentError(
					'A recorded stage change requires a stage attribute, a target, and two different integer stages',
					'DuelmonCombatHistoryEntry'
				);
			}

			const key = `${stage.targetId}:${stage.attributeKey}`;

			if (seen.has(key)) {
				throw new InvalidArgumentError(
					'A recorded action cannot repeat a stage change for the same combatant',
					'DuelmonCombatHistoryEntry'
				);
			}

			seen.add(key);
		}
	}

	/**
	 * Builds the readable line of the final outcome.
	 *
	 * @param result - Final outcome of the combat.
	 * @returns The result line that precedes the report.
	 */
	private static resultLine(result: DuelmonCombatHistoryResultPrimitives): string {
		return result.status === 'victory' ? `Group "${result.winnerGroupId}" wins.` : 'The combat ended in a draw.';
	}

	/**
	 * Serializable form of the entry.
	 *
	 * @returns The entry primitives.
	 */
	toPrimitives(): DuelmonCombatHistoryEntryPrimitives {
		const action = this.action;
		const faint = this.faint;
		const result = this.result;

		return {
			...(action && { action }),
			combat: this.combat,
			...(faint && { faint }),
			kind: this.kind,
			...(result && { result }),
			text: this.text,
		};
	}
}

export type {
	DuelmonCombatHistoryActionPrimitives,
	DuelmonCombatHistoryEntryKind,
	DuelmonCombatHistoryEntryPrimitives,
	DuelmonCombatHistoryFaintPrimitives,
	DuelmonCombatHistoryResultPrimitives,
	DuelmonCombatHistoryStageChange,
};
export { DuelmonCombatHistoryEntry };

export default DuelmonCombatHistoryEntry;
