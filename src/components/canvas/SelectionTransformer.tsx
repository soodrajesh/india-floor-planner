"use client";

import { useEffect, useRef } from "react";
import { Transformer } from "react-konva";
import type Konva from "konva";
import { usePlannerStore } from "@/lib/store";

export function SelectionTransformer({ stageRef }: { stageRef: React.RefObject<Konva.Stage | null> }) {
  const trRef = useRef<Konva.Transformer>(null);
  const selection = usePlannerStore((s) => s.selection);
  const tool = usePlannerStore((s) => s.tool);
  const rooms = usePlannerStore((s) => s.activeFloor().rooms);

  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;

    const picked = selection.at(-1);
    if (tool !== "select" || picked?.kind !== "room") {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    const node = stage.findOne(`#room-${picked.id}`);
    if (node) {
      tr.nodes([node as Konva.Node]);
      tr.getLayer()?.batchDraw();
    }
  }, [selection, tool, rooms, stageRef]);

  return (
    <Transformer
      ref={trRef}
      rotateEnabled
      keepRatio={false}
      boundBoxFunc={(old, next) => {
        if (next.width < 24 || next.height < 24) return old;
        return next;
      }}
    />
  );
}