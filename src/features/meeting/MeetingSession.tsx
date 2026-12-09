// The one call of this portal. It lives above every route, so moving between pages never
// touches the camera, the microphone or the media connection. Only an explicit leave, the
// end of the call, or closing the portal (this provider unmounting) releases them.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError } from "../../api/apiErrors";
import { claimOf, shouldResume, CallOver } from "./activeCall";
import { Session, type ActiveCall, type MeetingSession } from "./sessionContext";
import { useCallRoom } from "./useCallRoom";

export function MeetingSessionProvider({ children }: { children: ReactNode }) {
  const call = useCallRoom();
  const [active, setActive] = useState<ActiveCall | null>(null);
  const [access, setAccessState] = useState<MeetingSession["access"]>(null);
  const [rejoining, setRejoining] = useState(false);
  const [rejoinFailure, setRejoinFailure] = useState<string | null>(null);
  const activeRef = useRef<ActiveCall | null>(null);
  const handledExit = useRef(false);
  const { disconnect, join, phase, exit } = call;

  const inCall = phase !== "idle" && phase !== "exited";
  const inCallRef = useRef(inCall);
  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  const setActiveCall = useCallback((next: ActiveCall | null) => {
    activeRef.current = next;
    setActive(next);
  }, []);

  const begin = useCallback(
    (next: ActiveCall) => {
      const running = activeRef.current;
      if (running && inCallRef.current && (running.kind !== next.kind || running.id !== next.id)) return false;
      setActiveCall(next);
      setRejoinFailure(null);
      return true;
    },
    [setActiveCall],
  );

  const release = useCallback(async () => {
    setRejoining(false);
    setActiveCall(null);
    setAccessState(null);
    await disconnect();
  }, [disconnect, setActiveCall]);

  const hangUp = useCallback(async () => {
    const leaving = activeRef.current;
    await release();
    await leaving?.serverLeave();
  }, [release]);

  // The room is also closed under everyone to take a guest out. If this person still
  // belongs to the same running call, go back in with the devices as they left them,
  // from whichever page they are on.
  useEffect(() => {
    if (phase !== "exited") {
      handledExit.current = false;
      return;
    }
    const resume = activeRef.current?.resume;
    if (!shouldResume(exit, !!resume, handledExit.current) || !resume) return;
    handledExit.current = true;
    setRejoining(true);
    join(resume, { keepDevices: true, admit: activeRef.current?.admit })
      .catch((reason: unknown) => {
        // A closed call or a withdrawn seat is expected and explains itself on the screen.
        const expected = reason instanceof CallOver || (reason instanceof ApiError && reason.status < 500);
        if (!expected) setRejoinFailure("Không kết nối lại được vào cuộc gọi. Kiểm tra mạng rồi vào lại.");
      })
      .finally(() => setRejoining(false));
  }, [phase, exit, join]);

  const value = useMemo<MeetingSession>(
    () => ({
      call,
      active,
      access,
      inCall,
      rejoining,
      rejoinFailure,
      claim: (page) => claimOf(active, inCall, page),
      begin,
      setAccess: setAccessState,
      release,
      hangUp,
    }),
    [call, active, access, inCall, rejoining, rejoinFailure, begin, release, hangUp],
  );
  return <Session.Provider value={value}>{children}</Session.Provider>;
}
