import { SOCKET_EVENTS } from "@drone-survey/shared";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "./api";
import { useSocketEvent } from "./socket";

// Server data lives in the TanStack Query cache. Requests fill it, and socket
// events patch it, so every page that shows a mission or drone stays in step.
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // No point in asking again when the server said the request was wrong.
        retry: (failures, err) => !err.status && failures < 2,
      },
    },
  });
}

/* ---------- Reading ---------- */

export const useMissions = (filters) =>
  useQuery({
    queryKey: ["missions", "list", filters],
    queryFn: ({ signal }) => api.listMissions(filters, signal),
    placeholderData: keepPreviousData,
  });

export const useMission = (id) =>
  useQuery({
    queryKey: ["missions", "detail", id],
    queryFn: ({ signal }) => api.getMission(id, signal),
  });

export const useMissionLogs = (id) =>
  useQuery({
    queryKey: ["missions", "logs", id],
    queryFn: ({ signal }) => api.getMissionLogs(id, signal),
  });

export const useDrones = (filters) =>
  useQuery({
    queryKey: ["drones", filters],
    queryFn: ({ signal }) => api.listDrones(filters, signal),
    placeholderData: keepPreviousData,
  });

export const useAnalytics = () =>
  useQuery({ queryKey: ["analytics"], queryFn: ({ signal }) => api.getAnalytics(signal) });

/* ---------- Changing ---------- */

// Shows the server's message if the change fails, and refreshes the lists
// either way, because a failure often means the screen was out of date.
function useChange(mutationFn, { success, showError = true } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (data) => success && toast.success(success(data)),
    onError: (err) => showError && toast.error(err.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["missions"] });
      queryClient.invalidateQueries({ queryKey: ["drones"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });
}

export const useStartMission = () =>
  useChange(api.startMission, { success: (mission) => `${mission.name} is launching` });

export const useAbortMission = () =>
  useChange(api.abortMission, { success: (mission) => `${mission.name} was aborted` });

// The forms show these errors next to the fields instead.
export const useCreateMission = () =>
  useChange(api.createMission, {
    success: (mission) => `${mission.name} is planned`,
    showError: false,
  });

export const useCreateDrone = () =>
  useChange(api.createDrone, {
    success: (drone) => `${drone.name} joined the fleet`,
    showError: false,
  });

export const useSetDroneStatus = () =>
  useChange(({ id, status }) => api.setDroneStatus(id, status), {
    success: (drone) =>
      drone.status === "CHARGING" ? `${drone.name} is charging` : `${drone.name} is available`,
  });

/* ---------- Live updates ---------- */

function patchMission(mission, update) {
  return mission.id === update.missionId
    ? {
        ...mission,
        status: update.status,
        progressPercent: update.progress,
        flightSeconds: update.flightSeconds,
      }
    : mission;
}

function patchDroneOf(mission, drone) {
  return mission.drone?.id === drone.id ? { ...mission, drone } : mission;
}

// Applies socket events to the cache. Mounted once, in the app shell.
export function useLiveUpdates() {
  const queryClient = useQueryClient();

  const updateLists = (change) =>
    queryClient.setQueriesData(
      { queryKey: ["missions", "list"] },
      (data) => data && { ...data, missions: data.missions.map(change) },
    );
  const updateDetails = (change) =>
    queryClient.setQueriesData(
      { queryKey: ["missions", "detail"] },
      (mission) => mission && change(mission),
    );

  useSocketEvent(SOCKET_EVENTS.MISSION_UPDATE, (update) => {
    updateLists((mission) => patchMission(mission, update));
    updateDetails((mission) => patchMission(mission, update));

    // Only changes of status carry a message. They also affect filtered lists,
    // the log, the report and the totals, so fetch those again.
    if (update.message) {
      queryClient.invalidateQueries({ queryKey: ["missions"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    }
  });

  useSocketEvent(SOCKET_EVENTS.DRONE_UPDATE, (drone) => {
    updateLists((mission) => patchDroneOf(mission, drone));
    updateDetails((mission) => patchDroneOf(mission, drone));
    queryClient.setQueriesData(
      { queryKey: ["drones"] },
      (data) =>
        data && { ...data, drones: data.drones.map((d) => (d.id === drone.id ? drone : d)) },
    );
  });

  useSocketEvent(SOCKET_EVENTS.DRONE_CREATED, () =>
    queryClient.invalidateQueries({ queryKey: ["drones"] }),
  );

  // Events sent while the connection was down are lost, so start fresh.
  useSocketEvent("connect", () => queryClient.invalidateQueries());
}
