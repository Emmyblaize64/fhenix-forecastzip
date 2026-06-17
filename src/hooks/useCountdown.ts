"use client";

import { useState, useEffect } from "react";
import { isPast, differenceInSeconds } from "date-fns";

interface CountdownResult {
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
  formatted: string;
}

export function useCountdown(isoDate: string): CountdownResult {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const target = new Date(isoDate);
  const isExpired = isPast(target);

  if (isExpired) {
    return { hours: 0, minutes: 0, seconds: 0, isExpired: true, formatted: "Unlocked" };
  }

  const totalSeconds = differenceInSeconds(target, now);
  const hours   = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  let formatted: string;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    formatted = `${days}d ${remH}h`;
  } else if (hours > 0) {
    formatted = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  } else {
    formatted = `${pad(minutes)}:${pad(seconds)}`;
  }

  return { hours, minutes, seconds, isExpired, formatted };
}
