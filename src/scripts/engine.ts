/**
 * The wasm engine for browser contexts (workers, pages).
 *
 * `interscript` (>= 6.0.5) ships the engine as the `interscript/engine-wasm`
 * subpath; in a browser the caller boots the module once and hands the
 * namespace to `wasmEngine(...)`. Every caller in a context shares that one
 * engine instance.
 *
 * {EngineHost} configures the context over a strategy list: the wasm engine
 * when the module boots, else the host engine. A map the wasm facade cannot
 * build (an ML funcall map, a source the strategies lack) gets one host-engine
 * attempt — never an error page for a map that works on the host — and the
 * next call boots wasm again.
 */
import * as engineWasm from "interscript/engine-wasm"
import wasmUrl from "interscript/engine-wasm/engine_bg.wasm?url"
import { configure, reset, wasmEngine, IscLoadError, type LoadStrategy, type WasmEngine } from "interscript"

let moduleBooted: Promise<boolean> | undefined

/** Boots the glue once per context; `false` leaves the host engine in place. */
function bootModule(): Promise<boolean> {
  moduleBooted ??= (async () => {
    try {
      const bytes = await (await fetch(wasmUrl)).arrayBuffer()
      engineWasm.initSync({ module: bytes })
      return true
    } catch (e) {
      console.warn("[interscript] wasm engine unavailable; using the host engine:", (e as Error).message)
      return false
    }
  })()
  return moduleBooted
}

export interface EngineInfo {
  engine: "wasm" | "host"
  memoryBytes?: number
}

export class EngineHost {
  private booted: Promise<void> | undefined
  private wasm: WasmEngine | undefined

  constructor(private readonly strategies: () => LoadStrategy[]) {}

  private async configure(): Promise<void> {
    reset()
    // The engine takes its source strategies at construction (it walks a map's
    // closure through their `source` channel); `configure` only registers it.
    this.wasm = (await bootModule()) ? wasmEngine({ module: engineWasm, strategies: this.strategies() }) : undefined
    if (this.wasm) configure({ strategies: this.strategies(), engine: this.wasm })
    else configure({ strategies: this.strategies() })
  }

  /** Configures on first use; later calls are no-ops until a fallback resets it. */
  boot(): Promise<void> {
    this.booted ??= this.configure()
    return this.booted
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.boot()
    try {
      return await fn()
    } catch (e) {
      if (!this.wasm || !(e instanceof IscLoadError)) throw e
      console.warn("[interscript] the wasm engine could not build this map; one host-engine attempt:", e.message)
      reset()
      configure({ strategies: this.strategies() })
      this.wasm.dispose() // the arena goes with the instance; the next call boots a fresh one
      this.wasm = undefined
      try {
        return await fn()
      } finally {
        this.booted = undefined
      }
    }
  }

  /** The engine the context runs now and, for wasm, its reserved linear memory. */
  info(): EngineInfo {
    return this.wasm ? { engine: "wasm", memoryBytes: this.wasm.memoryBytes() } : { engine: "host" }
  }
}
