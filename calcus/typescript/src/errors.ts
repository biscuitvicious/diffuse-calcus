/** Diagnostic error type with optional 1-based UTF-8 byte column. */

export class CalcError extends Error {
  readonly col: number | undefined;

  constructor(message: string, col?: number) {
    super(message);
    this.name = "CalcError";
    this.col = col;
  }

  formatDiagnostic(): string {
    return this.col !== undefined
      ? `error[col ${this.col}]: ${this.message}`
      : `error: ${this.message}`;
  }
}
