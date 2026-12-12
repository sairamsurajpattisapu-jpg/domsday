"use client";

import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { createContext, useContext, useState } from "react";

interface CityContextValue {
  city: string;
  setCity: (city: string) => void;
}

const CityContext = createContext<CityContextValue>({
  city: "Visakhapatnam",
  setCity: () => {},
});

export function useCity() {
  return useContext(CityContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [city, setCity] = useState("Visakhapatnam");

  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <CityContext.Provider value={{ city, setCity }}>
          {children}
        </CityContext.Provider>
      </MotionConfig>
    </SessionProvider>
  );
}
