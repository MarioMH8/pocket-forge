import Either from '@hexadrop/either';
import type { Combat } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatEngine, CombatEngineFailure, CombatEvent, CombatOutcome } from '@pocket-forge/combat-engine/domain';
import {
	CombatEngineError as CombatEngineErrorEntity,
	CombatResolution as CombatResolutionEntity,
} from '@pocket-forge/combat-engine/domain';
import type { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';

import { DuelmonCombat } from '../combat/duelmon-combat';
import { Gen1StatStages } from '../combat/gen1-stat-stages';
import type { AttributeModifiedEvent, MoveMissedEvent, MoveUsedEvent } from '../event';
import { DUELMON_COMBAT_EVENT_TYPES } from '../event';
import type { DuelmonCombatTurnStageChange } from './duelmon-combat-turn-action';
import { DuelmonCombatTurnAction } from './duelmon-combat-turn-action';
import { DuelmonCombatTurnResult } from './duelmon-combat-turn-result';
import type { DuelmonTurnDeclaration } from './duelmon-turn-declaration';
import { DuelmonTurnDeclarations } from './duelmon-turn-declarations';
import { DuelmonTurnOrder } from './duelmon-turn-order';

/**
 * Input handed to the engine for one declared action.
 *
 * The service always passes primitives instead of the snapshot objects kept by
 * the declaration, so the plugin re-validates and resolves against the combat
 * state that is current when the action runs.
 */
interface DuelmonTurnActionInput {
	readonly actorId: string;
	readonly moveId: string;
	readonly target: {
		readonly id: string;
		readonly scope: 'combatant';
	};
}

/**
 * Phase 2 combat turn.
 *
 * The service receives the two declarations of a turn, orders them with
 * {@link DuelmonTurnOrder}, and resolves each declared action through the
 * injected Combat Engine, threading the successor Combat of one action into the
 * next one. It returns a {@link DuelmonCombatTurnResult} that carries a single
 * `CombatResolution` with the merged events renumbered in turn order and the
 * actions in the order they actually ran.
 *
 * The turn stops at the action that completes the combat: the engine outcome is
 * kept, and no further declaration is resolved, emits events, or consumes
 * randomness. A combat that is already completed rejects the turn before the
 * declarations are validated, so no action can be accepted after the end.
 *
 * The order reads the declared Move priority first and the effective Speed
 * (the battle Speed with its stage) second. Paralysis is not applied. A
 * declaration is input, not state; the service never stores a pending action
 * in `Combat`.
 */
class DuelmonCombatTurn {
	private readonly catalog: DuelmonCatalog;
	private readonly engine: CombatEngine;

	constructor(catalog: DuelmonCatalog, engine: CombatEngine) {
		this.catalog = catalog;
		this.engine = engine;
	}

	/**
	 * Plans the action input of one declaration.
	 *
	 * @param declaration - Validated declaration.
	 * @returns The primitive input consumed by the plugin.
	 */
	private static actionInput(declaration: DuelmonTurnDeclaration): DuelmonTurnActionInput {
		return {
			actorId: declaration.actor.id,
			moveId: declaration.moveId,
			target: { id: declaration.target.id, scope: 'combatant' },
		};
	}

	/**
	 * Narrows a Combat event to the `attribute-modified` event of a Duelmon action.
	 *
	 * @param event - Event produced by one action.
	 * @returns Whether the event is the `attribute-modified` event.
	 */
	private static isAttributeModifiedEvent(event: CombatEvent): event is AttributeModifiedEvent {
		return event.type === DUELMON_COMBAT_EVENT_TYPES.attributeModified;
	}

	/**
	 * Narrows a Combat event to the `move-missed` event of a Duelmon action.
	 *
	 * @param event - Event produced by one action.
	 * @returns Whether the event is the `move-missed` event.
	 */
	private static isMoveMissedEvent(event: CombatEvent): event is MoveMissedEvent {
		return event.type === DUELMON_COMBAT_EVENT_TYPES.moveMissed;
	}

	/**
	 * Narrows a Combat event to the `move-used` event of a Duelmon action.
	 *
	 * @param event - Event produced by one action.
	 * @returns Whether the event is the `move-used` event.
	 */
	private static isMoveUsedEvent(event: CombatEvent): event is MoveUsedEvent {
		return event.type === DUELMON_COMBAT_EVENT_TYPES.moveUsed;
	}

	/**
	 * Checks whether an actor can still act in the current combat state.
	 *
	 * The actor is looked up in the vigent snapshot instead of the declaration,
	 * which keeps the object captured at validation time out of the decision.
	 *
	 * @param combat - Current combat state.
	 * @param actorId - Acting combatant identifier.
	 * @returns Whether the actor exists and has positive hit points.
	 */
	private static isStanding(combat: Combat, actorId: string): boolean {
		for (const group of DuelmonCombat.fromCombat(combat).groups()) {
			const combatant = group.combatant(actorId);

			if (combatant) {
				return !combatant.isFainted;
			}
		}

		return false;
	}

	/**
	 * Reads the real miss event of one action.
	 *
	 * @param events - Events produced by one action.
	 * @returns The `move-missed` event, or `undefined` for a hit.
	 */
	private static moveMissed(events: readonly CombatEvent[]): MoveMissedEvent | undefined {
		return events.find(event => this.isMoveMissedEvent(event));
	}

	/**
	 * Reads the damage outcome of one action from its real `move-used` event.
	 *
	 * @param events - Events produced by one action.
	 * @returns The event payload damage and effectiveness, or none for a miss.
	 */
	private static moveUsed(events: readonly CombatEvent[]): MoveUsedEvent | undefined {
		return events.find(event => this.isMoveUsedEvent(event));
	}

	/**
	 * Renumbers the events of one action after the events already merged.
	 *
	 * @param events - Events produced by one action, starting at one.
	 * @param offset - Number of events already merged in turn order.
	 * @returns The events with a continuous sequence.
	 */
	private static renumber(events: readonly CombatEvent[], offset: number): readonly CombatEvent[] {
		return events.map((event, index) => ({ ...event, sequence: offset + index + 1 }));
	}

	/**
	 * Reads the stat-stage changes of one action from its real events.
	 *
	 * Only `attribute-modified` events whose attribute is a stage count, and the
	 * payload must carry the previous and next numeric stage and the receiver id.
	 * The result keeps the event order, which is the declaration order of the
	 * boosts the action applied.
	 *
	 * @param events - Events produced by one action.
	 * @returns The stage changes, one per real change.
	 */
	private static stageChanges(events: readonly CombatEvent[]): readonly DuelmonCombatTurnStageChange[] {
		const changes: DuelmonCombatTurnStageChange[] = [];

		for (const event of events) {
			if (
				!this.isAttributeModifiedEvent(event) ||
				!Gen1StatStages.isStageAttributeKey(event.payload.attributeKey)
			) {
				continue;
			}

			const { after, attributeKey, before, targetId } = event.payload;

			if (typeof after !== 'number' || typeof before !== 'number' || typeof targetId !== 'string') {
				continue;
			}

			changes.push({ after, attributeKey, before, targetId });
		}

		return Object.freeze(changes);
	}

	/**
	 * Resolves the two declarations of one Phase 2 turn.
	 *
	 * A non-active combat is rejected before the declarations are validated, so
	 * no action is accepted after the combat ended. Valid declarations are
	 * ordered by Move priority and Speed, then each action is resolved in
	 * sequence through the Combat Engine with the successor combat of the
	 * previous action. An actor that no longer has positive hit points is
	 * skipped.
	 *
	 * The turn stops at the action that completes the combat. The engine outcome
	 * and the completed successor are kept, the events of that action (including
	 * `combat-completed`) are merged, and the remaining declarations are never
	 * resolved: they emit no events and consume no PP or randomness. An outcome
	 * without a completed combat, or a completed combat without an outcome, is
	 * rejected as an engine invariant violation instead of returning an
	 * inconsistent resolution.
	 *
	 * A failed action returns the engine failures instead of a partial
	 * resolution. The caller keeps the original `Combat` and `RandomPocket`: the
	 * engine and the actions are pure, so no state is persisted on failure.
	 *
	 * The returned actions list the exact declarations the service resolved, in
	 * the real resolution order, each with the successor snapshot of its action,
	 * the actor Speed and Move priority read from the starting state, and whether
	 * a tie decided the order. It is the canonical input for the combat history:
	 * because an omitted declaration never reaches the engine, it cannot produce
	 * an action or a history entry.
	 *
	 * @param combat - Active combat snapshot that starts the turn.
	 * @param declarations - Unparsed declarations, one per combat group.
	 * @returns The single resolution with the resolved actions in order, or every
	 * failure.
	 * @example
	 * ```ts
	 * const turn = new DuelmonCombatTurn(catalog, engine);
	 * const result = turn.resolve(combat, [
	 * 	{ actorId: 'player-emberling', moveId: 'ember-burst', target: { id: 'opponent-aquafin', scope: 'combatant' } },
	 * 	{ actorId: 'opponent-aquafin', moveId: 'aqua-burst', target: { id: 'player-emberling', scope: 'combatant' } },
	 * ]);
	 * ```
	 */
	resolve(combat: Combat, declarations: unknown): Either<CombatEngineFailure[], DuelmonCombatTurnResult> {
		if (combat.status !== 'active') {
			return Either.left([
				new CombatEngineErrorEntity('combat-not-active', 'Only an active combat can resolve a turn', 'status'),
			]);
		}

		const received = DuelmonTurnDeclarations.receive(this.catalog, combat, declarations);

		if (received.isLeft()) {
			return Either.left(received.getLeft());
		}

		const order = DuelmonTurnOrder.fromDeclarations(combat, received.getRight().declarations());
		const ordered = order.ordered();

		/*
		 * The order may have advanced the combat random state for a tie. Thread
		 * that state into the first action so the resolved combat, and therefore
		 * the next turn, keeps it even when the first action is skipped.
		 */
		let current = CombatEntity.fromPrimitives({
			...combat.toPrimitives(),
			randomPocket: order.randomPocket.toPrimitives(),
		});
		let outcome: CombatOutcome | undefined;
		const actions: DuelmonCombatTurnAction[] = [];
		const events: CombatEvent[] = [];

		for (const orderedDeclaration of ordered) {
			const { declaration } = orderedDeclaration;

			if (!DuelmonCombatTurn.isStanding(current, declaration.actor.id)) {
				continue;
			}

			const resolution = this.engine.resolve(current, DuelmonCombatTurn.actionInput(declaration));

			if (resolution.isLeft()) {
				return Either.left(resolution.getLeft());
			}

			const resolved = resolution.getRight();
			const moveMissed = DuelmonCombatTurn.moveMissed(resolved.events);
			const moveUsed = DuelmonCombatTurn.moveUsed(resolved.events);

			current = resolved.combat;
			actions.push(
				DuelmonCombatTurnAction.create({
					actorId: declaration.actor.id,
					combat: resolved.combat,
					...(moveUsed?.payload.damage !== undefined && { damage: moveUsed.payload.damage }),
					...(moveUsed?.payload.effectiveness !== undefined && {
						effectiveness: moveUsed.payload.effectiveness,
					}),
					...(moveMissed !== undefined && { missed: true }),
					moveId: declaration.moveId,
					order: actions.length,
					priority: orderedDeclaration.priority,
					speed: orderedDeclaration.speed,
					stageChanges: DuelmonCombatTurn.stageChanges(resolved.events),
					targetId: declaration.target.id,
					tieBreak: orderedDeclaration.tieBreak,
				})
			);
			events.push(...DuelmonCombatTurn.renumber(resolved.events, events.length));

			if (resolved.outcome) {
				if (resolved.combat.status !== 'completed') {
					return Either.left([
						new CombatEngineErrorEntity(
							'invalid-outcome',
							'The engine returned an outcome without completing the combat',
							'resolution.combat.status'
						),
					]);
				}

				outcome = resolved.outcome;

				break;
			}

			if (resolved.combat.status !== 'active') {
				return Either.left([
					new CombatEngineErrorEntity(
						'invalid-outcome',
						'The engine completed the combat without an outcome',
						'resolution.outcome'
					),
				]);
			}
		}

		return Either.right(
			DuelmonCombatTurnResult.create(CombatResolutionEntity.create(current, events, outcome), actions)
		);
	}
}

export { DuelmonCombatTurn };

export default DuelmonCombatTurn;
