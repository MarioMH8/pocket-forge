import type { Combat } from '@pocket-forge/combat/domain';

/**
 * Whether the fixed combat order decided an equal-Speed tie.
 */
type DuelmonTieBreak = boolean;

/**
 * One action the turn actually resolved.
 *
 * The action carries the declared actor, Move, and target identifiers together
 * with the successor `Combat` snapshot produced while resolving it. It also
 * carries the order information a reader needs to explain why the action ran
 * when it did: the actor Speed read from the state used to order the turn, and
 * whether the fixed combat order decided an equal-Speed tie. When the action
 * dealt damage, it keeps the damage and effectiveness read from its real
 * `move-used` event; a miss leaves both absent.
 *
 * The turn result exposes these actions in the order they ran, so callers never
 * have to infer the order from the merged events.
 */
class DuelmonCombatTurnAction {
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
	readonly damage: number | undefined;
	/**
	 * Type effectiveness multiplier of the action, read from its `move-used`
	 * event.
	 *
	 * Present together with {@link damage} only when the action dealt damage; a
	 * miss leaves both absent.
	 */
	readonly effectiveness: number | undefined;
	/**
	 * Resolved Move identifier.
	 */
	readonly moveId: string;
	/**
	 * Actor Speed read from the state used to order the turn.
	 */
	readonly speed: number;
	/**
	 * Target combatant identifier.
	 */
	readonly targetId: string;
	/**
	 * Whether the fixed combat order decided an equal-Speed tie.
	 */

	readonly tieBreak: boolean;

	private constructor(
		actorId: string,
		moveId: string,
		targetId: string,
		combat: Combat,
		speed: number,
		// eslint-disable-next-line unicorn/consistent-boolean-name -- the public contract names this value `tieBreak`
		tieBreakFlag: DuelmonTieBreak,
		damage: number | undefined,
		effectiveness: number | undefined
	) {
		this.actorId = actorId;
		this.combat = combat;
		this.damage = damage;
		this.effectiveness = effectiveness;
		this.moveId = moveId;
		this.speed = speed;
		this.targetId = targetId;
		this.tieBreak = tieBreakFlag;
		Object.freeze(this);
	}

	/**
	 * Creates an immutable resolved action.
	 *
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Resolved Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @param combat - Successor snapshot produced by the action.
	 * @param speed - Actor Speed read from the state used to order the turn.
	 * @param tieBreak - Whether the fixed combat order decided an equal-Speed tie.
	 * @param damage - Damage dealt by the action, read from its `move-used` event.
	 * @param effectiveness - Type effectiveness multiplier read from the same
	 * `move-used` event.
	 * @returns The resolved action.
	 */
	static create(
		actorId: string,
		moveId: string,
		targetId: string,
		combat: Combat,
		speed: number,
		// eslint-disable-next-line unicorn/consistent-boolean-name -- the public contract names this value `tieBreak`
		tieBreak: DuelmonTieBreak,
		damage?: number,
		effectiveness?: number
	): DuelmonCombatTurnAction {
		return new DuelmonCombatTurnAction(actorId, moveId, targetId, combat, speed, tieBreak, damage, effectiveness);
	}
}

export { DuelmonCombatTurnAction };

export default DuelmonCombatTurnAction;
