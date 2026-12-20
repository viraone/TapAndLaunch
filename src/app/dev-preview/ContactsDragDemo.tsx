"use client";

import { useState } from "react";
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { OpenMicContactCard } from "@/components/pwa-runtime/OpenMicContactCard";
import { OpenMicSortableContact } from "@/components/pwa-runtime/OpenMicSortableContact";
import { moveFor, type ContactRow } from "@/lib/openmic/contacts-sheet";

const mk = (row: number, name: string, set: string, time: string): ContactRow => ({
  row,
  name,
  set,
  time,
  email: `${name.toLowerCase().replace(/ /g, ".")}@example.com`,
  instagram: "@n/a",
  slotType: row === 2 ? "" : "First Available",
  submitted: "",
});

const START: ContactRow[] = [
  mk(2, "Viradeth", "5", "7:00 PM"),
  mk(3, "Test Jones 01", "2", "7:05 PM"),
  mk(4, "Sam Rivera", "3", "7:07 PM"),
  mk(5, "Alex Kim", "3", "7:10 PM"),
  mk(6, "Jordan Lee", "3", "7:13 PM"),
  mk(7, "Pat Morgan", "10", "7:16 PM"),
];

export function ContactsDragDemo() {
  const [rows, setRows] = useState(START);
  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } })
  );
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    if (!moveFor(rows, Number(active.id), Number(over.id), 1)) return;
    const oldIndex = rows.findIndex((r) => r.row === Number(active.id));
    const newIndex = rows.findIndex((r) => r.row === Number(over.id));
    setRows(arrayMove(rows, oldIndex, newIndex));
  };
  return (
    <div data-testid="contacts-drag-demo">
      <p className="mt-2 shrink-0 text-xs text-sky-400">Hold a card, then drag it up or down to change the order.</p>
      <div className="mt-3 h-[28rem] space-y-2 overflow-y-auto">
        <DndContext id="contacts-drag-demo" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={rows.map((r) => r.row)} strategy={verticalListSortingStrategy}>
            {rows.map((row, index) => (
              <OpenMicSortableContact key={row.row} id={row.row} disabled={index < 1}>
                <OpenMicContactCard row={row} position={index + 1} disabled={false} onEdit={() => {}} onDelete={() => {}} onSetMinutes={() => {}} />
              </OpenMicSortableContact>
            ))}
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}
