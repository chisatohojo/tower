const {
  Engine,
  Render,
  Runner,
  Bodies,
  Body,
  Composite,
  Events
} = Matter;

const canvas = document.getElementById("game");
const scoreEl = document.getElementById("score");
const gameoverEl = document.getElementById("gameover");
const finalScoreText = document.getElementById("finalScoreText");

const width = window.innerWidth;
const height = window.innerHeight;

const engine = Engine.create();
engine.gravity.y = 1;

engine.positionIterations = 12;
engine.velocityIterations = 10;
engine.constraintIterations = 4;

const world = engine.world;

const render = Render.create({
  canvas,
  engine,
  options: {
    width,
    height,
    wireframes: false,
    background: "transparent"
  }
});

Render.run(render);

const runner = Runner.create();
Runner.run(runner, engine);

const groundWidth = 520;
const groundHeight = 80;
const groundX = width / 2;
const groundY = height - 40;

const ground = Bodies.rectangle(groundX, groundY, groundWidth, groundHeight, {
  isStatic: true,
  friction: 4.0,
  frictionStatic: 8.0,
  restitution: 0,
  slop: 0.01,
  render: { fillStyle: "#8fd19e" }
});

Composite.add(world, ground);

let currentPiece = null;
let canDrop = true;
let pieces = [];
let gameOver = false;
let finalScore = 0;

const blockSize = 34;

const tetrominoes = {
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  T: [[0, 0], [1, 0], [2, 0], [1, 1]],
  L: [[0, 0], [0, 1], [0, 2], [1, 2]],
  J: [[1, 0], [1, 1], [0, 2], [1, 2]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]]
};

const colors = {
  I: "#8ee7ff",
  O: "#ffe680",
  T: "#c7a0ff",
  L: "#ffb26b",
  J: "#8fb3ff",
  S: "#9cff9c",
  Z: "#ff8f9a"
};

function createCompoundBody(type, x, y) {
  const shape = tetrominoes[type];

  const minX = Math.min(...shape.map(b => b[0]));
  const minY = Math.min(...shape.map(b => b[1]));
  const maxX = Math.max(...shape.map(b => b[0]));
  const maxY = Math.max(...shape.map(b => b[1]));

  const visualWidth = (maxX - minX + 1) * blockSize;
  const visualHeight = (maxY - minY + 1) * blockSize;

  const visualOffsetX = -visualWidth / 2 - minX * blockSize;
  const visualOffsetY = -visualHeight / 2 - minY * blockSize;

  const rows = {};
  shape.forEach(([gx, gy]) => {
    if (!rows[gy]) rows[gy] = [];
    rows[gy].push(gx);
  });

  const parts = [];

  Object.entries(rows).forEach(([gy, xs]) => {
    xs.sort((a, b) => a - b);

    let start = xs[0];
    let prev = xs[0];

    for (let i = 1; i <= xs.length; i++) {
      if (xs[i] !== prev + 1) {
        const widthBlocks = prev - start + 1;

        const px = x + visualOffsetX + (start + widthBlocks / 2) * blockSize;
        const py = y + visualOffsetY + (parseInt(gy) + 0.5) * blockSize;

        parts.push(
          Bodies.rectangle(
            px,
            py,
            widthBlocks * blockSize,
            blockSize,
            {
              friction: 4.0,
              frictionStatic: 8.0,
              frictionAir: 0.10,
              restitution: 0,
              slop: 0.01,
              density: 0.006,
              render: { visible: false }
            }
          )
        );

        start = xs[i];
      }

      prev = xs[i];
    }
  });

  const body = Body.create({
    parts,
    isStatic: true,
    friction: 4.0,
    frictionStatic: 8.0,
    frictionAir: 0.10,
    restitution: 0,
    slop: 0.01,
    density: 0.006,
    render: { visible: false }
  });

  const centerDiffX = body.position.x - x;
  const centerDiffY = body.position.y - y;

  body.plugin = {
    type,
    blocks: shape,
    color: colors[type],
    score: shape.length,
    drawOffsetX: visualOffsetX - centerDiffX,
    drawOffsetY: visualOffsetY - centerDiffY
  };

  return body;
}

Events.on(render, "afterRender", () => {
  const ctx = render.context;

  for (const piece of [...pieces, currentPiece].filter(Boolean)) {
    const { blocks, color, drawOffsetX, drawOffsetY } = piece.plugin || {};
    if (!blocks) continue;

    ctx.save();
    ctx.translate(piece.position.x, piece.position.y);
    ctx.rotate(piece.angle);

    blocks.forEach(([gx, gy]) => {
      const drawX = drawOffsetX + gx * blockSize;
      const drawY = drawOffsetY + gy * blockSize;

      ctx.fillStyle = color;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;

      ctx.fillRect(drawX, drawY, blockSize, blockSize);
      ctx.strokeRect(drawX, drawY, blockSize, blockSize);
    });

    ctx.restore();
  }
});

function createPiece() {
  if (gameOver) return;

  const keys = Object.keys(tetrominoes);
  const type = keys[Math.floor(Math.random() * keys.length)];

  currentPiece = createCompoundBody(type, width / 2, 90);
  Composite.add(world, currentPiece);
}

function dropPiece() {
  if (!currentPiece || !canDrop || gameOver) return;

  Body.setStatic(currentPiece, false);
  Body.setVelocity(currentPiece, { x: 0, y: 0 });
  Body.setAngularVelocity(currentPiece, 0);

  pieces.push(currentPiece);
  currentPiece = null;
  canDrop = false;

  setTimeout(() => {
    if (!gameOver) {
      canDrop = true;
      createPiece();
    }
  }, 900);
}

function moveCurrentPiece(dx) {
  if (!currentPiece || gameOver) return;

  const nextX = currentPiece.position.x + dx;

  if (nextX > 60 && nextX < width - 60) {
    Body.translate(currentPiece, { x: dx, y: 0 });
  }
}

function rotateCurrentPiece(angle) {
  if (!currentPiece || gameOver) return;
  Body.rotate(currentPiece, angle);
}

function calculateScore() {
  return pieces.reduce((sum, piece) => {
    return sum + (piece.plugin?.score || 0);
  }, 0);
}

function updateScore() {
  const score = calculateScore();

  scoreEl.textContent = gameOver
    ? `GAME OVER / スコア: ${finalScore}`
    : `スコア: ${score}`;
}

function isPieceOffPlatform(piece) {
  const left = groundX - groundWidth / 2;
  const right = groundX + groundWidth / 2;

  return (
    piece.bounds.max.y > groundY + 60 ||
    piece.bounds.max.x < left ||
    piece.bounds.min.x > right
  );
}

function endGame() {
  if (gameOver) return;

  gameOver = true;
  finalScore = calculateScore();

  if (currentPiece) {
    Composite.remove(world, currentPiece);
    currentPiece = null;
  }

  scoreEl.textContent = `GAME OVER / スコア: ${finalScore}`;
  finalScoreText.textContent = `スコア: ${finalScore}`;
  gameoverEl.classList.remove("hidden");
}

function resetGame() {
  pieces.forEach(p => Composite.remove(world, p));
  pieces = [];

  if (currentPiece) {
    Composite.remove(world, currentPiece);
  }

  currentPiece = null;
  canDrop = true;
  gameOver = false;
  finalScore = 0;

  gameoverEl.classList.add("hidden");
  scoreEl.textContent = "スコア: 0";

  createPiece();
}

document.addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft") moveCurrentPiece(-18);
  if (e.code === "ArrowRight") moveCurrentPiece(18);
  if (e.code === "KeyZ") rotateCurrentPiece(-0.2);
  if (e.code === "KeyX") rotateCurrentPiece(0.2);
  if (e.code === "Space") dropPiece();
  if (e.code === "KeyR") resetGame();
});

Events.on(engine, "afterUpdate", () => {
  updateScore();

  if (gameOver) return;

  for (const p of pieces) {
    Body.setAngularVelocity(p, p.angularVelocity * 0.80);

    if (Math.abs(p.angularVelocity) < 0.003) {
      Body.setAngularVelocity(p, 0);
    }

    if (Math.abs(p.velocity.x) < 0.02) {
      Body.setVelocity(p, {
        x: 0,
        y: p.velocity.y
      });
    }

    if (isPieceOffPlatform(p)) {
      endGame();
      break;
    }
  }
});

createPiece();