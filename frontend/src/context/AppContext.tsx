import { createContext, useContext } from "react";
import type { StoreUser } from "../types";

export interface AppSessionContextValue {
  currentUser: StoreUser | null;
}

export const AppSessionContext = createContext<AppSessionContextValue>({
  currentUser: null,
});

export const useAppSession = () => useContext(AppSessionContext);
