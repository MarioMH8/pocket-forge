import Either from '@hexadrop/either';
import type { AttributeDefinition } from '@pocket-forge/attribute/domain';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type {
	CombatActionBinding,
	CombatActionContext,
	CombatActionDescriptor,
	CombatEvent,
	CombatResolutionError,
} from '@pocket-forge/combat-engine/domain';
import { CombatTransition } from '@pocket-forge/combat-engine/domain';
import type { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';
import type RandomPocket from '@pocket-forge/rng/domain';

import { DuelmonCombatant } from '../../combat/duelmon-combatant';
import { Gen1StageChange } from '../../combat/gen1-stage-change';
import { DuelmonCombatEvents } from '../../event';
import type { DuelmonCombatInput } from '../../support';
import { DuelmonCombatAttributes, DuelmonFailure, ResolvedDuelmonTarget } from '../../support';
import { DuelmonTurnDeclaration } from '../../turn/duelmon-turn-declaration';
import type DuelmonAction from '../duelmon-action';
import type { UseMoveMechanics } from './use-move.mechanics';
import { UseMoveResolution } from './use-move.resolution';

const HP_KEY = 'hp';

/**
 * Resolves the generation-agnostic `useMove` action.
 *
 * The action owns target resolution, immunity ordering, the mechanics draw,
 * events, and the target HP update. Generation-specific stats, accuracy,
 * damage, and damage randomness live behind {@link UseMoveMechanics};
 * move, species, type, and multiplier lookups live in
 * {@link UseMoveResolution}.
 */
class UseMoveAction implements DuelmonAction {
	/**
	 * Stable identifier of the move-resolution action.
	 */
	static readonly ID = 'useMove';

	readonly descriptor: CombatActionDescriptor;
	readonly id: string;
	private readonly attributeDefinitions: readonly AttributeDefinition[];
	private readonly catalog: DuelmonCatalog;
	private readonly mechanics: UseMoveMechanics;

	constructor(
		catalog: DuelmonCatalog,
		mechanics: UseMoveMechanics,
		attributeDefinitions: readonly AttributeDefinition[]
	) {
		this.catalog = catalog;
		this.mechanics = mechanics;
		this.attributeDefinitions = attributeDefinitions;
		this.id = UseMoveAction.ID;
		this.descriptor = {
			configDefinitions: [],
			id: this.id,
		};
	}

	/**
	 * Builds a successor combat with the spent Move PP and the advanced random state.
	 *
	 * @param primitives - Primitives to rehydrate.
	 * @param attackerId - Combatant paying for the Move.
	 * @param moveId - Move being used.
	 * @param randomPocket - Advanced random state, when the action drew from it.
	 * @returns The successor combat with one use spent.
	 */
	private static successor(
		primitives: CombatPrimitives,
		attackerId: string,
		moveId: string,
		randomPocket?: RandomPocket
	): Combat {
		return CombatEntity.fromPrimitives({
			...DuelmonCombatAttributes.consumeMovePp(primitives, attackerId, moveId),
			...(randomPocket !== undefined && { randomPocket: randomPocket.toPrimitives() }),
		});
	}

	/**
	 * Resolves a single-target Move into a successor Combat.
	 *
	 * Damaging Moves resolve accuracy, immunity, damage, and the target HP. A
	 * Status Move whose only effect is a stat-stage change resolves accuracy,
	 * spends PP, applies the declared stages to the user or the target, and
	 * returns without damage.
	 *
	 * Validation happens before any randomness is consumed. The input Combat is
	 * never mutated: the successor is hydrated from changed primitives.
	 *
	 * @param context - Immutable action context.
	 * @param input - Parsed Duelmon input.
	 * @param _binding - Action binding that selected this action.
	 * @param declaration - Declaration already validated at the plugin boundary.
	 * @returns The resulting transition, or every resolution failure.
	 */
	resolve(
		context: CombatActionContext,
		input: DuelmonCombatInput,
		_binding: CombatActionBinding,
		declaration?: DuelmonTurnDeclaration
	): Either<CombatResolutionError[], CombatTransition> {
		let turnDeclaration = declaration;

		if (!turnDeclaration) {
			const validated = DuelmonTurnDeclaration.validate(this.catalog, context.combat, input);

			if (validated.isLeft()) {
				return Either.left(validated.getLeft());
			}

			turnDeclaration = validated.getRight();
		}

		if (!turnDeclaration.move.isDamaging && !turnDeclaration.move.changesOnlyStages) {
			return DuelmonFailure.fail(
				'rejected',
				`Move "${turnDeclaration.moveId}" does not have a damaging category or a stat-stage effect`,
				'input.moveId'
			);
		}

		const resolution = UseMoveResolution.create(this.catalog, turnDeclaration);

		if (resolution.isLeft()) {
			return Either.left(resolution.getLeft());
		}

		const move = resolution.getRight();

		if (move.effectiveness === 0) {
			const consumed = UseMoveAction.successor(context.combat.toPrimitives(), move.attacker.id, move.moveId);

			return Either.right(CombatTransition.create(consumed, [this.moveUsed(move, 0, 0)]));
		}

		const hpDefinition = this.attributeDefinitions.find(entry => entry.key === HP_KEY);

		if (hpDefinition?.type !== 'number') {
			return DuelmonFailure.fail(
				'invalid-action',
				'The "useMove" action requires a numeric "hp" attribute definition',
				'attributeDefinitions'
			);
		}

		const outcome = this.mechanics.resolve(
			{
				attacker: move.attacker,
				attackerTypes: move.attackerTypes,
				move: move.move,
				target: move.target,
				typeMultipliers: move.typeMultipliers,
			},
			context.combat.randomPocket
		);

		if (outcome.isLeft()) {
			return Either.left(outcome.getLeft());
		}

		const result = outcome.getRight();

		if (!result.hit) {
			const missed = UseMoveAction.successor(
				context.combat.toPrimitives(),
				move.attacker.id,
				move.moveId,
				result.randomPocket
			);
			const event = DuelmonCombatEvents.moveMissed(
				{
					actionId: this.id,
					attackerId: move.attacker.id,
					moveId: move.moveId,
					targetId: move.target.id,
				},
				1
			);

			return Either.right(CombatTransition.create(missed, [event]));
		}

		/*
		 * A Status Move that only changes stages resolves without damage, so it
		 * spends PP and advances randomness but never reads or writes HP.
		 */
		if (move.move.category === 'Status') {
			const receiver = turnDeclaration.move.target === 'self' ? move.attacker : move.target;
			const receiverTarget = ResolvedDuelmonTarget.fromCombatant(receiver);
			const receiverView = DuelmonCombatant.fromCombatant(receiver);
			const changes = Gen1StageChange.apply(
				turnDeclaration.move.boosts ?? [],
				receiver.id,
				receiverView.statStages()
			);
			let primitives = context.combat.toPrimitives();

			for (const change of changes) {
				primitives = DuelmonCombatAttributes.update(
					primitives,
					receiverTarget,
					change.attributeKey,
					change.after
				);
			}

			const successor = UseMoveAction.successor(primitives, move.attacker.id, move.moveId, result.randomPocket);
			const events = [
				this.moveUsed(move, result.damage, move.effectiveness),
				...changes.map((change, index) =>
					DuelmonCombatEvents.attributeModified(
						{
							actionId: this.id,
							after: change.after,
							attributeKey: change.attributeKey,
							before: change.before,
							operation: 'set',
							scope: 'combatant',
							targetId: change.targetId,
						},
						index + 2
					)
				),
			];

			return Either.right(CombatTransition.create(successor, events));
		}

		const currentHp = DuelmonCombatant.fromCombatant(move.target).hp;
		const primitives = DuelmonCombatAttributes.update(
			context.combat.toPrimitives(),
			move.resolvedTarget,
			HP_KEY,
			DuelmonCombatAttributes.saturate(Math.max(0, currentHp - result.damage), hpDefinition)
		);

		const successor = UseMoveAction.successor(primitives, move.attacker.id, move.moveId, result.randomPocket);

		return Either.right(
			CombatTransition.create(successor, [this.moveUsed(move, result.damage, move.effectiveness)])
		);
	}

	/**
	 * Builds the `move-used` event of one resolved Move.
	 *
	 * The event always uses sequence one; the turn renumbers the events it
	 * merges, so the action only owns the payload.
	 *
	 * @param move - Resolved move inputs of the action.
	 * @param damage - Damage the action dealt.
	 * @param effectiveness - Type multiplier of the action.
	 * @returns The `move-used` event.
	 */
	private moveUsed(move: UseMoveResolution, damage: number, effectiveness: number): CombatEvent {
		return DuelmonCombatEvents.moveUsed(
			{
				actionId: this.id,
				attackerId: move.attacker.id,
				damage,
				effectiveness,
				moveId: move.moveId,
				targetId: move.target.id,
			},
			1
		);
	}
}

export { UseMoveAction };

export default UseMoveAction;
