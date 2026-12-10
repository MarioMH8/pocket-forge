import type { Combat } from '@pocket-forge/combat/domain';

/**
 * One stat-stage change read from the action's `attribute-modified` events.
 */
interface DuelmonCombatTurnStageChange {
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
 * Data required to create one resolved action.
 */
interface DuelmonCombatTurnActionData {
	/**
	 * Acting combatant identifier.
	 */
	readonly actorId: string;
	/**
	 * Successor snapshot produced by the action.
	 */
	readonly combat: Combat;
	/**
	 * Damage dealt by the action, read from its `move-used` event.
	 *
	 * Present together with {@link effectiveness} only when the action dealt
	 * damage; a miss leaves both absent.
	 */
	readonly damage?: number;
	/**
	 * Type effectiveness multiplier of the action, read from its `move-used`
	 * event.
	 *
	 * Present together with {@link damage} only when the action dealt damage; a
	 * miss leaves both absent.
	 */
	readonly effectiveness?: number;
	/**
	 * Whether the action missed its accuracy check, read from its `move-missed`
	 * event.
	 *
	 * Present only when the action missed; a hit or an immune action leaves it
	 * absent.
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
	 * Stat-stage change applied by the action, read from its
	 * `attribute-modified` events.
	 *
	 * Omitted when the action changed no stage.
	 */
	readonly stageChanges?: readonly DuelmonCombatTurnStageChange[];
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
 * One action the turn actually resolved.
 *
 * The action carries the declared actor, Move, and target identifiers together
 * with the successor `Combat` snapshot produced while resolving it. It also
 * carries the order information a reader needs to explain why the action ran
 * when it did: its zero-based position in the turn, the declared Move priority,
 * the actor Speed read from the state used to order the turn, and whether a
 * random tie-break decided the position. When the action dealt damage, it keeps
 * the damage and effectiveness read from its real `move-used` event; a miss
 * leaves both absent and sets `missed` from its real `move-missed` event. It
 * keeps one stage change per real `attribute-modified` event whose attribute is
 * a stat stage, in event order.
 *
 * The turn result exposes these actions in the order they ran, so callers never
 * have to infer the order or the miss from the merged events.
 */
class DuelmonCombatTurnAction implements DuelmonCombatTurnActionData {
	/**
	 * Acting combatant identifier.
	 */
	readonly actorId: string;
	/**
	 * Successor snapshot produced by the action.
	 */
	readonly combat: Combat;
	/**
	 * Damage dealt by the action, read from its `move-used` event.
	 *
	 * Present together with {@link effectiveness} only when the action dealt
	 * damage; a miss leaves both absent.
	 */
	readonly damage?: number;
	/**
	 * Type effectiveness multiplier of the action, read from its `move-used`
	 * event.
	 *
	 * Present together with {@link damage} only when the action dealt damage; a
	 * miss leaves both absent.
	 */
	readonly effectiveness?: number;
	/**
	 * Whether the action missed its accuracy check, read from its `move-missed`
	 * event.
	 *
	 * Present only when the action missed; a hit or an immune action leaves it
	 * absent.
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
	 * Stat-stage change applied by the action, read from its
	 * `attribute-modified` events.
	 *
	 * Empty when the action changed no stage, so a damaging Move keeps an empty
	 * list instead of an absent one.
	 */
	readonly stageChanges: readonly DuelmonCombatTurnStageChange[];
	/**
	 * Target combatant identifier.
	 */
	readonly targetId: string;
	/**
	 * Whether a random tie-break decided the action position.
	 */
	readonly tieBreak: boolean;

	private constructor(data: DuelmonCombatTurnActionData) {
		this.actorId = data.actorId;
		this.combat = data.combat;
		this.moveId = data.moveId;
		this.order = data.order;
		this.priority = data.priority;
		this.speed = data.speed;
		this.stageChanges = Object.freeze([...(data.stageChanges ?? [])]);
		this.targetId = data.targetId;
		this.tieBreak = data.tieBreak;

		if (data.damage !== undefined) {
			this.damage = data.damage;
		}

		if (data.effectiveness !== undefined) {
			this.effectiveness = data.effectiveness;
		}

		if (data.missed !== undefined) {
			this.missed = data.missed;
		}

		Object.freeze(this);
	}

	/**
	 * Creates an immutable resolved action.
	 *
	 * @param data - Actor, Move, target, successor snapshot, order, and outcome.
	 * @returns The resolved action.
	 */
	static create(data: DuelmonCombatTurnActionData): DuelmonCombatTurnAction {
		return new DuelmonCombatTurnAction(data);
	}
}

export type { DuelmonCombatTurnActionData, DuelmonCombatTurnStageChange };
export { DuelmonCombatTurnAction };

export default DuelmonCombatTurnAction;
