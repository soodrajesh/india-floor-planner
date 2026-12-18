"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Pause, Play, RotateCcw, X } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { AlignFloorsHint } from "@/components/editor/AlignFloorsHint";
import { DetectRoomsHint } from "@/components/editor/DetectRoomsHint";
import { buildModel, roofMaterialFor, roofStyleFor, type Model3D, type WallMode } from "@/lib/model3d/buildModel";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { MAX_ROOF_PITCH, MIN_ROOF_PITCH, ROOF_COLORS, SLATE_COLORS, type RoofMaterial } from "@/lib/types";

type View = "front" | "right" | "back" | "left" | "top";
const VIEWS: Array<{ id: View; label: string; azimuth: number }> = [
  { id: "front", label: "Front", azimuth: 0 },
  { id: "right", label: "Right", azimuth: Math.PI / 2 },
  { id: "back", label: "Back", azimuth: Math.PI },
  { id: "left", label: "Left", azimuth: -Math.PI / 2 },
  { id: "top", label: "Top", azimuth: 0 },
];

interface Rig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  ground: THREE.Mesh;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });
  group.clear();
}

function materialFor(role: string, color: string, opacity: number, xray: boolean): THREE.Material {
  // X-ray: the building shell turns see-through so the frame inside can be read.
  if (xray && ["wall", "gable", "parapet", "slab", "floor", "glass", "door"].includes(role)) return new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.12, depthWrite: false });
  // Floor markers for wiring in the cut-away views: flat colour, drawn over everything so furniture never hides them.
  if (role === "overlay") return new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  const tin = role === "roof";
  return new THREE.MeshStandardMaterial({
    color,
    side: THREE.DoubleSide,
    roughness: role === "glass" ? 0.15 : tin ? 0.45 : 0.85,
    metalness: tin ? 0.35 : 0,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
}

const textures = new Map<string, THREE.Texture>();
function symbolTexture(src: string): THREE.Texture {
  let t = textures.get(src);
  if (!t) {
    t = new THREE.TextureLoader().load(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(src, t);
  }
  return t;
}

function fill(rig: Rig, model: Model3D, xray: boolean) {
  disposeGroup(rig.group);
  for (const d of model.decals) {
    const [a, b, c, e] = d.corners;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([a.x, d.y, a.y, b.x, d.y, b.y, c.x, d.y, c.y, a.x, d.y, a.y, c.x, d.y, c.y, e.x, d.y, e.y], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
    const mat = new THREE.MeshBasicMaterial({ map: symbolTexture(d.src), transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    rig.group.add(mesh);
  }
  for (const s of model.surfaces) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(s.positions, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, materialFor(s.role, s.color, s.opacity, xray));
    mesh.castShadow = s.opacity >= 1 && s.role !== "overlay";
    if (s.role === "overlay") mesh.renderOrder = 3;
    mesh.receiveShadow = true;
    rig.group.add(mesh);
  }
}

export function Preview3D({ onClose }: { onClose: () => void }) {
  const project = usePlannerStore((s) => s.project);
  const setRoof = usePlannerStore((s) => s.setRoof);
  const hostRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<Rig | null>(null);
  const framed = useRef(false);
  const [floorsShown, setFloorsShown] = useState(0); // 0 = all
  const [roofOn, setRoofOn] = useState(true);
  const [walls, setWalls] = useState<WallMode>("full");
  const [columnsOn, setColumnsOn] = useState(false);
  const [beamsOn, setBeamsOn] = useState(false);
  const structureOn = columnsOn || beamsOn;
  const layers = usePlannerStore.getState().project.layers;
  const [furnitureOn, setFurnitureOn] = useState(layers.furniture);
  const [wiringOn, setWiringOn] = useState(layers.wiring);
  const [spin, setSpin] = useState(false);
  const [failed, setFailed] = useState(false);

  const total = project.floors.length;
  const shown = floorsShown === 0 || floorsShown > total ? total : floorsShown;
  const model = useMemo(() => buildModel(project, { floors: shown, roof: roofOn, walls, columns: columnsOn, beams: beamsOn, furniture: furnitureOn, wiring: wiringOn }), [project, shown, roofOn, walls, columnsOn, beamsOn, furnitureOn, wiringOn]);
  const empty = model.surfaces.length === 0;

  const frame = (view: View) => {
    const rig = rigRef.current;
    if (!rig) return;
    const { min, max } = model.bounds;
    const c = new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const radius = Math.max(max[0] - min[0], max[2] - min[2], max[1] - min[1], 12);
    const dist = radius * 1.7;
    const v = VIEWS.find((x) => x.id === view)!;
    const polar = view === "top" ? 0.02 : 1.05;
    rig.controls.target.copy(c);
    rig.camera.position.set(c.x + dist * Math.sin(polar) * Math.sin(v.azimuth + (view === "top" ? 0 : 0.5)), c.y + dist * Math.cos(polar), c.z + dist * Math.sin(polar) * Math.cos(v.azimuth + (view === "top" ? 0 : 0.5)));
    rig.camera.near = Math.max(0.5, dist / 200);
    rig.camera.far = dist * 40;
    rig.camera.updateProjectionMatrix();
    rig.controls.update();
  };

  // Scene, camera, controls and the render loop: once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.setAttribute("aria-label", "3D view of your plan. Drag to orbit, scroll or pinch to zoom, arrow keys to move.");
    canvas.tabIndex = 0;
    canvas.className = "block h-full w-full touch-none outline-none";
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#cfe6f5");
    scene.fog = new THREE.Fog("#cfe6f5", 150, 600);
    scene.add(new THREE.HemisphereLight("#ffffff", "#a9b896", 2.0));
    const sun = new THREE.DirectionalLight("#fff4e0", 1.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.08;
    scene.add(sun, sun.target);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.MeshStandardMaterial({ color: "#a9c28f", roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.55;
    ground.receiveShadow = true;
    scene.add(ground);
    const group = new THREE.Group();
    scene.add(group);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 8;
    controls.maxDistance = 400;
    controls.autoRotateSpeed = 1.2;
    controls.listenToKeyEvents(canvas);
    rigRef.current = { renderer, scene, camera, controls, group, sun, ground };

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      disposeGroup(group);
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      for (const t of textures.values()) t.dispose();
      textures.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      rigRef.current = null;
      framed.current = false;
    };
  }, []);

  // Rebuild the meshes when the model changes; frame the camera once, then leave it where the user put it.
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    fill(rig, model, structureOn && walls === "full");
    const { min, max } = model.bounds;
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const r = Math.max(max[0] - min[0], max[2] - min[2], 12);
    rig.sun.position.set(cx + r * 0.8, max[1] + r * 1.2, cz + r * 0.5);
    rig.sun.target.position.set(cx, 0, cz);
    const cam = rig.sun.shadow.camera;
    cam.left = cam.bottom = -r * 1.1;
    cam.right = cam.top = r * 1.1;
    cam.near = 1;
    cam.far = r * 6;
    cam.updateProjectionMatrix();
    if (!framed.current && !empty) {
      framed.current = true;
      frame("front");
    }
    // frame is stable enough: it reads the latest model through closure on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, empty, structureOn, walls]);

  useEffect(() => {
    if (rigRef.current) rigRef.current.controls.autoRotate = spin;
  }, [spin]);

  // Modal behaviour: focus in, Esc closes, Tab stays inside, focus returns on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab" && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')).filter((el) => !el.hasAttribute("disabled"));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  const saveImage = () => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.renderer.render(rig.scene, rig.camera);
    const a = document.createElement("a");
    a.href = rig.renderer.domElement.toDataURL("image/png");
    a.download = `${project.name.replace(/[^\w-]+/g, "_") || "plan"}-3d.png`;
    a.click();
  };

  const roof = project.roof;
  const topFloor = [...project.floors].sort((a, b) => b.level - a.level)[0];
  const topStyle = topFloor ? roofStyleFor(project, topFloor.id) : roof.style;
  /** The big Flat / Sloped buttons set the top floor, which is what most plans mean by "the roof". */
  /** Materials in use on sloped floors, so only those need a colour row. */
  const usedMaterials = (["tin", "slate"] as RoofMaterial[]).filter((m) => project.floors.some((f) => roofStyleFor(project, f.id) === "pitched" && roofMaterialFor(project, f.id) === m));
  /** Slate roofs are steeper in the hills, so the first slate roof nudges a gentle slope up. */
  const setFloorMaterial = (id: string, material: RoofMaterial) => {
    const first = material === "slate" && !usedMaterials.includes("slate");
    setRoof({ materials: { ...roof.materials, [id]: material }, ...(first && roof.pitch < 30 ? { pitch: 35 } : {}) });
  };
  const setTopRoof = (style: "flat" | "pitched") => {
    const floors = { ...roof.floors };
    if (topFloor) delete floors[topFloor.id];
    setRoof({ style, floors });
  };
  const chip = (on: boolean) => `h-9 rounded border px-3 text-xs font-medium ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900 text-slate-800 md:flex-row">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="3D preview" className="contents">
        <div className="relative min-h-0 flex-1">
          <div ref={hostRef} className="absolute inset-0" />
          {failed && (
            <p role="alert" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
              3D needs WebGL, which this browser or device has turned off.
            </p>
          )}
          {empty && !failed && <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">Draw some rooms first, then open 3D to walk around them.</p>}
          <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-slate-700">Drag to orbit · scroll or pinch to zoom · right-drag to pan</p>
        </div>
        <aside className="max-h-[42dvh] w-full shrink-0 overflow-y-auto bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-sm md:max-h-none md:w-72 md:pb-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">3D preview</h2>
            <button type="button" data-autofocus aria-label="Close 3D preview" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded text-slate-600 hover:bg-slate-100">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <AlignFloorsHint className="mb-3" />
          <DetectRoomsHint className="mb-3" />

          <fieldset className="mb-3">
            <legend className="mb-1 text-xs font-semibold text-slate-600">Walls</legend>
            <div className="flex flex-wrap gap-2">
              {([["full", "Full"], ["cutaway", "Cut-away"], ["plan", "Floor plan"]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={walls === id} onClick={() => setWalls(id)} className={chip(walls === id)}>
                  {label}
                </button>
              ))}
            </div>
            {walls !== "full" && <p className="mt-1 text-[11px] text-slate-500">Walls are lowered so you can see rooms, furniture and wiring. The roof is hidden. Tip: use Top view.</p>}
          </fieldset>

          <fieldset className="mb-3">
            <legend className="mb-1 text-xs font-semibold text-slate-600">Roof</legend>
            <div className="flex gap-2">
              <button type="button" aria-pressed={topStyle === "flat"} onClick={() => setTopRoof("flat")} className={chip(topStyle === "flat")}>
                Flat
              </button>
              <button type="button" aria-pressed={topStyle === "pitched"} onClick={() => setTopRoof("pitched")} className={chip(topStyle === "pitched")}>
                Sloped roof
              </button>
            </div>
            <div className="mt-2 text-[11px] font-semibold text-slate-600">Roof over each floor</div>
            <p className="text-[11px] text-slate-500">Covers rooms with nothing above them. Open terraces (room type Terrace) get a railing, not a roof.</p>
            <ul className="mt-1 space-y-1">
              {[...project.floors].sort((a, b) => b.level - a.level).map((f) => {
                const style = roofStyleFor(project, f.id);
                const material = roofMaterialFor(project, f.id);
                return (
                  <li key={f.id} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{f.name}</span>
                      <span className="flex gap-1">
                        <button type="button" aria-label={`${f.name} flat roof`} aria-pressed={style === "flat"} onClick={() => setRoof({ floors: { ...roof.floors, [f.id]: "flat" } })} className={chip(style === "flat")}>
                          Flat
                        </button>
                        <button type="button" aria-label={`${f.name} sloped roof`} aria-pressed={style === "pitched"} onClick={() => setRoof({ floors: { ...roof.floors, [f.id]: "pitched" } })} className={chip(style === "pitched")}>
                          Sloped
                        </button>
                      </span>
                    </div>
                    {style === "pitched" && (
                      <div className="mt-1 flex justify-end gap-1" role="group" aria-label={`${f.name} roof material`}>
                        {(["tin", "slate"] as RoofMaterial[]).map((m) => (
                          <button key={m} type="button" aria-label={`${f.name} ${m} roof`} aria-pressed={material === m} onClick={() => setFloorMaterial(f.id, m)} className={chip(material === m)}>
                            {m === "tin" ? "Tin sheet" : "Himachal slate"}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {project.floors.some((f) => roofStyleFor(project, f.id) === "pitched") && (
              <>
                {usedMaterials.map((m) => {
                  const current = m === "slate" ? roof.slateColor : roof.color;
                  return (
                    <div key={m} className="mt-2">
                      <div className="text-[11px] text-slate-500">{m === "slate" ? "Slate colour" : "Tin colour"}</div>
                      <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label={m === "slate" ? "Slate colour" : "Tin colour"}>
                        {(m === "slate" ? SLATE_COLORS : ROOF_COLORS).map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            aria-label={c.name}
                            aria-pressed={current === c.value}
                            title={c.name}
                            onClick={() => setRoof(m === "slate" ? { slateColor: c.value } : { color: c.value })}
                            className={`h-8 w-8 rounded-full border-2 ${current === c.value ? "border-slate-900 ring-2 ring-amber-400" : "border-white shadow ring-1 ring-slate-300"}`}
                            style={{ background: c.value }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
                <label className="mt-2 block text-xs text-slate-700">
                  Slope {roof.pitch}°
                  <input type="range" min={MIN_ROOF_PITCH} max={MAX_ROOF_PITCH} step={1} value={roof.pitch} onChange={(e) => setRoof({ pitch: Number(e.target.value) })} className="mt-1 block w-full" />
                </label>
              </>
            )}
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={roofOn && walls === "full"} disabled={walls !== "full"} onChange={(e) => setRoofOn(e.target.checked)} />
              Show roof (untick to look inside)
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={furnitureOn} onChange={(e) => setFurnitureOn(e.target.checked)} />
              Show furniture and fixtures
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={columnsOn} onChange={(e) => setColumnsOn(e.target.checked)} />
              Show columns (grey)
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={beamsOn} onChange={(e) => setBeamsOn(e.target.checked)} />
              Show beams (orange)
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={wiringOn} onChange={(e) => setWiringOn(e.target.checked)} />
              Show wiring: points and switch-to-light runs (red)
            </label>
          </fieldset>

          {total > 1 && (
            <fieldset className="mb-3">
              <legend className="mb-1 text-xs font-semibold text-slate-600">Floors shown</legend>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" aria-pressed={shown === n} onClick={() => setFloorsShown(n === total ? 0 : n)} className={chip(shown === n)}>
                    {n === total ? "All" : `Up to ${project.floors[n - 1]?.name ?? n}`}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="mb-3">
            <legend className="mb-1 text-xs font-semibold text-slate-600">View</legend>
            <div className="flex flex-wrap gap-2">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" onClick={() => frame(v.id)} className={chip(false)}>
                  {v.label}
                </button>
              ))}
              <button type="button" aria-pressed={spin} onClick={() => setSpin((s) => !s)} className={`${chip(spin)} inline-flex items-center gap-1`}>
                {spin ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
                360° spin
              </button>
              <button type="button" onClick={() => frame("front")} className={`${chip(false)} inline-flex items-center gap-1`}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
              </button>
            </div>
          </fieldset>

          <button type="button" onClick={saveImage} disabled={empty || failed} className="inline-flex h-9 items-center gap-1 rounded bg-amber-400 px-3 text-xs font-semibold text-slate-900 disabled:opacity-40">
            <Camera className="h-4 w-4" aria-hidden /> Save image
          </button>

          {structureOn && model.structure && (
            <p className="mt-3 rounded bg-slate-100 p-2 text-xs text-slate-700">
              Indicative frame: {model.structure.columns.length} columns, {model.structure.beams.length} beams in the plan. Walls turn see-through so you can read it. Open Design → Structure check for sizes and counts. Your structural engineer must design the real frame.
            </p>
          )}
          <p role="status" className="mt-3 text-xs text-slate-600">
            {empty ? "Nothing to show yet." : `${model.info.floors} of ${model.info.floorsTotal} floor${model.info.floorsTotal === 1 ? "" : "s"}${roofOn && walls === "full" ? `, ${model.info.roofSections} roof section${model.info.roofSections === 1 ? "" : "s"}, ${project.floors.some((f) => roofStyleFor(project, f.id) === "pitched") ? (usedMaterials.length === 1 && usedMaterials[0] === "slate" ? "sloped slate" : "sloped tin") : "flat"}` : ", roof hidden"}.`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Built from your plan: walls, doors, windows, balconies, roof, furniture, fixtures and electrical points. Furniture is simplified; wiring is drawn from your electrical points. Both start from your View-menu layers.</p>
        </aside>
      </div>
    </div>
  );
}
