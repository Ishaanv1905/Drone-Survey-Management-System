import { SOCKET_EVENTS, TELEMETRY_INTERVAL_SECONDS } from "@drone-survey/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "./api";
import { socket, useSocketEvent } from "./socket";

// The recording of a flight, oldest sample first. While `isFlying`, the server
// sends every new sample and they are added to the end.
export function useTelemetry(missionId, isFlying) {
  const queryClient = useQueryClient();
  const queryKey = ["telemetry", missionId];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.getTelemetry(missionId, signal),
  });

  useEffect(() => {
    if (!isFlying) return;
    const watch = () => socket.emit(SOCKET_EVENTS.WATCH_MISSION, missionId);
    watch();
    // After a reconnect, the server no longer knows who was watching.
    socket.on("connect", watch);
    return () => {
      socket.off("connect", watch);
      socket.emit(SOCKET_EVENTS.UNWATCH_MISSION, missionId);
    };
  }, [missionId, isFlying]);

  useSocketEvent(SOCKET_EVENTS.MISSION_TELEMETRY, (update) => {
    const known = queryClient.getQueryData(queryKey);
    if (update.missionId !== missionId || !known) return;

    const last = known.at(-1)?.second ?? -TELEMETRY_INTERVAL_SECONDS;
    const samples = update.samples.filter(({ second }) => second > last);
    if (samples.length === 0) return;

    // Some were missed, for example while the page was still loading the first
    // ones. Fetch the recording again instead of drawing a line across the gap.
    if (samples[0].second > last + TELEMETRY_INTERVAL_SECONDS) {
      queryClient.invalidateQueries({ queryKey });
    } else {
      queryClient.setQueryData(queryKey, [...known, ...samples]);
    }
  });

  return query;
}
