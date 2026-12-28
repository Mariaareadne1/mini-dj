import { Mixer, type Command } from './mixer.ts';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class DeckProcessor extends AudioWorkletProcessor {
  private mixer = new Mixer(sampleRate);
  private blocks = 0;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<Command>) => this.mixer.send(e.data);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const [left, right] = outputs[0];
    this.mixer.process(left, right ?? new Float32Array(left.length));
    if (++this.blocks % 4 === 0) this.port.postMessage(this.mixer.report());
    return true;
  }
}

registerProcessor('mini-dj', DeckProcessor);
