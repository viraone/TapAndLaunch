"use client";

import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export function OpenMicSortableContact(props: { id: number; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.id,
    disabled: props.disabled,
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    WebkitTouchCallout: "none" as const,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`touch-manipulation select-none rounded-xl ${isDragging ? "relative z-10 shadow-lg after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-2 after:ring-inset after:ring-sky-400 after:content-['']" : ""}`}
    >
      {props.children}
    </div>
  );
}
