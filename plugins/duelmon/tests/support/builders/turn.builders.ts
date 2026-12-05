import type { AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat, CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatActionResolver, CombatEngine, CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatEngine as CombatEngineEntity, CombatSetup } from '@pocket-forge/combat-engine/domain';
import {
	COMPLETION_CONFIG_DEFINITIONS,
	COMPLETION_CONFIG_KEYS,
	ThresholdCombatCompletionRule,
} from '@pocket-forge/combat-engine/rules';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import {
	DuelmonCombat,
	DuelmonCombatHistory,
	DuelmonCombatTurn,
	DuelmonCombatTurnResult,
	DuelmonTurnDeclarations,
	DuelmonTurnOrder,
	Gen1BattleStats,
} from '@pocket-forge/duelmon/domain';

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
const QUICK_JAB = 'quick-jab';
const MISSABLE_MOVE = 'ember-spark';
const FULL_ACCURACY_MOVE = 'shade';
const MOVES = [PLAYER_MOVE, OPPONENT_MOVE, TACKLE] as const;
const TURN_ORDER_MOVES = [PLAYER_MOVE, OPPONENT_MOVE, QUICK_JAB, MISSABLE_MOVE, FULL_ACCURACY_MOVE, TACKLE] as const;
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
				combatants: group.combatants.map(combatant => {
					if (combatant.id !== combatantId) {
						return combatant;
					}

					const existing = combatant.creature.moves;
					const added = moves.filter(move => existing.every(existingMove => existingMove.id !== move.id));
					const nextMoves = [...existing, ...added];

					return {
						...combatant,
						attributes: {
							...combatant.attributes,
							movePp: DuelmonCombatBuilder.movePp(nextMoves.map(move => move.id)),
						},
						creature: { ...combatant.creature, moves: nextMoves },
					};
				}),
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

interface TurnOrderCombatantOptions {
	readonly attributes?: AttributeValues;
	readonly speed?: number;
}

interface TurnOrderCombatOptions {
	readonly opponent?: TurnOrderCombatantOptions;
	readonly opponentMoves?: readonly string[];
	readonly player?: TurnOrderCombatantOptions;
	readonly playerMoves?: readonly string[];
	readonly seed?: number;
}

interface AccuracyCombatOptions {
	readonly opponentAttributes?: AttributeValues;
	readonly playerAttributes?: AttributeValues;
	readonly playerMove: string;
	readonly seed: number;
}

/**
 * Scenario builder for the Phase 2 turn order and its product scenarios.
 *
 * It starts from the real content contract, can replace a loadout, and exposes
 * the ordered declarations and the composed turn without duplicating the scenario
 * setup in each test.
 */
class TurnOrderScenarioBuilder {
	private static readonly RULES: readonly CombatRule[] = [
		DuelmonCombatBuilder.compositionRule(),
		DuelmonCombatBuilder.hpCompletionRule(),
	];

	/**
	 * Builds the fast-player accuracy scenario.
	 *
	 * The player has Speed 100 and the opponent Speed 70, so the player's
	 * accuracy draw is the first draw of the turn. The player knows only the
	 * requested Move; the opponent keeps the default loadout.
	 *
	 * @param options - Seed, player Move, and optional stage attributes.
	 * @returns The combat snapshot.
	 */
	static accuracyCombat(options: AccuracyCombatOptions): Combat {
		return this.combat({
			opponent: {
				...(options.opponentAttributes !== undefined && { attributes: options.opponentAttributes }),
				speed: 70,
			},
			player: {
				...(options.playerAttributes !== undefined && { attributes: options.playerAttributes }),
				speed: 100,
			},
			playerMoves: [options.playerMove],
			seed: options.seed,
		});
	}

	/**
	 * Builds a one-versus-one combat with optional speeds, attributes, moves, and seed.
	 *
	 * @param options - Values that replace the started combat.
	 * @returns The combat snapshot.
	 */
	static combat(options: TurnOrderCombatOptions = {}): Combat {
		const primitives = CombatBuilder.combat({
			...(options.seed !== undefined && { seed: options.seed }),
		}).toPrimitives();
		const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!player || !opponent) {
			throw new Error('The turn combat requires two combatants');
		}

		if (options.player?.speed !== undefined) {
			player.attributes['speed'] = options.player.speed;
		}

		if (options.opponent?.speed !== undefined) {
			opponent.attributes['speed'] = options.opponent.speed;
		}

		Object.assign(player.attributes, options.player?.attributes ?? {});
		Object.assign(opponent.attributes, options.opponent?.attributes ?? {});

		const moves = new Map<string, CombatantPrimitives['creature']['moves']>();

		if (options.playerMoves) {
			moves.set(PLAYER, this.catalogMoves(options.playerMoves));
		}

		if (options.opponentMoves) {
			moves.set(OPPONENT, this.catalogMoves(options.opponentMoves));
		}

		return CombatEntity.fromPrimitives({
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					const creatureMoves = moves.get(combatant.id);

					return creatureMoves
						? {
								...combatant,
								attributes: {
									...combatant.attributes,
									movePp: DuelmonCombatBuilder.movePp(creatureMoves.map(move => move.id)),
								},
								creature: { ...combatant.creature, moves: [...creatureMoves] },
							}
						: combatant;
				}),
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
	 * Orders the declarations of a combat.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param opponentMove - Move declared by the opponent.
	 * @returns The turn order.
	 */
	static order(combat: Combat, playerMove = PLAYER_MOVE, opponentMove = OPPONENT_MOVE): DuelmonTurnOrder {
		const received = DuelmonTurnDeclarations.receive(CATALOG, combat, this.declarations(playerMove, opponentMove));

		if (received.isLeft()) {
			throw new Error(
				received
					.getLeft()
					.map(error => error.message)
					.join('; ')
			);
		}

		return DuelmonTurnOrder.fromDeclarations(combat, received.getRight().declarations());
	}

	/**
	 * Orders the declarations and lists the actor identifiers.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param opponentMove - Move declared by the opponent.
	 * @returns The actor identifiers in resolution order.
	 */
	static orderIds(combat: Combat, playerMove = PLAYER_MOVE, opponentMove = OPPONENT_MOVE): readonly string[] {
		return this.order(combat, playerMove, opponentMove)
			.ordered()
			.map(entry => entry.declaration.actor.id);
	}

	/**
	 * Resolves one turn over the Phase 2 move set.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param opponentMove - Move declared by the opponent.
	 * @param resolver - Action resolver; defaults to the real plugin.
	 * @returns The resolved turn.
	 */
	static resolve(
		combat: Combat,
		playerMove = PLAYER_MOVE,
		opponentMove = OPPONENT_MOVE,
		resolver: CombatActionResolver = PLUGIN
	): ReturnType<DuelmonCombatTurn['resolve']> {
		return this.turn(resolver).resolve(combat, this.declarations(playerMove, opponentMove));
	}

	/**
	 * Resolves one turn and unwraps the successful result.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param opponentMove - Move declared by the opponent.
	 * @param resolver - Action resolver; defaults to the real plugin.
	 * @returns The resolved turn.
	 * @throws {Error} When the turn fails.
	 */
	static resolved(
		combat: Combat,
		playerMove = PLAYER_MOVE,
		opponentMove = OPPONENT_MOVE,
		resolver: CombatActionResolver = PLUGIN
	): DuelmonCombatTurnResult {
		const result = this.resolve(combat, playerMove, opponentMove, resolver);

		if (result.isLeft()) {
			throw new Error(
				result
					.getLeft()
					.map(error => error.message)
					.join('; ')
			);
		}

		return result.getRight();
	}

	/**
	 * Builds the composed turn over the Phase 2 move set.
	 *
	 * @param resolver - Action resolver; defaults to the real plugin.
	 * @returns The turn service.
	 */
	static turn(resolver: CombatActionResolver = PLUGIN): DuelmonCombatTurn {
		return CombatBuilder.turn(this.RULES, resolver, TURN_ORDER_MOVES);
	}

	private static catalogMoves(ids: readonly string[]): CombatantPrimitives['creature']['moves'] {
		return ids.map(id => {
			const move = CATALOG.findMove(id);

			if (!move) {
				throw new Error(`Missing catalog move "${id}"`);
			}

			return move.toPrimitives();
		});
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

export {
	CombatBuilder,
	CombatTurnBuilder,
	TurnHistoryBuilder,
	TurnOrderProductBuilder,
	TurnOrderScenarioBuilder,
	TurnResolutionBuilder,
};
