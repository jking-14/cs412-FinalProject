class GameUI {
  constructor(canvas) {
    this.canvas = canvas;
    this.startMenu = document.getElementById("startMenu");
    this.startButton = document.getElementById("startButton");
    this.pauseMenu = document.getElementById("pauseMenu");
    this.resumeButton = document.getElementById("resumeButton");
    this.restartButton = document.getElementById("restartButton");
    this.deathMenu = document.getElementById("deathMenu");
    this.retryButton = document.getElementById("retryButton");
    this.mainMenuButton = document.getElementById("mainMenuButton");
    this.damageVignette = document.getElementById("damageVignette");
    this.previousHealth = gPlayer.health;
    this.initControls();
    this.update();
  }

  initControls() {
    this.startButton.addEventListener("click", () => {
      this.canvas.requestPointerLock();
    });
  
    this.resumeButton.addEventListener("click", () => {
      this.canvas.requestPointerLock();
    });

    this.restartButton.addEventListener("click", () => {
      gGameState.restart();
      this.canvas.requestPointerLock();
    });

    this.retryButton.addEventListener("click", () => {
      gGameState.restart();
      this.update();
      this.canvas.requestPointerLock();
    });

    this.mainMenuButton.addEventListener("click", () => {
      gGameState.restart();
      gGameState.state = GameState.START;
      this.update();
    });

    document.addEventListener("pointerlockchange", () => {
      this.update();
    });
  }

  update() {
    this.startMenu.classList.toggle("hidden", gGameState.state !== GameState.START);
    this.pauseMenu.classList.toggle("hidden", gGameState.state !== GameState.PAUSED);
    this.deathMenu.classList.toggle("hidden", gGameState.state !== GameState.DEAD);
  }

  updateDamage() {
    if (gPlayer.health < this.previousHealth) {
      this.damageVignette.classList.remove("active");
      void this.damageVignette.offsetWidth; // forces effect to repeat if damage reoccurs
      this.damageVignette.classList.add("active");
    }

    this.previousHealth = gPlayer.health;
  }
}