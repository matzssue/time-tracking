import {
  overtimeAccountSchema,
  overtimeCorrectionSchema,
  type OvertimeAccount,
  type OvertimeCorrection,
  type OvertimeCorrectionRequest,
} from "@time-tracking/shared";
import { requestData } from "./client";

export function fetchOvertimeAccount(userId: string): Promise<OvertimeAccount> {
  return requestData(`/overtime/${userId}`, overtimeAccountSchema);
}

export function bookOvertimeCorrection(
  userId: string,
  request: OvertimeCorrectionRequest,
): Promise<OvertimeCorrection> {
  return requestData(`/overtime/${userId}/corrections`, overtimeCorrectionSchema, {
    method: "POST",
    body: request,
  });
}
