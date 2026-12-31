import Either from '@hexadrop/either';
import type {
	CombatActionCatalog,
	CombatActionContext,
	CombatActionDescriptor,
	CombatActionResolver,
} from '@pocket-forge/combat-engine/domain';
import { CombatResolutionError, CombatTransition } from '@pocket-forge/combat-engine/domain';

const TACKLE: CombatActionDescriptor = {
	configDefinitions: [],
	id: 'tackle',
};

class TestActionCatalog implements CombatActionCatalog {
	constructor(private readonly descriptors: readonly CombatActionDescriptor[] = [TACKLE]) {}

	find(actionId: string): CombatActionDescriptor | undefined {
		return this.descriptors.find(descriptor => descriptor.id === actionId);
	}
}

class TestActionResolver implements CombatActionResolver {
	readonly actions: CombatActionCatalog = new TestActionCatalog();

	resolve(context: CombatActionContext): Either<CombatResolutionError[], CombatTransition> {
		const binding = context.actionBindings.find('move-1');

		if (!binding) {
			return Either.left([
				new CombatResolutionError('invalid-action', 'No action is bound to move-1', 'actionBindings.bindings'),
			]);
		}

		if (context.input !== 'resolve') {
			return Either.left([new CombatResolutionError('invalid-input', 'Expected the resolve input', 'input')]);
		}

		const [roll, nextRandomPocket] = context.combat.randomPocket.nextInt(1, 20);
		const applied = context.combat.apply({
			groups: context.combat.groups,
			randomPocket: nextRandomPocket,
			status: 'active',
		});

		if (applied.isLeft()) {
			return Either.left(
				applied.getLeft().map(error => new CombatResolutionError('rejected', error.message, error.path))
			);
		}

		return Either.right(
			CombatTransition.create(applied.getRight(), [
				{ payload: { actionId: binding.actionId, roll }, sequence: 1, type: 'action-resolved' },
			])
		);
	}
}

export { TestActionCatalog, TestActionResolver };
