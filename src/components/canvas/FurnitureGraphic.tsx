"use client";

import { useEffect, useState } from "react";
import { Group, Rect, Ellipse, Line, Text, Image as KonvaImage } from "react-konva";
import type { FurniturePiece } from "@/lib/types";
import { symbolSrcFor } from "@/lib/catalog/objectCatalog";

const imageCache = new Map<string, HTMLImageElement>();

/** Load a symbol SVG once and share it between every piece that uses it. Null until it has loaded. */
function useSymbolImage(src: string | undefined) {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src || imageCache.has(src)) return;
    let live = true;
    const img = new window.Image();
    img.onload = () => {
      imageCache.set(src, img);
      if (live) setLoaded({ src, image: img });
    };
    img.src = src;
    return () => {
      live = false;
      img.onload = null;
    };
  }, [src]);
  if (!src) return null;
  return imageCache.get(src) ?? (loaded?.src === src ? loaded.image : null);
}

export function FurnitureGraphic({ item, selected }: { item: FurniturePiece; selected: boolean }) {
  const stroke = selected ? "#ea580c" : "#334155";
  const src = symbolSrcFor(item.catalogId);
  const image = useSymbolImage(src);
  if (src) {
    return (
      <Group>
        <Rect width={item.width} height={item.height} fill="transparent" />
        {image && <KonvaImage image={image} width={item.width} height={item.height} />}
        {item.fill && item.fill !== "#f8fafc" && item.fill !== "#ffffff" && (
          <Rect
            width={item.width}
            height={item.height}
            fill={item.fill}
            opacity={0.4}
            globalCompositeOperation="multiply"
            listening={false}
          />
        )}
        {selected && (
          <Rect width={item.width} height={item.height} stroke={stroke} strokeWidth={2} listening={false} />
        )}
      </Group>
    );
  }
  const fill = item.fill ?? "#fff7ed";
  const id = item.catalogId;

  if (id.includes("bed")) {
    return (
      <Group>
        <Rect width={item.width} height={item.height} fill={fill} stroke={stroke} strokeWidth={selected ? 2 : 1} cornerRadius={4} />
        <Rect
          x={item.width * 0.05}
          y={item.height * 0.08}
          width={item.width * 0.38}
          height={item.height * 0.84}
          fill="#fce7f3"
          stroke={stroke}
          strokeWidth={1}
          cornerRadius={3}
        />
        <Text x={4} y={item.height - 14} text={item.name} fontSize={10} fill="#831843" listening={false} />
      </Group>
    );
  }

  if (id.includes("sofa")) {
    const arm = item.width * 0.12;
    const seatH = item.height * 0.55;
    return (
      <Group>
        <Rect x={arm} y={item.height - seatH} width={item.width - arm * 2} height={seatH} fill="#fdba74" stroke={stroke} strokeWidth={1} cornerRadius={6} />
        <Rect x={0} y={item.height * 0.2} width={arm} height={item.height * 0.75} fill="#fb923c" stroke={stroke} strokeWidth={1} cornerRadius={4} />
        <Rect
          x={item.width - arm}
          y={item.height * 0.2}
          width={arm}
          height={item.height * 0.75}
          fill="#fb923c"
          stroke={stroke}
          strokeWidth={1}
          cornerRadius={4}
        />
        <Text x={4} y={4} text={item.name} fontSize={10} fill="#9a3412" listening={false} />
      </Group>
    );
  }

  if (id.includes("dining")) {
    return (
      <Group>
        <Ellipse
          x={item.width / 2}
          y={item.height / 2}
          radiusX={item.width * 0.38}
          radiusY={item.height * 0.32}
          fill="#fef9c3"
          stroke={stroke}
          strokeWidth={1}
        />
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = item.width / 2 + Math.cos(rad) * item.width * 0.42;
          const cy = item.height / 2 + Math.sin(rad) * item.height * 0.38;
          return <Rect key={deg} x={cx - 6} y={cy - 6} width={12} height={12} fill="#fde68a" stroke="#a16207" strokeWidth={0.5} cornerRadius={2} />;
        })}
        <Text x={4} y={item.height - 12} text={item.name} fontSize={9} fill="#854d0e" listening={false} />
      </Group>
    );
  }

  if (id === "column") {
    return (
      <Group>
        <Ellipse
          x={item.width / 2}
          y={item.height / 2}
          radiusX={item.width / 2}
          radiusY={item.height / 2}
          fill="#78716c"
          stroke={stroke}
          strokeWidth={1}
        />
      </Group>
    );
  }

  if (id.includes("toilet") || id.includes("shower") || id.includes("bathtub")) {
    return (
      <Group>
        <Rect width={item.width} height={item.height} fill="#e0f2fe" stroke={stroke} strokeWidth={1} cornerRadius={4} />
        <Ellipse
          x={item.width / 2}
          y={item.height / 2}
          radiusX={item.width * 0.32}
          radiusY={item.height * 0.32}
          fill="#bae6fd"
          stroke="#0284c7"
          strokeWidth={1}
        />
        <Text x={4} y={4} text={item.name} fontSize={9} fill="#0c4a6e" listening={false} />
      </Group>
    );
  }

  if (id.includes("kitchen-counter") || id.includes("wardrobe")) {
    return (
      <Group>
        <Rect width={item.width} height={item.height} fill={fill} stroke={stroke} strokeWidth={selected ? 2 : 1} />
        <Line points={[item.width * 0.33, 2, item.width * 0.33, item.height - 2]} stroke="#94a3b8" strokeWidth={1} />
        <Line points={[item.width * 0.66, 2, item.width * 0.66, item.height - 2]} stroke="#94a3b8" strokeWidth={1} />
        <Text x={4} y={item.height / 2 - 6} text={item.name} fontSize={10} fill="#7c2d12" listening={false} />
      </Group>
    );
  }

  return (
    <Group>
      <Rect width={item.width} height={item.height} fill={fill} stroke={stroke} strokeWidth={selected ? 2 : 1} cornerRadius={4} />
      <Text x={4} y={4} width={item.width - 8} text={item.name} fontSize={10} fill="#7c2d12" listening={false} />
    </Group>
  );
}