import Either from '@hexadrop/either';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type {
	CombatActionContext,
	CombatActionResolver,
	CombatEngineFailure,
	CombatResolution,
	CombatResolutionError,
	CombatTransition,
} from '@pocket-forge/combat-engine/domain';
import {
	CombatEngine as CombatEngineEntity,
	CombatOutcome,
	CombatResolution as CombatResolutionEntity,
	CombatSetup,
	CombatTransition as CombatTransitionEntity,
} from '@pocket-forge/combat-engine/domain';
import { DuelmonCombatInput, DuelmonFailure } from '@pocket-forge/duelmon/domain';

import DuelmonCombatBuilder from '../builders/duelmon-combat.builders';
import CombatAccessors from '../helpers/combat.accessors';

const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

interface StubCall {
	readonly actorId: string;
	readonly combat: Combat;
	readonly moveId: string;
	readonly targetId: string;
}

interface StubMoveUsed {
	readonly damage: number;
	readonly effectiveness: number;
}

interface StubOptions {
	readonly damage?: Readonly<Record<string, number>>;
	readonly missedMoveIds?: readonly string[];
	readonly moveUsed?: Readonly<Record<string, StubMoveUsed>>;
	readonly rejectedMoveIds?: readonly string[];
}

/**
 * Resolver stub that records every call and applies a fixed HP reduction.
 *
 * It isolates the turn service from the real Move mechanics: the service owns
 * ordering, event merging, and state threading, while the stub makes the calls
 * and their combat snapshots observable. It also decreases the `movePp` of the
 * acting Move when the snapshot carries that battle attribute, so a test can
 * prove that an omitted declaration never pays its cost.
 */
class StubResolver implements CombatActionResolver {
	readonly actions = DuelmonCombatBuilder.plugin().actions;
	readonly calls: StubCall[] = [];
	private readonly damage: Readonly<Record<string, number>>;
	private readonly missedMoveIds: ReadonlySet<string>;
	private readonly moveUsed: Readonly<Record<string, StubMoveUsed>>;
	private readonly rejectedMoveIds: ReadonlySet<string>;

	constructor(options: StubOptions = {}) {
		this.damage = options.damage ?? {};
		this.missedMoveIds = new Set(options.missedMoveIds);
		this.moveUsed = options.moveUsed ?? {};
		this.rejectedMoveIds = new Set(options.rejectedMoveIds);
	}

	resolve(context: CombatActionContext): Either<CombatResolutionError[], CombatTransition> {
		const parsed = DuelmonCombatInput.parse(context.input);

		if (parsed.isLeft()) {
			return Either.left(parsed.getLeft());
		}

		const input = parsed.getRight();
		const targetId = input.target.id;

		if (!targetId) {
			return DuelmonFailure.fail('invalid-target', 'Missing target id', 'input.target.id');
		}

		this.calls.push({
			actorId: input.actorId,
			combat: context.combat,
			moveId: input.moveId,
			targetId,
		});

		if (this.rejectedMoveIds.has(input.moveId)) {
			return DuelmonFailure.fail('rejected', `Stub rejected Move "${input.moveId}"`, 'input.moveId');
		}

		if (this.missedMoveIds.has(input.moveId)) {
			return Either.right(
				CombatTransitionEntity.create(context.combat, [
					{
						payload: {
							actionId: 'useMove',
							attackerId: input.actorId,
							moveId: input.moveId,
							targetId,
						},
						sequence: 1,
						type: 'move-missed',
					},
				])
			);
		}

		const damage = this.damage[input.moveId] ?? 0;
		const moveUsed = this.moveUsed[input.moveId] ?? { damage, effectiveness: 1 };
		const base = context.combat.toPrimitives();
		const primitives: CombatPrimitives = {
			...base,
			groups: base.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					const withMovePp =
						combatant.id === input.actorId
							? {
									...combatant,
									attributes: CombatAccessors.consumeMovePp(combatant.attributes, input.moveId),
								}
							: combatant;

					if (withMovePp.id !== targetId) {
						return withMovePp;
					}

					return {
						...withMovePp,
						attributes: {
							...withMovePp.attributes,
							hp: Math.max(0, Number(withMovePp.attributes['hp']) - damage),
						},
					};
				}),
			})),
		};

		const successor = CombatEntity.fromPrimitives(primitives);

		return Either.right(
			CombatTransitionEntity.create(successor, [
				{
					payload: {
						actionId: 'useMove',
						attackerId: input.actorId,
						damage: moveUsed.damage,
						effectiveness: moveUsed.effectiveness,
						moveId: input.moveId,
						targetId,
					},
					sequence: 1,
					type: 'move-used',
				},
				{
					payload: {
						actionId: 'useMove',
						attributeKey: 'hp',
						operation: 'set',
						scope: 'combatant',
						targetId,
					},
					sequence: 2,
					type: 'attribute-modified',
				},
			])
		);
	}
}

/**
 * Engine double that returns a resolution the real engine cannot produce.
 *
 * It exercises the turn service's invariant guards without pretending a real
 * completion rule failed: one case completes the combat without an outcome, the
 * other returns an outcome while the combat is still active.
 */
class InconsistentEngine extends CombatEngineEntity {
	private readonly outcome: CombatOutcome | undefined;
	private readonly successor: Combat;

	constructor(successor: Combat, outcome?: CombatOutcome) {
		super(
			CombatSetup.create({
				actionBindings: DuelmonCombatBuilder.useMoveBindings([PLAYER_MOVE, OPPONENT_MOVE]),
				actions: DuelmonCombatBuilder.plugin(),
				rules: [],
			})
		);
		this.successor = successor;
		this.outcome = outcome;
	}

	override resolve(): Either<CombatEngineFailure[], CombatResolution> {
		return Either.right(CombatResolutionEntity.create(this.successor, [], this.outcome));
	}
}

/**
 * Resolver that delegates to the real plugin and records the combat it receives.
 *
 * It lets a turn-order test inspect the random state after ordering and before
 * the first action draws, without replacing the real action resolution.
 */
class RecordingResolver implements CombatActionResolver {
	readonly actions: CombatActionResolver['actions'];
	readonly received: Combat[] = [];
	private readonly inner: CombatActionResolver;

	constructor(inner: CombatActionResolver = DuelmonCombatBuilder.plugin()) {
		this.inner = inner;
		this.actions = inner.actions;
	}

	resolve(context: CombatActionContext): Either<CombatResolutionError[], CombatTransition> {
		this.received.push(context.combat);

		return this.inner.resolve(context);
	}
}

export { InconsistentEngine, RecordingResolver, StubResolver };
