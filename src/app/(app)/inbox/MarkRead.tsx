"use client";
import { useEffect } from "react";
import { markRead } from "@/lib/actions";

export function MarkRead({ id, unread }: { id: string; unread: number }) {
  useEffect(() => { if (unread > 0) markRead(id); }, [id, unread]);
  return null;
}
