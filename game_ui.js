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
    this.settingsMenu = document.getElementById("settingsMenu");
    this.startSettingsButton = document.getElementById("startSettingsButton");
    this.pauseSettingsButton = document.getElementById("pauseSettingsButton");
    this.settingsBackButton = document.getElementById("settingsBackButton");
    this.resetSettingsButton = document.getElementById("resetSettingsButton");
    this.sensitivitySlider = document.getElementById("sensitivitySlider");
    this.sensitivityValue = document.getElementById("sensitivityValue");
    this.brightnessSlider = document.getElementById("brightnessSlider");
    this.brightnessValue = document.getElementById("brightnessValue");
    this.settingsOpen = false;
    this.defaultSensitivity = gPlayer.sensitivity;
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

    this.startSettingsButton.addEventListener("click", () => {
      this.settingsOpen = true;
      this.update();
    });

    this.pauseSettingsButton.addEventListener("click", () => {
      this.settingsOpen = true;
      this.update();
    });

    this.settingsBackButton.addEventListener("click", () => {
      this.settingsOpen = false;
      this.update();
    });

    this.sensitivitySlider.addEventListener("input", () => {
      this.applySettings();
    });

    this.brightnessSlider.addEventListener("input", () => {
      this.applySettings();
    });

    this.resetSettingsButton.addEventListener("click", () => {
      this.sensitivitySlider.value = 100;
      this.brightnessSlider.value = 100;
      this.applySettings();
    });
  }

  update() {
    this.startMenu.classList.toggle("hidden", gGameState.state !== GameState.START);
    this.pauseMenu.classList.toggle("hidden", gGameState.state !== GameState.PAUSED);
    this.deathMenu.classList.toggle("hidden", gGameState.state !== GameState.DEAD);
    this.settingsMenu.classList.toggle("hidden", !this.settingsOpen);
  }

  updateDamage() {
    if (gPlayer.health < this.previousHealth) {
      this.damageVignette.classList.remove("active");
      void this.damageVignette.offsetWidth; // forces effect to repeat if damage reoccurs
      this.damageVignette.classList.add("active");
    }

    this.previousHealth = gPlayer.health;
  }

  applySettings() {
    const sensitivity = Number(this.sensitivitySlider.value);
    const brightness = Number(this.brightnessSlider.value);
    gPlayer.sensitivity = this.defaultSensitivity * (sensitivity / 100);
    this.canvas.style.filter = `brightness(${brightness}%)`;
    this.sensitivityValue.textContent = sensitivity + "%";
    this.brightnessValue.textContent = brightness + "%";
  }
}