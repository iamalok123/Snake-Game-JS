/* ========== JAVASCRIPT FILE ========== */
(() => {
  // DOM references
  const board = document.getElementById('board');
  const modal = document.getElementById('modal');
  const startPanel = document.getElementById('start-panel');
  const gameoverPanel = document.getElementById('gameover-panel');
  const startButton = document.getElementById('start-button');
  const restartButton = document.getElementById('restart-button');
  const scoreEl = document.getElementById('score');
  const highScoreEl = document.getElementById('high-score');
  const timeEl = document.getElementById('time');
  const finalScoreEl = document.getElementById('final-score');
  const upBtn = document.querySelector('.ctrl-btn.up');
  const downBtn = document.querySelector('.ctrl-btn.down');
  const leftBtn = document.querySelector('.ctrl-btn.left');
  const rightBtn = document.querySelector('.ctrl-btn.right');

  // Configuration
  const SPEED_MS = 150;
  const DESKTOP_GRID_SIZE = 15;
  const MOBILE_GRID_SIZE = 18;
  const STORAGE_KEY = 'snakeHighScore_v2';

  // Game state
  let rows = 0;
  let cols = 0;
  let blocks = {};        // map of "r-c" -> element
  let snake = [];         // array of segments {r, c} with head at [0]
  let direction = 'right';
  let nextDirection = 'right';
  let food = null;
  let intervalId = null;
  let timerId = null;
  let startTime = null;
  let score = 0;
  let highScore = 0;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      highScore = Number.parseInt(stored, 10);
      if (!Number.isFinite(highScore) || highScore < 0) highScore = 0;
    }
  } catch (e) {
    // localStorage not available or blocked
    highScore = 0;
  }
  let running = false;

  // Initialize display
  highScoreEl.textContent = highScore;
  scoreEl.textContent = 0;
  timeEl.textContent = '00:00';

  // Detect mobile-like device
  function isMobile() {
    return window.innerWidth <= 768 || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  }

  // Set grid size
  function setGridSize() {
    const mobile = isMobile();
    cols = mobile ? MOBILE_GRID_SIZE : DESKTOP_GRID_SIZE;
    rows = cols;
    if (cols <= 0 || rows <= 0) {
      console.error('Invalid grid size:', { cols, rows });
      cols = DESKTOP_GRID_SIZE;
      rows = cols;
    }
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--rows', rows);
  }

  // Build the grid and cache blocks
  function buildGrid() {
    if (!board) {
      console.error('Board element not found');
      return;
    }
    if (rows <= 0 || cols <= 0) {
      console.error('Cannot build grid: invalid dimensions', { rows, cols });
      return;
    }
    board.innerHTML = '';
    blocks = {};
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const el = document.createElement('div');
        el.className = 'block';
        el.setAttribute('data-pos', `${r}-${c}`);
        // optional: aria-hidden to reduce noise
        el.setAttribute('aria-hidden', 'true');
        board.appendChild(el);
        blocks[`${r}-${c}`] = el;
      }
    }
  }

  // Choose a random available cell for food
  function generateFood() {
    const available = [];
    const occupiedSet = new Set(snake.map(s => `${s.r}-${s.c}`));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const key = `${r}-${c}`;
        if (!occupiedSet.has(key)) available.push({ r, c });
      }
    }
    return available.length > 0 ? available[Math.floor(Math.random() * available.length)] : null;
  }

  // Clear intervals and reset state
  function clearTimers() {
    if (intervalId !== null) { clearInterval(intervalId); intervalId = null; }
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
  }

  function resetState() {
    clearTimers();
    running = false;
    direction = 'right';
    nextDirection = 'right';
    if (timeEl) timeEl.textContent = '00:00';

    if (rows <= 0 || cols <= 0) {
      console.error('Cannot reset state: invalid grid dimensions', { rows, cols });
      return;
    }

    const midR = Math.floor(rows / 2);
    const midC = Math.floor(cols / 2);
    snake = [
      { r: midR, c: midC },
      { r: midR, c: midC - 1 },
      { r: midR, c: midC - 2 }
    ];
    food = generateFood();
    if (!food) {
      // Fallback: try to place food in a safe location if generation fails
      const snakeSet = new Set(snake.map(s => `${s.r}-${s.c}`));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!snakeSet.has(`${r}-${c}`)) {
            food = { r, c };
            break;
          }
        }
        if (food) break;
      }
    }
    score = 0;
    startTime = null;
    updateHud();
    draw();
  }

  function updateHud() {
    scoreEl.textContent = score;
    highScoreEl.textContent = highScore;
  }

  // Format time in mm:ss
  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function startTimer() {
    startTime = Date.now();
    timeEl.textContent = '00:00';
    timerId = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      timeEl.textContent = formatTime(elapsed);
    }, 1000);
  }

  // Draw snake and food
  function draw() {
    if (!blocks || Object.keys(blocks).length === 0) {
      console.warn('Cannot draw: blocks not initialized');
      return;
    }
    // Clear all
    for (const key in blocks) {
      if (blocks[key]) {
        blocks[key].classList.remove('fill', 'food');
      }
    }
    // Draw snake
    if (snake && snake.length > 0) {
      snake.forEach(seg => {
        const key = `${seg.r}-${seg.c}`;
        const el = blocks[key];
        if (el) {
          el.classList.add('fill');
        } else {
          console.warn('Snake segment not found in blocks:', key);
        }
      });
    }
    // Draw food (only if valid and available)
    if (food) {
      const key = `${food.r}-${food.c}`;
      const el = blocks[key];
      if (el) {
        el.classList.add('food');
      } else {
        console.warn('Food position not found in blocks:', key);
      }
    }
  }

  // End game
  function finishGame(won = false) {
    running = false;
    clearTimers();
    finalScoreEl.textContent = score;
    // Update game over message if player won (filled board)
    const gameOverTitle = document.getElementById('gameover-title');
    if (gameOverTitle) {
      gameOverTitle.textContent = won ? 'You Win! 🎉' : 'Game Over!';
    }
    // show modal panels
    modal.classList.remove('hidden');
    startPanel.classList.add('hidden');
    gameoverPanel.classList.remove('hidden');
    // Update modal aria-label for screen readers
    modal.setAttribute('aria-labelledby', 'gameover-title');
    // Focus restart button for accessibility
    setTimeout(() => {
      restartButton.focus();
    }, 100);
  }

  // Single game tick
  function step() {
    direction = nextDirection; // commit direction
    const head = { ...snake[0] };
    if (direction === 'left') head.c -= 1;
    else if (direction === 'right') head.c += 1;
    else if (direction === 'up') head.r -= 1;
    else if (direction === 'down') head.r += 1;

    // Wall collision
    if (head.r < 0 || head.r >= rows || head.c < 0 || head.c >= cols) {
      return finishGame();
    }

    // Self collision (check against body segments only, excluding the head)
    if (snake.some((seg, idx) => idx > 0 && seg.r === head.r && seg.c === head.c)) {
      return finishGame();
    }

    // Eat food
    if (food && head.r === food.r && head.c === food.c) {
      snake.unshift(head); // grow
      score += 10;
      if (score > highScore) {
        highScore = score;
        try { 
          localStorage.setItem(STORAGE_KEY, String(highScore)); 
        } catch (e) { 
          // localStorage not available or quota exceeded
          console.warn('Failed to save high score:', e);
        }
      }
      food = generateFood();
      // If no space for food, player has won (filled the board)
      if (!food) {
        // Game win condition - board is full
        return finishGame(true);
      }
    } else {
      snake.unshift(head);
      snake.pop();
    }

    updateHud();
    draw();
  }

  // Start game
  function startGame() {
    if (running) return;
    
    // Reset game over title
    const gameOverTitle = document.getElementById('gameover-title');
    if (gameOverTitle) {
      gameOverTitle.textContent = 'Game Over!';
    }
    
    // Ensure grid is set up
    setGridSize();
    buildGrid();
    
    // Verify grid was built
    if (Object.keys(blocks).length === 0) {
      console.error('Grid was not built properly');
      return;
    }
    
    // Reset game state
    resetState();
    
    // Hide modal and panels
    modal.classList.add('hidden');
    startPanel.classList.add('hidden');
    gameoverPanel.classList.add('hidden');
    
    // Force a reflow to ensure CSS updates
    void modal.offsetHeight;
    
    // Reset modal aria-label
    modal.setAttribute('aria-labelledby', 'modal-title');
    
    // Show/hide controls based on device type
    const controls = document.getElementById('controls');
    if (controls) {
      if (isMobile()) {
        controls.classList.remove('hidden');
        controls.setAttribute('aria-hidden', 'false');
      } else {
        controls.classList.add('hidden');
        controls.setAttribute('aria-hidden', 'true');
      }
    }
    
    // Start game loop
    running = true;
    startTimer();
    intervalId = setInterval(step, SPEED_MS);
    
    // Focus board for keyboard listeners
    if (board) {
      board.focus();
    }
  }

  // Change direction (with 180-degree prevention)
  function setDirection(newDir) {
    if (!running && newDir) {
      // Allow direction setting before game starts
      nextDirection = newDir;
      return;
    }
    if (!running) return;
    // prevent immediate 180-degree turn relative to current direction
    const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' };
    if (opposite[newDir] === direction) return;
    nextDirection = newDir;
  }

  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    const arrowKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (!running && arrowKeys.includes(e.key)) {
      startGame();
      // give direction time to register
      setTimeout(() => {
        if (e.key === 'ArrowLeft') setDirection('left');
        else if (e.key === 'ArrowRight') setDirection('right');
        else if (e.key === 'ArrowUp') setDirection('up');
        else if (e.key === 'ArrowDown') setDirection('down');
      }, 50);
      e.preventDefault();
      return;
    }
    if (!running) return;
    if (e.key === 'ArrowLeft') setDirection('left');
    else if (e.key === 'ArrowRight') setDirection('right');
    else if (e.key === 'ArrowUp') setDirection('up');
    else if (e.key === 'ArrowDown') setDirection('down');

    if (arrowKeys.includes(e.key)) e.preventDefault();
  });

  // Touch / pointer controls helper
  function attachPointerHandler(element, dir) {
    // pointerdown is preferred: works for mouse, touch, stylus
    element.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (!running) {
        startGame();
        // small delay so startGame set up runs
        setTimeout(() => setDirection(dir), 80);
      } else {
        setDirection(dir);
      }
    }, { passive: false });
  }

  if (leftBtn) attachPointerHandler(leftBtn, 'left');
  if (rightBtn) attachPointerHandler(rightBtn, 'right');
  if (upBtn) attachPointerHandler(upBtn, 'up');
  if (downBtn) attachPointerHandler(downBtn, 'down');

  // Button listeners
  startButton.addEventListener('click', startGame);
  restartButton.addEventListener('click', startGame);

  // Resize handling: rebuild grid when not running
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!running) {
        setGridSize();
        buildGrid();
        resetState();
      } else {
        // if running, optionally adjust scale only (kept simple here)
        setGridSize();
      }
    }, 220);
  });

  // Initialize game
  setGridSize();
  buildGrid();
  resetState();
  modal.classList.remove('hidden');
  startPanel.classList.remove('hidden');
  gameoverPanel.classList.add('hidden');
  
  // Initialize controls visibility
  const controls = document.getElementById('controls');
  if (controls) {
    if (isMobile()) {
      controls.classList.remove('hidden');
      controls.setAttribute('aria-hidden', 'false');
    } else {
      controls.classList.add('hidden');
      controls.setAttribute('aria-hidden', 'true');
    }
  }
})();

