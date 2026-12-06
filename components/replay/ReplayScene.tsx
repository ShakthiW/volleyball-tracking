"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { CanvasTexture, DoubleSide, SRGBColorSpace, type Group, type Mesh } from "three";
import { actorAt, ballAt, BALL_R, beatAt, type Actor, type Replay } from "@/lib/engine/replay";
import type { Pt, Side } from "@/lib/engine/types";

// Loaded only when a replay opens (see ReplayDialog), so three.js never weighs on the live court.
// World frame: X along the court (net at 0, home half negative), Z across it, Y up. One unit is one metre.

export type View = "broadcast" | "behind" | "top";

/** How the dialog steers the replay. The scene owns the clock; these only change it. */
export interface Controls {
  play(): void;
  pause(): void;
  seek(t: number): void;
  setSpeed(speed: number): void;
  isPlaying(): boolean;
}

interface Props {
  replay: Replay;
  colors: Record<Side, string>;
  /** role letters by player key ("home:7"), drawn on the jersey badge */
  roles?: Record<string, string | null>;
  view: View;
  /** the team whose attack the "behind" camera looks over */
  behind: Side;
  /** called with fresh controls whenever a replay is loaded; `replay` says which one they steer */
  onReady: (c: Controls, replay: Replay) => void;
  onBeat: (touch: number) => void;
  onTick: (t: number) => void;
  onEnd: () => void;
}

const W = (p: Pt, h = 0): [number, number, number] => [p.x - 9, h, p.y - 4.5];

export default function ReplayScene(p: Props) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 42, near: 0.1, far: 200, position: [0, 8, 16] }}
      fallback={<p className="p-6 text-center text-[#cfdcff]">3D replay needs WebGL, which this browser has turned off.</p>}
    >
      <color attach="background" args={["#0f2a5e"]} />
      <hemisphereLight args={["#ffffff", "#2a3a66", 1.1]} />
      <directionalLight position={[-6, 16, 9]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={10} shadow-camera-bottom={-10} />
      <Court />
      <Stage {...p} />
      <CameraRig view={p.view} behind={p.behind} />
    </Canvas>
  );
}

/** Players and ball, moved every frame from the timeline without re-rendering React. */
function Stage({ replay, colors, roles, onReady, onBeat, onTick, onEnd }: Props) {
  const clock = useRef({ t: 0, playing: false, speed: 1 });
  const players = useRef<(Group | null)[]>([]);
  const ball = useRef<Mesh>(null);
  const shadow = useRef<Mesh>(null);
  const beat = useRef(-2);

  // a new rally starts from the beginning
  useEffect(() => {
    clock.current.t = 0;
    clock.current.playing = false;
  }, [replay]);

  useEffect(() => {
    const c = clock.current;
    onReady({
      play: () => {
        if (c.t >= replay.duration) c.t = 0;
        c.playing = true;
      },
      pause: () => void (c.playing = false),
      seek: (t) => void (c.t = Math.max(0, Math.min(replay.duration, t))),
      setSpeed: (v) => void (c.speed = v),
      isPlaying: () => c.playing,
    }, replay);
  }, [replay, onReady]);

  useFrame((_, dt) => {
    const c = clock.current;
    if (c.playing) {
      c.t = Math.min(replay.duration, c.t + Math.min(dt, 0.05) * c.speed);
      if (c.t >= replay.duration) {
        c.playing = false;
        onEnd();
      }
    }
    replay.actors.forEach((a, i) => {
      const g = players.current[i];
      if (!g) return;
      const { p, lift } = actorAt(a, c.t);
      g.position.set(p.x - 9, lift, p.y - 4.5);
    });
    const b = ballAt(replay, c.t);
    if (b && ball.current && shadow.current) {
      ball.current.position.set(b.x - 9, b.h, b.y - 4.5);
      shadow.current.position.set(b.x - 9, 0.006, b.y - 4.5);
      const s = Math.max(0.4, 1 - b.h / 10);
      shadow.current.scale.set(s, s, s);
    }
    const now = beatAt(replay, c.t);
    if (now !== beat.current) {
      beat.current = now;
      onBeat(now);
    }
    onTick(c.t);
  });

  return (
    <>
      {replay.actors.map((a, i) => (
        <Player key={a.key} actor={a} color={colors[a.side]} role={roles?.[a.key] ?? null} onRef={(g) => void (players.current[i] = g)} />
      ))}
      {/* drawn last and over everything: the ball is what the coach follows, so no badge or player may hide it */}
      <mesh ref={ball} castShadow renderOrder={20}>
        <sphereGeometry args={[BALL_R * 1.4, 24, 16]} />
        <meshStandardMaterial color="#ffd23f" roughness={0.35} emissive="#ffd23f" emissiveIntensity={0.35} transparent depthTest={false} />
      </mesh>
      {/* a soft spot under the ball makes its height readable from any angle */}
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.22, 24]} />
        <meshBasicMaterial color="#0d1b33" transparent opacity={0.45} />
      </mesh>
    </>
  );
}

function Court() {
  const lines: [number, number, number, number][] = [
    [0, 0, 18, 0],
    [0, 9, 18, 9],
    [0, 0, 0, 9],
    [18, 0, 18, 9],
    [9, 0, 9, 9],
    [6, 0, 6, 9],
    [12, 0, 12, 9],
  ];
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[34, 22]} />
        <meshStandardMaterial color="#1c4fa3" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002} receiveShadow>
        <planeGeometry args={[18, 9]} />
        <meshStandardMaterial color="#ef8a3a" roughness={0.85} />
      </mesh>
      {lines.map(([x1, y1, x2, y2], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={W({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, 0.004)}>
          <planeGeometry args={[Math.abs(x2 - x1) || 0.05, Math.abs(y2 - y1) || 0.05]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
      {/* net: mesh panel, white top tape, posts and antennae */}
      <mesh position={[0, 1.93, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[10, 1]} />
        <meshStandardMaterial color="#0b1222" transparent opacity={0.5} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 2.41, 0]}>
        <boxGeometry args={[0.04, 0.07, 10]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {[-5.2, 5.2].map((z) => (
        <mesh key={z} position={[0, 1.27, z]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 2.55, 12]} />
          <meshStandardMaterial color="#e5e7eb" />
        </mesh>
      ))}
      {[-4.5, 4.5].map((z) => (
        <mesh key={z} position={[0, 2.43 + 0.4, z]}>
          <cylinderGeometry args={[0.01, 0.01, 1.8, 6]} />
          <meshStandardMaterial color="#d7263d" />
        </mesh>
      ))}
    </group>
  );
}

/** A jersey number on a round badge, drawn once into a texture. */
function useBadge(n: number, bg: string, fg: string, role: string | null) {
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const c = cv.getContext("2d")!;
    c.fillStyle = bg;
    c.beginPath();
    c.arc(64, 64, 56, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = fg;
    c.lineWidth = 8;
    c.stroke();
    c.fillStyle = fg;
    c.font = "800 64px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(n), 64, 70);
    if (role) {
      // the role letter in a small navy disc on the badge's lower right, as on the flat court
      c.fillStyle = "#0d1b33";
      c.strokeStyle = "#ffffff";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(100, 100, 24, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#ffffff";
      c.font = "800 30px system-ui, sans-serif";
      c.fillText(role, 100, 102);
    }
    const t = new CanvasTexture(cv);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [n, bg, fg, role]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function Player({ actor, color, role, onRef }: { actor: Actor; color: string; role: string | null; onRef: (g: Group | null) => void }) {
  const shirt = actor.libero ? "#ffffff" : color;
  const badge = useBadge(actor.jersey, shirt, actor.libero ? color : "#ffffff", role);
  const start = actorAt(actor, 0).p;
  return (
    <group ref={onRef} position={W(start)}>
      <mesh position-y={0.35} castShadow>
        <cylinderGeometry args={[0.19, 0.16, 0.7, 12]} />
        <meshStandardMaterial color="#e8eef9" roughness={0.7} />
      </mesh>
      <mesh position-y={1.05} castShadow>
        <cylinderGeometry args={[0.22, 0.25, 0.75, 16]} />
        <meshStandardMaterial color={shirt} roughness={0.6} />
      </mesh>
      <mesh position-y={1.62} castShadow>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial color="#b98263" roughness={0.8} />
      </mesh>
      <sprite position-y={2.2} scale={[0.62, 0.62, 1]}>
        <spriteMaterial map={badge} depthTest={false} />
      </sprite>
    </group>
  );
}

function CameraRig({ view, behind }: { view: View; behind: Side }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const portrait = size.width < size.height;
  useEffect(() => {
    const c = controls.current;
    const sign = behind === "home" ? -1 : 1;
    let pos: [number, number, number];
    let target: [number, number, number];
    if (view === "top") {
      // on a phone held upright, run the court up the screen, with room for the server behind the end line
      pos = portrait ? [0.01, 31, 0] : [0, 24, 0.01];
      target = [0, 0, 0];
    } else if (view === "behind") {
      pos = [sign * (portrait ? 17 : 15), portrait ? 10 : 6, 0];
      target = [-sign * 3, 0.8, 0];
    } else {
      pos = portrait ? [-21, 15, 0.01] : [0, 8, 16];
      target = portrait ? [0.5, 0, 0] : [0, 1.2, 0];
    }
    camera.position.set(...pos);
    if (c) {
      c.target.set(...target);
      c.update();
    } else camera.lookAt(...target);
  }, [view, behind, portrait, camera]);
  return <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={4} maxDistance={40} maxPolarAngle={Math.PI / 2.05} />;
}
