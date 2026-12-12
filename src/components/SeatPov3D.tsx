"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Info,
  X,
} from "lucide-react";
import * as THREE from "three";
import {
  SREE_LEELA_MAHAL_CONFIG,
  type SeatDefinition,
} from "@/lib/seat-map";

interface SeatPov3DProps {
  seats: SeatDefinition[];
  focusedSeat: SeatDefinition | null;
  selectedSeats?: SeatDefinition[];
  onSelectSeat?: (seat: SeatDefinition) => void;
  eventTitle: string;
  onClose?: () => void;
  embeddedInOverlay?: boolean;
  externalResetSignal?: number;
  onFallback2D?: () => void;
}

function createScreenTexture(eventTitle: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 426;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(512, 170, 40, 512, 213, 540);
    grad.addColorStop(0, "#193829");
    grad.addColorStop(0.55, "#0d1612");
    grad.addColorStop(1, "#070908");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 426);

    // Subtle widescreen letterbox bars
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, 1024, 28);
    ctx.fillRect(0, 398, 1024, 28);

    ctx.textAlign = "center";
    ctx.fillStyle = "#B0B8B2";
    ctx.font = "600 18px Inter, Arial, sans-serif";
    ctx.fillText("JAI CINEMA PRESENTS", 512, 130);

    ctx.fillStyle = "#F5F5F2";
    ctx.font = "700 62px Georgia, serif";
    ctx.fillText(eventTitle.toUpperCase(), 512, 216);

    ctx.fillStyle = "#39C878";
    ctx.font = "600 22px Inter, Arial, sans-serif";
    ctx.fillText("VIZAG FAN SHOW  ·  TELUGU 2D", 512, 272);

    ctx.fillStyle = "#858D87";
    ctx.font = "500 16px monospace";
    ctx.fillText("SREE LEELA MAHAL 4K DOLBY ATMOS", 512, 326);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function CameraController({
  focusedSeat,
  lookOffset,
  resetSignal,
  fov,
}: {
  focusedSeat: SeatDefinition | null;
  lookOffset: { yaw: number; pitch: number };
  resetSignal: number;
  fov: number;
}) {
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(0, 3.6, 5.5));
  const lookTarget = useRef(
    new THREE.Vector3(
      0,
      SREE_LEELA_MAHAL_CONFIG.screenElevation,
      SREE_LEELA_MAHAL_CONFIG.screenZ
    )
  );

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    if (persp && typeof persp.updateProjectionMatrix === "function") {
      persp.fov = fov;
      persp.updateProjectionMatrix();
    }
  }, [camera, fov]);

  useEffect(() => {
    if (
      focusedSeat &&
      Number.isFinite(focusedSeat.worldX) &&
      Number.isFinite(focusedSeat.worldY) &&
      Number.isFinite(focusedSeat.worldZ)
    ) {
      targetPos.current.set(
        focusedSeat.worldX,
        focusedSeat.worldY + SREE_LEELA_MAHAL_CONFIG.seatedEyeHeight + 0.2,
        focusedSeat.worldZ
      );
    } else {
      targetPos.current.set(0, 3.6, 5.5);
    }
  }, [focusedSeat, resetSignal]);

  useFrame((_, delta) => {
    const step = Math.min(1, delta * 5.2);
    camera.position.lerp(targetPos.current, step);

    // Compute natural look target toward screen + controlled yaw/pitch offset
    const desiredLook = new THREE.Vector3(
      lookOffset.yaw * 10,
      SREE_LEELA_MAHAL_CONFIG.screenElevation + lookOffset.pitch * 6,
      SREE_LEELA_MAHAL_CONFIG.screenZ
    );
    lookTarget.current.lerp(desiredLook, step);
    camera.lookAt(lookTarget.current);
  });

  return null;
}

function InstancedCinemaChairs({
  seats,
  focusedSeat,
}: {
  seats: SeatDefinition[];
  focusedSeat: SeatDefinition | null;
}) {
  const cushionRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);
  const armRef = useRef<THREE.InstancedMesh>(null);

  const visibleSeats = useMemo(
    () => seats.filter((s) => s.tier !== "UNAVAILABLE"),
    [seats]
  );

  useEffect(() => {
    const cMesh = cushionRef.current;
    const bMesh = backRef.current;
    const aMesh = armRef.current;
    if (!cMesh || !bMesh || !aMesh) return;

    const dummy = new THREE.Object3D();
    const fcColor = new THREE.Color("#26302a");
    const scColor = new THREE.Color("#222724");
    const activeColor = new THREE.Color("#39C878");
    const armColor = new THREE.Color("#181c1a");

    visibleSeats.forEach((seat, idx) => {
      const isCurrent = focusedSeat?.id === seat.id;
      const baseColor = isCurrent
        ? activeColor
        : seat.section === "FIRST_CLASS"
        ? fcColor
        : scColor;

      // Cushion
      dummy.position.set(seat.worldX, seat.worldY + 0.16, seat.worldZ);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cMesh.setMatrixAt(idx, dummy.matrix);
      cMesh.setColorAt(idx, baseColor);

      // Reclined Seat Backrest
      dummy.position.set(seat.worldX, seat.worldY + 0.48, seat.worldZ + 0.2);
      dummy.rotation.set(0.14, 0, 0);
      dummy.updateMatrix();
      bMesh.setMatrixAt(idx, dummy.matrix);
      bMesh.setColorAt(idx, baseColor);

      // Armrests
      dummy.position.set(seat.worldX, seat.worldY + 0.3, seat.worldZ + 0.04);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      aMesh.setMatrixAt(idx, dummy.matrix);
      aMesh.setColorAt(idx, armColor);
    });

    for (const m of [cMesh, bMesh, aMesh]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [visibleSeats, focusedSeat]);

  return (
    <group>
      {/* Seat Cushions */}
      <instancedMesh
        ref={cushionRef}
        args={[undefined, undefined, visibleSeats.length]}
      >
        <boxGeometry args={[0.48, 0.16, 0.46]} />
        <meshStandardMaterial roughness={0.75} metalness={0.08} />
      </instancedMesh>

      {/* Seat Backs */}
      <instancedMesh
        ref={backRef}
        args={[undefined, undefined, visibleSeats.length]}
      >
        <boxGeometry args={[0.46, 0.54, 0.12]} />
        <meshStandardMaterial roughness={0.72} metalness={0.1} />
      </instancedMesh>

      {/* Armrest Frame */}
      <instancedMesh
        ref={armRef}
        args={[undefined, undefined, visibleSeats.length]}
      >
        <boxGeometry args={[0.56, 0.1, 0.38]} />
        <meshStandardMaterial roughness={0.55} metalness={0.25} />
      </instancedMesh>
    </group>
  );
}

function AuditoriumScene({
  seats,
  focusedSeat,
  eventTitle,
  lookOffset,
  resetSignal,
  fov,
}: {
  seats: SeatDefinition[];
  focusedSeat: SeatDefinition | null;
  eventTitle: string;
  lookOffset: { yaw: number; pitch: number };
  resetSignal: number;
  fov: number;
}) {
  const { screenWidth, screenHeight, screenElevation, screenZ } =
    SREE_LEELA_MAHAL_CONFIG;

  const screenTexture = useMemo(
    () => createScreenTexture(eventTitle),
    [eventTitle]
  );

  useEffect(() => {
    return () => {
      screenTexture.dispose();
    };
  }, [screenTexture]);

  return (
    <>
      <color attach="background" args={["#0b0e0c"]} />
      <fog attach="fog" args={["#0b0e0c", 22, 54]} />

      {/* Balanced Realistic Cinema Illumination */}
      <hemisphereLight args={["#dbe5df", "#171c19", 1.1]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 14, 10]} intensity={0.85} color="#f5f5f2" />
      <pointLight
        position={[0, screenElevation + 0.5, screenZ + 5]}
        intensity={2.4}
        distance={32}
        color="#d8e8df"
      />
      {/* Subtle Aisle Strip Lights */}
      <pointLight position={[-5.2, 2.2, 4]} intensity={0.9} color="#39C878" />
      <pointLight position={[5.2, 2.2, 4]} intensity={0.9} color="#39C878" />

      {/* Widescreen Cinema Screen with Artwork Texture */}
      <group position={[0, screenElevation, screenZ]}>
        <mesh>
          <planeGeometry args={[screenWidth, screenHeight]} />
          <meshStandardMaterial
            map={screenTexture}
            emissiveMap={screenTexture}
            emissive="#ffffff"
            emissiveIntensity={0.62}
            roughness={0.45}
          />
        </mesh>
        {/* Screen Bezel Frame */}
        <mesh position={[0, 0, -0.08]}>
          <boxGeometry args={[screenWidth + 0.7, screenHeight + 0.7, 0.12]} />
          <meshStandardMaterial color="#121614" roughness={0.6} />
        </mesh>
      </group>

      {/* Tiered Sloped Auditorium Floor (slopes UP toward +Z rear, DOWN toward -Z screen) */}
      <mesh
        rotation={[-Math.PI / 2 - 0.258, 0, 0]}
        position={[0, 2.4, 4.5]}
      >
        <planeGeometry args={[28, 36]} />
        <meshStandardMaterial color="#141816" roughness={0.9} />
      </mesh>

      {/* Left & Right Acoustic Side Walls */}
      <mesh position={[-13.5, 5.5, 3]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[38, 14]} />
        <meshStandardMaterial color="#151a17" roughness={0.85} />
      </mesh>
      <mesh position={[13.5, 5.5, 3]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[38, 14]} />
        <meshStandardMaterial color="#151a17" roughness={0.85} />
      </mesh>

      {/* Ceiling */}
      <mesh position={[0, 12, 3]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 38]} />
        <meshStandardMaterial color="#0f1311" roughness={0.95} />
      </mesh>

      <InstancedCinemaChairs seats={seats} focusedSeat={focusedSeat} />

      <CameraController
        focusedSeat={focusedSeat}
        lookOffset={lookOffset}
        resetSignal={resetSignal}
        fov={fov}
      />
    </>
  );
}

export function SeatPov3D({
  seats,
  focusedSeat,
  selectedSeats = [],
  onSelectSeat,
  eventTitle,
  onClose,
  embeddedInOverlay = false,
  externalResetSignal = 0,
  onFallback2D,
}: SeatPov3DProps) {
  const [webglError, setWebglError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [fov, setFov] = useState(50);
  const [lookOffset, setLookOffset] = useState({ yaw: 0, pitch: 0 });
  const dragRef = useRef<{
    active: boolean;
    x: number;
    y: number;
  }>({ active: false, x: 0, y: 0 });

  useEffect(() => {
    if (externalResetSignal > 0) {
      setLookOffset({ yaw: 0, pitch: 0 });
      setFov(50);
      setResetSignal((n) => n + 1);
    }
  }, [externalResetSignal]);

  function handleReset() {
    setLookOffset({ yaw: 0, pitch: 0 });
    setFov(50);
    setResetSignal((n) => n + 1);
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    setFov((prev) =>
      Math.max(42, Math.min(68, prev + (e.deltaY > 0 ? 2 : -2)))
    );
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    setLookOffset((prev) => ({
      yaw: Math.max(-0.85, Math.min(0.85, prev.yaw - dx * 0.004)),
      pitch: Math.max(-0.45, Math.min(0.45, prev.pitch + dy * 0.004)),
    }));
  }

  function handlePointerUp() {
    dragRef.current.active = false;
  }

  const currentIndex = focusedSeat
    ? selectedSeats.findIndex((s) => s.id === focusedSeat.id)
    : -1;

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-[#262c28] bg-[#101311] p-6 text-center text-xs text-[#B0B8B2]">
        <p className="text-sm font-medium text-[#F5F5F2]">
          3D Preview Unavailable on This Device
        </p>
        <p className="mt-1">
          {focusedSeat
            ? `${focusedSeat.displayLabel} (${focusedSeat.id})`
            : "Select a seat to view its row position."}
        </p>
        {onFallback2D && (
          <button
            type="button"
            onClick={onFallback2D}
            className="mt-4 rounded-lg bg-[#39C878] px-4 py-2 text-xs font-semibold text-[#080A09]"
          >
            Switch to 2D Cinema View
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        embeddedInOverlay
          ? "flex h-full w-full flex-col overflow-hidden bg-[#080A09]"
          : fullscreen
          ? "fixed inset-0 z-[9999] flex flex-col bg-[#080A09]"
          : "overflow-hidden rounded-xl border border-[#262c28] bg-[#0B0E0C]"
      }
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        className={
          embeddedInOverlay || fullscreen
            ? "relative flex-1 cursor-grab active:cursor-grabbing touch-none"
            : "relative aspect-video w-full cursor-grab active:cursor-grabbing touch-none"
        }
      >
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 3.6, 5.5], fov: 50 }}
          gl={{
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.35,
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener("webglcontextlost", () =>
              setWebglError(true)
            );
          }}
        >
          <AuditoriumScene
            seats={seats}
            focusedSeat={focusedSeat}
            eventTitle={eventTitle}
            lookOffset={lookOffset}
            resetSignal={resetSignal}
            fov={fov}
          />
        </Canvas>

        {/* Top Left Seat Badge */}
        {!embeddedInOverlay && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-[#080A09]/85 px-2.5 py-1 text-[11px] font-medium text-[#F5F5F2] backdrop-blur-sm">
            {focusedSeat
              ? `View from ${focusedSeat.displayLabel}`
              : "Select a seat to preview POV"}
          </div>
        )}

        {/* Top Right Controls */}
        {!embeddedInOverlay && (
          <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset camera"
              title="Reset camera"
              className="rounded-md bg-[#080A09]/85 p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              aria-label={fullscreen ? "Exit fullscreen" : "Expand 3D view"}
              title={fullscreen ? "Exit fullscreen" : "Expand 3D view"}
              className="rounded-md bg-[#080A09]/85 p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
            >
              {fullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            {fullscreen && onClose && (
              <button
                type="button"
                onClick={() => {
                  setFullscreen(false);
                  onClose();
                }}
                aria-label="Close 3D preview"
                className="rounded-md bg-[#080A09]/85 p-1.5 text-[#B0B8B2] hover:text-[#F5F5F2]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {embeddedInOverlay && (
          <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-[#262c28] bg-[#080A09]/85 px-3 py-1.5 text-[11px] text-[#B0B8B2] backdrop-blur">
            Drag to look around &middot; Scroll to adjust FOV ({fov}°)
          </div>
        )}

        {/* Selected Seat Switcher */}
        {selectedSeats.length > 1 && onSelectSeat && (
          <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-[#080A09]/85 px-2.5 py-1 text-xs backdrop-blur-sm">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() =>
                currentIndex > 0 && onSelectSeat(selectedSeats[currentIndex - 1])
              }
              aria-label="Previous selected seat"
              className="text-[#B0B8B2] hover:text-[#F5F5F2] disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-[11px] text-[#39C878]">
              {focusedSeat ? `${focusedSeat.row}${focusedSeat.col}` : "POV"}
            </span>
            <button
              type="button"
              disabled={
                currentIndex < 0 || currentIndex >= selectedSeats.length - 1
              }
              onClick={() =>
                currentIndex < selectedSeats.length - 1 &&
                onSelectSeat(selectedSeats[currentIndex + 1])
              }
              aria-label="Next selected seat"
              className="text-[#B0B8B2] hover:text-[#F5F5F2] disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Concise Disclaimer + Accessible Info Toggle */}
      <div className="flex items-center justify-between border-t border-[#262c28] bg-[#101311] px-3 py-1.5 text-[11px] text-[#858D87]">
        <span>Illustrative seat view.</span>
        <button
          type="button"
          onClick={() => setShowInfo((s) => !s)}
          aria-label="3D accuracy information"
          className="flex items-center gap-1 text-[#B0B8B2] hover:text-[#F5F5F2]"
        >
          <Info className="h-3 w-3" />
        </button>
      </div>
      {showInfo && (
        <div className="border-t border-[#262c28] bg-[#080A09] px-3 py-2 text-[11px] text-[#858D87]">
          Drag inside the preview to look around. Physical auditorium dimensions
          are illustrative until verified measurements are supplied.
        </div>
      )}
    </div>
  );
}
