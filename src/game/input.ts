import type { InputSnapshot } from './types';

export interface TouchControlState {
  left: boolean;
  right: boolean;
  jump: boolean;
  attack: boolean;
  interact: boolean;
}

export class UnifiedInput {
  private keysDown = new Set<string>();
  private touch: TouchControlState = {
    left: false,
    right: false,
    jump: false,
    attack: false,
    interact: false,
  };

  private prevJump = false;
  private prevAttack = false;
  private prevInteract = false;
  private prevPause = false;
  private gamepadConnected = false;

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      // Prevent page scroll while playing, unless typing in an input
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
      }
    }
    this.keysDown.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.code);
  };

  private handleBlur = () => {
    this.keysDown.clear();
    this.clearTouch();
  };

  public attach() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public detach() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  public setTouchButton(btn: keyof TouchControlState, pressed: boolean) {
    this.touch[btn] = pressed;
  }

  public clearTouch() {
    this.touch.left = false;
    this.touch.right = false;
    this.touch.jump = false;
    this.touch.attack = false;
    this.touch.interact = false;
  }

  public isGamepadConnected(): boolean {
    return this.gamepadConnected;
  }

  public poll(): InputSnapshot {
    let gpLeft = false;
    let gpRight = false;
    let gpJump = false;
    let gpAttack = false;
    let gpInteract = false;
    let gpPause = false;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let foundPad = false;
    for (const pad of pads) {
      if (!pad) continue;
      foundPad = true;
      const axisX = pad.axes[0] ?? 0;
      if (axisX < -0.35 || pad.buttons[14]?.pressed) gpLeft = true;
      if (axisX > 0.35 || pad.buttons[15]?.pressed) gpRight = true;
      if (pad.buttons[0]?.pressed || pad.buttons[12]?.pressed) gpJump = true; // A / Cross / D-pad Up
      if (pad.buttons[2]?.pressed || pad.buttons[1]?.pressed || pad.buttons[7]?.pressed) gpAttack = true; // X / B / RT
      if (pad.buttons[3]?.pressed || pad.buttons[5]?.pressed) gpInteract = true; // Y / RB
      if (pad.buttons[9]?.pressed) gpPause = true; // Start
      break;
    }
    this.gamepadConnected = foundPad;

    const left =
      this.keysDown.has('ArrowLeft') ||
      this.keysDown.has('KeyA') ||
      this.touch.left ||
      gpLeft;
    const right =
      this.keysDown.has('ArrowRight') ||
      this.keysDown.has('KeyD') ||
      this.touch.right ||
      gpRight;

    const jumpHeld =
      this.keysDown.has('Space') ||
      this.keysDown.has('ArrowUp') ||
      this.keysDown.has('KeyW') ||
      this.touch.jump ||
      gpJump;

    const attackHeld =
      this.keysDown.has('KeyJ') ||
      this.keysDown.has('KeyZ') ||
      this.keysDown.has('KeyK') ||
      this.touch.attack ||
      gpAttack;

    const interactHeld =
      this.keysDown.has('KeyE') ||
      this.keysDown.has('Enter') ||
      this.keysDown.has('KeyF') ||
      this.touch.interact ||
      gpInteract;

    const pauseHeld =
      this.keysDown.has('Escape') ||
      this.keysDown.has('KeyP') ||
      gpPause;

    const snapshot: InputSnapshot = {
      left,
      right,
      jumpPressed: jumpHeld && !this.prevJump,
      jumpHeld,
      attackPressed: attackHeld && !this.prevAttack,
      interactPressed: interactHeld && !this.prevInteract,
      pausePressed: pauseHeld && !this.prevPause,
    };

    this.prevJump = jumpHeld;
    this.prevAttack = attackHeld;
    this.prevInteract = interactHeld;
    this.prevPause = pauseHeld;

    return snapshot;
  }
}
