/**
 * games/chromatic-breakout/catalog-display.js
 * Custom 3D catalog backdrop for Chromatic Breakout:
 * Colorful neon brick wall arching across the backdrop while glowing balls
 * bounce around, shatter bricks into flying shards, and respawn waves.
 */

export function createCatalogDisplay({ THREE, group }) {
  const BOUNDS = { minX: -9.5, maxX: 9.5, minY: 0.2, maxY: 6.8 };
  const Z_PLANE = -5.2;

  const brickColors = ['#00e5ff', '#3ee69a', '#ffbe0b', '#ff6b4a', '#ff3e9d', '#a86bff'];
  const brickGeo = new THREE.BoxGeometry(1.18, 0.42, 0.36);

  const bricks = [];
  const rows = 4;
  const cols = 13;
  for (let r = 0; r < rows; r++) {
    const col = new THREE.Color(brickColors[r % brickColors.length]);
    for (let c = 0; c < cols; c++) {
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        transparent: true,
        opacity: 0.86,
      });
      const mesh = new THREE.Mesh(brickGeo, mat);
      const x = -7.8 + c * 1.3;
      const y = 4.2 + r * 0.58;
      mesh.position.set(x, y, Z_PLANE);
      group.add(mesh);
      bricks.push({
        mesh,
        x,
        y,
        alive: true,
        respawnAt: 0,
        color: col,
      });
    }
  }

  // Bouncing luminous balls
  const ballGeo = new THREE.SphereGeometry(0.22, 16, 16);
  const balls = [
    { x: -3.2, y: 1.8, vx: 4.8, vy: 5.4, color: '#ffffff' },
    { x: 3.4, y: 2.5, vx: -5.2, vy: 4.6, color: '#00e5ff' },
    { x: 0.2, y: 1.1, vx: 4.1, vy: 6.0, color: '#ff3e9d' },
  ].map((b) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(b.color) });
    const mesh = new THREE.Mesh(ballGeo, mat);
    mesh.position.set(b.x, b.y, Z_PLANE);
    group.add(mesh);
    return { ...b, mesh };
  });

  // Auto-tracking neon paddle along the bottom
  const paddle = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.24, 0.38),
    new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  paddle.position.set(0, BOUNDS.minY, Z_PLANE);
  group.add(paddle);

  // Pool of shatter shards
  const shardGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const shards = [];
  for (let i = 0; i < 42; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(shardGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    shards.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0 });
  }
  let shardCursor = 0;

  function spawnBurst(x, y, color) {
    for (let k = 0; k < 6; k++) {
      const s = shards[shardCursor++ % shards.length];
      s.mesh.visible = true;
      s.mesh.position.set(x, y, Z_PLANE);
      s.mesh.material.color.copy(color);
      s.mesh.material.opacity = 0.95;
      const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.0 + Math.random() * 3.0;
      s.vx = Math.cos(a) * spd;
      s.vy = Math.sin(a) * spd + 1.2;
      s.vz = (Math.random() - 0.5) * 2.2;
      s.life = 0.85;
    }
  }

  return {
    update(dt, t) {
      // Respawn shattered bricks smoothly after a few seconds
      for (const br of bricks) {
        if (!br.alive && t >= br.respawnAt) {
          br.alive = true;
          br.mesh.visible = true;
          br.mesh.scale.setScalar(0.1);
        } else if (br.alive && br.mesh.scale.x < 1) {
          const s = Math.min(1, br.mesh.scale.x + dt * 3.5);
          br.mesh.scale.setScalar(s);
        }
      }

      // Move balls and collide with walls + bricks
      let lowestBall = balls[0];
      for (const b of balls) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < BOUNDS.minX) {
          b.x = BOUNDS.minX;
          b.vx = Math.abs(b.vx);
        } else if (b.x > BOUNDS.maxX) {
          b.x = BOUNDS.maxX;
          b.vx = -Math.abs(b.vx);
        }
        if (b.y > BOUNDS.maxY) {
          b.y = BOUNDS.maxY;
          b.vy = -Math.abs(b.vy);
        } else if (b.y < BOUNDS.minY + 0.3) {
          b.y = BOUNDS.minY + 0.3;
          b.vy = Math.abs(b.vy);
        }

        // Check brick hits
        for (const br of bricks) {
          if (!br.alive) continue;
          if (Math.abs(b.x - br.x) < 0.78 && Math.abs(b.y - br.y) < 0.42) {
            br.alive = false;
            br.mesh.visible = false;
            br.respawnAt = t + 4.5 + Math.random() * 2.5;
            b.vy = -b.vy;
            spawnBurst(br.x, br.y, br.color);
            break;
          }
        }

        b.mesh.position.set(b.x, b.y, Z_PLANE);
        if (b.y < lowestBall.y) lowestBall = b;
      }

      // Paddle glides toward the lowest ball
      const targetPx = Math.max(BOUNDS.minX + 1.4, Math.min(BOUNDS.maxX - 1.4, lowestBall.x));
      paddle.position.x += (targetPx - paddle.position.x) * Math.min(1, dt * 6);

      // Update shatter shards
      for (const s of shards) {
        if (s.life <= 0) continue;
        s.life -= dt;
        s.vy -= 7.5 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 6;
        s.mesh.rotation.y += dt * 5;
        s.mesh.material.opacity = Math.max(0, s.life);
        if (s.life <= 0) s.mesh.visible = false;
      }
    },
  };
}
