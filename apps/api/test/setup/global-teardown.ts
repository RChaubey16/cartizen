/**
 * Stops the containers started by globalSetup after the whole test run.
 *
 * @returns Resolves once both containers are stopped.
 */
export default async function globalTeardown(): Promise<void> {
  await Promise.all((globalThis.__TEST_CONTAINERS__ ?? []).map((container) => container.stop()));
}
