import Either from '@hexadrop/either';
import type { AttributeDefinition } from '@pocket-forge/attribute/domain';
import type { CombatRuleData, CombatRulePrimitives } from '@pocket-forge/combat-engine/domain';
import { CombatRule, CombatRuleError } from '@pocket-forge/combat-engine/domain';

class TestCombatRule extends CombatRule {
	protected constructor(data: CombatRuleData) {
		super(data);
	}

	static create(
		primitives: CombatRulePrimitives,
		definitions: readonly AttributeDefinition[]
	): Either<CombatRuleError[], TestCombatRule> {
		return this.validate(primitives, definitions).mapRight(data => new TestCombatRule(data));
	}
}

export default TestCombatRule;
