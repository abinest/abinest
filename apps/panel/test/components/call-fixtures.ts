import { type CallOutcome, type CallParticipantState, type CallView } from "@abinest/contracts";

const stamp = "2026-05-01T10:00:00.000Z";

function participant(id: string, state: CallParticipantState) {
  const name = id.charAt(0).toUpperCase() + id.slice(1);
  return {
    user: { id, email: `${id}@example.com`, name, avatarUpdatedAt: null },
    state,
    joinedAt: null,
    leftAt: null,
  };
}

function call(id: string, states: [string, CallParticipantState][], rest: Partial<CallView>) {
  return {
    id,
    roomId: `room-${id}`,
    roomKind: "PRIVATE",
    status: "RINGING",
    outcome: null,
    callerId: states[0]![0],
    ringExpiresAt: stamp,
    answeredAt: null,
    endedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
    participants: states.map(([userId, state]) => participant(userId, state)),
    ...rest,
  } satisfies CallView;
}

/** The signed-in user is always `me`. */
export function ringingForMe(id: string, from = "bora"): CallView {
  return call(
    id,
    [
      [from, "JOINED"],
      ["me", "RINGING"],
    ],
    {},
  );
}

export function outgoingCall(id: string, to = "bora"): CallView {
  return call(
    id,
    [
      ["me", "JOINED"],
      [to, "RINGING"],
    ],
    {},
  );
}

export function activeCall(id: string, other = "bora", answeredAt = stamp): CallView {
  return call(
    id,
    [
      [other, "JOINED"],
      ["me", "JOINED"],
    ],
    { status: "ACTIVE", answeredAt },
  );
}

/** A call in `room-g`. The first participant is the caller. */
export function groupCall(
  states: [string, CallParticipantState][],
  rest: Partial<CallView> = {},
): CallView {
  return call("g", states, { roomKind: "GROUP", status: "ACTIVE", ...rest });
}

export function groupDirectory(name: string) {
  return { projects: [], directRooms: [{ id: "room-g", kind: "GROUP", name }] };
}

export function endedCall(id: string, outcome: CallOutcome, other = "bora"): CallView {
  return call(
    id,
    [
      ["me", "LEFT"],
      [other, "LEFT"],
    ],
    { status: "ENDED", outcome, endedAt: stamp },
  );
}
