import { todaySchema, type StartTimerRequest, type Today } from "@time-tracking/shared";
import { requestData } from "./client";

function postForToday(path: string, body?: StartTimerRequest): Promise<Today> {
  return requestData(path, todaySchema, { method: "POST", body });
}

export function fetchToday(): Promise<Today> {
  return requestData("/today", todaySchema);
}

export function clockIn(): Promise<Today> {
  return postForToday("/work-days/clock-in");
}

export function clockOut(): Promise<Today> {
  return postForToday("/work-days/clock-out");
}

export function startTimer(request: StartTimerRequest): Promise<Today> {
  return postForToday("/timer/start", request);
}

export function stopTimer(): Promise<Today> {
  return postForToday("/timer/stop");
}

export function startBreak(): Promise<Today> {
  return postForToday("/breaks/start");
}

export function endBreak(): Promise<Today> {
  return postForToday("/breaks/end");
}
