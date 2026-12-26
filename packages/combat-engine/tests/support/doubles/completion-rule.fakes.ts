import { AttributeMap } from '@pocket-forge/attribute/domain';
import type { Combat } from '@pocket-forge/combat/domain';
import type { CombatCompletionHook, CombatRuleData } from '@pocket-forge/combat-engine/domain';
import { CombatOutcome, CombatRule } from '@pocket-forge/combat-engine/domain';

const RULE_DATA: CombatRuleData = {
	attributes: AttributeMap.fromPrimitives({}),
	definitions: [],
};

class LastGroupRule extends CombatRule implements CombatCompletionHook {
	constructor() {
		super(RULE_DATA);
	}

	evaluateCompletion(combat: Combat): CombatOutcome | undefined {
		const last = combat.groups.at(-1);

		return last ? CombatOutcome.victory(last.id) : undefined;
	}
}

class DrawRule extends CombatRule implements CombatCompletionHook {
	constructor() {
		super(RULE_DATA);
	}

	evaluateCompletion(_combat: Combat): CombatOutcome {
		return CombatOutcome.draw();
	}
}

class NoOutcomeRule extends CombatRule implements CombatCompletionHook {
	constructor() {
		super(RULE_DATA);
	}

	evaluateCompletion(_combat: Combat): CombatOutcome | undefined {
		return undefined;
	}
}

export { DrawRule, LastGroupRule, NoOutcomeRule };
