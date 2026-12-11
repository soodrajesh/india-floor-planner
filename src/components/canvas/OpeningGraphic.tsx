"use client";

import { Arc, Group, Line, Rect, Text } from "react-konva";
import { PX_PER_FT } from "@/lib/constants";
import type { Opening } from "@/lib/types";

interface Props {
  opening: Opening;
  selected: boolean;
}

export function OpeningGraphic({ opening, selected }: Props) {
  const style = opening.style ?? "standard";
  const isDoor = opening.type === "door";
  const stroke = selected ? "#ea580c" : "#0f172a";
  const depth = isDoor ? 10 : 8;
  const label = opening.label ?? (isDoor ? "Door" : "Window");

  if (style === "doorway") {
    return (
      <Group>
        <Line points={[0, 0, opening.width, 0]} stroke="#64748b" strokeWidth={4} dash={[6, 4]} />
        <Text y={8} text={label} fontSize={9} fill="#64748b" />
      </Group>
    );
  }

  if (isDoor && style === "single") {
    const swing = Math.min(opening.width, 3 * PX_PER_FT);
    return (
      <Group>
        <Rect width={opening.width} height={depth} fill="#a16207" stroke={stroke} strokeWidth={1} offsetY={depth / 2} />
        <Arc
          x={0}
          y={0}
          angle={90}
          rotation={-90}
          innerRadius={0}
          outerRadius={swing}
          stroke="#92400e"
          strokeWidth={1}
          dash={[4, 3]}
        />
        <Text y={depth} text={label} fontSize={9} fill="#78350f" />
      </Group>
    );
  }

  if (isDoor && style === "double") {
    return (
      <Group>
        <Rect width={opening.width} height={depth} fill="#a16207" stroke={stroke} strokeWidth={1} offsetY={depth / 2} />
        <Line points={[opening.width / 2, 0, opening.width / 2, -opening.width / 4]} stroke="#92400e" strokeWidth={1} />
        <Arc x={0} y={0} angle={90} rotation={-90} innerRadius={0} outerRadius={opening.width / 4} stroke="#92400e" strokeWidth={1} dash={[3, 2]} />
        <Arc
          x={opening.width}
          y={0}
          angle={90}
          rotation={180}
          innerRadius={0}
          outerRadius={opening.width / 4}
          stroke="#92400e"
          strokeWidth={1}
          dash={[3, 2]}
        />
        <Text y={depth} text={label} fontSize={9} fill="#78350f" />
      </Group>
    );
  }

  if (isDoor && (style === "sliding" || style === "pocket")) {
    return (
      <Group>
        <Rect width={opening.width} height={depth} fill="#b45309" stroke={stroke} strokeWidth={1} offsetY={depth / 2} />
        <Line points={[opening.width * 0.25, -2, opening.width * 0.75, -2]} stroke="#fff" strokeWidth={2} />
        <Text y={depth} text={label} fontSize={9} fill="#78350f" />
      </Group>
    );
  }

  if (isDoor && style === "bifold") {
    return (
      <Group>
        <Rect width={opening.width} height={depth} fill="#a16207" stroke={stroke} strokeWidth={1} offsetY={depth / 2} />
        <Line points={[opening.width / 2, 0, opening.width / 2, -opening.width / 3]} stroke="#92400e" strokeWidth={1} dash={[2, 2]} />
        <Text y={depth} text={label} fontSize={9} fill="#78350f" />
      </Group>
    );
  }

  if (isDoor && style === "main-gate") {
    return (
      <Group>
        <Rect width={opening.width} height={14} fill="#57534e" stroke={stroke} strokeWidth={2} offsetY={7} />
        <Text y={16} text={label} fontSize={9} fill="#44403c" />
      </Group>
    );
  }

  if (!isDoor && style === "jaali") {
    return (
      <Group>
        <Rect width={opening.width} height={depth} fill="#d6d3d1" stroke={stroke} strokeWidth={1} offsetY={depth / 2} />
        {[0.2, 0.4, 0.6, 0.8].map((t) => (
          <Line key={t} points={[opening.width * t, -4, opening.width * t, depth]} stroke="#78716c" strokeWidth={1} />
        ))}
        <Text y={depth} text={label} fontSize={9} fill="#57534e" />
      </Group>
    );
  }

  if (!isDoor && style === "ventilator") {
    return (
      <Group>
        <Rect width={opening.width} height={6} fill="#7dd3fc" stroke={stroke} strokeWidth={1} offsetY={3} />
        <Text y={8} text={label} fontSize={8} fill="#0369a1" />
      </Group>
    );
  }

  return (
    <Group>
      <Rect
        width={opening.width}
        height={depth}
        fill={isDoor ? "#a16207" : "#38bdf8"}
        stroke={stroke}
        strokeWidth={1}
        offsetY={depth / 2}
      />
      {!isDoor && (
        <Line points={[4, 0, opening.width - 4, 0]} stroke="#0ea5e9" strokeWidth={2} />
      )}
      <Text y={depth} text={label} fontSize={9} fill={isDoor ? "#78350f" : "#0369a1"} />
    </Group>
  );
}