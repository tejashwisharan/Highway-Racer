import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { Trophy, Play, RotateCcw, Flag, Skull } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Constants
const ROAD_WIDTH = 24;
const LANES = 4;
const LANE_WIDTH = ROAD_WIDTH / LANES;
const FINISH_Z = -10000;
const CAR_WIDTH = 2;
const CAR_LENGTH = 4.5;
const TRAFFIC_SPEED = 60;
const MAX_TRAFFIC = 40;

type GameStatus = 'start' | 'playing' | 'crashed' | 'won' | 'lost';

interface CarState {
  id: string;
  x: number;
  z: number;
  speed: number;
  maxSpeed: number;
  lane: number;
  targetLane?: number;
  color: string;
  isPlayer?: boolean;
  difficulty?: 'low' | 'medium' | 'high';
  active?: boolean;
}

const createInitialState = () => ({
  status: 'start' as GameStatus,
  player: { id: 'player', x: -LANE_WIDTH / 2, z: 0, speed: 0, maxSpeed: 200, lane: 1, color: '#ef4444', isPlayer: true, active: true },
  opponents: [
    { id: 'low', x: -LANE_WIDTH * 1.5, z: 0, speed: 0, maxSpeed: 140, lane: 0, color: '#22c55e', difficulty: 'low' as const, active: true },
    { id: 'medium', x: LANE_WIDTH / 2, z: 0, speed: 0, maxSpeed: 165, lane: 2, color: '#3b82f6', difficulty: 'medium' as const, active: true },
    { id: 'high', x: LANE_WIDTH * 1.5, z: 0, speed: 0, maxSpeed: 190, lane: 3, color: '#a855f7', difficulty: 'high' as const, active: true }
  ],
  traffic: Array.from({ length: MAX_TRAFFIC }).map((_, i) => ({
    id: `traffic_${i}`, x: 0, z: 1000, speed: 0, maxSpeed: 0, lane: 0, color: '#64748b', active: false
  })),
  keys: { ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false, w: false, a: false, s: false, d: false },
  lastTrafficSpawnZ: -200
});

const Car = ({ carState }: { carState: CarState }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) {
      ref.current.position.x = carState.x;
      ref.current.position.z = carState.z;
      ref.current.visible = carState.active !== false;
    }
  });

  return (
    <group ref={ref}>
      {/* Shadow */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[CAR_WIDTH + 0.5, CAR_LENGTH + 0.5]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.5} />
      </mesh>
      {/* Body */}
      <mesh position={[0, 0.75, 0]} castShadow>
        <boxGeometry args={[CAR_WIDTH, 1.5, CAR_LENGTH]} />
        <meshStandardMaterial color={carState.color} />
      </mesh>
      {/* Windshield */}
      <mesh position={[0, 1.2, 0.5]} rotation={[0.3, 0, 0]}>
        <boxGeometry args={[CAR_WIDTH - 0.2, 0.6, 1.5]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
    </group>
  );
};

const Scenery = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 400; i++) {
      const x = (Math.random() > 0.5 ? 1 : -1) * (ROAD_WIDTH / 2 + 5 + Math.random() * 60);
      const z = -Math.random() * Math.abs(FINISH_Z);
      const scaleY = 2 + Math.random() * 8;
      dummy.position.set(x, scaleY / 2, z);
      dummy.scale.set(2 + Math.random() * 2, scaleY, 2 + Math.random() * 2);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
      meshRef.current.setColorAt(i, new THREE.Color(['#15803d', '#166534', '#14532d', '#064e3b'][Math.floor(Math.random() * 4)]));
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, 400]} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
};

const Road = () => {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 512);
    
    ctx.fillStyle = '#cbd5e1';
    for (let i = 1; i < LANES; i++) {
      const x = (i / LANES) * 512;
      for (let y = 0; y < 512; y += 64) {
        ctx.fillRect(x - 4, y, 8, 32);
      }
    }
    
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, Math.abs(FINISH_Z) / 20);
    tex.needsUpdate = true;
    setTexture(tex);
  }, []);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, FINISH_Z / 2]} receiveShadow>
      <planeGeometry args={[ROAD_WIDTH, Math.abs(FINISH_Z) + 200]} />
      {texture ? (
        <meshStandardMaterial map={texture} />
      ) : (
        <meshStandardMaterial color="#1e293b" />
      )}
    </mesh>
  );
};

const FinishLine = () => {
  return (
    <group position={[0, 0.01, FINISH_Z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROAD_WIDTH, 4]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[ROAD_WIDTH, 2]} />
        <meshStandardMaterial color="#000000" />
      </mesh>
      <mesh position={[0, 8, 0]} castShadow>
        <boxGeometry args={[ROAD_WIDTH + 4, 2, 1]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
      <mesh position={[-ROAD_WIDTH / 2 - 1, 4, 0]} castShadow>
        <boxGeometry args={[1, 8, 1]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[ROAD_WIDTH / 2 + 1, 4, 0]} castShadow>
        <boxGeometry args={[1, 8, 1]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
    </group>
  );
};

const GameScene = ({ gameState, setUiState, speedRef, posRef, distRef }: any) => {
  const cameraTarget = useRef(new THREE.Vector3());
  const cameraPos = useRef(new THREE.Vector3());

  useFrame((state, delta) => {
    const s = gameState.current;
    if (s.status !== 'playing') return;

    const dt = Math.min(delta, 0.1);
    const p = s.player;

    // --- Player Controls ---
    if (s.keys.ArrowUp || s.keys.w) {
      p.speed += 80 * dt;
    } else if (s.keys.ArrowDown || s.keys.s) {
      p.speed -= 150 * dt;
    } else {
      p.speed -= 30 * dt; // friction
    }
    p.speed = Math.max(0, Math.min(p.speed, p.maxSpeed));

    if (s.keys.ArrowLeft || s.keys.a) {
      p.x -= 20 * dt * (Math.max(p.speed, 20) / p.maxSpeed);
    }
    if (s.keys.ArrowRight || s.keys.d) {
      p.x += 20 * dt * (Math.max(p.speed, 20) / p.maxSpeed);
    }
    p.x = Math.max(-ROAD_WIDTH / 2 + CAR_WIDTH / 2, Math.min(ROAD_WIDTH / 2 - CAR_WIDTH / 2, p.x));
    p.z -= p.speed * dt;

    // --- Opponents AI ---
    s.opponents.forEach((opp: CarState) => {
      opp.speed += 50 * dt;
      opp.speed = Math.max(0, Math.min(opp.speed, opp.maxSpeed));
      
      const lookAhead = opp.difficulty === 'high' ? 150 : opp.difficulty === 'medium' ? 100 : 60;
      
      const blockedByTraffic = s.traffic.some((t: CarState) => 
        t.active && t.z < opp.z && t.z > opp.z - lookAhead && Math.abs(t.x - opp.x) < LANE_WIDTH * 0.8
      );
      const blockedByPlayer = p.z < opp.z && p.z > opp.z - lookAhead && Math.abs(p.x - opp.x) < LANE_WIDTH * 0.8;
      const blockedByOtherOpp = s.opponents.some((o: CarState) => 
        o !== opp && o.z < opp.z && o.z > opp.z - lookAhead && Math.abs(o.x - opp.x) < LANE_WIDTH * 0.8
      );

      if (blockedByTraffic || blockedByPlayer || blockedByOtherOpp) {
        opp.speed -= 80 * dt;
        
        if (opp.targetLane === undefined) {
          const currentLane = Math.floor((opp.x + ROAD_WIDTH / 2) / LANE_WIDTH);
          const possibleLanes = [];
          if (currentLane > 0) possibleLanes.push(currentLane - 1);
          if (currentLane < LANES - 1) possibleLanes.push(currentLane + 1);
          
          const freeLanes = possibleLanes.filter(l => {
            const laneX = -ROAD_WIDTH / 2 + l * LANE_WIDTH + LANE_WIDTH / 2;
            const hasTraffic = s.traffic.some((t: CarState) => t.active && t.z < opp.z + 20 && t.z > opp.z - lookAhead && Math.abs(t.x - laneX) < LANE_WIDTH * 0.8);
            const hasPlayer = p.z < opp.z + 20 && p.z > opp.z - lookAhead && Math.abs(p.x - laneX) < LANE_WIDTH * 0.8;
            return !hasTraffic && !hasPlayer;
          });
          
          if (freeLanes.length > 0) {
            opp.targetLane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
          }
        }
      } else {
        opp.targetLane = undefined;
      }

      if (opp.targetLane !== undefined) {
        const targetX = -ROAD_WIDTH / 2 + opp.targetLane * LANE_WIDTH + LANE_WIDTH / 2;
        const laneChangeSpeed = opp.difficulty === 'high' ? 25 : opp.difficulty === 'medium' ? 18 : 12;
        if (opp.x < targetX) opp.x += laneChangeSpeed * dt;
        if (opp.x > targetX) opp.x -= laneChangeSpeed * dt;
        if (Math.abs(opp.x - targetX) < 0.5) {
          opp.x = targetX;
          opp.targetLane = undefined;
        }
      }

      opp.z -= opp.speed * dt;
    });

    // --- Traffic ---
    const furthestZ = Math.min(p.z, ...s.opponents.map((o: CarState) => o.z));
    const slowestZ = Math.max(p.z, ...s.opponents.map((o: CarState) => o.z));

    if (furthestZ < s.lastTrafficSpawnZ - 80) {
      s.lastTrafficSpawnZ -= 80;
      const inactive = s.traffic.filter((t: CarState) => !t.active);
      const numCars = Math.random() > 0.3 ? 2 : 1;
      for (let i = 0; i < numCars; i++) {
        if (inactive[i]) {
          const t = inactive[i];
          t.active = true;
          t.lane = Math.floor(Math.random() * LANES);
          t.x = -ROAD_WIDTH / 2 + t.lane * LANE_WIDTH + LANE_WIDTH / 2;
          t.z = s.lastTrafficSpawnZ - Math.random() * 40;
          t.speed = TRAFFIC_SPEED + Math.random() * 20;
          t.color = ['#64748b', '#475569', '#334155', '#94a3b8'][Math.floor(Math.random() * 4)];
        }
      }
    }

    s.traffic.forEach((t: CarState) => {
      if (!t.active) return;
      t.z -= t.speed * dt;
      if (t.z > slowestZ + 100) {
        t.active = false;
        t.z = 1000;
      }
    });

    // --- Collisions ---
    const checkCollision = (a: CarState, b: CarState) => {
      return Math.abs(a.x - b.x) < CAR_WIDTH * 0.9 && Math.abs(a.z - b.z) < CAR_LENGTH * 0.9;
    };

    if (s.traffic.some((t: CarState) => t.active && checkCollision(p, t))) {
      s.status = 'crashed';
      setUiState('crashed');
    }

    s.opponents.forEach((opp: CarState) => {
      if (checkCollision(p, opp)) {
        p.speed *= 0.5;
        opp.speed *= 1.1;
        p.x += (p.x > opp.x ? 1 : -1) * 2;
      }
    });

    // --- Win/Loss ---
    if (p.z <= FINISH_Z) {
      s.status = 'won';
      setUiState('won');
    } else {
      const winningOpponent = s.opponents.find((o: CarState) => o.z <= FINISH_Z);
      if (winningOpponent) {
        s.status = 'lost';
        setUiState('lost');
      }
    }

    // --- Camera ---
    cameraPos.current.lerp(new THREE.Vector3(p.x * 0.3, 6, p.z + 15), 0.1);
    state.camera.position.copy(cameraPos.current);
    
    cameraTarget.current.lerp(new THREE.Vector3(p.x * 0.5, 0, p.z - 30), 0.1);
    state.camera.lookAt(cameraTarget.current);

    // --- HUD Updates ---
    if (speedRef.current) speedRef.current.innerText = `${Math.floor(p.speed)} MPH`;
    if (distRef.current) distRef.current.innerText = `${Math.max(0, Math.floor(Math.abs(FINISH_Z - p.z)))}m`;
    if (posRef.current) {
      const allCars = [p, ...s.opponents].sort((a, b) => a.z - b.z);
      const position = allCars.indexOf(p) + 1;
      posRef.current.innerText = `POS: ${position}/${allCars.length}`;
    }
  });

  return null;
};

export default function RacingGame3D() {
  const [uiState, setUiState] = useState<GameStatus>('start');
  const gameState = useRef(createInitialState());
  
  const speedRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<HTMLDivElement>(null);
  const distRef = useRef<HTMLDivElement>(null);

  const startGame = () => {
    gameState.current = createInitialState();
    gameState.current.status = 'playing';
    setUiState('playing');
  };

  useEffect(() => {
    const codeMap: Record<string, string> = {
      ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
      KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd'
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = codeMap[e.code];
      if (key && gameState.current.keys.hasOwnProperty(key)) {
        gameState.current.keys[key] = true;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const key = codeMap[e.code];
      if (key && gameState.current.keys.hasOwnProperty(key)) {
        gameState.current.keys[key] = false;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return (
    <div className="w-full h-[100dvh] relative overflow-hidden bg-sky-200 select-none">
      <Canvas shadows camera={{ position: [0, 5, 10], fov: 60 }}>
        <Sky sunPosition={[100, 20, 100]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[50, 100, 50]} castShadow intensity={1.5} shadow-mapSize={[2048, 2048]} />
        
        <Road />
        <FinishLine />
        <Scenery />

        <Car carState={gameState.current.player} />
        {gameState.current.opponents.map(opp => <Car key={opp.id} carState={opp} />)}
        {gameState.current.traffic.map(t => <Car key={t.id} carState={t} />)}

        <GameScene 
          gameState={gameState} 
          setUiState={setUiState} 
          speedRef={speedRef} 
          posRef={posRef} 
          distRef={distRef} 
        />
      </Canvas>

      {/* HUD */}
      {uiState === 'playing' && (
        <div className="absolute top-4 left-4 right-4 flex justify-between pointer-events-none">
          <div className="bg-neutral-900/80 backdrop-blur text-white p-4 rounded-xl border border-neutral-700 shadow-lg">
            <div ref={speedRef} className="text-3xl font-black text-sky-400 italic">0 MPH</div>
            <div ref={posRef} className="text-lg font-bold text-neutral-300">POS: 1/4</div>
          </div>
          <div className="bg-neutral-900/80 backdrop-blur text-white p-4 rounded-xl border border-neutral-700 shadow-lg text-right">
            <div className="text-sm font-bold text-neutral-400 mb-1">FINISH LINE</div>
            <div ref={distRef} className="text-2xl font-black text-yellow-400">10000m</div>
          </div>
        </div>
      )}

      {/* Touch Controls */}
      {uiState === 'playing' && (
        <div className="absolute bottom-8 left-4 right-4 flex justify-between gap-4 z-10 md:hidden">
          <div className="flex gap-2">
            <button 
              className="w-16 h-16 bg-neutral-900/50 backdrop-blur rounded-full text-white flex items-center justify-center active:bg-neutral-700"
              onPointerDown={(e) => { e.preventDefault(); gameState.current.keys.ArrowLeft = true; }}
              onPointerUp={(e) => { e.preventDefault(); gameState.current.keys.ArrowLeft = false; }}
              onPointerLeave={() => gameState.current.keys.ArrowLeft = false}
            >←</button>
            <button 
              className="w-16 h-16 bg-neutral-900/50 backdrop-blur rounded-full text-white flex items-center justify-center active:bg-neutral-700"
              onPointerDown={(e) => { e.preventDefault(); gameState.current.keys.ArrowRight = true; }}
              onPointerUp={(e) => { e.preventDefault(); gameState.current.keys.ArrowRight = false; }}
              onPointerLeave={() => gameState.current.keys.ArrowRight = false}
            >→</button>
          </div>
          <div className="flex gap-2">
            <button 
              className="w-16 h-16 bg-red-500/50 backdrop-blur rounded-full text-white flex items-center justify-center active:bg-red-600"
              onPointerDown={(e) => { e.preventDefault(); gameState.current.keys.ArrowDown = true; }}
              onPointerUp={(e) => { e.preventDefault(); gameState.current.keys.ArrowDown = false; }}
              onPointerLeave={() => gameState.current.keys.ArrowDown = false}
            >BRAKE</button>
            <button 
              className="w-16 h-16 bg-green-500/50 backdrop-blur rounded-full text-white flex items-center justify-center active:bg-green-600"
              onPointerDown={(e) => { e.preventDefault(); gameState.current.keys.ArrowUp = true; }}
              onPointerUp={(e) => { e.preventDefault(); gameState.current.keys.ArrowUp = false; }}
              onPointerLeave={() => gameState.current.keys.ArrowUp = false}
            >GAS</button>
          </div>
        </div>
      )}

      {/* Overlays */}
      <AnimatePresence>
        {uiState === 'start' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-neutral-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-20"
          >
            <motion.div
              initial={{ y: -50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.5 }}
            >
              <h1 className="text-5xl sm:text-7xl font-black text-white italic tracking-wider mb-2 transform -skew-x-12 drop-shadow-lg">
                HIGHWAY<br/><span className="text-sky-500">3D</span>
              </h1>
            </motion.div>
            
            <p className="text-neutral-300 mb-8 font-medium text-lg max-w-md">
              Race to the finish line! Beat the <span className="text-green-500 font-bold">Green (Easy)</span>, <span className="text-blue-500 font-bold">Blue (Medium)</span>, and <span className="text-purple-500 font-bold">Purple (Hard)</span> opponents.
            </p>
            
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-sky-500 hover:bg-sky-600 text-white font-bold py-4 px-10 rounded-full shadow-[0_0_30px_rgba(14,165,233,0.5)] flex items-center gap-3 text-xl transition-colors"
            >
              <Play fill="currentColor" /> START RACE
            </motion.button>

            <div className="mt-12 text-neutral-400 text-sm flex flex-col gap-2">
              <p className="flex items-center justify-center gap-2">
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">W</span>
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">S</span>
                or Up/Down to Accelerate/Brake
              </p>
              <p className="flex items-center justify-center gap-2">
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">A</span>
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">D</span>
                or Left/Right to Steer
              </p>
            </div>
          </motion.div>
        )}

        {uiState === 'crashed' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 bg-neutral-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20"
          >
            <Skull size={64} className="text-red-500 mb-4" />
            <h2 className="text-6xl font-black text-red-500 italic tracking-widest transform -skew-x-12 mb-4">
              CRASHED!
            </h2>
            <p className="text-neutral-300 mb-8 text-xl">You hit traffic. Watch where you're going!</p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-white hover:bg-neutral-200 text-neutral-950 font-bold py-4 px-10 rounded-full shadow-lg flex items-center gap-3 text-xl transition-colors"
            >
              <RotateCcw size={24} /> TRY AGAIN
            </motion.button>
          </motion.div>
        )}

        {uiState === 'won' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 bg-neutral-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20"
          >
            <Trophy size={64} className="text-yellow-500 mb-4" />
            <h2 className="text-6xl font-black text-yellow-500 italic tracking-widest transform -skew-x-12 mb-4">
              VICTORY!
            </h2>
            <p className="text-neutral-300 mb-8 text-xl">You crossed the finish line first!</p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-white hover:bg-neutral-200 text-neutral-950 font-bold py-4 px-10 rounded-full shadow-lg flex items-center gap-3 text-xl transition-colors"
            >
              <Play size={24} fill="currentColor" /> RACE AGAIN
            </motion.button>
          </motion.div>
        )}

        {uiState === 'lost' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 bg-neutral-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20"
          >
            <Flag size={64} className="text-neutral-500 mb-4" />
            <h2 className="text-6xl font-black text-neutral-400 italic tracking-widest transform -skew-x-12 mb-4">
              DEFEAT!
            </h2>
            <p className="text-neutral-300 mb-8 text-xl">An opponent beat you to the finish line.</p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-white hover:bg-neutral-200 text-neutral-950 font-bold py-4 px-10 rounded-full shadow-lg flex items-center gap-3 text-xl transition-colors"
            >
              <RotateCcw size={24} /> TRY AGAIN
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
