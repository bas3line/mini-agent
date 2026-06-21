import { color, status } from "./ui.js";

const brewingFrames = ["brewing", "brewing.", "brewing..", "brewing...", "brew....", "bre....."];
const dotFrames = ["", ".", "..", "..."];
const modelFrames = ["scouting", "scouting.", "scouting..", "scouting..."];

export class StatusAnimator {
  private readonly output: NodeJS.WriteStream;
  private timer: NodeJS.Timeout | undefined;
  private frameIndex = 0;
  private active = false;
  private traceOpen = false;
  private label = "thinking";
  private detail: string | undefined;

  constructor(output: NodeJS.WriteStream) {
    this.output = output;
  }

  start(label: string, detail?: string): void {
    this.finishActiveLine();

    if (label === "thinking") return;

    this.label = label;
    this.detail = detail;
    this.frameIndex = 0;

    if (!this.output.isTTY) {
      this.openTrace();
      this.output.write(status(label, detail));
      return;
    }

    this.openTrace();
    if (label === "tool" || label === "result") {
      this.output.write(this.staticLine(label, detail));
      return;
    }

    this.active = true;
    this.render();
    this.timer = setInterval(() => this.render(), 140);
  }

  stop(): void {
    this.finishActiveLine();
    this.traceOpen = false;
  }

  private finishActiveLine(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;

    if (this.active && this.output.isTTY) {
      this.output.write(`\r\x1b[2K${this.staticLine(this.label, this.detail)}`);
    }

    this.active = false;
  }

  private render(): void {
    const content = this.animatedContent();
    const prefix = this.prefix();
    this.output.write(`\r\x1b[2K  ${color.gray(prefix)} ${color.yellow(content)}`);
    this.frameIndex += 1;
  }

  private staticLine(label: string, detail?: string): string {
    if (label === "tool") return `  ${color.gray("tool:")} ${color.yellow(detail ?? "unknown")}\n`;
    if (label === "result") return `  ${color.gray("result:")} ${color.green(detail ?? "ok")}\n`;
    if (label === "fetching models") return `  ${color.gray("thinking:")} ${color.yellow(detail ? `scouting models ${detail}` : "scouting models")}\n`;
    return `  ${color.gray("thinking:")} ${color.yellow(detail ?? "brewing")}\n`;
  }

  private prefix(): string {
    if (this.label === "tool") return "tool:";
    if (this.label === "result") return "result:";
    return "thinking:";
  }

  private animatedContent(): string {
    if (this.detail) {
      const suffix = dotFrames[this.frameIndex % dotFrames.length] ?? "";
      return `${this.detail}${suffix}`;
    }

    const frames = this.frames();
    return frames[this.frameIndex % frames.length] ?? this.label;
  }

  private frames(): string[] {
    if (this.label === "fetching models") return modelFrames;
    return brewingFrames;
  }

  private openTrace(): void {
    if (this.traceOpen) return;
    this.output.write(`${color.gray("trace")}\n`);
    this.traceOpen = true;
  }
}
