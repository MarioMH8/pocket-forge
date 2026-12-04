import type { AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatActionResolver, CombatEngine, CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatEngine as CombatEngineEntity, CombatSetup } from '@pocket-forge/combat-engine/domain';
import {
	COMPLETION_CONFIG_DEFINITIONS,
	COMPLETION_CONFIG_KEYS,
	ThresholdCombatCompletionRule,
} from '@pocket-forge/combat-engine/rules';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import { DuelmonCombat, DuelmonCombatHistory, DuelmonCombatTurn, Gen1BattleStats } from '@pocket-forge/duelmon/domain';

import CombatInputBuilder from './combat-input.builders';
import DuelmonCombatBuilder from './duelmon-combat.builders';
import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';

const CATALOG = DuelmonCombatStartBuilder.catalog();
const PLUGIN = DuelmonCombatBuilder.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const TACKLE = 'tackle';
const MOVES = [PLAYER_MOVE, OPPONENT_MOVE, TACKLE] as const;
const RULES: readonly CombatRule[] = [DuelmonCombatBuilder.compositionRule()];
const DRAW_RULE: CombatRule = ThresholdCombatCompletionRule.create(
	{
		attributes: {
			[COMPLETION_CONFIG_KEYS.attributeKey]: 'hp',
			[COMPLETION_CONFIG_KEYS.comparison]: 'lte',
			[COMPLETION_CONFIG_KEYS.threshold]: 50,
			[COMPLETION_CONFIG_KEYS.winnerPolicy]: 'threshold-group',
		},
	},
	[...COMPLETION_CONFIG_DEFINITIONS],
	[...Gen1BattleStats.DEFINITIONS]
).getRight();

interface CombatOverrides {
	readonly opponentAttributes?: AttributeValues;
	readonly opponentFirst?: boolean;
	readonly opponentHp?: number;
	readonly opponentSpeed?: number;
	readonly playerAttributes?: AttributeValues;
	readonly playerFirst?: boolean;
	readonly playerHp?: number;
	readonly playerSpeed?: number;
	readonly seed?: number;
}

/**
 * Scenario builder shared by the turn, resolution and history product tests.
 */
class CombatBuilder {
	/**
	 * Builds the starting combat with HP, Speed, seed and order overrides.
	 *
	 * @param overrides - Values that replace the starting snapshot.
	 * @returns The combat snapshot.
	 */
	static combat(overrides: CombatOverrides = {}): Combat {
		const primitives: CombatPrimitives = {
			...DuelmonCombatStartBuilder.primitives(),
			...(overrides.seed !== undefined && { randomPocket: { seed: overrides.seed, state: overrides.seed } }),
		};
		const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!player || !opponent) {
			throw new Error('Started combat is missing a combatant');
		}

		if (overrides.playerSpeed !== undefined) {
			player.attributes['speed'] = overrides.playerSpeed;
		}

		if (overrides.opponentSpeed !== undefined) {
			opponent.attributes['speed'] = overrides.opponentSpeed;
		}

		if (overrides.playerHp !== undefined) {
			player.attributes['hp'] = overrides.playerHp;
		}

		if (overrides.opponentHp !== undefined) {
			opponent.attributes['hp'] = overrides.opponentHp;
		}

		Object.assign(player.attributes, overrides.playerAttributes ?? {});
		Object.assign(opponent.attributes, overrides.opponentAttributes ?? {});

		if (overrides.playerFirst === false || overrides.opponentFirst) {
			primitives.groups.reverse();
		}

		return CombatEntity.fromPrimitives(primitives);
	}

	/**
	 * Adds the given catalog Moves to one creature loadout.
	 *
	 * @param combatantId - Combatant that learns the Moves.
	 * @param moveIds - Catalog Move identifiers.
	 * @returns The combat snapshot.
	 */
	static combatWithKnownMoves(combatantId: string, moveIds: readonly string[]): Combat {
		const primitives: CombatPrimitives = DuelmonCombatStartBuilder.primitives();
		const moves = moveIds.map(moveId => {
			const move = CATALOG.findMove(moveId);

			if (!move) {
				throw new Error(`Start content is missing the move "${moveId}"`);
			}

			return move.toPrimitives();
		});

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant =>
					combatant.id === combatantId
						? {
								...combatant,
								creature: { ...combatant.creature, moves: [...combatant.creature.moves, ...moves] },
							}
						: combatant
				),
			})),
		});
	}

	/**
	 * Builds one declaration per side.
	 *
	 * @param playerMove - Move declared by the player.
	 * @param opponentMove - Move declared by the opponent.
	 * @returns The declarations.
	 */
	static declarations(
		playerMove = PLAYER_MOVE,
		opponentMove = OPPONENT_MOVE
	): ReturnType<typeof CombatInputBuilder.input>[] {
		return [
			CombatInputBuilder.input(PLAYER, playerMove, OPPONENT),
			CombatInputBuilder.input(OPPONENT, opponentMove, PLAYER),
		];
	}

	/**
	 * Builds a combat engine over the builder content.
	 *
	 * @param rules - Rules composed into the engine.
	 * @param resolver - Action resolver used by the engine.
	 * @param moveIds - Moves bound to the resolver.
	 * @returns The combat engine.
	 */
	static engine(
		rules: readonly CombatRule[] = RULES,
		resolver: CombatActionResolver = PLUGIN,
		moveIds: readonly string[] = MOVES
	): CombatEngine {
		const actionBindings = DuelmonCombatBuilder.useMoveBindings(moveIds);

		return new CombatEngineEntity(
			CombatSetup.create({
				actionBindings,
				actions: resolver,
				rules,
			})
		);
	}

	/**
	 * Builds a turn service over the builder content.
	 *
	 * @param rules - Rules composed into the engine.
	 * @param resolver - Action resolver used by the engine.
	 * @param moveIds - Moves bound to the resolver.
	 * @returns The turn service.
	 */
	static turn(
		rules: readonly CombatRule[] = RULES,
		resolver: CombatActionResolver = PLUGIN,
		moveIds: readonly string[] = MOVES
	): DuelmonCombatTurn {
		return new DuelmonCombatTurn(CATALOG, this.engine(rules, resolver, moveIds));
	}
}

/**
 * Product-specific helpers for the turn service domain tests.
 */
class CombatTurnBuilder {
	/**
	 * Finds one combatant in the semantic combat view.
	 *
	 * @param combatState - Combat snapshot.
	 * @param id - Combatant identifier.
	 * @returns The combatant view.
	 */
	static activeCombatant(combatState: Combat, id: string): DuelmonCombatant {
		const found = DuelmonCombat.fromCombat(combatState)
			.groups()
			.flatMap(group => group.combatants())
			.find(combatant => combatant.id === id);

		if (!found) {
			throw new Error(`Missing combatant "${id}"`);
		}

		return found;
	}

	/**
	 * Marks a combat as completed.
	 *
	 * @param state - Combat snapshot.
	 * @returns The completed snapshot.
	 */
	static completed(state: Combat): Combat {
		return CombatEntity.fromPrimitives({ ...state.toPrimitives(), status: 'completed' });
	}

	/**
	 * Builds an engine with an explicit resolver.
	 *
	 * @param resolver - Action resolver used by the engine.
	 * @param moveIds - Moves bound to the resolver.
	 * @param rules - Rules composed into the engine.
	 * @returns The combat engine.
	 */
	static engineWith(
		resolver: CombatActionResolver,
		moveIds: readonly string[] = [PLAYER_MOVE, OPPONENT_MOVE],
		rules: readonly CombatRule[] = []
	): CombatEngine {
		return CombatBuilder.engine(rules, resolver, moveIds);
	}

	/**
	 * Builds a turn service with an explicit resolver.
	 *
	 * @param resolver - Action resolver used by the engine.
	 * @param moveIds - Moves bound to the resolver.
	 * @param rules - Rules composed into the engine.
	 * @returns The turn service.
	 */
	static turnWith(
		resolver: CombatActionResolver,
		moveIds: readonly string[] = [PLAYER_MOVE, OPPONENT_MOVE],
		rules: readonly CombatRule[] = []
	): DuelmonCombatTurn {
		return CombatBuilder.turn(rules, resolver, moveIds);
	}

	/**
	 * Replaces the Move PP entries of the given combatants.
	 *
	 * @param state - Combat snapshot.
	 * @param entries - PP entries per combatant identifier.
	 * @returns The combat snapshot.
	 */
	static withMovePp(state: Combat, entries: Readonly<Record<string, readonly AttributeRecord[]>>): Combat {
		const primitives = state.toPrimitives();

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					const movePp = entries[combatant.id];

					if (!movePp) {
						return combatant;
					}

					return {
						...combatant,
						attributes: { ...combatant.attributes, movePp: [...movePp] },
					};
				}),
			})),
		});
	}
}

/**
 * Product-specific rules for the turn resolution tests.
 */
class TurnResolutionBuilder {
	/**
	 * Builds the draw completion rule.
	 *
	 * @returns The composed rules.
	 */
	static drawRules(): readonly CombatRule[] {
		return [DuelmonCombatBuilder.compositionRule(), DRAW_RULE];
	}

	/**
	 * Builds the knockout completion rules.
	 *
	 * @returns The composed rules.
	 */
	static knockoutRules(): readonly CombatRule[] {
		return [DuelmonCombatBuilder.compositionRule(), DuelmonCombatBuilder.hpCompletionRule()];
	}
}

/**
 * Product-specific helpers for the turn order product tests.
 */
class TurnOrderProductBuilder {
	/**
	 * Builds the knockout completion rules.
	 *
	 * @returns The composed rules.
	 */
	static knockoutRules(): readonly CombatRule[] {
		return [DuelmonCombatBuilder.compositionRule(), DuelmonCombatBuilder.hpCompletionRule()];
	}

	/**
	 * Records a resolved turn over the given starting combat.
	 *
	 * @param combatState - Starting combat.
	 * @param result - Resolved turn result.
	 * @returns The recorded history.
	 */
	static recorded(combatState: Combat, result: ReturnType<DuelmonCombatTurn['resolve']>): DuelmonCombatHistory {
		if (result.isLeft()) {
			throw new Error('Expected a resolved turn');
		}

		return DuelmonCombatHistory.start(combatState).recordTurn(result.getRight());
	}
}

/**
 * Product-specific rules for the turn history product tests.
 */
class TurnHistoryBuilder {
	/**
	 * Builds the draw completion rule.
	 *
	 * @returns The composed rules.
	 */
	static drawRules(): readonly CombatRule[] {
		return [DuelmonCombatBuilder.compositionRule(), DRAW_RULE];
	}

	/**
	 * Builds the knockout completion rules.
	 *
	 * @returns The composed rules.
	 */
	static knockoutRules(): readonly CombatRule[] {
		return [DuelmonCombatBuilder.compositionRule(), DuelmonCombatBuilder.hpCompletionRule()];
	}
}

export { CombatBuilder, CombatTurnBuilder, TurnHistoryBuilder, TurnOrderProductBuilder, TurnResolutionBuilder };
