import React, { useEffect, useRef, useState } from 'react';
import { Trophy, Play, RotateCcw, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const CANVAS_WIDTH = 500;
const CANVAS_HEIGHT = 800;
const SHOULDER_WIDTH = 40;
const ROAD_WIDTH = CANVAS_WIDTH - SHOULDER_WIDTH * 2;
const LANE_COUNT = 4;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;
const CAR_WIDTH = 44;
const CAR_HEIGHT = 80;

type GameState = 'start' | 'playing' | 'gameover';

interface Entity {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  targetSpeed: number;
  color: string;
  type: 'traffic' | 'opponent';
  lane: number;
  targetLane?: number;
  passed?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface NearMiss {
  x: number;
  y: number;
  timer: number;
}

export default function RacingGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [uiState, setUiState] = useState<GameState>('start');
  const [finalScore, setFinalScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    return parseInt(localStorage.getItem('highway_hustle_highscore') || '0', 10);
  });

  const uiStateRef = useRef<GameState>('start');

  const state = useRef({
    status: 'start' as GameState,
    score: 0,
    speed: 10,
    distance: 0,
    player: { x: CANVAS_WIDTH / 2 - CAR_WIDTH / 2, y: CANVAS_HEIGHT - 160, width: CAR_WIDTH, height: CAR_HEIGHT },
    entities: [] as Entity[],
    particles: [] as Particle[],
    nearMisses: [] as NearMiss[],
    roadOffset: 0,
    lastSpawnTime: 0,
    keys: { left: false, right: false, up: false, down: false }
  });

  const startGame = () => {
    state.current = {
      status: 'playing',
      score: 0,
      speed: 12,
      distance: 0,
      player: { x: CANVAS_WIDTH / 2 - CAR_WIDTH / 2, y: CANVAS_HEIGHT - 160, width: CAR_WIDTH, height: CAR_HEIGHT },
      entities: [],
      particles: [],
      nearMisses: [],
      roadOffset: 0,
      lastSpawnTime: 0,
      keys: { left: false, right: false, up: false, down: false }
    };
    setUiState('playing');
    uiStateRef.current = 'playing';
  };

  const spawnEntity = () => {
    const s = state.current;
    const isOpponent = Math.random() < 0.2;
    const comesFromBehind = isOpponent && Math.random() < 0.5;

    let lane = Math.floor(Math.random() * LANE_COUNT);
    
    if (comesFromBehind) {
      const playerLane = Math.floor((s.player.x + s.player.width / 2 - SHOULDER_WIDTH) / LANE_WIDTH);
      let attempts = 0;
      while (lane === playerLane && attempts < 10) {
        lane = Math.floor(Math.random() * LANE_COUNT);
        attempts++;
      }
    }

    const x = SHOULDER_WIDTH + lane * LANE_WIDTH + LANE_WIDTH / 2 - CAR_WIDTH / 2;
    const y = comesFromBehind ? CANVAS_HEIGHT + 50 : -CAR_HEIGHT - 50;

    // Check if spawn area is clear
    const isClear = !s.entities.some(e => 
      Math.abs(e.x - x) < LANE_WIDTH && 
      Math.abs(e.y - y) < CAR_HEIGHT * 2
    );

    if (!isClear) return;

    const targetSpeed = isOpponent 
      ? (comesFromBehind ? s.speed * 1.3 : s.speed * 0.8) 
      : s.speed * 0.4 + Math.random() * (s.speed * 0.2);

    s.entities.push({
      id: Math.random(),
      x, y,
      width: CAR_WIDTH, height: CAR_HEIGHT,
      speed: targetSpeed,
      targetSpeed: targetSpeed,
      color: isOpponent ? '#eab308' : ['#64748b', '#475569', '#334155', '#1e293b'][Math.floor(Math.random() * 4)],
      type: isOpponent ? 'opponent' : 'traffic',
      lane
    });
  };

  const drawCar = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string, type: string) => {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 4, width, height, 8);
    ctx.fill();

    // Body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 8);
    ctx.fill();

    // Roof
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 20, width - 12, height - 40, 4);
    ctx.fill();

    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 15, width - 8, 12, 3);
    ctx.fill();

    // Rear window
    ctx.beginPath();
    ctx.roundRect(x + 4, y + height - 25, width - 8, 10, 3);
    ctx.fill();

    if (type === 'player') {
      // Headlights
      ctx.fillStyle = '#fef08a';
      ctx.shadowColor = '#fef08a';
      ctx.shadowBlur = 15;
      ctx.fillRect(x + 6, y - 2, 8, 6);
      ctx.fillRect(x + width - 14, y - 2, 8, 6);
      ctx.shadowBlur = 0;

      // Racing stripes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + width / 2 - 4, y, 8, height);
    } else if (type === 'opponent') {
      // Opponent stripes
      ctx.fillStyle = '#000000';
      ctx.fillRect(x + width / 2 - 2, y, 4, height);
    }

    // Taillights
    ctx.fillStyle = '#ef4444';
    if (type === 'player' && state.current.keys.down) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 15;
    }
    ctx.fillRect(x + 6, y + height - 4, 8, 6);
    ctx.fillRect(x + width - 14, y + height - 4, 8, 6);
    ctx.shadowBlur = 0;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.current.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') state.current.keys.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') state.current.keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') state.current.keys.down = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.current.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') state.current.keys.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') state.current.keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') state.current.keys.down = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      const s = state.current;

      if (s.status === 'playing') {
        // Player speed control
        if (s.keys.up) s.speed += dt * 3;
        else if (s.keys.down) s.speed -= dt * 8;
        else s.speed += dt * 0.5; // Auto accelerate slowly

        s.speed = Math.max(8, Math.min(s.speed, 35));
        s.score += s.speed * dt * 0.5;

        // Move road
        s.roadOffset = (s.roadOffset + s.speed * dt * 60) % 80;

        // Player movement
        const moveSpeed = 500;
        if (s.keys.left) s.player.x -= moveSpeed * dt;
        if (s.keys.right) s.player.x += moveSpeed * dt;
        s.player.x = Math.max(SHOULDER_WIDTH, Math.min(CANVAS_WIDTH - SHOULDER_WIDTH - s.player.width, s.player.x));

        // Update entities
        s.entities.forEach(entity => {
          const relativeSpeed = s.speed - entity.speed;
          entity.y += relativeSpeed * dt * 60;

          // Opponent AI
          if (entity.type === 'opponent') {
            const lookAhead = entity.speed > s.speed ? 300 : 200;
            
            const obstacleAhead = s.entities.find(other =>
              other !== entity &&
              other.y < entity.y &&
              other.y > entity.y - lookAhead &&
              Math.abs(other.x - entity.x) < CAR_WIDTH * 1.2
            );

            const playerAhead = s.player.y < entity.y && s.player.y > entity.y - lookAhead && Math.abs(s.player.x - entity.x) < CAR_WIDTH * 1.2;

            if (obstacleAhead || playerAhead) {
              // Match speed if blocked
              entity.speed = obstacleAhead ? obstacleAhead.speed : s.speed;
              
              if (entity.targetLane === undefined) {
                const currentLane = Math.floor((entity.x + entity.width / 2 - SHOULDER_WIDTH) / LANE_WIDTH);
                const possibleLanes = [];
                if (currentLane > 0) possibleLanes.push(currentLane - 1);
                if (currentLane < LANE_COUNT - 1) possibleLanes.push(currentLane + 1);

                const clearLanes = possibleLanes.filter(l => {
                  const laneCenter = SHOULDER_WIDTH + l * LANE_WIDTH + LANE_WIDTH / 2;
                  return !s.entities.some(other =>
                    other !== entity &&
                    Math.abs(other.x + other.width / 2 - laneCenter) < LANE_WIDTH / 2 &&
                    Math.abs(other.y - entity.y) < CAR_HEIGHT * 2
                  );
                });

                if (clearLanes.length > 0) {
                  entity.targetLane = clearLanes[Math.floor(Math.random() * clearLanes.length)];
                }
              }
            } else {
              // Recover speed
              if (entity.speed < entity.targetSpeed) entity.speed += dt * 15;
              if (entity.speed > entity.targetSpeed) entity.speed -= dt * 15;
              entity.targetLane = undefined;
            }

            if (entity.targetLane !== undefined) {
              const targetX = SHOULDER_WIDTH + entity.targetLane * LANE_WIDTH + LANE_WIDTH / 2 - entity.width / 2;
              if (entity.x < targetX) entity.x += 250 * dt;
              if (entity.x > targetX) entity.x -= 250 * dt;
              if (Math.abs(entity.x - targetX) < 5) {
                entity.x = targetX;
                entity.targetLane = undefined;
              }
            }
          }
        });

        // Collision & Near Miss
        const hitboxShrinkX = 8;
        const hitboxShrinkY = 12;
        const pRect = {
          x: s.player.x + hitboxShrinkX,
          y: s.player.y + hitboxShrinkY,
          w: s.player.width - hitboxShrinkX * 2,
          h: s.player.height - hitboxShrinkY * 2
        };

        for (const entity of s.entities) {
          const eRect = {
            x: entity.x + hitboxShrinkX,
            y: entity.y + hitboxShrinkY,
            w: entity.width - hitboxShrinkX * 2,
            h: entity.height - hitboxShrinkY * 2
          };

          if (
            pRect.x < eRect.x + eRect.w &&
            pRect.x + pRect.w > eRect.x &&
            pRect.y < eRect.y + eRect.h &&
            pRect.y + pRect.h > eRect.y
          ) {
            // Collision!
            s.status = 'gameover';
            
            // Explosion particles
            for (let i = 0; i < 40; i++) {
              s.particles.push({
                x: s.player.x + CAR_WIDTH / 2,
                y: s.player.y + CAR_HEIGHT / 2,
                vx: (Math.random() - 0.5) * 800,
                vy: (Math.random() - 0.5) * 800,
                life: 1.0 + Math.random() * 0.5,
                color: ['#ef4444', '#f97316', '#eab308', '#1f2937'][Math.floor(Math.random() * 4)]
              });
            }
          }

          // Near miss
          if (!entity.passed && entity.y > s.player.y + s.player.height) {
            entity.passed = true;
            const dist = Math.abs((entity.x + entity.width / 2) - (s.player.x + s.player.width / 2));
            if (dist < CAR_WIDTH * 1.8) {
              s.score += 50;
              s.nearMisses.push({ x: s.player.x, y: s.player.y, timer: 1.0 });
            }
          }
        }

        // Remove off-screen
        s.entities = s.entities.filter(e => e.y < CANVAS_HEIGHT + 200 && e.y > -CAR_HEIGHT - 200);

        // Spawning
        s.lastSpawnTime += dt;
        const spawnInterval = Math.max(0.4, 1.5 - s.speed * 0.03);
        if (s.lastSpawnTime > spawnInterval) {
          s.lastSpawnTime = 0;
          spawnEntity();
        }
      }

      // Update particles
      s.particles.forEach(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * 1.5;
      });
      s.particles = s.particles.filter(p => p.life > 0);

      // --- DRAWING ---
      
      // Grass
      ctx.fillStyle = '#166534';
      ctx.fillRect(0, 0, SHOULDER_WIDTH, CANVAS_HEIGHT);
      ctx.fillRect(CANVAS_WIDTH - SHOULDER_WIDTH, 0, SHOULDER_WIDTH, CANVAS_HEIGHT);

      // Road
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(SHOULDER_WIDTH, 0, ROAD_WIDTH, CANVAS_HEIGHT);

      // Rumble strips
      for (let i = 0; i < CANVAS_HEIGHT + 80; i += 80) {
        const y = (i - s.roadOffset * 2) % (CANVAS_HEIGHT + 80);
        const drawY = y < 0 ? y + CANVAS_HEIGHT + 80 : y;
        
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(SHOULDER_WIDTH - 10, drawY - 80, 10, 40);
        ctx.fillRect(CANVAS_WIDTH - SHOULDER_WIDTH, drawY - 80, 10, 40);
        
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(SHOULDER_WIDTH - 10, drawY - 40, 10, 40);
        ctx.fillRect(CANVAS_WIDTH - SHOULDER_WIDTH, drawY - 40, 10, 40);
      }

      // Lane dividers
      ctx.fillStyle = '#cbd5e1';
      for (let i = 1; i < LANE_COUNT; i++) {
        const x = SHOULDER_WIDTH + i * LANE_WIDTH;
        for (let j = 0; j < CANVAS_HEIGHT + 80; j += 80) {
          const y = (j - s.roadOffset) % (CANVAS_HEIGHT + 80);
          const drawY = y < 0 ? y + CANVAS_HEIGHT + 80 : y;
          ctx.fillRect(x - 2, drawY - 80, 4, 40);
        }
      }

      // Speed lines
      if (s.speed > 20 && s.status === 'playing') {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        for (let i = 0; i < 8; i++) {
          ctx.fillRect(
            SHOULDER_WIDTH + Math.random() * ROAD_WIDTH,
            Math.random() * CANVAS_HEIGHT,
            2,
            Math.random() * 150 + 50
          );
        }
      }

      // Entities
      s.entities.forEach(entity => {
        drawCar(ctx, entity.x, entity.y, entity.width, entity.height, entity.color, entity.type);
      });

      // Player
      if (s.status === 'playing') {
        drawCar(ctx, s.player.x, s.player.y, s.player.width, s.player.height, '#ef4444', 'player');
      }

      // Particles
      s.particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3 + p.life * 5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1.0;

      // Near Misses
      s.nearMisses.forEach(nm => {
        ctx.fillStyle = `rgba(250, 204, 21, ${nm.timer})`;
        ctx.font = '900 24px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEAR MISS!', nm.x + CAR_WIDTH / 2, nm.y - (1 - nm.timer) * 60);
        nm.timer -= dt * 1.5;
      });
      s.nearMisses = s.nearMisses.filter(nm => nm.timer > 0);

      // HUD
      if (s.status === 'playing') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.beginPath();
        ctx.roundRect(SHOULDER_WIDTH + 10, 10, 160, 70, 12);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 20px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`SCORE: ${Math.floor(s.score)}`, SHOULDER_WIDTH + 25, 40);

        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 16px Inter, sans-serif';
        ctx.fillText(`SPEED: ${Math.floor(s.speed * 8)} MPH`, SHOULDER_WIDTH + 25, 65);
      }

      // Sync React State
      if (s.status !== uiStateRef.current) {
        setUiState(s.status);
        uiStateRef.current = s.status;
        if (s.status === 'gameover') {
          const final = Math.floor(s.score);
          setFinalScore(final);
          setHighScore(prev => {
            const newHigh = Math.max(prev, final);
            localStorage.setItem('highway_hustle_highscore', newHigh.toString());
            return newHigh;
          });
        }
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return (
    <div className="w-full h-[100dvh] sm:h-auto sm:aspect-[5/8] sm:max-h-[90vh] sm:max-w-md relative overflow-hidden sm:rounded-3xl shadow-2xl sm:ring-8 ring-neutral-800 bg-neutral-950 select-none">
      <canvas 
        ref={canvasRef} 
        width={CANVAS_WIDTH} 
        height={CANVAS_HEIGHT} 
        className="w-full h-full object-cover block"
      />

      {/* Touch Controls Overlay */}
      {uiState === 'playing' && (
        <div className="absolute inset-0 flex z-10">
          <div 
            className="flex-1"
            onPointerDown={(e) => { e.preventDefault(); state.current.keys.left = true; }}
            onPointerUp={(e) => { e.preventDefault(); state.current.keys.left = false; }}
            onPointerLeave={() => state.current.keys.left = false}
          />
          <div 
            className="flex-1"
            onPointerDown={(e) => { e.preventDefault(); state.current.keys.right = true; }}
            onPointerUp={(e) => { e.preventDefault(); state.current.keys.right = false; }}
            onPointerLeave={() => state.current.keys.right = false}
          />
        </div>
      )}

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
              <h1 className="text-5xl sm:text-6xl font-black text-white italic tracking-wider mb-2 transform -skew-x-12 drop-shadow-lg">
                HIGHWAY<br/><span className="text-red-500">HUSTLE</span>
              </h1>
            </motion.div>
            
            <p className="text-neutral-300 mb-12 font-medium text-lg">Dodge traffic. Beat rivals. Survive.</p>
            
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-red-500 hover:bg-red-600 text-white font-bold py-4 px-10 rounded-full shadow-[0_0_30px_rgba(239,68,68,0.5)] flex items-center gap-3 text-xl transition-colors"
            >
              <Play fill="currentColor" /> START ENGINE
            </motion.button>

            <div className="mt-12 text-neutral-400 text-sm flex flex-col gap-2">
              <p className="flex items-center justify-center gap-2">
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">←</span>
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">→</span>
                or Tap Sides to Steer
              </p>
              <p className="flex items-center justify-center gap-2">
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">↑</span>
                <span className="bg-neutral-800 px-2 py-1 rounded text-xs font-mono">↓</span>
                to Accelerate/Brake
              </p>
            </div>
          </motion.div>
        )}

        {uiState === 'gameover' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 bg-neutral-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20"
          >
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.6 }}
              className="mb-8"
            >
              <h2 className="text-6xl font-black text-red-500 italic tracking-widest transform -skew-x-12 drop-shadow-[0_0_20px_rgba(239,68,68,0.5)]">
                CRASHED!
              </h2>
            </motion.div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 w-full max-w-xs mb-8 shadow-xl">
              <div className="mb-4">
                <p className="text-neutral-400 text-sm font-bold tracking-wider mb-1">SCORE</p>
                <p className="text-4xl font-black text-white">{finalScore}</p>
              </div>
              <div className="h-px w-full bg-neutral-800 mb-4" />
              <div>
                <p className="text-neutral-400 text-sm font-bold tracking-wider mb-1 flex items-center justify-center gap-2">
                  <Trophy size={16} className="text-yellow-500" /> HIGH SCORE
                </p>
                <p className="text-2xl font-black text-yellow-500">{highScore}</p>
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={startGame}
              className="bg-white hover:bg-neutral-200 text-neutral-950 font-bold py-4 px-10 rounded-full shadow-lg flex items-center gap-3 text-xl transition-colors"
            >
              <RotateCcw size={24} /> PLAY AGAIN
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
