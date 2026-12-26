import InvalidArgumentError from '@hexadrop/error/invalid-argument';
import type { Combat } from '@pocket-forge/combat/domain';
import type RandomPocket from '@pocket-forge/rng/domain';

import { DuelmonCombat } from '../combat/duelmon-combat';
import type { DuelmonCombatant } from '../combat/duelmon-combatant';
import { Gen1StatStages } from '../combat/gen1-stat-stages';
import type { DuelmonTurnDeclaration } from './duelmon-turn-declaration';

/**
 * One declaration with the information that ordered it.
 */
interface DuelmonOrderedDeclaration {
	/**
	 * Validated declaration that owns the pending action.
	 */
	readonly declaration: DuelmonTurnDeclaration;
	/**
	 * Move priority read from the declared Move.
	 */
	readonly priority: number;
	/**
	 * Actor Speed read from the combat that starts the turn.
	 */
	readonly speed: number;
	/**
	 * Whether an equal priority and Speed tie decided this position.
	 */
	readonly tieBreak: boolean;
}

/**
 * Declaration paired with the values that select and sort its group.
 */
type DuelmonTurnOrderEntry = Pick<DuelmonOrderedDeclaration, 'declaration' | 'priority' | 'speed'>;

/**
 * Declarations that share one priority and Speed value.
 */
interface DuelmonTurnOrderGroup {
	readonly entries: DuelmonTurnOrderEntry[];
	readonly priority: number;
	readonly speed: number;
}

/**
 * Phase 2 turn order.
 *
 * The order is total and reproducible for the same starting combat and
 * declarations: the higher Move priority goes first, equal priority compares
 * the effective battle Speed, and equal priority and Speed are broken by the
 * combat random state. A Move without a declared priority is treated as
 * priority `0`.
 *
 * The order is built once from the combat that starts the turn and the
 * validated declarations. It never reads a loose priority value: priority
 * always comes from the Move of the declaration.
 *
 * The Speed stage participates through the effective Speed read from the state
 * used to order the turn. Paralysis does not participate yet.
 */
class DuelmonTurnOrder {
	private readonly entries: readonly DuelmonOrderedDeclaration[];
	private readonly nextRandomPocket: RandomPocket;

	private constructor(entries: readonly DuelmonOrderedDeclaration[], nextRandomPocket: RandomPocket) {
		this.entries = Object.freeze([...entries]);
		this.nextRandomPocket = nextRandomPocket;
	}

	/**
	 * Random state after ordering the turn.
	 *
	 * A turn without an equal priority and Speed tie leaves the state unchanged.
	 *
	 * @returns The random state that the turn must thread into its actions.
	 */
	get randomPocket(): RandomPocket {
		return this.nextRandomPocket;
	}

	/**
	 * Builds the order from a combat and its validated declarations.
	 *
	 * Declarations that share priority and Speed form a tie group. The group is
	 * shuffled with the combat `RandomPocket`, so only an exact tie consumes
	 * randomness. A turn without a tie keeps the random state unchanged.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param declarations - Validated declarations, one per group.
	 * @returns The ordered declarations and the random state after ordering.
	 * @throws {InvalidArgumentError} When a declaration actor does not belong to
	 * the combat.
	 */
	static fromDeclarations(combat: Combat, declarations: readonly DuelmonTurnDeclaration[]): DuelmonTurnOrder {
		const groups = new Map<string, DuelmonTurnOrderGroup>();

		for (const declaration of declarations) {
			const priority = declaration.move.priority;
			const speed = this.speedOf(combat, declaration.actor.id);
			const key = `${String(priority)}:${String(speed)}`;
			const group = groups.get(key);
			const entry: DuelmonTurnOrderEntry = {
				declaration,
				priority,
				speed,
			};

			if (group) {
				group.entries.push(entry);
			} else {
				groups.set(key, { entries: [entry], priority, speed });
			}
		}

		const sortedGroups = groups
			.values()
			.toArray()
			.toSorted((left, right) => right.priority - left.priority || right.speed - left.speed);
		const ordered: DuelmonOrderedDeclaration[] = [];
		let randomPocket = combat.randomPocket;

		for (const group of sortedGroups) {
			const isTieBreak = group.entries.length > 1;
			const [tiedGroup, nextRandomPocket] = isTieBreak
				? randomPocket.shuffle(group.entries)
				: ([group.entries, randomPocket] as const);

			randomPocket = nextRandomPocket;

			for (const entry of tiedGroup) {
				ordered.push({
					declaration: entry.declaration,
					priority: entry.priority,
					speed: entry.speed,
					tieBreak: isTieBreak,
				});
			}
		}

		return new DuelmonTurnOrder(ordered, randomPocket);
	}

	/**
	 * Finds one combatant in the combat.
	 *
	 * @param combat - Combat that defines the current battle state.
	 * @param actorId - Combatant identifier.
	 * @returns The combatant view, or `undefined` when it is not in the combat.
	 */
	private static findCombatant(combat: Combat, actorId: string): DuelmonCombatant | undefined {
		for (const group of DuelmonCombat.fromCombat(combat).groups()) {
			const combatant = group.combatant(actorId);

			if (combatant) {
				return combatant;
			}
		}

		return undefined;
	}

	/**
	 * Reads the effective Speed of one combatant from a combat snapshot.
	 *
	 * The battle Speed is multiplied by the Speed stage before it is compared,
	 * so a stage change made in an earlier turn changes this turn's order.
	 *
	 * @param combat - Combat that defines the current battle state.
	 * @param actorId - Combatant identifier.
	 * @returns The effective actor Speed.
	 * @throws {InvalidArgumentError} When the combatant is not part of the combat.
	 */
	private static speedOf(combat: Combat, actorId: string): number {
		const combatant = this.findCombatant(combat, actorId);

		if (combatant) {
			return Gen1StatStages.stat(combatant.speed, combatant.statStages().speed);
		}

		throw new InvalidArgumentError(
			`Combatant "${actorId}" does not belong to the combat of this turn`,
			'DuelmonTurnOrder'
		);
	}

	/**
	 * Ordered declarations, first to last.
	 *
	 * @returns A frozen copy of the ordered declarations.
	 */
	ordered(): readonly DuelmonOrderedDeclaration[] {
		return this.entries;
	}
}

export type { DuelmonOrderedDeclaration };
export { DuelmonTurnOrder };

export default DuelmonTurnOrder;
