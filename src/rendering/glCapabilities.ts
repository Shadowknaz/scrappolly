import * as THREE from 'three';

/**
 * Определяет программный WebGL (SwiftShader / llvmpipe / Basic Render) по строке GPU.
 * Используется исключительно для регулировки стоимости рендеринга (тени, DPR, пейсинг кадров)
 * без изменения состава сцены, логики или интерфейса.
 */
export function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;

  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Планировщик игрового цикла с поддержкой fenceSync-пейсинга на программном WebGL,
 * чтобы не блокировать главный поток браузера при CPU-растеризации.
 */
export class LoopScheduler {
  private rafId = 0;
  private timerId = 0;
  private active = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly isSoftwareGl: boolean,
  ) {}

  start(onFrame: (nowMs: number) => void): void {
    if (this.active) return;
    this.active = true;

    const tick = (): void => {
      if (!this.active) return;
      onFrame(performance.now());
      if (!this.active) return;

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.rafId = window.requestAnimationFrame(() => tick());
      }
    };

    if (this.isSoftwareGl) {
      this.timerId = window.setTimeout(tick, 0);
    } else {
      this.rafId = window.requestAnimationFrame(() => tick());
    }
  }

  stop(): void {
    this.active = false;
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = 0;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timerId = window.setTimeout(cb, 80);
      return;
    }

    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();

    const poll = (): void => {
      if (!this.active) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 80);
      }
    };

    this.timerId = window.setTimeout(poll, 5);
  }
}
