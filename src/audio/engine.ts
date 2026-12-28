import { Mixer, type Command, type Report } from './mixer.ts';
import workletUrl from './worklet.ts?worker&url';

/** Runs the mixer in the audio thread, or on the page where that isn't allowed. */
export class Engine {
  report: Report = { time: [0, 0], speed: [0, 0], playing: [false, false], level: [0, 0] };
  private context: AudioContext | null = null;
  private waiting: Command[] = [];
  private deliver: ((c: Command) => void) | null = null;
  private reportedAt = 0;

  /** Browsers only allow sound after a tap or a key press, so call this from one. */
  async start() {
    if (this.context) {
      if (this.context.state !== 'running') await this.context.resume();
      return;
    }
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    void context.resume();
    try {
      await context.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(context, 'mini-dj', { numberOfInputs: 0, outputChannelCount: [2] });
      node.port.onmessage = (e: MessageEvent<Report>) => this.receive(e.data);
      node.connect(context.destination);
      this.deliver = (c) => node.port.postMessage(c);
    } catch {
      const mixer = new Mixer(context.sampleRate);
      const node = context.createScriptProcessor(512, 0, 2);
      node.onaudioprocess = (e) => {
        mixer.process(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
        this.receive(mixer.report());
      };
      node.connect(context.destination);
      this.deliver = (c) => mixer.send(c);
    }
    for (const c of this.waiting) this.deliver(c);
    this.waiting = [];
  }

  private receive(r: Report) {
    this.report = r;
    this.reportedAt = performance.now();
  }

  send(c: Command) {
    if (this.deliver) this.deliver(c);
    else this.waiting.push(c);
  }

  /** The playhead now, carried forward from the last report so motion stays smooth. */
  time(side: 0 | 1) {
    const since = Math.min(0.05, (performance.now() - this.reportedAt) / 1000);
    return this.report.time[side] + (this.reportedAt ? since * this.report.speed[side] : 0);
  }

  async decode(file: File) {
    const context = this.context ?? new OfflineAudioContext(2, 1, 44100);
    return context.decodeAudioData(await file.arrayBuffer());
  }
}
