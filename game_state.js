const GameState = {
  START: "start",
  PLAYING: "playing",
  PAUSED: "paused",
  DEAD: "dead",
  VICTORY: "victory"
};

class GameStateManager {
  constructor() {
    this.state = GameState.START;
  }

  isPlaying() {
    return this.state === GameState.PLAYING;
  }

  pause() {
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
    }
  }

  resume() {
    if (this.state === GameState.PAUSED || this.state === GameState.START) {
      this.state = GameState.PLAYING;
    }
  }

  restart() {
    //player
    gPlayer.health = gPlayer.maxHealth;
    gPlayer.keys = {};
    gPlayer.verticalVelocity = 0;
    gPlayer.isGrounded = true;

    //camera
    gCamera.position.set(0, gPlayer.eyeHeight, 5);
    gCamera.spin = 0;
    gCamera.elevation = 0;

    //monsters
    for (const monster of gMonsters) {
      monster.setPosition(0, 0, monster === gBoss ? -5 : 0);
      monster.health = monster.maxHealth || 100;
      monster.hitFlash = 0;
      monster.updateFlash(0);
      if (!gModels.includes(monster.model)) gModels.push(monster.model);
      if (monster === gBoss) {
        monster.state = "idle";
        monster.stateTimer = 0;
        monster.slamTimer = monster.slamCooldown;
        monster.groundY = 0;
        monster.updateAppearance();
      }
      monster.attackTimer = 0;
    }

    gShockwave.active = false;

    //revolver
    gRevolver.timer = 0;
    gRevolver.recoilTime = 0;
    gRevolver.active = false;
    gRevolver.idleTime = 0;
    gRevolver.walkTime = 0;
    gRevolver.walkBlend = 0;
    gRevolver.stillTime = 0;
    gRevolver.spinTime = 0;
    gRevolver.spinning = false;
    gRevolver.animate(0, false);

    this.state = GameState.PLAYING;
  }

  die() {
    this.state = GameState.DEAD;
    document.exitPointerLock();
  }

  win() {
    this.state = GameState.VICTORY;
  }
}
