import type { Combat } from '@pocket-forge/combat/domain';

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
 * leaves both absent.
 *
 * The turn result exposes these actions in the order they ran, so callers never
 * have to infer the order from the merged events.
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
		this.targetId = data.targetId;
		this.tieBreak = data.tieBreak;

		if (data.damage !== undefined) {
			this.damage = data.damage;
		}

		if (data.effectiveness !== undefined) {
			this.effectiveness = data.effectiveness;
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

export type { DuelmonCombatTurnActionData };
export { DuelmonCombatTurnAction };

export default DuelmonCombatTurnAction;
