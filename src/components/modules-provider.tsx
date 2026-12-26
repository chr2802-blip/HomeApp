"use client";

import { createContext, useContext } from "react";
import { MODULES, type ModuleKey } from "@/lib/modules";

const Modules = createContext<readonly ModuleKey[]>(MODULES);

/** Which modules the home on screen has on, for the client half of the app. */
export function ModulesProvider({ modules, children }: { modules: readonly ModuleKey[]; children: React.ReactNode }) {
  return <Modules.Provider value={modules}>{children}</Modules.Provider>;
}

export function useModules(): readonly ModuleKey[] {
  return useContext(Modules);
}
