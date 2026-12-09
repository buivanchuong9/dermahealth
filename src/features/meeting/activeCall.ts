// Which call this person is in, and what each screen may do about it. No imports, so
// node --test can run it.
//
// The call belongs to the portal, not to a screen: leaving a route never hangs up, and a
// screen for a *different* call never replaces the running one without being told to.

export type CallKind = "appointment" | "chat";

export interface CallRef {
  kind: CallKind;
  /** The appointment id for an appointment call, the call id for a chat call. */
  id: string;
}

export const sameCall = (a: CallRef | null | undefined, b: CallRef | null | undefined): boolean =>
  !!a && !!b && a.kind === b.kind && a.id === b.id;

export const callPath = (ref: CallRef): string =>
  ref.kind === "appointment" ? `/app/appointments/${ref.id}/meeting` : `/app/calls/${ref.id}`;

/**
 * What a call screen is to the running call:
 * - `free`: nothing is running, the screen may start or join;
 * - `this`: the running call is the one the screen shows, so it attaches to it;
 * - `other`: another call is running, so the screen must not touch it.
 */
export type Claim = "free" | "this" | "other";

export function claimOf(active: CallRef | null, inCall: boolean, page: CallRef): Claim {
  if (!active || !inCall) return "free";
  return sameCall(active, page) ? "this" : "other";
}

/** The mini panel shows while a call runs and its own screen is not the one on display. */
export function miniVisible(active: CallRef | null, inCall: boolean, pathname: string): boolean {
  if (!active || !inCall) return false;
  return pathname !== callPath(active) && !pathname.startsWith(`${callPath(active)}/`);
}

/** Thrown by a credential supplier when the call can no longer be rejoined. */
export class CallOver extends Error {
  constructor() {
    super("over");
    this.name = "CallOver";
  }
}

/** Only a lost room of a call the person still belongs to is worth rejoining on its own. */
export function shouldResume(exit: string | null, hasResume: boolean, alreadyHandled: boolean): boolean {
  return exit === "ended" && hasResume && !alreadyHandled;
}
