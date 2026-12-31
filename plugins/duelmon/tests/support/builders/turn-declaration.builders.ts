import type { Combat, CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatResolutionErrorReason } from '@pocket-forge/combat-engine/domain';
import {
	DuelmonCombatInput,
	DuelmonTarget,
	DuelmonTurnDeclaration,
	DuelmonTurnDeclarations,
} from '@pocket-forge/duelmon/domain';

import EitherAssertions from '../assertions/either.assertions';
import CombatInputBuilder from './combat-input.builders';
import { CombatStartBuilder } from './combat-start.builders';
import DuelmonCombatBuilder from './duelmon-combat.builders';
import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';
import { CombatBuilder } from './turn.builders';

const PLUGIN = DuelmonCombatBuilder.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const RESERVE_PLAYER = 'player-reserve';
const RESERVE_OPPONENT = 'opponent-reserve';
const THIRD = 'third-emberling';
const ACTOR_ID = 'combatant-a';
const TARGET_ID = 'combatant-b';
const THIRD_ID = 'combatant-c';

type DeclarationResult = ReturnType<typeof PLUGIN.resolve>;

type ReceiveResult = ReturnType<typeof DuelmonTurnDeclarations.receive>;

/**
 * Scenario builder over the plugin declaration boundary.
 */
class TurnDeclarationBuilder {
	/**
	 * Builds the default phase 1 Move bindings.
	 *
	 * @param moveIds - Move identifiers to bind.
	 * @returns The hydrated binding set.
	 */
	static bindings(
		moveIds: readonly string[] = [PLAYER_MOVE, OPPONENT_MOVE]
	): ReturnType<typeof DuelmonCombatBuilder.useMoveBindings> {
		return DuelmonCombatBuilder.useMoveBindings(moveIds);
	}

	/**
	 * Adds an active combatant from a third group to the use-move combat.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithThirdGroup(): Combat {
		const primitives: CombatPrimitives = structuredClone(DuelmonCombatBuilder.useMoveCombat().toPrimitives());
		const [firstGroup] = primitives.groups;

		if (!firstGroup) {
			throw new Error('Missing first group');
		}

		const thirdGroup = {
			...structuredClone(firstGroup),
			attributes: { activeCombatantIds: [THIRD_ID] },
			combatants: firstGroup.combatants.map(combatant => ({
				...combatant,
				groupId: 'group-c',
				id: THIRD_ID,
			})),
			id: 'group-c',
		};

		return CombatEntity.fromPrimitives({ ...primitives, groups: [...primitives.groups, thirdGroup] });
	}

	/**
	 * Builds a declaration aimed at one combatant.
	 *
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Declared Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @returns The declaration.
	 */
	static declaration(actorId: string, moveId: string, targetId: string): ReturnType<typeof CombatInputBuilder.input> {
		return CombatInputBuilder.input(actorId, moveId, targetId);
	}

	/**
	 * Resolves one declaration through the plugin.
	 *
	 * @param combat - Combat snapshot.
	 * @param input - Declaration under test.
	 * @param actionBindings - Bindings used by the resolver.
	 * @returns The resolution result.
	 */
	static declare(
		combat: Combat,
		input: unknown,
		actionBindings: ReturnType<typeof DuelmonCombatBuilder.useMoveBindings> = this.bindings()
	): DeclarationResult {
		return PLUGIN.resolve({ actionBindings, combat, input });
	}

	/**
	 * Requires a rejection with exactly one matching error.
	 *
	 * @param result - Resolver result under test.
	 * @param expected - Reason and path the single error must have.
	 */
	static expectRejected(
		result: DeclarationResult,
		expected: { path: string; reason: CombatResolutionErrorReason }
	): void {
		EitherAssertions.expectRejected(result, expected);
	}

	/**
	 * Derives a resolver combat from the started combat with one reserve
	 * combatant per group.
	 *
	 * The start contract and `OneVersusOneCombatRule` both require exactly one
	 * combatant per group, so this snapshot is not a product-reachable 1v1 combat.
	 * It exists only to exercise the resolver's activity guard, which Phase 1
	 * cannot reach through a product-valid combat.
	 *
	 * @returns The combat snapshot.
	 */
	static resolverCombatWithReserves(): Combat {
		const primitives = this.startCombat().toPrimitives();
		const [playerGroup, opponentGroup] = primitives.groups;

		if (!playerGroup || !opponentGroup) {
			throw new Error('Started combat is missing a group');
		}

		const player = playerGroup.combatants[0];
		const opponent = opponentGroup.combatants[0];

		if (!player || !opponent) {
			throw new Error('Started combat is missing a combatant');
		}

		const playerReserve = structuredClone(player);
		const opponentReserve = structuredClone(opponent);

		playerGroup.combatants.push({
			...playerReserve,
			creature: { ...playerReserve.creature, id: `${RESERVE_PLAYER}-creature` },
			id: RESERVE_PLAYER,
		});
		opponentGroup.combatants.push({
			...opponentReserve,
			creature: { ...opponentReserve.creature, id: `${RESERVE_OPPONENT}-creature` },
			id: RESERVE_OPPONENT,
		});

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Starts the builder content and returns the started combat.
	 *
	 * @returns The started combat.
	 */
	static startCombat(): Combat {
		return CombatStartBuilder.started();
	}

	/**
	 * Validates one declaration against the dataset catalog.
	 *
	 * @param combat - Combat snapshot.
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Declared Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @returns The declaration validation result.
	 */
	static validate(
		combat: Combat,
		actorId = ACTOR_ID,
		moveId = 'ember-burst',
		targetId = TARGET_ID
	): ReturnType<typeof DuelmonTurnDeclaration.validate> {
		return DuelmonTurnDeclaration.validate(
			DuelmonCombatBuilder.catalog(),
			combat,
			DuelmonCombatInput.create(actorId, moveId, DuelmonTarget.create('combatant', targetId))
		);
	}
}

/**
 * Scenario builder over the turn declaration set boundary.
 */
class TurnDeclarationsBuilder {
	/**
	 * Returns a deep mutable copy of the start primitives.
	 *
	 * @returns The combat primitives.
	 */
	static basePrimitives(): CombatPrimitives {
		return structuredClone(DuelmonCombatStartBuilder.combat().toPrimitives());
	}

	/**
	 * Returns the start combat.
	 *
	 * @returns The combat snapshot.
	 */
	static combat(): Combat {
		return DuelmonCombatStartBuilder.combat();
	}

	/**
	 * Adds the given catalog Moves to one creature loadout.
	 *
	 * @param combatantId - Combatant that learns the Moves.
	 * @param moveIds - Catalog Move identifiers.
	 * @returns The combat snapshot.
	 */
	static combatWithKnownMoves(combatantId: string, moveIds: readonly string[]): Combat {
		return CombatBuilder.combatWithKnownMoves(combatantId, moveIds);
	}

	/**
	 * Removes every active combatant from the player group.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithNoActiveCombatants(): Combat {
		const primitives = this.basePrimitives();
		const playerGroup = primitives.groups[0];

		if (!playerGroup) {
			throw new Error('Start content is missing the player group');
		}

		primitives.groups[0] = {
			...playerGroup,
			attributes: { ...playerGroup.attributes, activeCombatantIds: [] },
		};

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Adds an inactive reserve combatant to the player group.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithReserve(): Combat {
		const primitives = this.basePrimitives();
		const playerGroup = primitives.groups[0];
		const player = playerGroup?.combatants[0];

		if (!playerGroup || !player) {
			throw new Error('Start content is missing the player combatant');
		}

		primitives.groups[0] = {
			...playerGroup,
			combatants: [...playerGroup.combatants, this.reserveCombatant('player', RESERVE_PLAYER, player)],
		};

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Reverses the group order of the start combat.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithReversedGroups(): Combat {
		const primitives = this.basePrimitives();

		primitives.groups.reverse();

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Keeps only the player group.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithSingleGroup(): Combat {
		const primitives = this.basePrimitives();
		const [playerGroup] = primitives.groups;

		if (!playerGroup) {
			throw new Error('Start content is missing the player group');
		}

		return CombatEntity.fromPrimitives({ ...primitives, groups: [playerGroup] });
	}

	/**
	 * Adds a third group with one active combatant.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithThirdGroup(): Combat {
		const primitives = this.basePrimitives();
		const playerGroup = primitives.groups[0];
		const player = playerGroup?.combatants[0];

		if (!playerGroup || !player) {
			throw new Error('Start content is missing the player combatant');
		}

		primitives.groups.push({
			...structuredClone(playerGroup),
			attributes: { activeCombatantIds: [THIRD] },
			combatants: [this.reserveCombatant('third', THIRD, player)],
			id: 'third',
		});

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Makes the player group have two active combatants.
	 *
	 * @returns The combat snapshot.
	 */
	static combatWithTwoActiveCombatants(): Combat {
		const primitives = this.basePrimitives();
		const playerGroup = primitives.groups[0];
		const player = playerGroup?.combatants[0];

		if (!playerGroup || !player) {
			throw new Error('Start content is missing the player combatant');
		}

		primitives.groups[0] = {
			...playerGroup,
			attributes: { ...playerGroup.attributes, activeCombatantIds: [PLAYER, RESERVE_PLAYER] },
			combatants: [...playerGroup.combatants, this.reserveCombatant('player', RESERVE_PLAYER, player)],
		};

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Builds a declaration aimed at one combatant.
	 *
	 * @param actorId - Acting combatant identifier.
	 * @param moveId - Declared Move identifier.
	 * @param targetId - Target combatant identifier.
	 * @returns The declaration.
	 */
	static declaration(actorId: string, moveId: string, targetId: string): unknown {
		return CombatInputBuilder.declaration(actorId, moveId, targetId);
	}

	/**
	 * Requires a rejection that reports at least one matching error.
	 *
	 * @param result - Turn declaration set result under test.
	 * @param expected - Reason and path the errors must contain.
	 */
	static expectRejected(
		result: ReceiveResult,
		expected: { path: string; reason: CombatResolutionErrorReason }
	): void {
		/*
		 * The turn boundary aggregates structural and per-declaration errors, so it
		 * needs at least one match instead of the single-error resolver contract.
		 */
		EitherAssertions.expectError(EitherAssertions.errorsOf(result), expected);
	}

	/**
	 * Receives the declarations through the turn boundary.
	 *
	 * @param combatSnapshot - Combat snapshot.
	 * @param declarations - Declaration list under test.
	 * @returns The receive result.
	 */
	static receive(combatSnapshot: Combat, declarations: unknown): ReceiveResult {
		return DuelmonTurnDeclarations.receive(DuelmonCombatStartBuilder.catalog(), combatSnapshot, declarations);
	}

	/**
	 * Clones a combatant as an inactive reserve of another group.
	 *
	 * @param groupId - Reserve group identifier.
	 * @param id - Reserve combatant identifier.
	 * @param source - Combatant to clone.
	 * @returns The reserve combatant primitives.
	 */
	static reserveCombatant(groupId: string, id: string, source: CombatantPrimitives): CombatantPrimitives {
		return {
			...structuredClone(source),
			creature: { ...structuredClone(source.creature), id: `${id}-creature` },
			groupId,
			id,
		};
	}

	/**
	 * Builds one valid declaration per group.
	 *
	 * @returns The declarations.
	 */
	static validDeclarations(): readonly unknown[] {
		return [this.declaration(PLAYER, PLAYER_MOVE, OPPONENT), this.declaration(OPPONENT, OPPONENT_MOVE, PLAYER)];
	}
}

export { TurnDeclarationBuilder, TurnDeclarationsBuilder };
