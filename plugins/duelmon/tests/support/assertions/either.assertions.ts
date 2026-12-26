import type Either from '@hexadrop/either';
import { expect } from 'bun:test';

/**
 * Assertions over `Either` results produced by the combat start, the resolver
 * and the turn declarations.
 *
 * Two semantics live here because the product contracts differ:
 *
 * - `errorsOf` and `expectError` read an aggregated validation result. They
 *   collect every matching error and require at least one.
 * - `expectRejected` reads a resolver rejection. It requires exactly one error
 *   whose reason and path match.
 */
class EitherAssertions {
	/**
	 * Requires a rejected result and returns every reported error.
	 *
	 * @param result - Result under test.
	 * @returns The reported errors.
	 */
	static errorsOf<E>(result: Either<E[], unknown>): E[] {
		expect(result.isLeft()).toBe(true);

		return result.getLeft();
	}

	/**
	 * Requires at least one error with the expected reason and, when given, path.
	 *
	 * @param errors - Errors reported by an aggregated validation.
	 * @param expected - Reason and optional path the errors must contain.
	 */
	static expectError(
		errors: readonly { path?: string | undefined; reason: string }[],
		expected: { path?: string; reason: string }
	): void {
		const matches = errors.filter(
			error => error.reason === expected.reason && (expected.path === undefined || error.path === expected.path)
		);

		expect(matches.length).toBeGreaterThan(0);
	}

	/**
	 * Requires a rejection with exactly one error whose reason and path match.
	 *
	 * @param result - Resolver result under test.
	 * @param expected - Reason and path the single error must have.
	 */
	static expectRejected(
		result: Either<{ path?: string | undefined; reason: string }[], unknown>,
		expected: { path: string; reason: string }
	): void {
		expect(result.isLeft()).toBe(true);

		const errors = result.getLeft();

		expect(errors).toHaveLength(1);
		expect(errors[0]?.reason).toBe(expected.reason);
		expect(errors[0]?.path).toBe(expected.path);
	}
}

export default EitherAssertions;
