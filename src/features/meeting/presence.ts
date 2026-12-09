/** Who came into or went out of the call between two looks at the room. */
export function presenceChanges(previous: readonly string[], current: readonly string[]) {
  const before = new Set(previous);
  const now = new Set(current);
  return {
    joined: current.filter((identity) => !before.has(identity)),
    left: previous.filter((identity) => !now.has(identity)),
  };
}
