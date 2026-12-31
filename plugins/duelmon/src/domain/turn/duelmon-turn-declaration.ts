import Either from '@hexadrop/either';
import type { Combat, Combatant } from '@pocket-forge/combat/domain';
import type { CombatResolutionError } from '@pocket-forge/combat-engine/domain';
import type { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';

import { DuelmonCombat } from '../combat/duelmon-combat';
import { DuelmonMoveAvailability } from '../combat/duelmon-move-availability';
import { DuelmonMove } from '../move/duelmon-move';
import type { DuelmonCombatInput, ResolvedDuelmonTarget } from '../support';
import { DuelmonFailure, DuelmonTarget } from '../support';

/**
 * One declared turn action, validated against the combat.
 *
 * The declaration is input, not state: it is never stored in `Combat` and has
 * no pending or confirmed variant. The value owns the resolved actor, Move,
 * target, and target write path, so the action does not repeat the validation.
 */
class DuelmonTurnDeclaration {
	/**
	 * Combatant declaring the action.
	 */
	readonly actor: Combatant;
	/**
	 * Move known by the actor's creature.
	 */
	readonly move: DuelmonMove;
	/**
	 * Stable identifier of the declared Move.
	 */
	readonly moveId: string;
	/**
	 * Resolved target and its write path.
	 */
	readonly resolvedTarget: ResolvedDuelmonTarget;
	/**
	 * Active opposing combatant receiving the action.
	 */
	readonly target: Combatant;

	private constructor(
		actor: Combatant,
		move: DuelmonMove,
		moveId: string,
		resolvedTarget: ResolvedDuelmonTarget,
		target: Combatant
	) {
		this.actor = actor;
		this.move = move;
		this.moveId = moveId;
		this.resolvedTarget = resolvedTarget;
		this.target = target;
	}

	/**
	 * Validates a parsed declaration against the combat state.
	 *
	 * The target must use the `combatant` scope. The actor must exist and be
	 * active in its group, the Move must exist in the catalog and belong to the
	 * actor's creature, the Move must still have uses left, and the target must
	 * be an active combatant. A Move that targets the user requires the actor
	 * itself as target; any other Move requires an active combatant of the only
	 * opposing group (Phase 1 is one versus one). A rejected declaration is
	 * returned before any action, randomness, or state change, so the caller
	 * keeps the original combat.
	 *
	 * @param catalog - Duelmon catalog.
	 * @param combat - Current combat snapshot.
	 * @param input - Parsed Duelmon input.
	 * @returns The validated declaration, or the first structured failure.
	 * @throws {InvalidArgumentError} When a group lacks a valid active combatant subset.
	 * @example
	 * ```ts
	 * const declaration = DuelmonTurnDeclaration.validate(catalog, combat, input);
	 * ```
	 */
	static validate(
		catalog: DuelmonCatalog,
		combat: Combat,
		input: DuelmonCombatInput
	): Either<CombatResolutionError[], DuelmonTurnDeclaration> {
		const resolvedTarget = input.target.resolve(combat, 'combatant');

		if (resolvedTarget.isLeft()) {
			return Either.left(resolvedTarget.getLeft());
		}

		const targetResolution = resolvedTarget.getRight();
		const target = targetResolution.combatant;

		if (!target) {
			return DuelmonFailure.fail(
				'invalid-target',
				'Target scope "combatant" requires a combatant id',
				'input.target.id'
			);
		}

		const actor = DuelmonTarget.findCombatant(combat, input.actorId);

		if (!actor) {
			return DuelmonFailure.fail('invalid-input', `Unknown combatant actor "${input.actorId}"`, 'input.actorId');
		}

		const combatView = DuelmonCombat.fromCombat(combat);
		const actorGroup = combatView.group(actor.groupId);

		if (!actorGroup?.activeCombatantIds.includes(actor.id)) {
			return DuelmonFailure.fail(
				'rejected',
				`Combatant "${actor.id}" is not active in its group`,
				'input.actorId'
			);
		}

		const catalogMove = catalog.findMove(input.moveId);

		if (!catalogMove) {
			return DuelmonFailure.fail(
				'invalid-input',
				`Unknown Move "${input.moveId}" in the Duelmon catalog`,
				'input.moveId'
			);
		}

		if (actor.creature.moves.every(creatureMove => creatureMove.id !== input.moveId)) {
			return DuelmonFailure.fail(
				'rejected',
				`Combatant "${actor.id}" does not know Move "${input.moveId}"`,
				'input.moveId'
			);
		}

		const unavailableReason = DuelmonMoveAvailability.unavailableReason(
			combatView.combatant(actor.id)?.optionalMovePp(),
			input.moveId
		);

		if (unavailableReason !== undefined) {
			return DuelmonFailure.fail('rejected', unavailableReason, 'input.moveId');
		}

		const targetGroup = combatView.group(target.groupId);

		if (!targetGroup?.activeCombatantIds.includes(target.id)) {
			return DuelmonFailure.fail(
				'invalid-target',
				`Target "${target.id}" is not an active combatant`,
				'input.target.id'
			);
		}

		const moveView = DuelmonMove.fromMove(catalogMove);

		if (moveView.target === 'self') {
			if (target.id !== actor.id) {
				return DuelmonFailure.fail(
					'invalid-target',
					`Target "${target.id}" is not the combatant using a self-targeting Move`,
					'input.target.id'
				);
			}
		} else {
			const opposingGroups = combatView.groups().filter(group => group.id !== actorGroup.id);

			if (opposingGroups.length !== 1 || target.groupId !== opposingGroups[0]?.id) {
				return DuelmonFailure.fail(
					'invalid-target',
					`Target "${target.id}" is not in the opposing group`,
					'input.target.id'
				);
			}
		}

		return Either.right(new DuelmonTurnDeclaration(actor, moveView, input.moveId, targetResolution, target));
	}
}

export { DuelmonTurnDeclaration };

export default DuelmonTurnDeclaration;
