import { createContext, useContext } from "react";
import type { Claim, CallRef } from "./activeCall";
import type { MeetingAccess } from "./logic";
import type { useCallRoom } from "./useCallRoom";

/** The credential of the running call; `meetingId` is the call id for a chat call. */
export type SessionAccess = MeetingAccess & { meetingId: string };

export interface ActiveCall extends CallRef {
  /** Shown in the mini panel. */
  title: string;
  /** Tells the server this person hung up; only called on an explicit leave. */
  serverLeave: () => Promise<unknown>;
  /** Fresh credentials for the same call after its room was replaced; throws CallOver. */
  resume?: () => Promise<{ url: string; token: string }>;
  /** Asks the server to let this connection publish and subscribe (after connect/reconnect). */
  admit?: () => Promise<unknown>;
}

export interface MeetingSession {
  call: ReturnType<typeof useCallRoom>;
  active: ActiveCall | null;
  access: SessionAccess | null;
  inCall: boolean;
  rejoining: boolean;
  rejoinFailure: string | null;
  claim(page: CallRef): Claim;
  /** Registers the call this person is entering. Refused while another call is running. */
  begin(call: ActiveCall): boolean;
  setAccess(access: SessionAccess | null): void;
  /** Releases the media and forgets the call, without telling the server. */
  release(): Promise<void>;
  /** The explicit "leave": releases the media first, then tells the server. */
  hangUp(): Promise<void>;
}

export const Session = createContext<MeetingSession | null>(null);

export function useMeetingSession(): MeetingSession {
  const value = useContext(Session);
  if (!value) throw new Error("useMeetingSession needs a MeetingSessionProvider");
  return value;
}
