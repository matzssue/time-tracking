import {
  loginUsersResponseSchema,
  userSchema,
  type LoginUsersResponse,
  type User,
} from "@time-tracking/shared";
import { CURRENT_USER_PATH, requestData, requestNoContent } from "./client";

export function fetchLoginUsers(): Promise<LoginUsersResponse> {
  return requestData("/auth/users", loginUsersResponseSchema);
}

export function logIn(userId: string): Promise<void> {
  return requestNoContent("/auth/login", { method: "POST", body: { userId } });
}

export function logOut(): Promise<void> {
  return requestNoContent("/auth/logout", { method: "POST" });
}

export function fetchCurrentUser(): Promise<User> {
  return requestData(CURRENT_USER_PATH, userSchema);
}
